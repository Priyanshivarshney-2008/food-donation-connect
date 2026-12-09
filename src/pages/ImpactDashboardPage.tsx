import { BarChart3, CheckCircle2 } from 'lucide-react';
import { useMemo } from 'react';
import { useStage2App } from '../context/Stage2AppContext';
import { computeAllocatedPortions } from '../utils/formatters';

export function ImpactDashboardPage() {
  const { nowMs, donations, reservations, allOrganizations, navigateTo } =
    useStage2App();

  const metrics = useMemo(() => {
    const donated = donations.reduce((sum, d) => sum + d.portions, 0);

    const collected = reservations
      .filter((r) => r.status === 'picked_up' || r.status === 'completed')
      .reduce((sum, r) => sum + r.portions_requested, 0);

    const pending = reservations
      .filter((r) => r.status === 'reserved')
      .reduce((sum, r) => sum + r.portions_requested, 0);

    // Expired portions = expired reservations + unreserved portions on expired donations (no double counting)
    const expiredReservationPortions = reservations
      .filter((r) => r.status === 'expired')
      .reduce((sum, r) => sum + r.portions_requested, 0);

    const expiredUnreservedPortions = donations
      .filter(
        (d) =>
          d.status === 'expired' ||
          (d.status !== 'completed' &&
            new Date(d.pickup_end).getTime() <= nowMs),
      )
      .reduce((sum, d) => {
        const allocated = computeAllocatedPortions(d.id, reservations);
        const expiredResOnDonation = reservations
          .filter((r) => r.donation_id === d.id && r.status === 'expired')
          .reduce((s, r) => s + r.portions_requested, 0);
        const unreserved = Math.max(
          0,
          d.portions - allocated - expiredResOnDonation,
        );
        return sum + unreserved;
      }, 0);

    const expired = expiredReservationPortions + expiredUnreservedPortions;

    return { donated, collected, pending, expired };
  }, [donations, reservations, nowMs]);

  const weeklyDemoBars = [
    { day: 'Mon', collected: 14, pending: 0 },
    { day: 'Tue', collected: 22, pending: 0 },
    { day: 'Wed', collected: 18, pending: 0 },
    { day: 'Thu', collected: 16, pending: 0 },
    { day: 'Fri', collected: 20, pending: 0 },
    { day: 'Sat', collected: 18, pending: 0 },
    {
      day: 'Today',
      collected: metrics.collected,
      pending: metrics.pending,
    },
  ];

  const maxBar = Math.max(
    25,
    ...weeklyDemoBars.map((b) => b.collected + b.pending),
  );

  const verifiedPartners = useMemo(
    () =>
      allOrganizations
        .filter((org) => org.verified)
        .map((org) => {
          const collectedByOrg = reservations
            .filter(
              (r) =>
                r.organization_id === org.id &&
                (r.status === 'picked_up' || r.status === 'completed'),
            )
            .reduce((sum, r) => sum + r.portions_requested, 0);
          return { ...org, collectedByOrg };
        })
        .sort((a, b) => b.collectedByOrg - a.collectedByOrg),
    [allOrganizations, reservations],
  );

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 pb-36 md:pb-24">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-200">
              Estimated, demo data
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Food Rescue Impact Dashboard
          </h1>
          <p className="text-sm text-slate-600">
            Tracks donor-reported portions across donated, collected, pending,
            and expired states without double counting.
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
          <p className="text-[11px] text-slate-500">Estimated, demo data</p>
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
        {/* Weekly Chart */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-green-700" />
              <h2 className="text-lg font-bold text-slate-900">
                Weekly Portions Overview
              </h2>
            </div>
            <span className="text-xs font-semibold text-amber-900 bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-md">
              Estimated, demo data
            </span>
          </div>

          <div className="grid grid-cols-7 gap-2 sm:gap-3 items-end h-48 pt-6">
            {weeklyDemoBars.map((bar) => {
              const collectedPct = Math.round((bar.collected / maxBar) * 100);
              const pendingPct = Math.round((bar.pending / maxBar) * 100);
              return (
                <div
                  key={bar.day}
                  className="flex flex-col items-center gap-2 h-full justify-end"
                >
                  <span className="text-[11px] font-semibold text-slate-700 tabular-nums">
                    {bar.collected + bar.pending}
                  </span>
                  <div className="w-full max-w-10 bg-slate-100 rounded-xl h-32 flex flex-col justify-end overflow-hidden">
                    {bar.pending > 0 && (
                      <div
                        className="w-full bg-amber-400"
                        style={{ height: `${pendingPct}%` }}
                        title={`Pending: ${bar.pending}`}
                      />
                    )}
                    <div
                      className="w-full bg-green-600 rounded-b-xl"
                      style={{ height: `${collectedPct}%` }}
                      title={`Collected: ${bar.collected}`}
                    />
                  </div>
                  <span className="text-xs font-medium text-slate-600">
                    {bar.day}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 pt-2 border-t border-slate-100">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-green-600 inline-block" />
              Collected portions
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-amber-400 inline-block" />
              Pending reserved portions
            </span>
          </div>
        </section>

        {/* Top Verified Partners */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-slate-900">
              Top Verified Partners
            </h2>
            <span className="text-xs font-semibold text-amber-900 bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-md">
              Demo data
            </span>
          </div>

          <div className="space-y-3">
            {verifiedPartners.map((org) => (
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
                    Pickup reliability {org.reliability_percent_demo}% (demo)
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-base font-bold text-green-800 tabular-nums">
                    {org.collectedByOrg}
                  </p>
                  <p className="text-[11px] text-slate-500">collected</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
