import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { Link, useRouter } from '../lib/router.tsx';
import { useAuth } from '../lib/auth-context.tsx';

function formatAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('popup-closed-by-user')) {
    return 'Google sign-in window closed before completing.';
  }
  if (msg.includes('popup-blocked')) {
    return 'Browser blocked the Google sign-in popup. Use email sign-in or One-click Demo Traveler below.';
  }
  if (msg.includes('operation-not-allowed')) {
    return 'This provider is unavailable right now. Use email sign-in or One-click Demo Traveler.';
  }
  return msg || 'Authentication failed. Please try again.';
}

export function AuthPage({ mode }: { mode: 'login' | 'signup' | 'forgot-password' }) {
  const { signInDemo, signInGoogle, signInEmail, signUpEmail, resetPassword } = useAuth();
  const { navigate } = useRouter();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
      setError('Enter your name.');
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
        setSuccess('If your email is registered via Google, check your inbox for a recovery link. For new email workspaces, you can also sign in with a fresh account anytime.');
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
      ? 'Sign in with email'
      : mode === 'signup'
      ? 'Create your account'
      : 'Reset your password';

  return (
    <AppShell>
      <div className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-md flex-col justify-center py-12">
        <div className="rounded-xl border border-border-hairline bg-white p-7 sm:p-8">
          {mode !== 'forgot-password' && (
            <div className="mb-6 flex items-center gap-1 rounded-lg bg-surface-subtle p-1">
              <Link
                to="/login"
                className={`flex-1 rounded-md py-2 text-center text-xs font-semibold transition-colors ${
                  mode === 'login' ? 'bg-white text-ink shadow-sm' : 'text-ink-secondary hover:text-ink'
                }`}
              >
                Sign In
              </Link>
              <Link
                to="/signup"
                className={`flex-1 rounded-md py-2 text-center text-xs font-semibold transition-colors ${
                  mode === 'signup' ? 'bg-white text-ink shadow-sm' : 'text-ink-secondary hover:text-ink'
                }`}
              >
                Create Account
              </Link>
            </div>
          )}

          <h1 className="font-display text-2xl font-bold tracking-tight text-ink">{title}</h1>
          <p className="mt-1.5 text-sm text-ink-secondary">
            {mode === 'forgot-password'
              ? 'We will send recovery instructions if a Google-linked account matches.'
              : mode === 'signup'
              ? 'Instant access—no email confirmation step required.'
              : 'Use your CorridorAI email and password to open your saved road trips.'}
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-medium text-ink-secondary">Full Name</label>
                <input
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="mt-1 w-full rounded-lg border border-border-strong bg-white px-3 py-2.5 text-sm text-ink outline-none focus:border-spruce"
                  required
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-ink-secondary">Email Address</label>
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@email.com"
                className="mt-1 w-full rounded-lg border border-border-strong bg-white px-3 py-2.5 text-sm text-ink outline-none focus:border-spruce"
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
                <div className="relative mt-1">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'signup' ? 'Create a password (6+ chars)' : 'Enter your password'}
                    className="w-full rounded-lg border border-border-strong bg-white py-2.5 pl-3 pr-10 text-sm text-ink outline-none focus:border-spruce"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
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
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-spruce px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-spruce-hover cursor-pointer disabled:opacity-60"
            >
              <span>
                {busy === 'form'
                  ? mode === 'signup'
                    ? 'Creating account…'
                    : 'Signing in…'
                  : mode === 'login'
                  ? 'Sign In'
                  : mode === 'signup'
                  ? 'Create Account & Start'
                  : 'Send Reset Link'}
              </span>
              {mode !== 'forgot-password' && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          {mode !== 'forgot-password' && (
            <>
              <div className="my-5 flex items-center gap-3 text-xs text-ink-muted">
                <span className="h-px flex-1 bg-border-hairline" />
                <span>or</span>
                <span className="h-px flex-1 bg-border-hairline" />
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleDemo}
                  disabled={busy !== null}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-spruce-border bg-spruce-soft px-4 py-2.5 text-sm font-semibold text-spruce transition-colors hover:bg-[#dcece9] cursor-pointer disabled:opacity-60"
                >
                  <span>{busy === 'demo' ? 'Opening demo…' : 'One-click Demo Traveler'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleGoogle}
                  disabled={busy !== null}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-border-strong bg-white px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-surface-subtle cursor-pointer disabled:opacity-60"
                >
                  <span>{busy === 'google' ? 'Connecting Google…' : 'Continue with Google'}</span>
                </button>
              </div>
            </>
          )}

          {mode === 'forgot-password' && (
            <div className="mt-6 text-center text-xs text-ink-secondary">
              <Link to="/login" className="font-semibold text-spruce hover:underline">
                Back to sign in
              </Link>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
