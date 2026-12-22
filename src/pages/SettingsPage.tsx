import React, { useEffect, useState } from 'react';
import { CheckCircle2, Save } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { useAuth } from '../lib/auth-context.tsx';
import { useRouter } from '../lib/router.tsx';
import type { UserProfileDTO } from '../lib/types.ts';

export function SettingsPage() {
  const { authFetch, user, providers, isAuthenticated, loading: authLoading, setUser } = useAuth();
  const { navigate } = useRouter();

  const [name, setName] = useState(user?.name ?? '');
  const [vehicleName, setVehicleName] = useState(user?.vehicleName ?? '');
  const [vehicleType, setVehicleType] = useState<'gas' | 'ev' | 'hybrid'>(user?.vehicleType ?? 'gas');
  const [mpgOrKwh, setMpgOrKwh] = useState(String(user?.mpgOrKwhPer100 ?? 28));
  const [capacity, setCapacity] = useState(String(user?.tankOrBatteryCapacity ?? 18.5));
  const [rangeBuffer, setRangeBuffer] = useState(String(user?.rangeBufferPct ?? 18));
  const [maxBlock, setMaxBlock] = useState(String(user?.maxDriveBlockMin ?? 150));
  const [restCadence, setRestCadence] = useState(String(user?.restCadenceMin ?? 20));
  const [units, setUnits] = useState<'mi' | 'km'>(user?.preferredUnits ?? 'mi');
  const [currency, setCurrency] = useState<'USD' | 'EUR' | 'GBP' | 'CAD'>(user?.currency ?? 'USD');
  const [dietaryText, setDietaryText] = useState((user?.defaultDietary ?? []).join(', '));
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      navigate('/login', { replace: true });
    }
  }, [authLoading, isAuthenticated, navigate]);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setVehicleName(user.vehicleName);
      setVehicleType(user.vehicleType);
      setMpgOrKwh(String(user.mpgOrKwhPer100));
      setCapacity(String(user.tankOrBatteryCapacity));
      setRangeBuffer(String(user.rangeBufferPct));
      setMaxBlock(String(user.maxDriveBlockMin));
      setRestCadence(String(user.restCadenceMin));
      setUnits(user.preferredUnits);
      setCurrency(user.currency);
      setDietaryText(user.defaultDietary.join(', '));
    }
  }, [user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      const res = await authFetch('/api/me', {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          vehicleName: vehicleName.trim(),
          vehicleType,
          mpgOrKwhPer100: Number(mpgOrKwh),
          tankOrBatteryCapacity: Number(capacity),
          rangeBufferPct: Number(rangeBuffer),
          maxDriveBlockMin: Number(maxBlock),
          restCadenceMin: Number(restCadence),
          preferredUnits: units,
          currency,
          defaultDietary: dietaryText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });
      if (!res.ok) throw new Error('Could not save preferences.');
      const data = (await res.json()) as { user: UserProfileDTO };
      setUser(data.user);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl py-8">
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink">
          Account & Vehicle Preferences
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Configure defaults used across new corridors, range buffers, and cost calculations.
        </p>

        <form onSubmit={handleSave} className="mt-8 space-y-6">
          <section className="rounded-xl border border-border-hairline bg-white p-6">
            <h2 className="font-display text-lg font-semibold text-ink">Traveler Profile</h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-ink-secondary">Display Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-border-strong px-3 py-2 text-sm outline-none focus:border-spruce"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-secondary">Account Email</label>
                <input
                  type="email"
                  value={user?.email ?? ''}
                  disabled
                  className="mt-1 w-full rounded-lg border border-border-hairline bg-surface-subtle px-3 py-2 text-sm text-ink-muted"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-secondary">Distance Units</label>
                <select
                  value={units}
                  onChange={(e) => setUnits(e.target.value as 'mi' | 'km')}
                  className="mt-1 w-full rounded-lg border border-border-strong bg-white px-3 py-2 text-sm outline-none"
                >
                  <option value="mi">Miles & Feet (mi / ft)</option>
                  <option value="km">Kilometers & Meters (km / m)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-secondary">Currency</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as 'USD' | 'EUR' | 'GBP' | 'CAD')}
                  className="mt-1 w-full rounded-lg border border-border-strong bg-white px-3 py-2 text-sm outline-none"
                >
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                  <option value="CAD">CAD (CA$)</option>
                </select>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-border-hairline bg-white p-6">
            <h2 className="font-display text-lg font-semibold text-ink">Default Vehicle & Range Buffers</h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-ink-secondary">Vehicle Name</label>
                <input
                  type="text"
                  value={vehicleName}
                  onChange={(e) => setVehicleName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-border-strong px-3 py-2 text-sm outline-none focus:border-spruce"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-secondary">Powertrain</label>
                <select
                  value={vehicleType}
                  onChange={(e) => setVehicleType(e.target.value as 'gas' | 'ev' | 'hybrid')}
                  className="mt-1 w-full rounded-lg border border-border-strong bg-white px-3 py-2 text-sm outline-none"
                >
                  <option value="gas">Gasoline</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="ev">Battery Electric (EV)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-secondary">
                  {vehicleType === 'ev' ? 'Efficiency (kWh / 100 mi)' : 'Fuel Economy (MPG)'}
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={mpgOrKwh}
                  onChange={(e) => setMpgOrKwh(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-border-strong px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-spruce"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-secondary">
                  {vehicleType === 'ev' ? 'Battery Capacity (kWh)' : 'Tank Capacity (gal)'}
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-border-strong px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-spruce"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-secondary">Reserve Safety Buffer (%)</label>
                <input
                  type="number"
                  min={5}
                  max={40}
                  value={rangeBuffer}
                  onChange={(e) => setRangeBuffer(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-border-strong px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-spruce"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-secondary">Default Dietary Tags</label>
                <input
                  type="text"
                  value={dietaryText}
                  onChange={(e) => setDietaryText(e.target.value)}
                  placeholder="Vegetarian, Gluten-Free"
                  className="mt-1 w-full rounded-lg border border-border-strong px-3 py-2 text-sm outline-none focus:border-spruce"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-secondary">Max Continuous Driving Block (min)</label>
                <input
                  type="number"
                  min={45}
                  max={360}
                  value={maxBlock}
                  onChange={(e) => setMaxBlock(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-border-strong px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-spruce"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-secondary">Rest Cadence (min)</label>
                <input
                  type="number"
                  min={5}
                  max={90}
                  value={restCadence}
                  onChange={(e) => setRestCadence(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-border-strong px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-spruce"
                />
              </div>
            </div>
          </section>

          {error && (
            <p className="rounded-lg border border-red-200 bg-flagged-soft px-4 py-2.5 text-xs text-flagged">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3">
            {saved && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-verified">
                <CheckCircle2 className="h-4 w-4" />
                Saved preferences
              </span>
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-spruce px-5 py-2.5 text-sm font-semibold text-white hover:bg-spruce-hover cursor-pointer disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'Saving…' : 'Save Preferences'}</span>
            </button>
          </div>
        </form>

        {/* Read-only provider status overview (no API key input UI) */}
        <section className="mt-8 rounded-xl border border-border-hairline bg-white p-6">
          <h2 className="font-display text-lg font-semibold text-ink">Connected Service Providers</h2>
          <p className="mt-1 text-xs text-ink-secondary">
            Read-only overview of runtime integrations configured for this workspace.
          </p>
          <div className="mt-4 divide-y divide-border-hairline border-t border-border-hairline text-sm">
            <div className="flex items-center justify-between py-3">
              <span className="text-ink">Google Maps JavaScript & Routes</span>
              <span className={providers.googleMapsClientConfigured ? 'text-xs font-medium text-verified' : 'text-xs font-medium text-caution'}>
                {providers.googleMapsClientConfigured ? 'Active' : 'Schematic fallback'}
              </span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="text-ink">PostgreSQL Relational Storage</span>
              <span className={providers.databaseConfigured ? 'text-xs font-medium text-verified' : 'text-xs font-medium text-caution'}>
                {providers.databaseConfigured ? 'Connected' : 'Pending'}
              </span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="text-ink">AI Corridor Prompt Adapter</span>
              <span className={providers.geminiConfigured ? 'text-xs font-medium text-verified' : 'text-xs font-medium text-ink-muted'}>
                {providers.geminiConfigured ? 'Active' : 'Rule-based fallback'}
              </span>
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
