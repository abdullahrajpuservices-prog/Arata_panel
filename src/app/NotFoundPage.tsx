import { Link } from 'react-router';
import { Badge } from '@/components/ui/Badge.tsx';

export function NotFoundPage() {
  return (
    <main
      id="main-content"
      className="flex min-h-dvh flex-col items-center justify-center bg-ink px-4 py-12 text-bone"
    >
      <div className="crimson-offset w-full max-w-lg">
        <div className="clip-corners border-2 border-ink bg-charcoal p-8 text-left">
          <div className="mb-4 flex items-center gap-3">
            <img
              src="/brand/arata-mask-128.png"
              alt="Arata crest"
              width={48}
              height={48}
              className="h-12 w-12 object-contain"
            />
            <Badge variant="crimson">404 // Unknown Route</Badge>
          </div>

          <h1 className="text-5xl text-bone">SECTOR NOT FOUND</h1>
          <div className="ink-slash my-4 w-32" aria-hidden="true" />
          <p className="m-0 text-sm text-ash">
            This panel route does not exist yet. Return to the Clan Gate or open the Overview.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              to="/"
              className="clip-corners clip-corners-sm inline-flex min-h-[44px] items-center border-2 border-ink bg-crimson-deep px-5 py-2.5 text-xs font-bold tracking-[0.14em] text-bone uppercase hover:bg-crimson"
            >
              Return to Gate
            </Link>
            <Link
              to="/panel"
              className="clip-corners clip-corners-sm inline-flex min-h-[44px] items-center border-2 border-ash/50 bg-slate px-5 py-2.5 text-xs font-bold tracking-[0.14em] text-bone uppercase hover:border-gold hover:text-gold"
            >
              Open Overview
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
