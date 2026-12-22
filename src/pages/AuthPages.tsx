import React, { useState } from 'react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { Link, useRouter } from '../lib/router.tsx';
import { useAuth } from '../lib/auth-context.tsx';

function formatAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('operation-not-allowed')) {
    return 'Email/password sign-in is disabled for this project. Use Google Sign-In or Explore as Demo Traveler.';
  }
  if (msg.includes('invalid-credential') || msg.includes('wrong-password') || msg.includes('user-not-found')) {
    return 'Invalid email or password. Please check your credentials and try again.';
  }
  if (msg.includes('email-already-in-use')) {
    return 'An account already exists with this email address.';
  }
  if (msg.includes('popup-closed-by-user')) {
    return 'Sign-in window closed before completing authentication.';
  }
  return msg || 'Authentication failed. Please try again.';
}

export function AuthPage({ mode }: { mode: 'login' | 'signup' | 'forgot-password' }) {
  const { signInDemo, signInGoogle, signInEmail, signUpEmail, resetPassword } = useAuth();
  const { navigate } = useRouter();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState<'form' | 'google' | 'demo' | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!email.trim() || !email.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (mode !== 'forgot-password' && password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (mode === 'signup' && name.trim().length < 2) {
      setError('Enter your full name.');
      return;
    }

    setBusy('form');
    try {
      if (mode === 'login') {
        await signInEmail(email.trim(), password);
        navigate('/dashboard');
      } else if (mode === 'signup') {
        await signUpEmail(name.trim(), email.trim(), password);
        navigate('/dashboard');
      } else {
        await resetPassword(email.trim());
        setSuccess('Password reset instructions sent if an account matches that email.');
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(null);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setBusy('google');
    try {
      await signInGoogle();
      navigate('/dashboard');
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(null);
    }
  };

  const handleDemo = async () => {
    setError(null);
    setBusy('demo');
    try {
      await signInDemo();
      navigate('/dashboard');
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(null);
    }
  };

  const title =
    mode === 'login'
      ? 'Sign in to CorridorAI'
      : mode === 'signup'
      ? 'Create your CorridorAI workspace'
      : 'Reset your password';

  return (
    <AppShell>
      <div className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-md flex-col justify-center py-12">
        <div className="rounded-xl border border-border-hairline bg-white p-7 sm:p-8">
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink">{title}</h1>
          <p className="mt-1.5 text-sm text-ink-secondary">
            {mode === 'forgot-password'
              ? 'We will send a password recovery link to your inbox.'
              : 'Save trips, track receipts, share live briefs, and roll back versions.'}
          </p>

          {/* Instant portfolio test action */}
          {mode !== 'forgot-password' && (
            <div className="mt-6">
              <button
                type="button"
                onClick={handleDemo}
                disabled={busy !== null}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-spruce px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-spruce-hover cursor-pointer disabled:opacity-60"
              >
                <span>{busy === 'demo' ? 'Launching demo workspace…' : 'One-click Demo Traveler'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <p className="mt-2 text-center text-xs text-ink-muted">
                Instant access to 4 seeded road trips backed by PostgreSQL
              </p>

              <button
                type="button"
                onClick={handleGoogle}
                disabled={busy !== null}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-border-strong bg-white px-4 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-surface-subtle cursor-pointer disabled:opacity-60"
              >
                <span>{busy === 'google' ? 'Connecting Google…' : 'Continue with Google'}</span>
              </button>

              <div className="my-5 flex items-center gap-3 text-xs text-ink-muted">
                <span className="h-px flex-1 bg-border-hairline" />
                <span>or use email</span>
                <span className="h-px flex-1 bg-border-hairline" />
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-medium text-ink-secondary">Full Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Maya Lin"
                  className="mt-1 w-full rounded-lg border border-border-strong bg-white px-3 py-2 text-sm text-ink outline-none focus:border-spruce"
                  required
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-ink-secondary">Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.com"
                className="mt-1 w-full rounded-lg border border-border-strong bg-white px-3 py-2 text-sm text-ink outline-none focus:border-spruce"
                required
              />
            </div>

            {mode !== 'forgot-password' && (
              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-ink-secondary">Password</label>
                  {mode === 'login' && (
                    <Link to="/forgot-password" className="text-xs font-medium text-spruce hover:underline">
                      Forgot password?
                    </Link>
                  )}
                </div>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="mt-1 w-full rounded-lg border border-border-strong bg-white px-3 py-2 text-sm text-ink outline-none focus:border-spruce"
                  required
                />
              </div>
            )}

            {error && (
              <p className="rounded-lg border border-red-200 bg-flagged-soft px-3 py-2 text-xs text-flagged">
                {error}
              </p>
            )}

            {success && (
              <p className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-verified-soft px-3 py-2 text-xs text-verified">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{success}</span>
              </p>
            )}

            <button
              type="submit"
              disabled={busy !== null}
              className="w-full rounded-lg bg-ink px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 cursor-pointer disabled:opacity-60"
            >
              {busy === 'form'
                ? 'Submitting…'
                : mode === 'login'
                ? 'Sign In'
                : mode === 'signup'
                ? 'Create Account'
                : 'Send Reset Link'}
            </button>
          </form>

          <div className="mt-6 text-center text-xs text-ink-secondary">
            {mode === 'login' ? (
              <>
                New to CorridorAI?{' '}
                <Link to="/signup" className="font-semibold text-spruce hover:underline">
                  Create an account
                </Link>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <Link to="/login" className="font-semibold text-spruce hover:underline">
                  Sign in
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
