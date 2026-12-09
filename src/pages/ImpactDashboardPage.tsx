import { BarChart3, CheckCircle2 } from 'lucide-react';
import { useEffect } from 'react';
import { useApp } from '../context/AppContext';

export function ImpactDashboardPage() {
  const { impactData, refreshPublicData, navigateTo } = useApp();

  useEffect(() => {
    refreshPublicData();
  }, [refreshPublicData]);

  const metrics = {
    donated: impactData?.donated ?? 0,
    collected: impactData?.collected ?? 0,
    pending: impactData?.pending ?? 0,
    expired: impactData?.expired ?? 0,
  };

  const partners = impactData?.verified_partners ?? [];
  const totalTracked = Math.max(1, metrics.donated);

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 pb-28 md:pb-20">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Food Rescue Impact Dashboard
          </h1>
          <p className="text-sm text-slate-600">
            Live aggregate SQLite metrics across donated, collected, pending, and
            expired portions without double counting.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigateTo('available')}
          className="min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-green-700 rounded-xl hover:bg-green-800 whitespace-nowrap cursor-pointer"
        >
          Back to Available Donations
        </button>
      </div>

      {/* 4 Stat Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Portions Donated</p>
          <p className="text-3xl font-bold text-slate-900 tabular-nums">
            {metrics.donated}
          </p>
          <p className="text-[11px] text-slate-500">Total donor-declared</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">
            Portions Collected
          </p>
          <p className="text-3xl font-bold text-green-700 tabular-nums">
            {metrics.collected}
          </p>
          <p className="text-[11px] text-slate-500">Picked up or completed</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Pending Portions</p>
          <p className="text-3xl font-bold text-amber-700 tabular-nums">
            {metrics.pending}
          </p>
          <p className="text-[11px] text-slate-500">Active reserved pickups</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Expired Portions</p>
          <p className="text-3xl font-bold text-red-700 tabular-nums">
            {metrics.expired}
          </p>
          <p className="text-[11px] text-slate-500">Uncollected past deadline</p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Outcome Breakdown */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-green-700" />
            <h2 className="text-lg font-bold text-slate-900">
              Portion Lifecycle Breakdown
            </h2>
          </div>

          <div className="space-y-4 pt-2">
            {[
              {
                label: 'Collected (Picked up / Completed)',
                value: metrics.collected,
                color: 'bg-green-600',
              },
              {
                label: 'Pending Collection (Reserved)',
                value: metrics.pending,
                color: 'bg-amber-400',
              },
              {
                label: 'Unclaimed / Active Buffer',
                value: Math.max(
                  0,
                  metrics.donated -
                    metrics.collected -
                    metrics.pending -
                    metrics.expired,
                ),
                color: 'bg-slate-400',
              },
              {
                label: 'Expired Uncollected',
                value: metrics.expired,
                color: 'bg-red-500',
              },
            ].map((row) => {
              const pct = Math.round((row.value / totalTracked) * 100);
              return (
                <div key={row.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700 tabular-nums">
                    <span>{row.label}</span>
                    <span>
                      {row.value} portions ({pct}%)
                    </span>
                  </div>
                  <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${row.color}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Verified Partners */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h2 className="text-lg font-bold text-slate-900">
            Verified Recipient Partners
          </h2>

          {partners.length === 0 ? (
            <p className="text-sm text-slate-600">
              No verified recipient organizations yet.
            </p>
          ) : (
            <div className="space-y-3">
              {partners.map((org) => (
                <div
                  key={org.id}
                  className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-green-700 shrink-0" />
                      <span className="text-sm font-bold text-slate-900">
                        {org.name}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      Pickup reliability {org.reliability_percent}%
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-base font-bold text-green-800 tabular-nums">
                      {org.collected_portions}
                    </p>
                    <p className="text-[11px] text-slate-500">collected</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
