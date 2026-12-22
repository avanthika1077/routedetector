import React, { useEffect, useState } from 'react';
import { AuthProvider } from './lib/auth-context.tsx';
import { RouterProvider, useRouter } from './lib/router.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { AuthPage } from './pages/AuthPages.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { PlannerPage } from './pages/PlannerPage.tsx';
import { ManagePage } from './pages/ManagePage.tsx';
import { SummaryPage } from './pages/SummaryPage.tsx';
import { LiveBriefPage } from './pages/LiveBriefPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';

function RouteSwitch() {
  const { route } = useRouter();

  switch (route.page) {
    case 'landing':
      return <LandingPage />;
    case 'login':
      return <AuthPage mode="login" />;
    case 'signup':
      return <AuthPage mode="signup" />;
    case 'forgot-password':
      return <AuthPage mode="forgot-password" />;
    case 'dashboard':
      return <DashboardPage />;
    case 'planner':
      return <PlannerPage tripId={route.tripId} />;
    case 'manage':
      return <ManagePage tripId={route.tripId} />;
    case 'summary':
      return <SummaryPage tripId={route.tripId} />;
    case 'live':
      return <LiveBriefPage token={route.token} />;
    case 'settings':
      return <SettingsPage />;
    default:
      return <LandingPage />;
  }
}

export default function App() {
  const [mapsQuotaHit, setMapsQuotaHit] = useState(false);

  useEffect(() => {
    const onQuota = () => setMapsQuotaHit(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  return (
    <AuthProvider>
      <RouterProvider>
        {mapsQuotaHit && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}
        <RouteSwitch />
      </RouterProvider>
    </AuthProvider>
  );
}
