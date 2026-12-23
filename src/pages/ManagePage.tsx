import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Check,
  Copy,
  ExternalLink,
  History,
  Link2,
  Plus,
  RotateCcw,
  Trash2,
  Users,
} from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { TripNav } from '../components/TripNav.tsx';
import { useAuth } from '../lib/auth-context.tsx';
import { Link } from '../lib/router.tsx';
import { formatMoney } from '../lib/format.ts';
import type { TripDetailDTO } from '../lib/types.ts';

const EXPENSE_CATEGORIES = ['fuel', 'food', 'lodging', 'tolls', 'activities'] as const;

export function ManagePage({ tripId }: { tripId: number }) {
  const { authFetch, user } = useAuth();

  const [trip, setTrip] = useState<TripDetailDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  // Expense form
  const [expTitle, setExpTitle] = useState('');
  const [expCat, setExpCat] = useState<(typeof EXPENSE_CATEGORIES)[number]>('food');
  const [expEst, setExpEst] = useState('');
  const [expActual, setExpActual] = useState('');
  const [expPaidBy, setExpPaidBy] = useState(user?.name ?? '');
  const [expNote, setExpNote] = useState('');
  const [confirmRollbackId, setConfirmRollbackId] = useState<number | null>(null);

  // Collaborator form
  const [collabName, setCollabName] = useState('');
  const [collabEmail, setCollabEmail] = useState('');
  const [collabRole, setCollabRole] = useState<'editor' | 'viewer'>('viewer');

  // Share form
  const [shareLabel, setShareLabel] = useState('Live Leg Brief');
  const [shareBudget, setShareBudget] = useState(false);

  useEffect(() => {
    if (user?.name && !expPaidBy) {
      setExpPaidBy(user.name);
    }
  }, [user?.name, expPaidBy]);

  useEffect(() => {
    setLoading(true);
    authFetch(`/api/trips/${tripId}`)
      .then(async (r) => {
        if (!r.ok) throw new Error('Could not load trip management data.');
        return r.json() as Promise<{ trip: TripDetailDTO }>;
      })
      .then((d) => setTrip(d.trip))
      .catch((err) => setError(err instanceof Error ? err.message : 'Load failed.'))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId]);

  const units = user?.preferredUnits ?? 'mi';
  const currency = user?.currency ?? 'USD';

  const chartData = useMemo(() => {
    if (!trip) return [];
    return EXPENSE_CATEGORIES.map((cat) => {
      const items = trip.expenses.filter((e) => e.category === cat);
      const estimated = Math.round(items.reduce((a, b) => a + b.estimatedAmount, 0) * 100) / 100;
      const actual = Math.round(items.reduce((a, b) => a + b.actualAmount, 0) * 100) / 100;
      return {
        category: cat.charAt(0).toUpperCase() + cat.slice(1),
        Estimated: estimated,
        Actual: actual,
      };
    });
  }, [trip]);

  const totalEst = useMemo(() => trip?.expenses.reduce((a, b) => a + b.estimatedAmount, 0) ?? 0, [trip]);
  const totalActual = useMemo(() => trip?.expenses.reduce((a, b) => a + b.actualAmount, 0) ?? 0, [trip]);
  const variance = totalActual - totalEst;

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expTitle.trim() || !expActual) return;
    try {
      const res = await authFetch(`/api/trips/${tripId}/expenses`, {
        method: 'POST',
        body: JSON.stringify({
          category: expCat,
          title: expTitle.trim(),
          estimatedAmount: Number(expEst || expActual),
          actualAmount: Number(expActual),
          paidBy: expPaidBy.trim() || user?.name || 'Traveler',
          receiptNote: expNote.trim(),
        }),
      });
      if (!res.ok) throw new Error('Could not log receipt.');
      const data = (await res.json()) as { trip: TripDetailDTO };
      setTrip(data.trip);
      setExpTitle('');
      setExpEst('');
      setExpActual('');
      setExpNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Expense log failed.');
    }
  };

  const handleDeleteExpense = async (id: number) => {
    const res = await authFetch(`/api/trips/${tripId}/expenses/${id}`, { method: 'DELETE' });
    if (res.ok) {
      const data = (await res.json()) as { trip: TripDetailDTO };
      setTrip(data.trip);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collabName.trim() || !collabEmail.trim()) return;
    try {
      const res = await authFetch(`/api/trips/${tripId}/collaborators`, {
        method: 'POST',
        body: JSON.stringify({
          name: collabName.trim(),
          email: collabEmail.trim(),
          role: collabRole,
        }),
      });
      if (!res.ok) throw new Error('Could not invite collaborator.');
      const data = (await res.json()) as { trip: TripDetailDTO };
      setTrip(data.trip);
      setCollabName('');
      setCollabEmail('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invite failed.');
    }
  };

  const handleRemoveCollab = async (collabId: number) => {
    const res = await authFetch(`/api/trips/${tripId}/collaborators/${collabId}`, { method: 'DELETE' });
    if (res.ok) {
      const data = (await res.json()) as { trip: TripDetailDTO };
      setTrip(data.trip);
    }
  };

  const handleRollback = async (versionId: number) => {
    setConfirmRollbackId(null);
    const res = await authFetch(`/api/trips/${tripId}/versions/${versionId}/rollback`, {
      method: 'POST',
    });
    if (res.ok) {
      const data = (await res.json()) as { trip: TripDetailDTO };
      setTrip(data.trip);
    } else {
      setError('Could not roll back version.');
    }
  };

  const handleCreateShare = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch(`/api/trips/${tripId}/shares`, {
      method: 'POST',
      body: JSON.stringify({ label: shareLabel.trim() || 'Live Leg Brief', includeBudget: shareBudget }),
    });
    if (res.ok) {
      const data = (await res.json()) as { trip: TripDetailDTO };
      setTrip(data.trip);
    }
  };

  const copyShareUrl = (token: string) => {
    const url = `${window.location.origin}/live/${token}`;
    navigator.clipboard?.writeText(url).catch(() => undefined);
    setCopiedToken(token);
    setTimeout(() => setCopiedToken(null), 2000);
  };

  if (loading) {
    return (
      <AppShell fullWidth>
        <div className="mx-auto max-w-[1440px] space-y-4 p-8">
          <div className="h-14 animate-pulse rounded-lg bg-surface-subtle" />
          <div className="h-72 animate-pulse rounded-xl bg-surface-subtle" />
        </div>
      </AppShell>
    );
  }

  if (!trip) {
    return (
      <AppShell>
        <div className="py-16 text-center text-sm text-ink-secondary">{error || 'Trip not found.'}</div>
      </AppShell>
    );
  }

  return (
    <AppShell fullWidth>
      <TripNav trip={trip} activeTab="manage" units={units} />

      <div className="mx-auto max-w-[1440px] space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        {error && (
          <div className="rounded-lg border border-red-200 bg-flagged-soft px-4 py-2.5 text-xs text-flagged">
            {error}
          </div>
        )}

        {/* Section 1: Budget Reconciliation & Variance Chart */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-border-hairline bg-white p-6 lg:col-span-7">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold text-ink">
                  Split-Budget & Receipt Reconciliation
                </h2>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  Comparing estimated stop budgets against logged receipts by category.
                </p>
              </div>
              <div className="text-right font-mono tabular-nums">
                <p className="text-lg font-semibold text-ink">{formatMoney(totalActual, currency)}</p>
                <p className={`text-xs ${variance > 0 ? 'text-flagged' : 'text-verified'}`}>
                  {variance > 0 ? '+' : ''}
                  {formatMoney(variance, currency)} vs. est ({formatMoney(totalEst, currency)})
                </p>
              </div>
            </div>

            <div className="mt-6 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="category" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="Estimated" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Actual" fill="#0f5c5c" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Log Receipt Form */}
          <form
            onSubmit={handleAddExpense}
            className="rounded-xl border border-border-hairline bg-white p-6 lg:col-span-5"
          >
            <h3 className="font-display text-base font-semibold text-ink">Log Receipt</h3>
            <div className="mt-4 space-y-3">
              <input
                type="text"
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                placeholder="Half Moon Bay Fuel Top-Off"
                className="w-full rounded-lg border border-border-strong px-3 py-2 text-sm outline-none focus:border-spruce"
                required
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={expCat}
                  onChange={(e) => setExpCat(e.target.value as (typeof EXPENSE_CATEGORIES)[number])}
                  className="rounded-lg border border-border-strong bg-white px-3 py-2 text-sm outline-none focus:border-spruce"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c.charAt(0).toUpperCase() + c.slice(1)}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={expPaidBy}
                  onChange={(e) => setExpPaidBy(e.target.value)}
                  placeholder="Paid by"
                  className="rounded-lg border border-border-strong px-3 py-2 text-sm outline-none focus:border-spruce"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={expEst}
                  onChange={(e) => setExpEst(e.target.value)}
                  placeholder="Estimated"
                  className="rounded-lg border border-border-strong px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-spruce"
                />
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={expActual}
                  onChange={(e) => setExpActual(e.target.value)}
                  placeholder="Actual paid"
                  className="rounded-lg border border-border-strong px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-spruce"
                  required
                />
              </div>
              <input
                type="text"
                value={expNote}
                onChange={(e) => setExpNote(e.target.value)}
                placeholder="Receipt note (optional)"
                className="w-full rounded-lg border border-border-strong px-3 py-2 text-sm outline-none focus:border-spruce"
              />
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-spruce py-2.5 text-sm font-semibold text-white hover:bg-spruce-hover cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Add Receipt Entry</span>
              </button>
            </div>
          </form>
        </section>

        {/* Expense Ledger Table */}
        <section className="overflow-x-auto rounded-xl border border-border-hairline bg-white">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-border-hairline bg-canvas text-xs font-semibold text-ink-secondary">
                <th className="px-5 py-3">Item</th>
                <th className="px-5 py-3">Category</th>
                <th className="px-5 py-3">Paid By</th>
                <th className="px-5 py-3 text-right">Estimated</th>
                <th className="px-5 py-3 text-right">Actual</th>
                <th className="px-5 py-3 text-right">Variance</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline">
              {trip.expenses.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-sm text-ink-muted">
                    No receipts logged yet. Use the form above to track trip actuals.
                  </td>
                </tr>
              ) : (
                trip.expenses.map((exp) => {
                  const diff = exp.actualAmount - exp.estimatedAmount;
                  return (
                    <tr key={exp.id} className="hover:bg-canvas/70">
                      <td className="px-5 py-3">
                        <p className="font-medium text-ink">{exp.title}</p>
                        {exp.receiptNote && <p className="text-xs text-ink-muted">{exp.receiptNote}</p>}
                      </td>
                      <td className="px-5 py-3 capitalize text-ink-secondary">{exp.category}</td>
                      <td className="px-5 py-3 text-ink-secondary">{exp.paidBy}</td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums text-ink-secondary">
                        {formatMoney(exp.estimatedAmount, currency)}
                      </td>
                      <td className="px-5 py-3 text-right font-mono font-medium tabular-nums text-ink">
                        {formatMoney(exp.actualAmount, currency)}
                      </td>
                      <td
                        className={`px-5 py-3 text-right font-mono text-xs font-medium tabular-nums ${
                          diff > 0 ? 'text-flagged' : 'text-verified'
                        }`}
                      >
                        {diff > 0 ? '+' : ''}
                        {formatMoney(diff, currency)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteExpense(exp.id)}
                          className="rounded p-1 text-ink-muted hover:text-flagged cursor-pointer"
                          aria-label={`Remove ${exp.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </section>

        {/* Bottom Split: Collaborators + Live Shares & Version History */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-6">
            {/* Co-Travelers */}
            <div className="rounded-xl border border-border-hairline bg-white p-6">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-spruce" />
                <h2 className="font-display text-lg font-semibold text-ink">Co-Travelers & Roles</h2>
              </div>

              <div className="mt-4 divide-y divide-border-hairline border-y border-border-hairline text-sm">
                {trip.collaborators.length === 0 ? (
                  <p className="py-4 text-xs text-ink-muted">No co-travelers invited yet.</p>
                ) : (
                  trip.collaborators.map((c) => (
                    <div key={c.id} className="flex items-center justify-between gap-2 py-3">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-ink">{c.name}</p>
                        <p className="truncate text-xs text-ink-muted">{c.email}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-medium capitalize text-spruce">{c.role}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveCollab(c.id)}
                          className="text-ink-muted hover:text-flagged cursor-pointer"
                          aria-label={`Remove ${c.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleInvite} className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-12">
                <input
                  type="text"
                  value={collabName}
                  onChange={(e) => setCollabName(e.target.value)}
                  placeholder="Name"
                  className="rounded-lg border border-border-strong px-3 py-2 text-xs outline-none focus:border-spruce sm:col-span-4"
                  required
                />
                <input
                  type="email"
                  value={collabEmail}
                  onChange={(e) => setCollabEmail(e.target.value)}
                  placeholder="friend@email.com"
                  className="rounded-lg border border-border-strong px-3 py-2 text-xs outline-none focus:border-spruce sm:col-span-4"
                  required
                />
                <select
                  value={collabRole}
                  onChange={(e) => setCollabRole(e.target.value as 'editor' | 'viewer')}
                  className="rounded-lg border border-border-strong bg-white px-2 py-2 text-xs outline-none sm:col-span-2"
                >
                  <option value="viewer">Viewer</option>
                  <option value="editor">Editor</option>
                </select>
                <button
                  type="submit"
                  className="rounded-lg bg-ink px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer sm:col-span-2"
                >
                  Invite
                </button>
              </form>
            </div>

            {/* Live Leg Brief Links */}
            <div className="rounded-xl border border-border-hairline bg-white p-6">
              <div className="flex items-center gap-2">
                <Link2 className="h-4 w-4 text-spruce" />
                <h2 className="font-display text-lg font-semibold text-ink">Shareable Live Leg Briefs</h2>
              </div>
              <p className="mt-1 text-xs text-ink-secondary">
                Create a read-only link for co-travelers or family following along.
              </p>

              <div className="mt-4 space-y-2">
                {trip.liveShares.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-hairline bg-canvas px-3 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-ink">{s.label}</p>
                      <p className="font-mono text-[11px] text-ink-muted">/live/{s.token}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => copyShareUrl(s.token)}
                        className="inline-flex items-center gap-1 rounded border border-border-strong bg-white px-2.5 py-1 font-medium text-ink hover:bg-surface-subtle cursor-pointer"
                      >
                        {copiedToken === s.token ? <Check className="h-3 w-3 text-verified" /> : <Copy className="h-3 w-3" />}
                        <span>{copiedToken === s.token ? 'Copied' : 'Copy'}</span>
                      </button>
                      <Link
                        to={`/live/${s.token}`}
                        className="inline-flex items-center gap-1 rounded bg-spruce px-2.5 py-1 font-medium text-white hover:bg-spruce-hover"
                      >
                        <span>Open</span>
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>

              <form onSubmit={handleCreateShare} className="mt-4 flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={shareLabel}
                  onChange={(e) => setShareLabel(e.target.value)}
                  placeholder="Label (e.g. Weekend Crew)"
                  className="flex-1 rounded-lg border border-border-strong px-3 py-2 text-xs outline-none focus:border-spruce"
                />
                <label className="inline-flex items-center gap-1.5 text-xs text-ink-secondary">
                  <input
                    type="checkbox"
                    checked={shareBudget}
                    onChange={(e) => setShareBudget(e.target.checked)}
                  />
                  Include budget
                </label>
                <button
                  type="submit"
                  className="rounded-lg bg-spruce px-3.5 py-2 text-xs font-semibold text-white hover:bg-spruce-hover cursor-pointer"
                >
                  Create Link
                </button>
              </form>
            </div>
          </div>

          {/* Version Diff History */}
          <div className="rounded-xl border border-border-hairline bg-white p-6 lg:col-span-6">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-spruce" />
              <h2 className="font-display text-lg font-semibold text-ink">Version History & Diffs</h2>
            </div>
            <p className="mt-1 text-xs text-ink-secondary">
              Every reorder, daylight solve, detour add, and disruption recovery saves a restorable snapshot.
            </p>

            <div className="mt-4 divide-y divide-border-hairline border-t border-border-hairline">
              {trip.versions.map((ver, idx) => (
                <div key={ver.id} className="py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-ink">
                        <span className="mr-2 font-mono text-xs text-spruce">v{ver.versionNumber}</span>
                        {ver.summary}
                      </p>
                      <p className="mt-1 text-xs text-ink-secondary">{ver.diffDetail}</p>
                      <p className="mt-1 text-[11px] text-ink-muted">
                        {ver.authorName} · {new Date(ver.createdAt).toLocaleString()}
                      </p>
                    </div>
                    {idx > 0 &&
                      (confirmRollbackId === ver.id ? (
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleRollback(ver.id)}
                            className="rounded-lg bg-spruce px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-spruce-hover cursor-pointer"
                          >
                            Confirm v{ver.versionNumber}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRollbackId(null)}
                            className="rounded-lg border border-border-strong px-2 py-1.5 text-xs text-ink-secondary hover:bg-surface-subtle cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRollbackId(ver.id)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border-strong px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-subtle cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Rollback</span>
                        </button>
                      ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
