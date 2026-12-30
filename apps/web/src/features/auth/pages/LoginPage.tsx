import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocation, useNavigate } from 'react-router';
import { devLoginBodySchema, type DevLoginBody } from '@ims/shared';
import { Button } from '../../../components/ui/Button';
import { FormField } from '../../../components/ui/FormField';
import { ApiClientError, buildApiUrl } from '../../../lib/apiClient';
import { useDevLogin } from '../hooks';

const DEMO_ACCOUNTS = [
  { email: 'user@example.com', label: 'User (Mines)' },
  { email: 'hod@example.com', label: 'HOD (Mines)' },
  { email: 'mr@example.com', label: 'MR (Unit-I/II)' },
  { email: 'admin@example.com', label: 'IMS Admin' },
] as const;

const DEV_LOGIN_ENABLED =
  (import.meta.env.VITE_AUTH_DEV_LOGIN as string | undefined) === 'true';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const devLoginMutation = useDevLogin();

  const fromState = (location.state as { from?: string } | null)?.from;
  const target =
    fromState && fromState.startsWith('/') && !fromState.startsWith('//') ? fromState : '/';

  const form = useForm<DevLoginBody>({
    resolver: zodResolver(devLoginBodySchema),
    defaultValues: { email: '' },
  });

  const handleDevSubmit = form.handleSubmit(async (values) => {
    await devLoginMutation.mutateAsync(values);
    navigate(target, { replace: true });
  });

  const handleQuickLogin = async (email: string) => {
    form.setValue('email', email, { shouldValidate: true });
    await devLoginMutation.mutateAsync({ email });
    navigate(target, { replace: true });
  };

  const errorMessage =
    devLoginMutation.error instanceof ApiClientError
      ? devLoginMutation.error.message
      : devLoginMutation.error
        ? 'Sign-in failed. Please try again.'
        : null;

  return (
    <main className="login-page">
      <section className="login-card" aria-labelledby="login-heading">
        <div>
          <p className="meta-label">Shree Cement Limited</p>
          <h1 id="login-heading">IMS Core</h1>
          <p className="page-subtitle">Controlled ISO Document Library</p>
        </div>

        {errorMessage ? (
          <div className="alert alert-error" role="alert">
            {errorMessage}
          </div>
        ) : null}

        {DEV_LOGIN_ENABLED ? (
          <div className="stack">
            <form onSubmit={handleDevSubmit} className="form-stack" noValidate>
              <FormField
                label="Work Email (Local Demo Sign-In)"
                htmlFor="login-email"
                error={form.formState.errors.email?.message}
              >
                <input
                  id="login-email"
                  type="email"
                  className="form-input"
                  autoComplete="email"
                  placeholder="user@example.com"
                  {...form.register('email')}
                />
              </FormField>
              <Button type="submit" variant="primary" disabled={devLoginMutation.isPending}>
                {devLoginMutation.isPending ? 'Signing in...' : 'Sign In'}
              </Button>
            </form>

            <div className="stack" style={{ gap: 'var(--space-2)' }}>
              <span className="meta-label">Quick Demo Accounts</span>
              <div className="demo-users-grid">
                {DEMO_ACCOUNTS.map((account) => (
                  <Button
                    key={account.email}
                    variant="secondary"
                    size="sm"
                    disabled={devLoginMutation.isPending}
                    onClick={() => void handleQuickLogin(account.email)}
                  >
                    {account.label}
                  </Button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <a
            className="btn btn-primary"
            href={buildApiUrl(`/auth/login?returnTo=${encodeURIComponent(target)}`)}
          >
            Sign In with Company SSO
          </a>
        )}
      </section>
    </main>
  );
}
