// The dashboard's period (date picker): presets or a custom From–To, in Nairobi calendar days.
// Browser-safe: the picker imports the presets; the page parses the URL with `readPeriod()`.

const TZ = "Africa/Nairobi";
export const MAX_PERIOD_DAYS = 366;

export const PERIOD_PRESETS = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "7d", label: "Last 7 days" },
  { key: "14d", label: "Last 14 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "90d", label: "Last 90 days" },
  { key: "month", label: "This month" },
  { key: "last-month", label: "Last month" },
] as const;
export type PresetKey = (typeof PERIOD_PRESETS)[number]["key"];
export const DEFAULT_PERIOD: PresetKey = "14d";

export type Period = {
  /** The preset, or "custom" for a From–To range. */
  key: PresetKey | "custom";
  label: string;
  /** First and last Nairobi day, YYYY-MM-DD (both included). */
  fromDay: string;
  toDay: string;
  /** ISO instants: start of `fromDay` (included) and start of the day after `toDay` (excluded). */
  from: string;
  to: string;
  /** Every day in the period, oldest first. */
  days: string[];
};

const YMD = /^\d{4}-\d{2}-\d{2}$/;
export const todayNairobi = () => new Date().toLocaleDateString("en-CA", { timeZone: TZ });
/** YYYY-MM-DD plus n days (calendar arithmetic, no time zone involved). */
export function addDays(day: string, n: number) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const startOf = (day: string) => new Date(`${day}T00:00:00+03:00`).toISOString();
const dayCount = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000) + 1;
const isDay = (s: string | undefined): s is string => !!s && YMD.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && addDays(s, 0) === s;

/** "8 Dec 2026", or "8 Dec" when `year` is false. */
export function dayLabel(day: string, year = true) {
  return new Date(`${day}T12:00:00+03:00`).toLocaleDateString("en-KE", { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}), timeZone: TZ });
}
/** "8 – 21 Dec 2026"-style range text, or a single day. */
export function rangeLabel(fromDay: string, toDay: string) {
  if (fromDay === toDay) return dayLabel(fromDay);
  const sameYear = fromDay.slice(0, 4) === toDay.slice(0, 4);
  return `${dayLabel(fromDay, !sameYear)} – ${dayLabel(toDay)}`;
}

function build(key: Period["key"], label: string, fromDay: string, toDay: string): Period {
  const n = dayCount(fromDay, toDay);
  return { key, label, fromDay, toDay, from: startOf(fromDay), to: startOf(addDays(toDay, 1)), days: [...Array(n)].map((_, i) => addDays(fromDay, i)) };
}

function preset(key: PresetKey, today: string): Period {
  const label = PERIOD_PRESETS.find((p) => p.key === key)!.label;
  switch (key) {
    case "today": return build(key, label, today, today);
    case "yesterday": return build(key, label, addDays(today, -1), addDays(today, -1));
    case "month": return build(key, label, `${today.slice(0, 8)}01`, today);
    case "last-month": {
      const end = addDays(`${today.slice(0, 8)}01`, -1);
      return build(key, label, `${end.slice(0, 8)}01`, end);
    }
    default: return build(key, label, addDays(today, -(Number.parseInt(key, 10) - 1)), today);
  }
}

/**
 * The period from the URL, for a list that shows all dates until one is chosen (Orders): null when
 * the URL has no valid period.
 */
export function readOptionalPeriod(params: { period?: string; from?: string; to?: string }): Period | null {
  const { from, to, period } = params;
  const custom = isDay(from) && isDay(to) && from <= to && to <= todayNairobi() && dayCount(from, to) <= MAX_PERIOD_DAYS;
  return custom || PERIOD_PRESETS.some((p) => p.key === period) ? readPeriod(params) : null;
}

/**
 * The period from the URL: `?period=<preset>` or `?from=YYYY-MM-DD&to=YYYY-MM-DD`. Anything invalid
 * (bad dates, From after To, a future To, longer than a year) falls back to the default.
 */
export function readPeriod(params: { period?: string; from?: string; to?: string }): Period {
  const today = todayNairobi();
  const { from, to } = params;
  if (isDay(from) && isDay(to) && from <= to && to <= today && dayCount(from, to) <= MAX_PERIOD_DAYS) {
    return build("custom", rangeLabel(from, to), from, to);
  }
  const key = PERIOD_PRESETS.some((p) => p.key === params.period) ? (params.period as PresetKey) : DEFAULT_PERIOD;
  return preset(key, today);
}
