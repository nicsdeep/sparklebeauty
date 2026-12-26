import { readFileSync } from "node:fs";
import path from "node:path";

// Reads docs/COMPLETENESS.md, the one list of what is done and what remains from order to cash.
// The /devCH page shows exactly what that file says, so the two can't disagree: to tick a gap,
// change its row in the file (the format is described at the top of the file).

export type GapStatus = "Done" | "Partial" | "Open" | "Waiting";
export type Gap = { id: string; item: string; side: string; size: number; status: GapStatus; blocks: boolean; waitingOn: string; next: string; last: boolean };
export type GapSection = { title: string; gaps: Gap[] };

const STATUSES: GapStatus[] = ["Done", "Partial", "Open", "Waiting"];
const earned = (g: Gap) => (g.status === "Done" ? g.size : g.status === "Partial" ? g.size / 2 : 0);

export function parseCompleteness(markdown: string): GapSection[] {
  const sections: GapSection[] = [];
  // "Do last: I5, A9" in the file sends those items to the end of the order, whatever their size.
  const last = new Set((/^Do last: (.+)$/m.exec(markdown)?.[1] ?? "").split(",").map((id) => id.trim()));
  for (const line of markdown.split("\n")) {
    const heading = /^## ([A-Z]\. .+)$/.exec(line);
    if (heading) { sections.push({ title: heading[1], gaps: [] }); continue; }
    const cells = line.split("|").map((c) => c.trim().replaceAll("`", ""));
    if (!sections.length || cells.length < 9 || !/^[A-Z]\d+$/.test(cells[1])) continue;
    const [, id, item, side, size, status, blocks, waitingOn, next] = cells;
    if (!STATUSES.includes(status as GapStatus)) throw new Error(`docs/COMPLETENESS.md: row ${id} has the status "${status}"`);
    sections[sections.length - 1].gaps.push({ id, item, side, size: Number(size) || 1, status: status as GapStatus, blocks: blocks === "Yes", waitingOn, next, last: last.has(id) });
  }
  return sections.filter((s) => s.gaps.length);
}

export function loadCompleteness() {
  return parseCompleteness(readFileSync(path.join(process.cwd(), "docs", "COMPLETENESS.md"), "utf8"));
}

/** Points earned out of all points, as a whole percent. */
export function scoreOf(gaps: Gap[]) {
  const all = gaps.reduce((n, g) => n + g.size, 0);
  return all ? Math.round((100 * gaps.reduce((n, g) => n + earned(g), 0)) / all) : 0;
}

/**
 * The order to work in. Build queue: what can be built now, go-live blockers first, then the
 * biggest items; anything named in "Do last:" goes to the end. Waiting: what a person must decide or supply, blockers first. Done goes last.
 */
export function prioritise(gaps: Gap[]) {
  const rank = (a: Gap, b: Gap) => Number(a.last) - Number(b.last) || Number(b.blocks) - Number(a.blocks) || b.size - a.size;
  const left = gaps.filter((g) => g.status !== "Done");
  return {
    queue: left.filter((g) => !g.waitingOn).sort(rank),
    waiting: left.filter((g) => g.waitingOn).sort(rank),
    done: gaps.filter((g) => g.status === "Done"),
  };
}
