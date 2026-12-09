import {
  ArrowLeft,
  CheckCircle2,
  Lock,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  buildStoredFoodHandlingEvaluation,
  FoodHandlingPanel,
} from '../components/FoodHandlingPanel';
import { QrPassportCard } from '../components/QrPassportCard';
import { useStage2App } from '../context/Stage2AppContext';
import { MAX_ATTEMPTS } from '../types/domain';
import {
  computeAllocatedPortions,
  computeRemainingPortions,
  DIET_TYPE_LABELS,
  DONATION_STATUS_LABELS,
  FOOD_CATEGORY_META,
  getAllergenChips,
  isDonationActive,
  RESERVATION_STATUS_LABELS,
  STORAGE_CONDITION_LABELS,
} from '../utils/formatters';
import { formatCountdown, formatIstDateTime } from '../utils/time';

export function DonationDetailsPage() {
  const {
    nowMs,
    selectedDonationId,
    detailsFocus,
    donations,
    reservations,
    pickupEvents,
    currentProfile,
    currentOrganization,
    getPublicActor,
    navigateTo,
    reserveDonation,
    verifyPickupCodeDemo,
    completeHandover,
  } = useStage2App();

  const donation =
    donations.find((d) => d.id === selectedDonationId) ?? donations[0] ?? null;

  const [portionsInput, setPortionsInput] = useState(5);
  const [orgAck, setOrgAck] = useState(false);

  // Donor pickup-code verification state
  const [selectedReservationId, setSelectedReservationId] = useState<string>('');
  const [codeInput, setCodeInput] = useState('');
  const [verifyFeedback, setVerifyFeedback] = useState<{
    ok: boolean;
    text: string;
    shake?: boolean;
  } | null>(null);
  const [donorAck, setDonorAck] = useState(false);

  useEffect(() => {
    if (detailsFocus === 'verify') {
      const el = document.getElementById('verify-pickup-panel');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }, [detailsFocus, selectedDonationId]);

  if (!donation) {
    return (
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-10 pb-36 md:pb-24">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
          <h1 className="text-xl font-bold text-slate-900">Donation Not Found</h1>
          <button
            type="button"
            onClick={() => navigateTo('available')}
            className="min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-green-700 rounded-xl cursor-pointer"
          >
            Back to Available Donations
          </button>
        </div>
      </main>
    );
  }

  const donor = getPublicActor(donation.donor_id);
  const sourceName = donor?.canteen_name || donor?.name || 'Registered Donor';
  const allocated = computeAllocatedPortions(donation.id, reservations);
  const remaining = computeRemainingPortions(donation, reservations);
  const pctLeft = Math.round((remaining / donation.portions) * 100);
  const active = isDonationActive(donation, nowMs);
  const isPast =
    donation.status === 'completed' ||
    donation.status === 'expired' ||
    new Date(donation.pickup_end).getTime() <= nowMs;
  const countdown = formatCountdown(donation.pickup_end, nowMs);
  const allergenInfo = getAllergenChips(donation);
  const storedFhcEval = buildStoredFoodHandlingEvaluation(donation, isPast);

  const isOwningDonor =
    currentProfile?.role === 'donor' && currentProfile.id === donation.donor_id;

  const allDonationReservations = reservations.filter(
    (r) => r.donation_id === donation.id,
  );

  // Privacy rule: An organization sees ONLY its own reservation, never other orgs
  const ownOrgReservation =
    currentProfile?.role === 'organization'
      ? allDonationReservations.find(
          (r) =>
            r.organization_id === currentProfile.id &&
            (r.status === 'reserved' ||
              r.status === 'picked_up' ||
              r.status === 'completed'),
        )
      : undefined;

  const activeVerifyTargetId =
    selectedReservationId || allDonationReservations[0]?.id || '';
  const selectedReservation = allDonationReservations.find(
    (r) => r.id === activeVerifyTargetId,
  );

  const donationEventLog = pickupEvents.filter((ev) =>
    allDonationReservations.some((r) => r.id === ev.reservation_id),
  );

  const handleVerifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReservation) return;
    const res = verifyPickupCodeDemo(selectedReservation.id, codeInput);
    setVerifyFeedback({
      ok: res.ok,
      text: res.message,
      shake: !res.ok,
    });
    if (res.ok) {
      setCodeInput('');
    }
  };

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 pb-36 md:pb-24">
      <button
        type="button"
        onClick={() => navigateTo('available')}
        className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Available Donations</span>
      </button>

      {/* Hero Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-700">
            <span className="text-xl" aria-hidden="true">
              {FOOD_CATEGORY_META[donation.food_category].emoji}
            </span>
            <span>{FOOD_CATEGORY_META[donation.food_category].label}</span>
            <span>·</span>
            <span>{DIET_TYPE_LABELS[donation.diet_type]}</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-100 text-amber-900 border border-amber-200">
              Demo data
            </span>
            <span
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                donation.status === 'available'
                  ? 'bg-green-100 text-green-900 border-green-200'
                  : donation.status === 'expired'
                    ? 'bg-red-100 text-red-900 border-red-200'
                    : 'bg-amber-100 text-amber-900 border-amber-200'
              }`}
            >
              {DONATION_STATUS_LABELS[donation.status]}
            </span>
          </div>
        </div>

        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 text-balance">
            {donation.food}
          </h1>
          <p className="text-sm text-slate-600">
            Source: <span className="font-semibold text-slate-900">{sourceName}</span>{' '}
            (private phone hidden)
          </p>
        </div>

        {/* Portions Progress Bar */}
        <div className="space-y-2 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="font-bold text-slate-900 tabular-nums">
              {remaining} of {donation.portions} left ({allocated} reserved)
            </span>
            <span className="text-xs font-semibold text-slate-700 tabular-nums">
              {countdown.label === 'Expired'
                ? 'Pickup deadline passed'
                : `Pickup closes in ${countdown.label}`}
            </span>
          </div>
          <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-green-600 rounded-full"
              style={{ width: `${pctLeft}%` }}
            />
          </div>
        </div>

        {/* Timeline: Prepared -> Listed -> Pickup deadline */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 text-xs">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
            <p className="text-slate-500 font-medium">1. Prepared (IST)</p>
            <p className="font-semibold text-slate-900 tabular-nums mt-0.5">
              {formatIstDateTime(donation.prepared_at)}
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
            <p className="text-slate-500 font-medium">2. Listed (IST)</p>
            <p className="font-semibold text-slate-900 tabular-nums mt-0.5">
              {formatIstDateTime(donation.created_at)}
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
            <p className="text-slate-500 font-medium">3. Pickup Deadline (IST)</p>
            <p className="font-semibold text-slate-900 tabular-nums mt-0.5">
              {formatIstDateTime(donation.pickup_end)}
            </p>
          </div>
        </div>
      </section>

      {/* Allergen Box & Handling Info */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900">
            Allergens (Donor-Declared)
          </h2>
          <div className="flex flex-wrap gap-2">
            {allergenInfo.chips.map((chip) => (
              <span
                key={chip}
                className={`px-3 py-1 rounded-xl text-xs font-semibold border ${
                  allergenInfo.isMissing
                    ? 'bg-amber-50 text-amber-950 border-amber-200'
                    : 'bg-slate-50 text-slate-800 border-slate-200'
                }`}
              >
                {chip}
              </span>
            ))}
          </div>
          <p className="text-xs text-slate-600">{allergenInfo.summary}</p>
        </section>

        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2.5 text-sm">
          <h2 className="text-base font-bold text-slate-900">
            Handling Info (Donor-Declared)
          </h2>
          <p className="text-slate-700">
            <span className="font-semibold">Storage:</span>{' '}
            {STORAGE_CONDITION_LABELS[donation.storage_condition]}
          </p>
          {donation.storage_condition === 'refrigerated' && (
            <p className="text-slate-700">
              <span className="font-semibold">Continuous cold storage:</span>{' '}
              {donation.kept_continuously_cold === true
                ? 'Donor-declared Yes (temperature unverified)'
                : donation.kept_continuously_cold === false
                  ? 'Donor-declared No'
                  : 'Unspecified'}
            </p>
          )}
          {donation.room_temp_minutes !== null && (
            <p className="text-slate-700 tabular-nums">
              <span className="font-semibold">Room-temp minutes:</span>{' '}
              {donation.room_temp_minutes} min (donor-declared)
            </p>
          )}
          {donation.ambient_temp_c !== null && (
            <p className="text-slate-700 tabular-nums">
              <span className="font-semibold">Ambient temp:</span>{' '}
              {donation.ambient_temp_c}°C (donor-declared)
            </p>
          )}
          <p className="text-xs text-slate-600 pt-1">
            {donation.handling_notes || 'No extra handling notes.'}
          </p>
        </section>
      </div>

      {/* Stored Publish-Time Food Handling Check Evaluation */}
      <FoodHandlingPanel
        evaluation={storedFhcEval}
        storedLabel="Food Handling Check (Stored at publish)"
      />

      {/* Non-certification notice */}
      <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 flex items-start gap-3 text-xs text-slate-700">
        <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <p>
          General guidance, does not certify food safety. All fields above are
          donor-declared and unverified.
        </p>
      </div>

      {/* Organization View: ONLY its own reservation (never other orgs' names/portions) */}
      {currentProfile?.role === 'organization' && (
        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h2 className="text-lg font-bold text-slate-900">
            Your Organization Reservation
          </h2>
          {ownOrgReservation ? (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="space-y-1 text-sm text-slate-700">
                <p>
                  Portions reserved:{' '}
                  <span className="font-bold tabular-nums">
                    {ownOrgReservation.portions_requested}
                  </span>{' '}
                  · Status:{' '}
                  <span className="font-bold text-slate-900">
                    {RESERVATION_STATUS_LABELS[ownOrgReservation.status]}
                  </span>
                </p>
                <p className="text-xs text-slate-500 tabular-nums">
                  Demo code:{' '}
                  <span className="font-bold">
                    {ownOrgReservation.status === 'completed' ||
                    ownOrgReservation.status === 'expired' ||
                    ownOrgReservation.status === 'cancelled' ||
                    Boolean(ownOrgReservation.locked_at) ||
                    ownOrgReservation.pickup_attempts >= MAX_ATTEMPTS
                      ? `•••••• (Masked — ${RESERVATION_STATUS_LABELS[ownOrgReservation.status].toLowerCase()})`
                      : ownOrgReservation.demo_pickup_code}
                  </span>{' '}
                  · Attempts left:{' '}
                  {Math.max(0, MAX_ATTEMPTS - ownOrgReservation.pickup_attempts)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateTo('my-pickups')}
                className="min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-green-700 rounded-xl hover:bg-green-800 cursor-pointer"
              >
                Open My Pickups
              </button>
            </div>
          ) : !active || remaining <= 0 ? (
            <p className="text-sm text-slate-600">
              This donation is no longer accepting new reservations.
            </p>
          ) : !currentOrganization?.verified ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-amber-900">
                Verification pending. Only verified organizations can reserve.
              </p>
              <button
                type="button"
                disabled
                className="min-h-[44px] px-4 py-2 text-sm font-semibold text-amber-950 bg-amber-100 border border-amber-200 rounded-xl cursor-not-allowed"
              >
                Verification pending
              </button>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                reserveDonation(donation.id, portionsInput, orgAck);
              }}
              className="space-y-3"
            >
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Portions (1–{remaining})
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={remaining}
                    value={portionsInput}
                    onChange={(e) => setPortionsInput(Number(e.target.value))}
                    className="min-h-[44px] w-28 px-3 py-2 border border-slate-300 rounded-xl text-sm font-bold tabular-nums"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-green-700 rounded-xl hover:bg-green-800 cursor-pointer"
                >
                  Reserve Portions
                </button>
              </div>
              <label className="flex items-start gap-2.5 min-h-[44px] text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={orgAck}
                  onChange={(e) => setOrgAck(e.target.checked)}
                  className="mt-0.5 h-5 w-5 rounded border-slate-300 text-green-700"
                />
                <span>
                  I acknowledge donor-declared allergen details and our
                  organization&apos;s food-handling responsibility.
                </span>
              </label>
            </form>
          )}
        </section>
      )}

      {/* Donor View ONLY: QR Food Passport + Full Reservation List + Two-Step Pickup Verification */}
      {isOwningDonor && (
        <>
          <QrPassportCard donation={donation} sourceName={sourceName} />

          <section
            id="verify-pickup-panel"
            className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Verify Pickup Code & Track Handovers
                </h2>
                <p className="text-xs text-slate-600">
                  Simulated in browser. Real HMAC verification comes in Stage 3.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-200">
                Demo data · MAX_ATTEMPTS = {MAX_ATTEMPTS}
              </span>
            </div>

            {allDonationReservations.length === 0 ? (
              <p className="text-sm text-slate-600 py-4">
                No reservations placed on this donation yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Reservation selector list */}
                <div className="lg:col-span-6 space-y-2.5">
                  <p className="text-xs font-semibold text-slate-600">
                    1. Select organization reservation:
                  </p>
                  {allDonationReservations.map((res) => {
                    const org = getPublicActor(res.organization_id);
                    const isSelected = res.id === activeVerifyTargetId;
                    const attemptsLeft = Math.max(
                      0,
                      MAX_ATTEMPTS - res.pickup_attempts,
                    );
                    const isLocked = Boolean(res.locked_at) || attemptsLeft === 0;

                    return (
                      <button
                        key={res.id}
                        type="button"
                        onClick={() => {
                          setSelectedReservationId(res.id);
                          setVerifyFeedback(null);
                          setDonorAck(false);
                        }}
                        className={`w-full text-left min-h-[44px] p-4 rounded-2xl border transition-colors cursor-pointer space-y-1.5 ${
                          isSelected
                            ? 'bg-green-50/70 border-green-700 ring-1 ring-green-700'
                            : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-bold text-slate-900">
                            {org?.name || 'Verified Organization'}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-xs font-semibold ${
                              isLocked
                                ? 'bg-red-100 text-red-900'
                                : res.status === 'completed' ||
                                    res.status === 'picked_up'
                                  ? 'bg-green-100 text-green-900'
                                  : 'bg-slate-200 text-slate-800'
                            }`}
                          >
                            {isLocked
                              ? 'Locked'
                              : RESERVATION_STATUS_LABELS[res.status]}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 tabular-nums">
                          <span>{res.portions_requested} portions</span>
                          <span>·</span>
                          <span className="text-green-800 font-medium">
                            Pickup reliability {org?.reliability_percent_demo ?? 92}%
                            (demo)
                          </span>
                          <span>·</span>
                          <span>Attempts left: {attemptsLeft}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Verify & Handover Panel */}
                <div className="lg:col-span-6 bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
                  {selectedReservation ? (
                    <>
                      <div className="space-y-1">
                        <p className="text-xs font-semibold text-slate-500">
                          2. Verify selected reservation
                        </p>
                        <p className="text-sm font-bold text-slate-900">
                          {getPublicActor(selectedReservation.organization_id)?.name}
                        </p>
                        <p className="text-xs text-slate-600 tabular-nums">
                          {selectedReservation.status === 'completed' ||
                          selectedReservation.status === 'expired' ||
                          selectedReservation.status === 'cancelled' ||
                          Boolean(selectedReservation.locked_at) ||
                          selectedReservation.pickup_attempts >= MAX_ATTEMPTS ? (
                            <>
                              Pickup code:{' '}
                              <span className="font-bold text-slate-900">
                                •••••• (Masked —{' '}
                                {RESERVATION_STATUS_LABELS[
                                  selectedReservation.status
                                ].toLowerCase()}
                                )
                              </span>
                            </>
                          ) : (
                            <>
                              Demo testing hint — expected code for this org:{' '}
                              <span className="font-bold text-slate-900">
                                {selectedReservation.demo_pickup_code}
                              </span>
                            </>
                          )}
                        </p>
                      </div>

                      {selectedReservation.locked_at ||
                      selectedReservation.pickup_attempts >= MAX_ATTEMPTS ? (
                        <div className="bg-red-50 border border-red-200 rounded-xl p-3.5 flex items-start gap-2.5 text-sm text-red-900">
                          <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                          <div>
                            <p className="font-bold">Locked (0 attempts left)</p>
                            <p className="text-xs">
                              Maximum {MAX_ATTEMPTS} wrong attempts reached.
                              Verification is disabled.
                            </p>
                          </div>
                        </div>
                      ) : selectedReservation.status === 'reserved' ? (
                        new Date(
                          selectedReservation.pickup_code_expires_at,
                        ).getTime() <= nowMs ? (
                          <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-900">
                            Pickup code expired. Cannot verify.
                          </div>
                        ) : (
                          <form onSubmit={handleVerifySubmit} className="space-y-3">
                            <label className="block text-xs font-semibold text-slate-700">
                              Enter 6-character pickup code
                            </label>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                maxLength={6}
                                value={codeInput}
                                onChange={(e) =>
                                  setCodeInput(e.target.value.toUpperCase())
                                }
                                placeholder="e.g., A8K4M2"
                                className={`min-h-[44px] flex-1 px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-base font-bold tracking-widest uppercase focus:outline-none focus:ring-2 focus:ring-green-700 ${
                                  verifyFeedback?.shake ? 'animate-shake' : ''
                                }`}
                              />
                              <button
                                type="submit"
                                className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 cursor-pointer"
                              >
                                Verify
                              </button>
                            </div>
                          </form>
                        )
                      ) : selectedReservation.status === 'picked_up' ? (
                        <div className="space-y-3">
                          <div className="bg-green-50 border border-green-200 rounded-xl p-3 flex items-center gap-2 text-sm text-green-900 font-semibold">
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>Code verified! Ready for handover confirmation.</span>
                          </div>

                          <label className="flex items-start gap-2.5 min-h-[44px] text-xs text-slate-800 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={donorAck}
                              onChange={(e) => setDonorAck(e.target.checked)}
                              className="mt-0.5 h-5 w-5 rounded border-slate-300 text-green-700"
                            />
                            <span>
                              I confirm the portions were handed over to the verified
                              organization representative.
                            </span>
                          </label>

                          <button
                            type="button"
                            onClick={() => {
                              const out = completeHandover(
                                selectedReservation.id,
                                donorAck,
                              );
                              setVerifyFeedback({ ok: out.ok, text: out.message });
                            }}
                            className="min-h-[44px] w-full px-4 py-2.5 text-sm font-semibold text-white bg-green-700 rounded-xl hover:bg-green-800 cursor-pointer"
                          >
                            Confirm handover
                          </button>
                        </div>
                      ) : (
                        <div className="bg-white border border-slate-200 rounded-xl p-3 text-sm text-slate-700">
                          Reservation status:{' '}
                          <span className="font-bold">
                            {RESERVATION_STATUS_LABELS[selectedReservation.status]}
                          </span>{' '}
                          (verification disabled).
                        </div>
                      )}

                      {verifyFeedback && (
                        <div
                          className={`rounded-xl p-3 border text-xs font-semibold flex items-center gap-2 ${
                            verifyFeedback.ok
                              ? 'bg-green-50 border-green-200 text-green-900'
                              : 'bg-red-50 border-red-200 text-red-900'
                          }`}
                        >
                          {verifyFeedback.ok ? (
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                          ) : (
                            <XCircle className="w-4 h-4 shrink-0" />
                          )}
                          <span>{verifyFeedback.text}</span>
                        </div>
                      )}
                    </>
                  ) : null}
                </div>
              </div>
            )}

            {/* Mock Event Log */}
            {donationEventLog.length > 0 && (
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <p className="text-xs font-semibold text-slate-700">
                  Mock Pickup Event Log (Demo data)
                </p>
                <ul className="space-y-1.5 text-xs text-slate-600">
                  {donationEventLog.slice(0, 8).map((ev) => (
                    <li
                      key={ev.id}
                      className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200"
                    >
                      <span>
                        <span className="font-semibold text-slate-800">
                          {ev.event_type}
                        </span>{' '}
                        — {ev.detail}
                      </span>
                      <span className="tabular-nums text-slate-500">
                        {formatIstDateTime(ev.created_at)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
