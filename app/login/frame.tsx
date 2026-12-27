import type { ReactNode } from "react";
import { Sparkle } from "lucide-react";
import { Logo } from "@/components/logo";

/**
 * The sign-in screens' frame: Sparkle's own banner picture across the whole screen, a soft light
 * wash so the panel stays readable, a few slow sparkles (still for people who ask for less motion),
 * and one white panel in the middle. On phones the picture is a band above the panel.
 */
export function LoginFrame({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-brand-50 px-4 py-8 sm:py-10">
      {/* From tablets up the banner is shown mirrored, so the model sits to the left of the panel and the plain pink
          side lies behind and right of it. Its height never drops below 16:9 of the width, so the
          banner's own lettering (now on the far left) always stays outside the screen. Phones show the
          model, unmirrored, in a band above the panel. */}
      <div aria-hidden className="absolute inset-0 overflow-hidden max-sm:bottom-auto max-sm:h-[40dvh] sm:-scale-x-100">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/hero-banner.jpg" alt="" width={1880} height={773}
          className="login-drift absolute left-0 top-1/2 h-full w-full max-w-none -translate-y-1/2 object-cover object-[53%_top] sm:h-[max(100dvh,56.25vw)] sm:object-[22%_center] sm:[@media(min-aspect-ratio:8/5)]:object-left" />
      </div>
      <div aria-hidden className="absolute inset-0 bg-gradient-to-l from-white/70 via-white/25 to-transparent max-sm:bg-gradient-to-b max-sm:from-transparent max-sm:via-brand-50/60 max-sm:to-brand-50" />
      {[["right-[9%] top-[16%] size-6", "0s"], ["right-[19%] top-[62%] size-4", "0.9s"], ["right-[27%] top-[9%] size-5", "1.6s"], ["right-[6%] top-[44%] size-3.5", "0.4s"]].map(([at, delay]) => (
        <Sparkle key={at} aria-hidden className={`sparkle-twinkle absolute text-brand-500 max-sm:hidden ${at}`} style={{ animationDelay: delay }} strokeWidth={1.5} />
      ))}
      <main className="login-rise relative w-full max-w-[32rem] rounded-3xl border border-white/70 bg-white/92 px-6 py-8 shadow-[0_24px_70px_-20px_rgba(31,26,29,0.35)] backdrop-blur-md max-sm:mt-[26dvh] max-sm:py-6 sm:px-11 sm:py-9">
        <div className="mb-3 flex justify-center [&_img]:h-24 sm:[&_img]:h-36"><Logo size="lg" /></div>
        {children}
      </main>
    </div>
  );
}
