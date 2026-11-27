import { isRouteErrorResponse, Link, useRouteError } from 'react-router';
import { Badge } from '@/components/ui/Badge.tsx';

export function RouteErrorPage() {
  const error = useRouteError();
  const detail = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : 'Unexpected application error';

  return (
    <main
      id="main-content"
      className="flex min-h-dvh flex-col items-center justify-center bg-ink px-4 py-12 text-bone"
    >
      <div className="crimson-offset w-full max-w-lg">
        <div className="clip-corners border-2 border-ink bg-charcoal p-8">
          <Badge variant="crimson">Panel Error</Badge>
          <h1 className="mt-4 text-4xl text-bone">SOMETHING BROKE</h1>
          <p className="mt-2 text-sm text-ash">{detail}</p>
          <Link
            to="/"
            className="clip-corners clip-corners-sm mt-6 inline-flex min-h-[44px] items-center border-2 border-ink bg-crimson-deep px-5 py-2.5 text-xs font-bold tracking-[0.14em] text-bone uppercase hover:bg-crimson"
          >
            Back to Gate
          </Link>
        </div>
      </div>
    </main>
  );
}
