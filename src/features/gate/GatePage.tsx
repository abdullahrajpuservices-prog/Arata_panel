import { useEffect, useState } from 'react';
import { ArrowRight, Eye, Shield } from 'lucide-react';
import { AnimatePresence, m, useReducedMotion } from 'motion/react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/Badge.tsx';
import { KanjiWatermark } from '@/components/ui/KanjiWatermark.tsx';
import { LocalDevBanner } from '@/components/ui/LocalDevBanner.tsx';

const INTRO_SEEN_KEY = 'arata.intro_seen';
const INTRO_DURATION_MS = 1650;

function readIntroSeen(): boolean {
  try {
    return window.sessionStorage.getItem(INTRO_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function markIntroSeen(): void {
  try {
    window.sessionStorage.setItem(INTRO_SEEN_KEY, '1');
  } catch {
    return;
  }
}

export function GatePage() {
  const prefersReducedMotion = useReducedMotion();
  const [showIntro, setShowIntro] = useState(() => !prefersReducedMotion && !readIntroSeen());
  const introVisible = showIntro && !prefersReducedMotion;

  const dismissIntro = () => {
    markIntroSeen();
    setShowIntro(false);
  };

  useEffect(() => {
    if (!introVisible) return;

    const timer = window.setTimeout(dismissIntro, INTRO_DURATION_MS);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismissIntro();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [introVisible]);

  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-clip bg-ink text-bone">
      <LocalDevBanner />

      <AnimatePresence>
        {introVisible ? (
          <m.div
            key="gate-intro"
            data-testid="gate-intro"
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.25 } }}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-ink px-6"
          >
            <div className="relative h-64 w-64 sm:h-80 sm:w-80">
              <m.img
                src="/brand/arata-mask-left.png"
                alt=""
                aria-hidden="true"
                initial={{ x: 0, opacity: 1 }}
                animate={{ x: [0, 0, -96], opacity: [1, 1, 0] }}
                transition={{ duration: 1.45, times: [0, 0.45, 1], ease: [0.2, 0.9, 0.2, 1] }}
                className="pointer-events-none absolute inset-0 h-full w-full object-contain"
              />
              <m.img
                src="/brand/arata-mask-right.png"
                alt=""
                aria-hidden="true"
                initial={{ x: 0, opacity: 1 }}
                animate={{ x: [0, 0, 96], opacity: [1, 1, 0] }}
                transition={{ duration: 1.45, times: [0, 0.45, 1], ease: [0.2, 0.9, 0.2, 1] }}
                className="pointer-events-none absolute inset-0 h-full w-full object-contain"
              />
            </div>

            <m.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="mt-4 font-display text-3xl tracking-[0.18em] text-bone uppercase"
            >
              ARATA PANEL
            </m.p>

            <button
              type="button"
              onClick={dismissIntro}
              className="clip-corners clip-corners-sm mt-8 inline-flex min-h-[44px] cursor-pointer items-center border-2 border-ash/70 bg-charcoal px-6 py-2 text-xs font-semibold tracking-[0.16em] text-bone uppercase hover:border-gold hover:text-gold"
            >
              Skip intro
            </button>
          </m.div>
        ) : null}
      </AnimatePresence>

      <header className="relative z-20 flex flex-wrap items-center justify-between gap-3 border-b-2 border-ink bg-charcoal px-4 py-3 sm:px-8">
        <div className="flex items-center gap-3">
          <img
            src="/brand/arata-mask-128.png"
            alt="Arata crest"
            width={40}
            height={40}
            className="h-10 w-10 shrink-0 object-contain"
          />
          <div>
            <h1 className="text-2xl tracking-wider text-bone sm:text-3xl">ARATA PANEL</h1>
            <p className="m-0 text-xs tracking-[0.16em] text-ash uppercase">Ishin Clan Command</p>
          </div>
        </div>
        <Badge variant="gold">Clan Gate</Badge>
      </header>

      <main id="main-content" className="relative flex flex-1 flex-col md:block">
        <section
          aria-labelledby="gate-visitor-heading"
          className="halftone relative flex flex-1 flex-col justify-between bg-crimson px-5 pt-6 pb-12 md:absolute md:inset-0 md:justify-center md:px-6 md:py-12 md:pr-[59%] md:[clip-path:polygon(0_0,56%_0,44%_100%,0_100%)] lg:px-14 lg:pr-[52%]"
        >
          <div className="relative z-10 max-w-md space-y-4 sm:space-y-5">
            <div className="inline-flex items-center gap-2 border-2 border-ink bg-ink px-3 py-1 text-xs font-semibold tracking-[0.18em] text-gold uppercase">
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Read-Only Access</span>
            </div>

            <h2
              id="gate-visitor-heading"
              className="text-4xl leading-[0.9] text-bone sm:text-5xl lg:text-7xl"
            >
              VISITOR / MEMBER
            </h2>

            <div className="clip-corners clip-corners-sm border-2 border-ink bg-ink/95 p-3.5 sm:p-4">
              <p className="m-0 text-xs leading-relaxed text-bone sm:text-sm">
                Explore public clan stats, the roster overview, and a local Stats Lab sandbox.
                Nothing you tweak in sandbox mode is saved.
              </p>
            </div>

            <Link
              to="/panel"
              className="clip-corners clip-corners-sm speed-lines inline-flex min-h-[44px] items-center gap-3 border-2 border-ink bg-ink px-5 py-2.5 text-xs font-bold tracking-[0.16em] text-bone uppercase shadow-[4px_4px_0_#9E0F13] transition-colors hover:bg-charcoal hover:text-gold sm:min-h-[48px] sm:px-6 sm:py-3 sm:text-sm"
            >
              <span>Enter Visitor Panel</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </section>

        <div
          aria-hidden="true"
          className="h-2.5 w-full bg-ink md:pointer-events-none md:absolute md:inset-0 md:z-10 md:h-full md:[clip-path:polygon(55.4%_0,56.8%_0,44.8%_100%,43.4%_100%)]"
        />

        <div
          aria-hidden="true"
          className="pointer-events-none relative z-20 -my-10 flex justify-center md:absolute md:top-1/2 md:left-1/2 md:my-0 md:-translate-x-1/2 md:-translate-y-1/2"
        >
          <div className="crimson-offset">
            <div className="clip-corners border-2 border-ash/40 bg-ink p-2.5 sm:p-3 lg:p-4">
              <img
                src="/brand/arata-mask-512.png"
                alt=""
                width={152}
                height={152}
                className="h-20 w-20 object-contain md:h-24 md:w-24 lg:h-36 lg:w-36"
              />
            </div>
          </div>
        </div>

        <section
          aria-labelledby="gate-admin-heading"
          className="relative flex flex-1 flex-col justify-between overflow-hidden bg-charcoal px-5 pt-12 pb-14 md:absolute md:inset-0 md:items-end md:justify-center md:px-6 md:py-12 md:pl-[59%] md:[clip-path:polygon(56%_0,100%_0,100%_100%,44%_100%)] lg:px-14 lg:pl-[52%]"
        >
          <KanjiWatermark className="absolute -right-6 -bottom-6 w-60 sm:w-80 lg:w-96" />

          <div className="relative z-10 flex w-full max-w-md flex-col items-start space-y-4 sm:space-y-5 md:items-end md:text-right">
            <div className="inline-flex items-center gap-2 border-2 border-crimson bg-ink px-3 py-1 text-xs font-semibold tracking-[0.18em] text-crimson-text uppercase">
              <Shield className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Command Access</span>
            </div>

            <h2
              id="gate-admin-heading"
              className="text-4xl leading-[0.9] text-bone sm:text-5xl lg:text-7xl"
            >
              OWNER / ADMIN
            </h2>

            <div className="clip-corners clip-corners-sm border-2 border-ash/30 bg-slate p-3.5 sm:p-4">
              <p className="m-0 text-xs leading-relaxed text-ash sm:text-sm">
                Sign in with your display name and clan password or master key to manage members,
                stats, roles, wars, and visibility settings.
              </p>
            </div>

            <Link
              to="/login"
              className="clip-corners clip-corners-sm speed-lines inline-flex min-h-[44px] items-center gap-3 border-2 border-ink bg-crimson-deep px-5 py-2.5 text-xs font-bold tracking-[0.16em] text-bone uppercase shadow-[4px_4px_0_#E3151A] transition-colors hover:bg-crimson sm:min-h-[48px] sm:px-6 sm:py-3 sm:text-sm"
            >
              <span>Admin Sign In</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
