import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { Link, useRouter } from '../lib/router.tsx';
import { useAuth } from '../lib/auth-context.tsx';

export function AppShell({
  children,
  fullWidth = false,
  hideFooter = false,
}: {
  children: React.ReactNode;
  fullWidth?: boolean;
  hideFooter?: boolean;
}) {
  const { isAuthenticated, user, signOutUser } = useAuth();
  const { navigate, route } = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSignOut = async () => {
    await signOutUser();
    setMobileOpen(false);
    navigate('/');
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="no-print sticky top-0 z-40 border-b border-border-hairline bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single-line brand wordmark */}
          <Link
            to={isAuthenticated ? '/dashboard' : '/'}
            className="font-display text-lg font-bold tracking-tight text-ink whitespace-nowrap shrink-0"
          >
            CorridorAI
          </Link>

          {/* Zone 2: 4 concise single-line nav links */}
          <nav className="hidden items-center gap-7 text-sm font-medium text-ink-secondary md:flex">
            {isAuthenticated ? (
              <>
                <Link
                  to="/dashboard"
                  className={`whitespace-nowrap shrink-0 transition-colors hover:text-ink ${route.page === 'dashboard' ? 'text-ink underline underline-offset-4' : ''}`}
                >
                  Trips
                </Link>
                <Link
                  to="/"
                  className={`whitespace-nowrap shrink-0 transition-colors hover:text-ink ${route.page === 'landing' ? 'text-ink underline underline-offset-4' : ''}`}
                >
                  Overview
                </Link>
                <Link
                  to="/settings"
                  className={`whitespace-nowrap shrink-0 transition-colors hover:text-ink ${route.page === 'settings' ? 'text-ink underline underline-offset-4' : ''}`}
                >
                  Preferences
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="whitespace-nowrap shrink-0 cursor-pointer text-ink-secondary transition-colors hover:text-ink"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <>
                <a href="/#capabilities" className="whitespace-nowrap shrink-0 transition-colors hover:text-ink">
                  Guardrails
                </a>
                <a href="/#sample-corridor" className="whitespace-nowrap shrink-0 transition-colors hover:text-ink">
                  Sample Route
                </a>
                <a href="/#comparison" className="whitespace-nowrap shrink-0 transition-colors hover:text-ink">
                  Benchmark
                </a>
                <Link to="/login" className="whitespace-nowrap shrink-0 transition-colors hover:text-ink">
                  Sign In
                </Link>
              </>
            )}
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="flex items-center gap-3 shrink-0">
            {isAuthenticated ? (
              <Link
                to="/dashboard"
                className="hidden rounded-lg bg-spruce px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-spruce-hover whitespace-nowrap shrink-0 sm:inline-flex"
              >
                {user?.name ? `${user.name.split(' ')[0]}'s Workspace` : 'Open Workspace'}
              </Link>
            ) : (
              <Link
                to="/signup"
                className="hidden rounded-lg bg-spruce px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-spruce-hover whitespace-nowrap shrink-0 sm:inline-flex"
              >
                Start Planning
              </Link>
            )}
            <button
              type="button"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border-hairline text-ink md:hidden"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle menu"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="border-t border-border-hairline bg-white px-4 py-4 md:hidden">
            <div className="flex flex-col gap-3 text-sm font-medium">
              {isAuthenticated ? (
                <>
                  <Link to="/dashboard" onClick={() => setMobileOpen(false)} className="py-1.5 text-ink">
                    Trips Dashboard
                  </Link>
                  <Link to="/settings" onClick={() => setMobileOpen(false)} className="py-1.5 text-ink">
                    Vehicle & Preferences
                  </Link>
                  <button type="button" onClick={handleSignOut} className="py-1.5 text-left text-ink-secondary">
                    Sign Out
                  </button>
                </>
              ) : (
                <>
                  <a href="/#capabilities" onClick={() => setMobileOpen(false)} className="py-1.5 text-ink">
                    Guardrails
                  </a>
                  <a href="/#sample-corridor" onClick={() => setMobileOpen(false)} className="py-1.5 text-ink">
                    Sample Route
                  </a>
                  <Link to="/login" onClick={() => setMobileOpen(false)} className="py-1.5 text-ink">
                    Sign In
                  </Link>
                  <Link
                    to="/signup"
                    onClick={() => setMobileOpen(false)}
                    className="mt-1 inline-flex justify-center rounded-lg bg-spruce px-4 py-2.5 text-sm font-semibold text-white"
                  >
                    Start Planning
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main className={`flex-1 ${fullWidth ? 'w-full' : 'mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-8'}`}>
        {children}
      </main>

      {!hideFooter && (
        <footer className="no-print mt-16 border-t border-border-hairline bg-white">
          <div className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-4 px-4 py-8 text-xs text-ink-muted sm:flex-row sm:items-center sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-display font-semibold text-ink">CorridorAI</span>
              <span aria-hidden="true">·</span>
              <span>Grounded route planning with Google Maps Platform</span>
            </div>
            <div className="flex flex-wrap items-center gap-5">
              <Link to="/dashboard" className="hover:text-ink">
                Workspace
              </Link>
              <Link to="/settings" className="hover:text-ink">
                Preferences
              </Link>
              <Link to="/login" className="hover:text-ink">
                Sign In
              </Link>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
