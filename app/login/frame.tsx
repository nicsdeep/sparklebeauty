import type { ReactNode } from "react";
import { Sparkle } from "lucide-react";
import { Logo } from "@/components/logo";

/**
 * The sign-in screens' frame: Sparkle's own banner picture on the banner's own pink, a few slow
 * sparkles (still for people who ask for less motion), and one white panel in the middle.
 */
export function LoginFrame({ children }: { children: ReactNode }) {
  return (
    <div className="login-page relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-8 sm:py-10">
      {/* The picture is placed by .login-art (app/globals.css) so the model's whole head always shows,
          with room above it: a band above the panel on phones and tablets, and on a wide screen
          beside the panel, mirrored so she faces it. Its edges fade into the page's own pink, and
          the fade also keeps the banner's lettering out of the mirrored view. */}
      <div aria-hidden className="login-art">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/hero-banner.jpg" alt="" width={1880} height={773} />
      </div>
      {[["right-[9%] top-[16%] size-6", "0s"], ["right-[19%] top-[62%] size-4", "0.9s"], ["right-[27%] top-[9%] size-5", "1.6s"], ["right-[6%] top-[44%] size-3.5", "0.4s"]].map(([at, delay]) => (
        <Sparkle key={at} aria-hidden className={`sparkle-twinkle absolute text-brand-500 max-sm:hidden ${at}`} style={{ animationDelay: delay }} strokeWidth={1.5} />
      ))}
      <main className="login-rise login-panel relative w-full max-w-[32rem] rounded-3xl border border-white/70 bg-white/92 px-6 py-8 shadow-[0_24px_70px_-20px_rgba(31,26,29,0.35)] backdrop-blur-md py-6 sm:px-11 sm:py-9">
        <div className="mb-3 flex justify-center [&_img]:h-24 sm:[&_img]:h-36"><Logo size="lg" /></div>
        {children}
      </main>
    </div>
  );
}
