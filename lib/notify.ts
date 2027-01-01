/**
 * The one way to tell a person that what they did worked (AGENTS §10 rule 22): `notify("Role added.")`
 * after an action succeeds. `Notices` (components/notices.tsx, in the root layout) shows it for a few
 * seconds, on whatever page the person lands on. Errors are not sent here: they stay beside the form.
 */
const EVENT = "sparkle:notice";
const KEPT = "sparkle.notice";

export function notify(text: string) {
  // Kept for a moment as well, so a full page load straight after the action still shows it.
  try { sessionStorage.setItem(KEPT, JSON.stringify({ text, at: Date.now() })); } catch { /* private mode */ }
  window.dispatchEvent(new CustomEvent<string>(EVENT, { detail: text }));
}

/** For `Notices` only: listens for notices, starting with one left by the page before. */
export function onNotice(show: (text: string) => void) {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEPT) ?? "null") as { text: string; at: number } | null;
    sessionStorage.removeItem(KEPT);
    if (kept && Date.now() - kept.at < 5000) show(kept.text);
  } catch { /* nothing kept */ }
  const heard = (e: Event) => { try { sessionStorage.removeItem(KEPT); } catch { /* private mode */ } show((e as CustomEvent<string>).detail); };
  window.addEventListener(EVENT, heard);
  return () => window.removeEventListener(EVENT, heard);
}
