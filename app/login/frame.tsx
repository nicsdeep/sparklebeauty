import type { ReactNode } from "react";
import { Sparkle } from "lucide-react";
import { Logo } from "@/components/logo";

// Where each sparkle sits (percent of the screen), its size and when it starts to twinkle. They
// are spread round the edges so the panel in the middle stays clear, on a phone as on a computer.
const SPARKLES: [left: number, top: number, size: number, delay: number][] = [
  [6, 8, 22, 0], [18, 22, 14, 0.9], [88, 10, 24, 0.4], [76, 24, 14, 1.6], [4, 46, 16, 1.2], [94, 44, 18, 0.2],
  [10, 78, 20, 0.6], [24, 92, 14, 1.9], [90, 80, 22, 1.1], [72, 94, 14, 0.3], [50, 4, 16, 1.4], [48, 97, 14, 0.8],
];

/**
 * The sign-in screens' frame: soft pink, two slow glows and twinkling sparkles (all still for
 * people who ask for less motion), and one white panel in the middle of the screen.
 */
export function LoginFrame({ children }: { children: ReactNode }) {
  return (
    <div className="login-page relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-6 sm:py-10">
      <div aria-hidden className="login-glow -left-[10%] -top-[10%] size-[55vmin] bg-white" />
      <div aria-hidden className="login-glow -bottom-[12%] -right-[8%] size-[60vmin] bg-brand-500 opacity-30!" style={{ animationDelay: "-7s" }} />
      {SPARKLES.map(([left, top, size, delay]) => (
        <Sparkle key={`${left}-${top}`} aria-hidden className={`sparkle-twinkle absolute text-brand-500 ${top > 30 && top < 70 ? "max-sm:hidden" : ""}`} strokeWidth={1.5}
          style={{ left: `${left}%`, top: `${top}%`, width: size, height: size, animationDelay: `${delay}s` }} />
      ))}
      <main className="login-rise relative w-full max-w-[30rem] rounded-3xl border border-white/70 bg-white/95 px-5 py-6 shadow-[0_24px_70px_-20px_rgba(31,26,29,0.35)] backdrop-blur-md sm:px-11 sm:py-9">
        <div className="mb-3 flex justify-center [&_img]:h-24 sm:[&_img]:h-32"><Logo size="lg" /></div>
        {children}
      </main>
    </div>
  );
}
