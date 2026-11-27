import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound, LogOut } from 'lucide-react';
import { Navigate, useNavigate } from 'react-router';
import { newPasswordSchema, PASSWORD_MIN_LENGTH } from '@shared/contracts.ts';
import { Badge } from '@/components/ui/Badge.tsx';
import { Button } from '@/components/ui/Button.tsx';
import { Field } from '@/components/ui/Field.tsx';
import { IconButton } from '@/components/ui/IconButton.tsx';
import { LocalDevBanner } from '@/components/ui/LocalDevBanner.tsx';
import { useToastStore } from '@/components/ui/toast-store.ts';
import { useDataLayer } from '@/data/data-layer-context.ts';
import { clearSession, setSession, useSession } from './session-store.ts';

function formatCooldown(seconds: number): string {
  const days = Math.floor(seconds / 86_400);
  const hours = Math.ceil((seconds % 86_400) / 3600);
  if (days > 0) return `${days}d ${hours}h`;
  return `${Math.max(1, hours)}h`;
}

export function ChangePasswordPage() {
  const navigate = useNavigate();
  const dataLayer = useDataLayer();
  const session = useSession();
  const pushToast = useToastStore((state) => state.push);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);

  const [currentError, setCurrentError] = useState<string | undefined>(undefined);
  const [newError, setNewError] = useState<string | undefined>(undefined);
  const [confirmError, setConfirmError] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  if (!session || session.claims.tier !== 'admin') {
    return <Navigate to="/login" replace />;
  }

  const activeSession = session;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(undefined);

    const nextCurrentError =
      currentPassword.length === 0 ? 'Current password or master key is required' : undefined;
    const parsedNew = newPasswordSchema.safeParse(newPassword);
    const nextNewError = parsedNew.success ? undefined : parsedNew.error.issues[0]?.message;
    const nextConfirmError =
      confirmPassword !== newPassword ? 'New passwords do not match' : undefined;

    setCurrentError(nextCurrentError);
    setNewError(nextNewError);
    setConfirmError(nextConfirmError);

    if (nextCurrentError || !parsedNew.success || nextConfirmError) return;

    setSubmitting(true);
    try {
      const result = await dataLayer.auth.changePassword(activeSession.token, {
        currentPassword,
        newPassword: parsedNew.data,
      });

      if (!result.ok) {
        if (result.error.code === 'password_change_cooldown' && result.error.retryAfterSeconds) {
          setFormError(
            `${result.error.message}. Try again in ${formatCooldown(result.error.retryAfterSeconds)} or sign in with the master key.`,
          );
        } else {
          setFormError(result.error.message);
        }
        return;
      }

      setSession(result.value);
      pushToast('Admin password updated', 'success');
      navigate('/panel', { replace: true });
    } finally {
      setSubmitting(false);
    }
  }

  function handleSignOut() {
    clearSession();
    navigate('/', { replace: true });
  }

  return (
    <div className="relative flex min-h-dvh flex-col bg-ink text-bone">
      <LocalDevBanner />

      <div className="flex items-center justify-between border-b-2 border-ink bg-charcoal px-4 py-3 sm:px-8">
        <div className="flex items-center gap-3">
          <img
            src="/brand/arata-mask-128.png"
            alt="Arata crest"
            width={36}
            height={36}
            className="h-9 w-9 object-contain"
          />
          <span className="font-display text-2xl tracking-wider text-bone uppercase">
            ARATA PANEL
          </span>
        </div>

        <Button
          variant="ghost"
          size="sm"
          leadingIcon={<LogOut className="h-4 w-4" />}
          onClick={handleSignOut}
        >
          Sign Out
        </Button>
      </div>

      <main id="main-content" className="flex flex-1 items-center justify-center px-4 py-10 pb-14">
        <div className="crimson-offset w-full max-w-lg">
          <div className="clip-corners border-2 border-ink bg-charcoal p-6 sm:p-8">
            <div className="mb-6 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge variant={activeSession.claims.mustChangePassword ? 'gold' : 'crimson'}>
                  {activeSession.claims.mustChangePassword
                    ? 'Password Update Required'
                    : 'Security Update'}
                </Badge>
                <span className="text-xs tracking-wider text-ash uppercase">
                  Operator: {activeSession.claims.sub}
                </span>
              </div>

              <h1 className="text-4xl text-bone">SET ADMIN PASSWORD</h1>

              <p className="m-0 text-sm text-ash">
                {activeSession.claims.mustChangePassword
                  ? 'You signed in with the initial seed password. Every other admin action is locked until you set a custom password.'
                  : 'Verify with your current password or master key to rotate the custom admin password.'}
              </p>
            </div>

            {formError ? (
              <div
                role="alert"
                data-testid="change-password-error"
                className="clip-corners clip-corners-sm mb-5 border-2 border-crimson bg-ink px-4 py-3 text-sm font-semibold text-crimson-text"
              >
                {formError}
              </div>
            ) : null}

            <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
              <Field
                label="Current Password or Master Key"
                name="currentPassword"
                type={showCurrent ? 'text' : 'password'}
                autoComplete="current-password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                error={currentError}
                required
                trailingSlot={
                  <IconButton
                    label={showCurrent ? 'Hide current password' : 'Show current password'}
                    variant="ghost"
                    onClick={() => setShowCurrent((value) => !value)}
                  >
                    {showCurrent ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </IconButton>
                }
              />

              <Field
                label="New Password"
                name="newPassword"
                type={showNew ? 'text' : 'password'}
                autoComplete="new-password"
                hint={`Minimum ${PASSWORD_MIN_LENGTH} characters. Cannot match the initial seed password or master key.`}
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                error={newError}
                required
                trailingSlot={
                  <IconButton
                    label={showNew ? 'Hide new password' : 'Show new password'}
                    variant="ghost"
                    onClick={() => setShowNew((value) => !value)}
                  >
                    {showNew ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </IconButton>
                }
              />

              <Field
                label="Confirm New Password"
                name="confirmPassword"
                type={showNew ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                error={confirmError}
                required
              />

              <div className="mt-2 flex flex-wrap gap-3">
                <Button
                  type="submit"
                  size="lg"
                  fullWidth={activeSession.claims.mustChangePassword}
                  leadingIcon={<KeyRound className="h-4 w-4" />}
                  disabled={submitting}
                >
                  {submitting ? 'Updating...' : 'Save Custom Password'}
                </Button>

                {!activeSession.claims.mustChangePassword ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    onClick={() => navigate('/panel')}
                  >
                    Cancel
                  </Button>
                ) : null}
              </div>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
