#!/usr/bin/env python3
"""Concurrency test (CONCURRENCY_DOCTRINE.md, section 9).

Many cashiers, customers and Safaricom callbacks act at the same instant on a private copy of the
database (scripts/concurrency/build-db.sh), each on its own connection as its own signed-in user,
through the same database functions the app calls. It never touches the live database.

  scripts/concurrency/build-db.sh && python3 scripts/concurrency/run.py [cashiers=20]
"""
import json, os, sys, threading, time, uuid
import psycopg2

N = int(sys.argv[1]) if len(sys.argv) > 1 else 20
DB = os.environ.get("CONCURRENCY_DB", "sparkle_concurrency")
ADMIN = "a0000000-0000-4000-8000-000000000001"
results = []


def connect():
    c = psycopg2.connect(dbname=DB)
    c.autocommit = True
    return c


owner = connect()


def sql(q, args=None):
    with owner.cursor() as cur:
        cur.execute(q, args)
        return cur.fetchall() if cur.description else []


class Session:
    """One signed-in person on their own connection."""

    def __init__(self, uid, role="authenticated"):
        self.uid, self.role, self.conn = uid, role, connect()

    def call(self, fn, args):
        t0 = time.perf_counter()
        try:
            with self.conn.cursor() as cur:
                cur.execute("begin")
                cur.execute("select set_config('role', %s, true), set_config('request.jwt.claims', %s, true)",
                            (self.role, json.dumps({"sub": self.uid, "role": self.role})))
                cur.execute(f"select to_jsonb(x) from public.{fn}({', '.join(f'{k} := %s' for k in args)}) x", list(args.values()))
                row = cur.fetchone()
                cur.execute("commit")
            return {"ok": True, "data": row[0] if row else None, "ms": (time.perf_counter() - t0) * 1000}
        except psycopg2.Error as e:
            with self.conn.cursor() as cur:
                cur.execute("rollback")
            return {"ok": False, "error": (e.diag.message_primary or str(e)), "code": e.pgcode, "ms": (time.perf_counter() - t0) * 1000}


def together(jobs):
    """Run every job at the same instant (a barrier releases all threads at once)."""
    gate, out = threading.Barrier(len(jobs)), [None] * len(jobs)

    def run(i, job):
        gate.wait()
        out[i] = job()

    threads = [threading.Thread(target=run, args=(i, j)) for i, j in enumerate(jobs)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    return out


def tally(rs):
    errors = {}
    for r in rs:
        if not r["ok"]:
            k = "".join("#" if ch.isdigit() else ch for ch in r["error"])[:80]
            errors[k] = errors.get(k, 0) + 1
    ms = sorted(r["ms"] for r in rs)
    return {"ok": sum(r["ok"] for r in rs), "dup": sum(1 for r in rs if r["ok"] and isinstance(r["data"], dict) and r["data"].get("duplicate")),
            "errors": "; ".join(f'{n}x "{k}"' for k, n in errors.items()) or "none",
            "deadlocks": sum(1 for r in rs if r.get("code") == "40P01"), "median": ms[len(ms) // 2], "slowest": ms[-1]}


def report(name, expect, got, ok, extra=""):
    results.append(ok)
    print(f"{'PASS' if ok else 'FAIL'}  {name}\n      expected: {expect}\n      got:      {got}" + (f"\n      {extra}" if extra else ""))


def J(v):
    return json.dumps(v)


def main():
    # Fixture: N cashiers, one manager, a product with two options, N customers.
    sql("select set_config('request.jwt.claims', %s, false)", (J({"sub": ADMIN, "role": "authenticated"}),))
    for i in range(N):
        sql("select public.admin_save_staff_user(%s, %s, null, (select id from public.roles where builtin = 'cashier'), 'not-a-real-password', %s)", (f"cc{i}@sparkle.example", f"Cashier {i}", f"cctest{i:03d}"))
    sql("select public.admin_save_staff_user('ccmn@sparkle.example', 'Manager', null, (select id from public.roles where builtin = 'manager'), 'not-a-real-password', 'cctestmn')")
    for i in range(N):
        sql("insert into auth.users (id, email, raw_user_meta_data) values (gen_random_uuid(), %s, %s)", (f"cust{i}@example.com", J({"full_name": f"Customer {i}"})))
    sql("select set_config('request.jwt.claims', '{}', false)")
    cashiers = [Session(str(r[0])) for r in sql("select id from public.profiles where username like 'cctest0%%' or username like 'cctest1%%' or username ~ '^cctest[0-9]' order by username")][:N]
    manager = Session(str(sql("select id from public.profiles where username = 'cctestmn'")[0][0]))
    customers = [Session(str(r[0])) for r in sql("select id from public.profiles where email like 'cust%%@example.com' order by email")]
    service = [Session(ADMIN, "service_role") for _ in range(N)]
    pid = sql("insert into public.products (name, slug, is_active) values ('Concurrency Test', 'concurrency-test', true) returning id")[0][0]
    v = {}
    for s in "AB":
        v[s] = str(sql("insert into public.product_variants (product_id, sku, name, is_active) values (%s, %s, %s, true) returning id", (pid, f"CC-TEST-{s}", s))[0][0])
        sql("insert into public.product_prices (variant_id, tier_id, amount) select %s, id, 100 from public.pricing_tiers where code = 'retail'", (v[s],))
        sql("insert into public.inventory_levels (variant_id, location_id, quantity) values (%s, public.main_location_id(), 0)", (v[s],))
    a, b = v["A"], v["B"]

    def stock(qa, qb=0):
        sql("update public.inventory_levels set quantity = case variant_id when %s then %s else %s end, reserved = 0 where variant_id in (%s, %s)", (a, qa, qb, a, b))

    def level(x=None):
        q, r = sql("select quantity, reserved from public.inventory_levels where variant_id = %s", (x or a,))[0]
        return f"{q} in stock, {r} on hold"

    def orders():
        return sql("select count(distinct order_id) from public.order_items where sku like 'CC-TEST-%%'")[0][0]

    def sale(s, items, ref=None, payments=None, suspension=None, offline_at=None):
        args = {"p_customer_id": None, "p_items": J([{"variant_id": x, "quantity": 1} for x in items]), "p_discount": 0,
                "p_payments": J(payments or [{"method": "cash", "amount": 100000}]), "p_client_ref": ref or str(uuid.uuid4())}
        if suspension:
            return s.call("pos_complete_suspended_sale", {"p_suspension_id": suspension, **args})
        return s.call("pos_complete_sale", {**args, "p_offline_at": offline_at})

    def checkout(s, items, ref=None):
        return s.call("place_order", {"p_items": J([{"variant_id": x, "quantity": 1} for x in items]), "p_contact": J({"full_name": "Test", "phone": "0700000000"}),
                                      "p_delivery": J({"method": "pickup"}), "p_payment_method": "mpesa", "p_promo_code": None, "p_client_ref": ref or str(uuid.uuid4())})

    def suspend():
        r = manager.call("pos_suspend_sale", {"p_customer_id": None, "p_items": J([{"variant_id": a, "quantity": 1}]), "p_discount_pct": 0, "p_notes": "test",
                                              "p_expires_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() + 3600))})
        assert r["ok"], r
        return r["data"]["id"]

    print(f"\n=== {N} people at the same instant ===\n")

    stock(1); n0 = orders()
    t = tally(together([lambda c=c: sale(c, [a]) for c in cashiers]))
    report(f"1. {N} cashiers sell the last one", "1 sale; 0 in stock", f"{orders() - n0} sale(s); {level()}", t["ok"] == 1 and orders() - n0 == 1 and level() == "0 in stock, 0 on hold", f"refused: {t['errors']}")

    stock(10); n0 = orders()
    t = tally(together([lambda c=c: sale(c, [a]) for c in cashiers]))
    report(f"2. {N} cashiers, 10 left", "10 sales; 0 in stock, never below", f"{orders() - n0} sales; {level()}", t["ok"] == 10 and level() == "0 in stock, 0 on hold", f"refused: {t['errors']}")

    stock(1); n0 = orders()
    half = N // 2
    t = tally(together([lambda c=c: sale(c, [a]) for c in cashiers[:half]] + [lambda c=c: checkout(c, [a]) for c in customers[:N - half]]))
    report(f"3. {half} cashiers and {N - half} online customers want the last one", "1 of them gets it", f"{orders() - n0} order(s); {level()}", t["ok"] == 1 and orders() - n0 == 1, f"refused: {t['errors']}")

    stock(50); n0 = orders(); ref = str(uuid.uuid4())
    t = tally(together([lambda s=s: sale(s, [a], ref=ref) for s in [Session(cashiers[0].uid) for _ in range(N)]]))
    report(f"4. One POS sale submitted {N} times at once (double tap, retry, offline sync twice)", f"1 sale; 49 in stock; all {N} replies show that one sale",
           f"{orders() - n0} sale(s); {level()}; {t['ok']} good replies ({t['dup']} say 'already recorded')", orders() - n0 == 1 and level() == "49 in stock, 0 on hold" and t["ok"] == N, f"errors: {t['errors']}")

    stock(50); n0 = orders(); ref = str(uuid.uuid4())
    t = tally(together([lambda s=s: checkout(s, [a], ref=ref) for s in [Session(customers[0].uid) for _ in range(N)]]))
    report(f"5. One online checkout submitted {N} times at once", f"1 order; 1 on hold; all {N} replies show that one order", f"{orders() - n0} order(s); {level()}; {t['ok']} good replies",
           orders() - n0 == 1 and level() == "50 in stock, 1 on hold" and t["ok"] == N, f"errors: {t['errors']}")

    stock(50); n0 = orders()
    total = float(sql("select total_amount from public.orders o join public.order_items i on i.order_id = o.id where i.sku = 'CC-TEST-A' and o.channel = 'pos' limit 1")[0][0])
    # A typed code is a payment only when Safaricom reported it: first one nobody reported, then a real one.
    t = tally(together([lambda c=c: sale(c, [a], payments=[{"method": "mpesa", "amount": total, "reference": "SGH7K2LMQP"}]) for c in cashiers[:3]]
                       + [lambda: sale(cashiers[3], [a], payments=[{"method": "mpesa", "amount": total, "reference": "0727000000"}])]))
    report("6a. An M-Pesa code Safaricom never reported, and a phone number typed as a code", "0 sales", f"{orders() - n0} sale(s) accepted it", orders() - n0 == 0, f"refused: {t['errors']}")
    sql("select public.payment_c2b_record('SGH7K2LMQP', public.mpesa_amount(%s), 'TILL', '254700000000', 'Test Payer', now(), '{}'::jsonb, null)", (total,))
    t = tally(together([lambda c=c: sale(c, [a], payments=[{"method": "mpesa", "amount": total, "reference": "SGH7K2LMQP"}]) for c in cashiers]))
    used = sql("select count(*) from public.payment_transactions where mpesa_receipt = 'SGH7K2LMQP' and status = 'paid' and order_id is not null")[0][0]
    report(f"6. One reported M-Pesa code typed on {N} POS sales at once", "1 sale accepts it; the payment is linked to it", f"{orders() - n0} sale(s) accepted it; linked: {used}", orders() - n0 == 1 and used == 1, f"refused: {t['errors']}")

    # M-Pesa taken with no internet: the code is checked when the sale arrives, the same way.
    stock(50); n0 = orders()
    fake = sale(cashiers[0], [a], payments=[{"method": "mpesa", "amount": total, "reference": "QWE4RTY5UI"}], offline_at="2026-01-01T10:00:00Z")
    sql("select public.payment_c2b_record('TLK8M3NB2V', public.mpesa_amount(%s), 'TILL', '254700000000', 'Test Payer', now(), '{}'::jsonb, null)", (total,))
    t = tally(together([lambda c=c: sale(c, [a], payments=[{"method": "mpesa", "amount": total, "reference": "TLK8M3NB2V"}], offline_at="2026-01-01T10:00:00Z") for c in cashiers]))
    report(f"6b. M-Pesa taken offline: a code Safaricom never reported, then one reported code arriving on {N} sales", "the first refused; then 1 sale",
           f"first {'recorded' if fake['ok'] else 'refused'}; {orders() - n0} sale(s)", not fake["ok"] and orders() - n0 == 1, f"refused: {t['errors']}")

    stock(5); n0 = orders(); sid = suspend()
    t = tally(together([lambda c=c: sale(c, [a], suspension=sid) for c in cashiers]))
    report(f"7. One suspended sale recovered by {N} cashiers at once", "1 sale; 4 in stock; nothing on hold", f"{orders() - n0} sale(s); {level()}", orders() - n0 == 1 and level() == "4 in stock, 0 on hold", f"refused: {t['errors']}")

    stock(5); n0 = orders(); sid = suspend()
    rs = together([lambda: manager.call("pos_release_suspension", {"p_id": sid})] + [lambda c=c: sale(c, [a], suspension=sid) for c in cashiers])
    n = orders() - n0
    report(f"8. A suspended sale released while {N} cashiers recover it", "released (0 sales, 5 in stock) or sold once (4 in stock); nothing on hold",
           f"released: {'yes' if rs[0]['ok'] else 'no'}; {n} sale(s); {level()}", n == (0 if rs[0]["ok"] else 1) and level() == f"{5 - n} in stock, 0 on hold", f"refused: {tally(rs[1:])['errors']}")

    stock(5); n0 = orders(); sid = suspend()
    rs = together([lambda m=m: m.call("pos_release_suspension", {"p_id": sid}) for m in [Session(manager.uid) for _ in range(N)]])
    report(f"9. One suspended sale released {N} times at once", "released once; 5 in stock; nothing on hold", f"{sum(r['ok'] for r in rs)} release(s); {level()}", sum(r["ok"] for r in rs) == 1 and level() == "5 in stock, 0 on hold")

    stock(5, 5); sid = suspend(); s0 = sql("select count(*) from public.pos_suspensions")[0][0]
    rs = together([lambda m=m, i=i: m.call("pos_resuspend_sale", {"p_id": sid, "p_customer_id": None, "p_items": J([{"variant_id": x, "quantity": 1} for x in ([a, b] if i % 2 else [b, a])]),
                                                                  "p_discount_pct": 0, "p_notes": "Maureen"}) for i, m in enumerate([Session(manager.uid) for _ in range(N)])])
    t = tally(rs); made = sql("select count(*) from public.pos_suspensions")[0][0] - s0
    held = sql("select coalesce(sum(l.reserved), 0) from public.inventory_levels l where l.variant_id = any(%s::uuid[])", ([a, b],))[0][0]
    kept = sql("select notes, (select count(*) from public.pos_suspension_items i where i.suspension_id = s.id) from public.pos_suspensions s where s.id = %s", (sid,))[0]
    report(f"9b. One suspended sale changed and suspended again {N} times at once", "still 1 suspended sale with its name; 2 units on hold; no deadlock",
           f"{made} new sale(s); name {kept[0]}; {kept[1]} items; {held} on hold; {t['deadlocks']} deadlock(s)", made == 0 and kept[0] == "Maureen" and kept[1] == 2 and held == 2 and t["ok"] == N and t["deadlocks"] == 0, f"errors: {t['errors']}")
    manager.call("pos_release_suspension", {"p_id": sid})

    stock(N * 2, N * 2); n0 = orders()
    t = tally(together([lambda c=c, i=i: sale(c, [a, b] if i % 2 else [b, a]) for i, c in enumerate(cashiers)]))
    report(f"10. {N} cashiers sell the same two products, listed in opposite order", f"{N} sales; no deadlock", f"{t['ok']} sales; {t['deadlocks']} deadlock(s)", t["ok"] == N and t["deadlocks"] == 0, f"errors: {t['errors']}")

    stock(10)
    rs = together([lambda c=c: sale(c, [a]) for c in cashiers[:10]] + [lambda: Session(manager.uid).call("adjust_stock", {"p_variant_id": a, "p_delta": -1, "p_reason": "test"}) for _ in range(10)])
    report("11. 10 sales and 10 stock removals of a product with 10 left", "exactly 10 succeed; 0 in stock, never below", f"{sum(r['ok'] for r in rs)} succeeded; {level()}", sum(r["ok"] for r in rs) == 10 and level() == "0 in stock, 0 on hold", f"refused: {tally(rs)['errors']}")

    stock(0)
    r = sale(cashiers[0], [a], offline_at="2026-01-01T10:00:00Z")
    report("12. A sale taken offline arrives after the stock was sold by someone else", "refused with a reason the cashier sees; stock stays 0", f"{'recorded' if r['ok'] else 'refused: ' + r['error']}; {level()}", not r["ok"] and level() == "0 in stock, 0 on hold")

    # Shifts.
    stock(100000); me = cashiers[0]; mine = 0; others = 0
    for _ in range(5):
        def close():
            s = Session(me.uid)
            cash = s.call("till_summary", {"p_cashier": None})["data"]["totals"]["cash"]
            return s.call("close_till", {"p_counted": cash, "p_float": 0, "p_note": "test"})
        rs = together([lambda: sale(Session(me.uid), [a]) for _ in range(8)] + [close] + [lambda c=c: sale(c, [a]) for c in cashiers[1:]])
        mine += sum(r["ok"] for r in rs[:8]); others += sum(r["ok"] for r in rs[9:])
    closed, open_, other = sql("""select coalesce((select sum(sales_count) from public.till_closes where cashier_id = %s), 0),
        (select count(*) from public.orders where created_by = %s and created_at > (select max(to_at) from public.till_closes where cashier_id = %s)),
        (select count(*) from public.till_closes where cashier_id <> %s)""", (me.uid,) * 4)[0]
    all_mine = sql("select count(*) from public.orders where created_by = %s", (me.uid,))[0][0]
    report(f"13. A cashier saves End of Day 5 times in the middle of selling; {N - 1} others keep selling", f"each of the cashier's sales falls in exactly one shift; the others' {5 * (N - 1)} sales all go through; nobody else's shift is closed",
           f"the cashier's {all_mine} sales today: {closed} in closed shifts + {open_} in the open one; others sold {others}; other shifts closed: {other}",
           int(closed) + int(open_) == all_mine and mine == 40 and others == 5 * (N - 1) and other == 0)

    # Refunds and End of Day by the same person.
    sold = [sale(c, [a])["data"]["order_id"] for c in cashiers[:20] for _ in range(2)]
    by_order = {str(r[0]): str(r[1]) for r in sql("select order_id, id from public.order_items where order_id = any(%s::uuid[])", (sold,))}
    lines = [by_order[o] for o in sold]
    def refund(k):
        return Session(manager.uid).call("refund_order", {"p_order_id": sold[k], "p_items": J([{"order_item_id": lines[k], "quantity": 1}]), "p_delivery": False, "p_method": "cash", "p_reference": None, "p_reason": "test"})
    def manager_close():
        m = Session(manager.uid)
        d = m.call("till_summary", {"p_cashier": None})["data"]
        return m.call("close_till", {"p_counted": max(0, float(d["totals"]["cash"]) - float(d["cash_refunds"])), "p_float": 0, "p_note": "test"})
    done = 0
    for rnd in range(5):
        rs = together([lambda k=k: refund(k) for k in range(rnd * 8, rnd * 8 + 8)] + [manager_close])
        done += sum(r["ok"] for r in rs[:8])
    refunded, in_closed, in_open = sql("""select (select coalesce(sum(amount), 0) from public.order_refunds where created_by = %s and method = 'cash'),
        (select coalesce(sum(cash_refunds), 0) from public.till_closes where cashier_id = %s),
        (select coalesce(sum(amount), 0) from public.order_refunds where created_by = %s and method = 'cash' and created_at > (select max(to_at) from public.till_closes where cashier_id = %s))""", (manager.uid,) * 4)[0]
    report("13b. A manager gives 40 cash refunds while saving End of Day 5 times", "40 refunds; each falls in exactly one shift", f"{done} refunds, KES {refunded}: KES {in_closed} in closed shifts + KES {in_open} in the open one",
           done == 40 and refunded == in_closed + in_open)

    # Online M-Pesa: one order, Safaricom's confirmation delivered N times, then N separate payments for one order.
    stock(50)
    o = checkout(customers[1], [a])["data"]
    amount = float(sql("select public.mpesa_amount(%s)", (o["total_amount"],))[0][0])
    service[0].call("payment_stk_record", {"p_order_id": o["order_id"], "p_user": customers[1].uid, "p_phone": "254700000000", "p_amount": amount, "p_merchant_request_id": "m1", "p_checkout_request_id": "ws_CO_1", "p_error": None, "p_payload": "{}"})
    confirm = lambda s, cid, rc: s.call("payment_stk_result", {"p_checkout_request_id": cid, "p_kind": "stk_callback", "p_result_code": 0, "p_result_desc": "ok", "p_receipt": rc, "p_amount": amount,
                                                                 "p_phone": "254700000000", "p_transaction_at": None, "p_verified": True, "p_payload": "{}", "p_source_ip": None})
    rs = together([lambda s=s: confirm(s, "ws_CO_1", "RCPT000001") for s in service])
    paid, invoices, status = sql("select (select count(*) from public.payments where order_id = %s and status = 'paid'), (select count(*) from public.invoices where order_id = %s), (select payment_status from public.orders where id = %s)", (o["order_id"],) * 3)[0]
    report(f"14. Safaricom's confirmation for one payment delivered {N} times at once", "order paid once; 1 payment; 1 invoice", f"order {status}; {paid} payment(s); {invoices} invoice(s); replies: {sorted(set(str(r.get('data')) for r in rs))}", paid == 1 and invoices == 1 and status == "paid")

    o = checkout(customers[2], [a])["data"]
    for i in range(N):
        service[0].call("payment_stk_record", {"p_order_id": o["order_id"], "p_user": customers[2].uid, "p_phone": "254700000000", "p_amount": amount, "p_merchant_request_id": f"m{i}", "p_checkout_request_id": f"ws_CO_X{i}", "p_error": None, "p_payload": "{}"})
    rs = together([lambda s=s, i=i: confirm(s, f"ws_CO_X{i}", f"RCPTX{i:05d}") for i, s in enumerate(service)])
    paid, settled, flagged = sql("select (select count(*) from public.payments where order_id = %s and status = 'paid'), (select count(*) from public.payment_transactions where order_id = %s and status = 'paid'), (select count(*) from public.payment_transactions where order_id = %s and status = 'unmatched')", (o["order_id"],) * 3)[0]
    report(f"15. {N} separate M-Pesa payments arrive for one order at once", f"order paid once; the other {N - 1} are kept and flagged for staff, none lost", f"{paid} payment on the order; {settled} settled; {flagged} flagged for staff", paid == 1 and settled == 1 and flagged == N - 1)

    # A real M-Pesa request sent from the POS (payment_pos_stk_record): held once, used once.
    stock(50); n0 = orders(); ref = str(uuid.uuid4())
    pid_ = service[0].call("payment_pos_stk_record", {"p_user": cashiers[0].uid, "p_client_ref": ref, "p_phone": "254712345678", "p_amount": total,
                                                      "p_merchant_request_id": "cc-m-1", "p_checkout_request_id": "cc-pos-1", "p_error": None, "p_payload": J({})})["data"]
    early = sale(cashiers[0], [a], ref=ref, payments=[{"method": "mpesa", "amount": total, "prompt": pid_}])
    together([lambda s=s: s.call("payment_stk_result", {"p_checkout_request_id": "cc-pos-1", "p_kind": "stk_callback", "p_result_code": 0, "p_result_desc": "ok", "p_receipt": "CCPOSCODE1",
                                                        "p_amount": total, "p_phone": "254712345678", "p_transaction_at": None, "p_verified": True, "p_payload": J({}), "p_source_ip": None}) for s in service])
    others = tally(together([lambda c=c: sale(c, [a], payments=[{"method": "mpesa", "amount": total, "prompt": pid_}]) for c in cashiers[1:]]))
    t = tally(together([lambda s=s: sale(s, [a], ref=ref, payments=[{"method": "mpesa", "amount": total, "prompt": pid_}]) for s in [Session(cashiers[0].uid) for _ in range(N)]]))
    used = sql("select count(*) from public.payments where upper(provider_reference) = 'CCPOSCODE1' and status = 'paid'")[0][0]
    state = sql("select status, order_id is not null from public.payment_transactions where checkout_request_id = 'cc-pos-1'")[0]
    report(f"15b. One M-Pesa request from the POS: used before Safaricom confirms, confirmed {N} times at once, tried by {N - 1} other sales, then its own sale sent {N} times",
           "refused before confirming; refused for other sales; 1 sale, paid once, linked to the request",
           f"before confirming: {'refused' if not early['ok'] else 'ACCEPTED'}; other sales accepted: {others['ok']}; {orders() - n0} sale(s); payment recorded {used} time(s); request is {state[0]}{' and linked' if state[1] else ''}",
           not early["ok"] and others["ok"] == 0 and orders() - n0 == 1 and used == 1 and state == ("paid", True) and t["ok"] == N, f"errors: {t['errors']}")

    # Load.
    stock(100000); t0 = time.perf_counter()
    def burst(c):
        return [sale(c, [a]) for _ in range(10)]
    rs = [r for group in together([lambda c=c: burst(c) for c in cashiers]) for r in group]
    secs = time.perf_counter() - t0; t = tally(rs)
    report(f"16. {N} cashiers each ring up 10 sales of the same product without pausing (worst case)", f"{N * 10} sales; {100000 - N * 10} in stock", f"{t['ok']} sales in {secs:.1f} s ({t['ok'] / secs:.0f} a second); {level()}",
           t["ok"] == N * 10 and level() == f"{100000 - N * 10} in stock, 0 on hold", f"database time per sale: median {t['median']:.0f} ms, slowest {t['slowest']:.0f} ms; errors: {t['errors']}")

    many = []
    for i in range(N):
        vid = str(sql("insert into public.product_variants (product_id, sku, name, is_active) values (%s, %s, %s, true) returning id", (pid, f"CC-TEST-M{i}", f"M{i}"))[0][0])
        sql("insert into public.product_prices (variant_id, tier_id, amount) select %s, id, 100 from public.pricing_tiers where code = 'retail'", (vid,))
        sql("insert into public.inventory_levels (variant_id, location_id, quantity) values (%s, public.main_location_id(), 1000)", (vid,))
        many.append(vid)
    t0 = time.perf_counter()
    rs = [r for group in together([lambda c=c, i=i: [sale(c, [many[(i + k) % N]]) for k in range(10)] for i, c in enumerate(cashiers)]) for r in group]
    secs = time.perf_counter() - t0; t = tally(rs)
    report(f"16b. The same, but each sale is a different product (a normal busy day)", f"{N * 10} sales", f"{t['ok']} sales in {secs:.1f} s ({t['ok'] / secs:.0f} a second)", t["ok"] == N * 10,
           f"database time per sale: median {t['median']:.0f} ms, slowest {t['slowest']:.0f} ms; errors: {t['errors']}")

    # Whole-database checks.
    neg, over, dup_ref, dup_code, twice = sql("""select (select count(*) from public.inventory_levels where quantity < 0), (select count(*) from public.inventory_levels where reserved > quantity or reserved < 0),
        (select count(*) from (select client_ref from public.orders where client_ref is not null group by 1 having count(*) > 1) x),
        (select count(*) from (select upper(provider_reference) from public.payments where method = 'mpesa' and status = 'paid' group by 1 having count(*) > 1) x),
        (select count(*) from (select order_id from public.pos_suspensions where order_id is not null group by 1 having count(*) > 1) x)""")[0]
    moved = sql("select coalesce(sum(quantity_change), 0) from public.stock_movements where variant_id = %s and movement_type = 'sale'", (a,))[0][0]
    sold = sql("select coalesce(sum(i.quantity), 0) from public.order_items i join public.orders o on o.id = i.order_id where i.variant_id = %s and o.channel <> 'online'", (a,))[0][0]
    report("17. Afterwards, across the whole database", "no stock below zero, nothing held beyond stock, no sale, M-Pesa code or suspended sale recorded twice; units sold = units taken off stock",
           f"below zero: {neg}; over-held: {over}; repeated sales: {dup_ref}; repeated M-Pesa codes: {dup_code}; units sold {sold} vs taken off stock {-moved}", neg == over == dup_ref == dup_code == twice == 0 and sold == -moved)
    live = sql("select count(*) from realtime.messages where topic = 'catalog' and event = 'stock' and payload->>'variant_id' = %s", (a,))[0][0]
    print(f"\n      live update messages sent for this product: {live} (written in the same transaction as the change, so sent only if it commits)")

    print(f"\n{sum(results)} of {len(results)} passed")
    sys.exit(0 if all(results) else 1)


main()
