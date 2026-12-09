import { Check, Clock, Copy, Lock } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { MAX_ATTEMPTS, type ReservationStatus } from '../types/domain';
import {
  getAllergenChips,
  RESERVATION_STATUS_LABELS,
} from '../utils/formatters';
import { UI_COPY } from '../utils/i18n';
import { formatCountdown, formatIstDateTime } from '../utils/time';

export function MyPickupsPage() {
  const {
    nowMs,
    language,
    currentUser,
    myPickups,
    navigateTo,
    fetchPickupCode,
    cancelReservation,
    addToast,
  } = useApp();

  const copy = UI_COPY[language];
  const [statusFilter, setStatusFilter] = useState<'all' | ReservationStatus>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [codesByResId, setCodesByResId] = useState<
    Record<string, { masked: boolean; pickup_code: string | null }>
  >({});

  const filteredPickups = useMemo(
    () =>
      myPickups.filter((r) =>
        statusFilter === 'all' ? true : r.status === statusFilter,
      ),
    [myPickups, statusFilter],
  );

  // Decrypt active unlocked codes via GET /api/reservations/:id/pickup-code
  useEffect(() => {
    if (!currentUser || currentUser.role !== 'organization') return;
    let active = true;

    const activePickups = myPickups.filter(
      (r) =>
        (r.status === 'reserved' || r.status === 'picked_up') &&
        !r.locked_at &&
        r.pickup_attempts < MAX_ATTEMPTS,
    );

    Promise.all(
      activePickups.map(async (r) => {
        const res = await fetchPickupCode(r.id);
        return { id: r.id, res };
      }),
    ).then((results) => {
      if (!active) return;
      const nextMap: Record<
        string,
        { masked: boolean; pickup_code: string | null }
      > = {};
      for (const item of results) {
        if (item.res) {
          nextMap[item.id] = {
            masked: item.res.masked,
            pickup_code: item.res.pickup_code,
          };
        }
      }
      setCodesByResId(nextMap);
    });

    return () => {
      active = false;
    };
  }, [myPickups, currentUser, fetchPickupCode]);

  if (!currentUser || currentUser.role !== 'organization') {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-10 pb-28 md:pb-20">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
          <h1 className="text-xl font-bold text-slate-900">
            Organization Account Required
          </h1>
          <p className="text-sm text-slate-600">
            Sign in with an organization account to view your reservations and
            decrypted pickup codes.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => navigateTo('available')}
              className="min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-800 bg-slate-100 rounded-xl hover:bg-slate-200 cursor-pointer"
            >
              Back to Available
            </button>
            <button
              type="button"
              onClick={() => navigateTo('auth')}
              className="min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-green-700 rounded-xl hover:bg-green-800 cursor-pointer"
            >
              Sign In
            </button>
          </div>
        </div>
      </main>
    );
  }

  const handleCopyCode = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      addToast('success', `Copied pickup code ${code}`);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      addToast('info', `Pickup code: ${code}`);
    }
  };

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 pb-28 md:pb-20">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="space-y-1.5">
          <span className="text-xs text-slate-500">
            {currentUser.verified
              ? 'Verified Organization'
              : 'Verification pending'}
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            {copy.myPickupsTitle}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => navigateTo('available')}
          className="min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-green-700 rounded-xl hover:bg-green-800 whitespace-nowrap cursor-pointer"
        >
          Browse Available Donations
        </button>
      </div>

      {/* Status Filter */}
      <div
        role="group"
        aria-label="Filter pickups by status"
        className="flex flex-wrap items-center gap-1.5"
      >
        {(
          ['all', 'reserved', 'picked_up', 'completed', 'cancelled', 'expired'] as const
        ).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap cursor-pointer ${
              statusFilter === st
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {st === 'all' ? 'All Pickups' : RESERVATION_STATUS_LABELS[st]}
          </button>
        ))}
      </div>

      {filteredPickups.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-4">
          <h2 className="text-lg font-bold text-slate-900">
            No reservations found
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            {currentUser.verified
              ? 'Reserve surplus portions from Available Donations to view your pickup code here.'
              : 'Your organization is awaiting verification before reserving.'}
          </p>
          <button
            type="button"
            onClick={() => navigateTo('available')}
            className="min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-green-700 rounded-xl hover:bg-green-800 cursor-pointer"
          >
            Explore Available Donations
          </button>
        </section>
      ) : (
        <section className="space-y-4">
          {filteredPickups.map((res) => {
            const attemptsLeft = Math.max(0, MAX_ATTEMPTS - res.pickup_attempts);
            const isLocked = Boolean(res.locked_at) || attemptsLeft === 0;
            const expiryCountdown = formatCountdown(
              res.pickup_code_expires_at,
              nowMs,
            );
            const canCancel =
              res.status === 'reserved' &&
              res.pickup_end &&
              new Date(res.pickup_end).getTime() > nowMs;

            const isMaskedStatus =
              res.status === 'expired' ||
              res.status === 'cancelled' ||
              res.status === 'completed';

            const decrypted = codesByResId[res.id];
            const plainCode =
              decrypted && !decrypted.masked ? decrypted.pickup_code : null;

            const stepIndex =
              res.status === 'completed'
                ? 3
                : res.status === 'picked_up'
                  ? 2
                  : res.status === 'reserved'
                    ? 1
                    : 0;

            return (
              <article
                key={res.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5"
              >
                <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-slate-700">
                        {res.donor_canteen_name ||
                          res.donor_name ||
                          'Registered Donor'}
                      </span>
                      <span>·</span>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {res.portions_requested} portions
                      </span>
                      <span>·</span>
                      <span
                        className={`font-semibold ${
                          isLocked
                            ? 'text-red-700'
                            : res.status === 'completed' ||
                                res.status === 'picked_up'
                              ? 'text-green-700'
                              : res.status === 'cancelled' ||
                                  res.status === 'expired'
                                ? 'text-red-700'
                                : 'text-slate-900'
                        }`}
                      >
                        {isLocked
                          ? 'Locked'
                          : RESERVATION_STATUS_LABELS[res.status]}
                      </span>
                    </div>

                    <h2 className="text-lg font-bold text-slate-900">
                      {res.food || 'Surplus Donation'}
                    </h2>

                    <p className="text-xs text-slate-600">
                      {
                        getAllergenChips({
                          allergens: res.allergens,
                          allergens_none_declared: Boolean(
                            res.allergens_none_declared,
                          ),
                        }).summary
                      }
                    </p>
                  </div>

                  {/* Large Pickup Code Card */}
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:min-w-72 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-600">
                        Pickup code
                      </span>
                      <span className="text-xs font-semibold text-slate-700 tabular-nums">
                        {attemptsLeft} of {MAX_ATTEMPTS} attempts left
                      </span>
                    </div>

                    {isLocked ? (
                      <div className="flex items-center gap-2 text-sm font-bold text-red-700">
                        <Lock className="w-4 h-4" />
                        <span>•••••• · Locked after 5 failed attempts</span>
                      </div>
                    ) : isMaskedStatus ||
                      (decrypted && decrypted.masked) ? (
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-2xl font-bold tracking-widest text-slate-500 tabular-nums">
                          ••••••
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-slate-200/80 text-xs font-semibold text-slate-700">
                          Masked ({RESERVATION_STATUS_LABELS[res.status].toLowerCase()})
                        </span>
                      </div>
                    ) : plainCode ? (
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-2xl font-bold tracking-widest text-slate-900 tabular-nums">
                          {plainCode}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyCode(res.id, plainCode)}
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                        >
                          {copiedId === res.id ? (
                            <Check className="w-3.5 h-3.5 text-green-700" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedId === res.id ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    ) : (
                      <div className="text-xs text-slate-500 py-1">
                        Decrypting pickup code...
                      </div>
                    )}

                    <div className="flex items-center gap-1.5 text-xs text-slate-600 tabular-nums">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {expiryCountdown.label === 'Expired'
                          ? 'Code expired'
                          : `Expires in ${expiryCountdown.label}`}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Status Stepper */}
                {stepIndex > 0 && (
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    {[
                      { idx: 1, label: 'Reserved' },
                      { idx: 2, label: 'Picked up' },
                      { idx: 3, label: 'Completed' },
                    ].map((s) => {
                      const reached = stepIndex >= s.idx;
                      return (
                        <div
                          key={s.idx}
                          className={`rounded-xl px-3 py-2 text-xs font-semibold border text-center ${
                            reached
                              ? 'bg-green-50 border-green-300 text-green-900'
                              : 'bg-slate-50 border-slate-200 text-slate-400'
                          }`}
                        >
                          {s.label}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Acknowledgements & Actions */}
                <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="text-xs text-slate-600 space-y-0.5 tabular-nums">
                    <p>
                      Org acknowledged:{' '}
                      {formatIstDateTime(res.org_acknowledged_at)}
                    </p>
                    {res.picked_up_at && (
                      <p>Picked up: {formatIstDateTime(res.picked_up_at)}</p>
                    )}
                    {res.donor_acknowledged_at && (
                      <p>
                        Donor handover acknowledged:{' '}
                        {formatIstDateTime(res.donor_acknowledged_at)}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => navigateTo('details', res.donation_id)}
                      className="min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 rounded-xl hover:bg-slate-200 cursor-pointer"
                    >
                      Donation Details
                    </button>
                    {canCancel && (
                      <button
                        type="button"
                        onClick={() => setConfirmCancelId(res.id)}
                        className="min-h-[44px] px-4 py-2 text-xs font-semibold text-red-700 border border-red-200 rounded-xl hover:bg-red-50 cursor-pointer"
                      >
                        Cancel Reservation
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Cancel Confirmation Dialog */}
      {confirmCancelId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-dialog-title"
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h2
              id="cancel-dialog-title"
              className="text-lg font-bold text-slate-900"
            >
              Cancel this reservation?
            </h2>
            <p className="text-sm text-slate-600">
              Your reserved portions will be restored to Available Donations if the
              pickup deadline has not passed.
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmCancelId(null)}
                className="min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 cursor-pointer"
              >
                Keep Reservation
              </button>
              <button
                type="button"
                onClick={async () => {
                  const id = confirmCancelId;
                  setConfirmCancelId(null);
                  await cancelReservation(id);
                }}
                className="min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-red-700 rounded-xl hover:bg-red-800 cursor-pointer"
              >
                Confirm Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
