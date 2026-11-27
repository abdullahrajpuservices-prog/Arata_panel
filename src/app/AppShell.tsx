import { useState } from 'react';
import {
  Award,
  ClipboardCheck,
  Compass,
  Home,
  LogIn,
  LogOut,
  Menu,
  Radar,
  Settings,
  Shield,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import { Link, NavLink, Navigate, Outlet, useNavigate } from 'react-router';
import { Drawer } from '@/components/ui/Drawer.tsx';
import { LocalDevBanner } from '@/components/ui/LocalDevBanner.tsx';
import { MasterKeyBanner } from '@/components/ui/MasterKeyBanner.tsx';
import { clearSession, useSession } from '@/features/auth/session-store.ts';
import { cn } from '@/lib/cn.ts';

export function AppShell() {
  const navigate = useNavigate();
  const session = useSession();
  const [moreOpen, setMoreOpen] = useState(false);

  if (session?.claims.mustChangePassword) {
    return <Navigate to="/change-password" replace />;
  }

  const isAdmin = session?.claims.tier === 'admin';

  function handleSignOut() {
    setMoreOpen(false);
    clearSession();
    navigate('/', { replace: true });
  }

  const navItems = [
    { to: '/panel', label: 'Overview', icon: Compass, end: true },
    { to: '/panel/stats', label: 'Stats', icon: Radar, end: false },
    { to: '/panel/members', label: 'Members', icon: Users, end: false },
    { to: '/panel/roles', label: 'Roles', icon: Shield, end: false },
    { to: '/panel/results', label: 'Results', icon: ClipboardCheck, end: false },
    { to: '/panel/wars', label: 'Wars', icon: Swords, end: false },
    { to: '/panel/leaderboard', label: 'Hall', icon: Trophy, end: false },
  ] as const;

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-ink text-bone">
      <a
        href="#main-content"
        className="clip-corners clip-corners-sm fixed top-2 left-2 z-80 -translate-y-24 border-2 border-gold bg-ink px-4 py-2 text-xs font-bold tracking-wider text-gold uppercase transition-transform focus:translate-y-0"
      >
        Skip to main content
      </a>

      <LocalDevBanner />
      <MasterKeyBanner />

      <div className="flex flex-1">
        <aside
          aria-label="Primary rail"
          className="hidden w-20 shrink-0 flex-col items-center justify-between border-r-2 border-ink bg-charcoal py-4 md:flex"
        >
          <div className="flex flex-col items-center gap-4">
            <Link
              to="/"
              aria-label="Return to Arata Gate"
              className="clip-corners clip-corners-sm flex h-12 w-12 items-center justify-center border-2 border-ink bg-ink p-1 hover:border-crimson"
            >
              <img
                src="/brand/arata-mask-128.png"
                alt="Arata crest"
                width={40}
                height={40}
                className="h-9 w-9 object-contain"
              />
            </Link>

            <nav aria-label="Primary navigation" className="flex flex-col items-center gap-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      cn(
                        'clip-corners clip-corners-sm flex min-h-[48px] w-16 flex-col items-center justify-center gap-1 border-2 px-1 py-1.5 text-[10px] font-semibold tracking-[0.12em] uppercase transition-colors',
                        isActive
                          ? 'border-crimson bg-crimson-deep text-bone'
                          : 'border-transparent text-ash hover:border-ash/40 hover:text-bone',
                      )
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}

              {isAdmin ? (
                <NavLink
                  to="/panel/settings"
                  className={({ isActive }) =>
                    cn(
                      'clip-corners clip-corners-sm flex min-h-[48px] w-16 flex-col items-center justify-center gap-1 border-2 px-1 py-1.5 text-[10px] font-semibold tracking-[0.12em] uppercase transition-colors',
                      isActive
                        ? 'border-crimson bg-crimson-deep text-bone'
                        : 'border-transparent text-ash hover:border-ash/40 hover:text-bone',
                    )
                  }
                >
                  <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Settings</span>
                </NavLink>
              ) : (
                <NavLink
                  to="/login"
                  className={({ isActive }) =>
                    cn(
                      'clip-corners clip-corners-sm flex min-h-[48px] w-16 flex-col items-center justify-center gap-1 border-2 px-1 py-1.5 text-[10px] font-semibold tracking-[0.12em] uppercase transition-colors',
                      isActive
                        ? 'border-crimson bg-crimson-deep text-bone'
                        : 'border-transparent text-ash hover:border-ash/40 hover:text-bone',
                    )
                  }
                >
                  <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Admin</span>
                </NavLink>
              )}
            </nav>
          </div>

          <div className="mt-4 flex flex-col items-center gap-2.5">
            <Link
              to="/"
              aria-label="Clan Gate"
              className="clip-corners clip-corners-sm flex min-h-[44px] min-w-[44px] items-center justify-center border-2 border-ash/30 bg-slate text-ash hover:border-gold hover:text-gold"
            >
              <Home className="h-4 w-4" aria-hidden="true" />
            </Link>

            {isAdmin ? (
              <button
                type="button"
                aria-label="Sign out"
                onClick={handleSignOut}
                className="clip-corners clip-corners-sm flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center border-2 border-crimson/60 bg-ink text-crimson-text hover:bg-crimson-deep hover:text-bone"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center justify-between border-b-2 border-ink bg-charcoal px-4 py-3 md:hidden">
            <Link to="/" className="flex items-center gap-2.5">
              <img
                src="/brand/arata-mask-128.png"
                alt="Arata crest"
                width={32}
                height={32}
                className="h-8 w-8 object-contain"
              />
              <span className="font-display text-2xl tracking-wider text-bone uppercase">
                ARATA PANEL
              </span>
            </Link>

            {isAdmin ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="clip-corners clip-corners-sm inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 border-2 border-crimson bg-ink px-3 text-xs font-semibold tracking-wider text-crimson-text uppercase"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            ) : null}
          </header>

          <main
            id="main-content"
            className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-28 sm:px-8 md:pb-12"
          >
            <Outlet />
          </main>
        </div>
      </div>

      <nav
        aria-label="Mobile navigation"
        data-bottom-nav
        className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 border-t-2 border-crimson bg-charcoal pb-[env(safe-area-inset-bottom,0px)] md:hidden"
      >
        <NavLink
          to="/panel"
          end
          className={({ isActive }) =>
            cn(
              'flex min-h-[44px] flex-col items-center justify-center gap-1 text-[10px] font-semibold tracking-wider uppercase',
              isActive ? 'text-gold' : 'text-ash',
            )
          }
        >
          <Compass className="h-4 w-4" aria-hidden="true" />
          <span>Overview</span>
        </NavLink>

        <NavLink
          to="/panel/stats"
          className={({ isActive }) =>
            cn(
              'flex min-h-[44px] flex-col items-center justify-center gap-1 text-[10px] font-semibold tracking-wider uppercase',
              isActive ? 'text-gold' : 'text-ash',
            )
          }
        >
          <Radar className="h-4 w-4" aria-hidden="true" />
          <span>Stats</span>
        </NavLink>

        <NavLink
          to="/panel/members"
          className={({ isActive }) =>
            cn(
              'flex min-h-[44px] flex-col items-center justify-center gap-1 text-[10px] font-semibold tracking-wider uppercase',
              isActive ? 'text-gold' : 'text-ash',
            )
          }
        >
          <Users className="h-4 w-4" aria-hidden="true" />
          <span>Members</span>
        </NavLink>

        <NavLink
          to="/panel/leaderboard"
          className={({ isActive }) =>
            cn(
              'flex min-h-[44px] flex-col items-center justify-center gap-1 text-[10px] font-semibold tracking-wider uppercase',
              isActive ? 'text-gold' : 'text-ash',
            )
          }
        >
          <Trophy className="h-4 w-4" aria-hidden="true" />
          <span>Hall</span>
        </NavLink>

        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-expanded={moreOpen}
          className="flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-1 text-[10px] font-semibold tracking-wider text-ash uppercase hover:text-bone"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
          <span>More</span>
        </button>
      </nav>

      <Drawer open={moreOpen} onClose={() => setMoreOpen(false)} title="Clan Navigation">
        <div className="grid gap-2.5">
          {[
            { to: '/panel/roles', label: 'Roles & Hierarchy', icon: Shield },
            { to: '/panel/results', label: 'Results & Grading', icon: ClipboardCheck },
            { to: '/panel/wars', label: 'Wars & Achievements', icon: Award },
            isAdmin
              ? { to: '/panel/settings', label: 'Admin Settings & Audit', icon: Settings }
              : { to: '/login', label: 'Admin Sign In', icon: LogIn },
            { to: '/', label: 'Clan Gate', icon: Home },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMoreOpen(false)}
                className="clip-corners clip-corners-sm flex min-h-[48px] items-center gap-3 border-2 border-ink bg-slate px-4 py-3 text-sm font-semibold tracking-wider text-bone uppercase hover:border-gold hover:text-gold"
              >
                <Icon className="h-4 w-4 text-crimson-text" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
          {isAdmin ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="clip-corners clip-corners-sm flex min-h-[48px] cursor-pointer items-center gap-3 border-2 border-crimson bg-ink px-4 py-3 text-sm font-semibold tracking-wider text-crimson-text uppercase hover:bg-crimson-deep hover:text-bone"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          ) : null}
        </div>
      </Drawer>
    </div>
  );
}
