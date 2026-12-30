// What people read when Sparkle AI cannot answer. The service behind it is never named on screen
// (Nicholas, 2026-12-31): to staff and customers it is Sparkle AI. Safe to import anywhere.

/** Too many requests in one minute: it clears by itself, so screens wait and try again. */
export const AI_BUSY = "Sparkle AI is taking a short break. It will carry on in a moment.";

/** The day's allowance is used up: nothing more until tomorrow (or until the Admin raises the allowance). */
export const AI_DONE_FOR_TODAY = "Sparkle AI has reached its limit for today. It starts again tomorrow. Everything already drafted is kept.";
