import { KeyRound } from 'lucide-react';
import { Link } from 'react-router';
import { useSession } from '@/features/auth/session-store.ts';

export function MasterKeyBanner() {
  const session = useSession();
  if (!session?.claims.viaMasterKey) return null;

  return (
    <div
      role="status"
      data-testid="master-key-banner"
      className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-crimson bg-crimson-deep px-4 py-2.5 text-sm text-bone"
    >
      <div className="flex items-center gap-2.5">
        <KeyRound className="h-4 w-4 shrink-0 text-gold" aria-hidden="true" />
        <span>
          Signed in with the master key. Set a new custom admin password to secure this panel.
        </span>
      </div>
      <Link
        to="/change-password"
        className="clip-corners clip-corners-sm inline-flex min-h-[44px] items-center border-2 border-ink bg-gold px-4 py-1.5 text-xs font-bold tracking-[0.14em] text-ink uppercase hover:bg-bone"
      >
        Set new password
      </Link>
    </div>
  );
}
