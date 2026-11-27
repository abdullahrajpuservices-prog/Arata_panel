import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock } from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router';
import { displayNameSchema } from '@shared/contracts.ts';
import { Badge } from '@/components/ui/Badge.tsx';
import { Button } from '@/components/ui/Button.tsx';
import { Field } from '@/components/ui/Field.tsx';
import { IconButton } from '@/components/ui/IconButton.tsx';
import { KanjiWatermark } from '@/components/ui/KanjiWatermark.tsx';
import { LocalDevBanner } from '@/components/ui/LocalDevBanner.tsx';
import { useToastStore } from '@/components/ui/toast-store.ts';
import { useDataLayer } from '@/data/data-layer-context.ts';
import { setSession, useSession } from './session-store.ts';

function formatCountdown(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function LoginPage() {
  const navigate = useNavigate();
  const dataLayer = useDataLayer();
  const existingSession = useSession();
  const pushToast = useToastStore((state) => state.push);

  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [passwordError, setPasswordError] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState<string | undefined>(undefined);
  const [lockSeconds, setLockSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (lockSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setLockSeconds((current) => (current <= 1 ? 0 : current - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockSeconds]);

  if (existingSession?.claims.tier === 'admin') {
    return (
      <Navigate
        to={existingSession.claims.mustChangePassword ? '/change-password' : '/panel'}
        replace
      />
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(undefined);

    const parsedName = displayNameSchema.safeParse(displayName);
    const trimmedPasswordError = password.length === 0 ? 'Password is required' : undefined;

    setNameError(parsedName.success ? undefined : parsedName.error.issues[0]?.message);
    setPasswordError(trimmedPasswordError);

    if (!parsedName.success || trimmedPasswordError) return;

    setSubmitting(true);
    try {
      const result = await dataLayer.auth.login({
        displayName: parsedName.data,
        password,
      });

      if (!result.ok) {
        setFormError(result.error.message);
        if (result.error.code === 'rate_limited' && result.error.retryAfterSeconds) {
          setLockSeconds(result.error.retryAfterSeconds);
        }
        return;
      }

      setSession(result.value);
      pushToast(`Signed in as ${result.value.claims.sub}`, 'success');
      navigate(result.value.claims.mustChangePassword ? '/change-password' : '/panel', {
        replace: true,
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative flex min-h-dvh flex-col bg-ink text-bone">
      <LocalDevBanner />

      <div className="flex items-center justify-between border-b-2 border-ink bg-charcoal px-4 py-3 sm:px-8">
        <Link
          to="/"
          className="clip-corners clip-corners-sm inline-flex min-h-[44px] items-center gap-2 border-2 border-ash/40 bg-slate px-4 py-2 text-xs font-semibold tracking-[0.14em] text-bone uppercase hover:border-gold hover:text-gold"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Gate</span>
        </Link>
        <Badge variant="crimson">Command Auth</Badge>
      </div>

      <main
        id="main-content"
        className="relative flex flex-1 items-center justify-center overflow-hidden px-4 py-6 pb-16 sm:py-10"
      >
        <KanjiWatermark className="pointer-events-none absolute -right-12 bottom-6 w-80 sm:w-[28rem]" />

        <div className="crimson-offset relative z-10 w-full max-w-4xl">
          <div className="clip-corners grid border-2 border-ink bg-charcoal md:grid-cols-[1fr_1.25fr]">
            <aside className="halftone flex flex-col justify-between border-b-2 border-ink bg-crimson-deep p-6 md:border-r-2 md:border-b-0 md:p-8">
              <div className="space-y-4">
                <img
                  src="/brand/arata-mask-256.png"
                  alt="Arata crest"
                  width={96}
                  height={96}
                  className="h-24 w-24 object-contain"
                />
                <h1 className="text-4xl text-bone sm:text-5xl">OWNER / ADMIN</h1>
                <div className="ink-slash w-32 bg-gold" aria-hidden="true" />
                <p className="m-0 text-sm leading-relaxed text-bone">
                  Every administrative change records your display name in the server audit log.
                </p>
              </div>

              <p className="mt-6 text-xs tracking-[0.14em] text-bone/90 uppercase">
                Need read-only access?{' '}
                <Link to="/panel" className="font-bold text-gold underline underline-offset-4">
                  Open Visitor Panel
                </Link>
              </p>
            </aside>

            <section className="p-6 sm:p-8">
              <div className="mb-6 flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-crimson-text uppercase">
                <Lock className="h-4 w-4" aria-hidden="true" />
                <span>Sign In to Arata Panel</span>
              </div>

              {formError ? (
                <div
                  role="alert"
                  data-testid="login-error"
                  className="clip-corners clip-corners-sm mb-5 border-2 border-crimson bg-ink px-4 py-3 text-sm font-semibold text-crimson-text"
                >
                  <p className="m-0">{formError}</p>
                  {lockSeconds > 0 ? (
                    <p className="tabular mt-1 text-xs text-gold">
                      Retry available in {formatCountdown(lockSeconds)}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
                <Field
                  label="Display Name"
                  name="displayName"
                  type="text"
                  autoComplete="username"
                  placeholder="Enter your clan handle"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  error={nameError}
                  required
                />

                <Field
                  label="Access Password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  error={passwordError}
                  required
                  trailingSlot={
                    <IconButton
                      label={showPassword ? 'Hide password' : 'Show password'}
                      variant="ghost"
                      onClick={() => setShowPassword((value) => !value)}
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </IconButton>
                  }
                />

                <Button type="submit" size="lg" fullWidth disabled={submitting || lockSeconds > 0}>
                  {submitting
                    ? 'Verifying...'
                    : lockSeconds > 0
                      ? `Locked (${formatCountdown(lockSeconds)})`
                      : 'Sign In'}
                </Button>
              </form>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
