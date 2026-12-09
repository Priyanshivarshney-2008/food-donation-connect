import {
  ArrowUpDown,
  BarChart3,
  Clock,
  Minus,
  PackageCheck,
  Plus,
  PlusCircle,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { StoredSafetyBadge } from '../components/FoodHandlingPanel';
import { useStage2App } from '../context/Stage2AppContext';
import type { DietType, Donation, FoodCategory } from '../types/domain';
import {
  computeRemainingPortions,
  DIET_TYPE_LABELS,
  DONATION_STATUS_LABELS,
  FOOD_CATEGORY_META,
  getAllergenChips,
  isDonationActive,
  STORAGE_CONDITION_LABELS,
} from '../utils/formatters';
import { UI_COPY } from '../utils/i18n';
import { formatCountdown, formatIstDateTime, getIstDateKey } from '../utils/time';

export function AvailableDonationsPage() {
  const {
    nowMs,
    language,
    isSkeletonLoading,
    currentProfile,
    currentOrganization,
    donations,
    reservations,
    getPublicActor,
    navigateTo,
    reserveDonation,
  } = useStage2App();

  const copy = UI_COPY[language];
  const [searchQuery, setSearchQuery] = useState('');
  const [dietFilter, setDietFilter] = useState<'all' | DietType>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | FoodCategory>('all');
  const [sortEndingSoon, setSortEndingSoon] = useState(true);

  const [modalDonation, setModalDonation] = useState<Donation | null>(null);
  const [portionsInput, setPortionsInput] = useState(1);
  const [acknowledged, setAcknowledged] = useState(false);

  const activeDonations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = donations
      .filter((d) => isDonationActive(d, nowMs))
      .filter((d) => (dietFilter === 'all' ? true : d.diet_type === dietFilter))
      .filter((d) =>
        categoryFilter === 'all' ? true : d.food_category === categoryFilter,
      )
      .filter((d) => {
        if (!q) return true;
        const donor = getPublicActor(d.donor_id);
        const donorLabel =
          `${donor?.canteen_name ?? ''} ${donor?.name ?? ''}`.toLowerCase();
        return (
          d.food.toLowerCase().includes(q) ||
          FOOD_CATEGORY_META[d.food_category].label.toLowerCase().includes(q) ||
          donorLabel.includes(q)
        );
      });

    if (sortEndingSoon) {
      return [...list].sort(
        (a, b) =>
          new Date(a.pickup_end).getTime() - new Date(b.pickup_end).getTime(),
      );
    }
    return list;
  }, [
    donations,
    nowMs,
    searchQuery,
    dietFilter,
    categoryFilter,
    sortEndingSoon,
    getPublicActor,
  ]);

  const totalPortionsAvailable = useMemo(
    () =>
      donations
        .filter((d) => isDonationActive(d, nowMs))
        .reduce(
          (sum, d) => sum + computeRemainingPortions(d, reservations),
          0,
        ),
    [donations, reservations, nowMs],
  );

  const pickupsTodayCount = useMemo(() => {
    const todayIst = getIstDateKey(nowMs);
    return reservations.filter(
      (r) =>
        getIstDateKey(r.created_at) === todayIst &&
        (r.status === 'reserved' ||
          r.status === 'picked_up' ||
          r.status === 'completed'),
    ).length;
  }, [reservations, nowMs]);

  const openReserveModal = (donation: Donation) => {
    const rem = computeRemainingPortions(donation, reservations);
    setModalDonation(donation);
    setPortionsInput(Math.min(5, Math.max(1, rem)));
    setAcknowledged(false);
  };

  const handleConfirmReservation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalDonation) return;
    const res = reserveDonation(modalDonation.id, portionsInput, acknowledged);
    if (res.ok) {
      setModalDonation(null);
    }
  };

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 pb-36 md:pb-24">
      {/* Role-Specific Home Hero */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-200">
                Demo data
              </span>
              <span className="text-xs font-medium text-slate-500">
                All times in Asia/Kolkata (IST)
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
              {currentProfile?.role === 'donor'
                ? copy.heroDonor
                : currentProfile?.role === 'organization'
                  ? copy.heroOrg
                  : copy.heroGuest}
            </h1>
          </div>

          {/* Stat Chips */}
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="bg-green-50 border border-green-200 rounded-2xl px-4 py-2.5">
              <p className="text-[11px] font-medium text-green-900">
                {copy.portionsAvailable}
              </p>
              <p className="text-xl font-bold text-green-800 tabular-nums">
                {totalPortionsAvailable}
              </p>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-2.5">
              <p className="text-[11px] font-medium text-slate-600">
                {copy.pickupsToday}
              </p>
              <p className="text-xl font-bold text-slate-900 tabular-nums">
                {pickupsTodayCount}
              </p>
            </div>
          </div>
        </div>

        {/* 3 Big Action Buttons per Role */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {currentProfile?.role === 'donor' ? (
            <>
              <button
                type="button"
                onClick={() => navigateTo('offer')}
                className="min-h-[48px] flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-green-700 text-white text-sm font-semibold hover:bg-green-800 transition-colors cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" />
                <span>{copy.donorAction1}</span>
              </button>
              <button
                type="button"
                onClick={() => navigateTo('my-donations')}
                className="min-h-[48px] flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <PackageCheck className="w-4 h-4" />
                <span>{copy.donorAction2}</span>
              </button>
              <button
                type="button"
                onClick={() => navigateTo('impact')}
                className="min-h-[48px] flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-slate-100 text-slate-800 text-sm font-semibold hover:bg-slate-200 transition-colors cursor-pointer"
              >
                <BarChart3 className="w-4 h-4" />
                <span>{copy.donorAction3}</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setDietFilter('all');
                  setCategoryFilter('all');
                }}
                className="min-h-[48px] flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-green-700 text-white text-sm font-semibold hover:bg-green-800 transition-colors cursor-pointer"
              >
                <Search className="w-4 h-4" />
                <span>{copy.orgAction1}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  navigateTo(
                    currentProfile?.role === 'organization'
                      ? 'my-pickups'
                      : 'auth',
                  )
                }
                className="min-h-[48px] flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <PackageCheck className="w-4 h-4" />
                <span>
                  {currentProfile?.role === 'organization'
                    ? copy.orgAction2
                    : 'Sign In / Switch Persona'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => navigateTo('impact')}
                className="min-h-[48px] flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-slate-100 text-slate-800 text-sm font-semibold hover:bg-slate-200 transition-colors cursor-pointer"
              >
                <BarChart3 className="w-4 h-4" />
                <span>{copy.orgAction3}</span>
              </button>
            </>
          )}
        </div>
      </section>

      {/* Non-Certification Disclaimer */}
      <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 flex items-start gap-3 text-xs sm:text-sm text-slate-700">
        <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <p>
          <span className="font-semibold text-slate-900">
            General guidance, does not certify food safety.
          </span>{' '}
          All food, storage, temperature, and allergen information is
          donor-declared and unverified.
        </p>
      </div>

      {/* Unverified Organization Banner */}
      {currentProfile?.role === 'organization' && !currentOrganization?.verified && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3.5 text-sm text-amber-950">
          <span className="font-semibold">Verification pending:</span> New
          organizations require verification before claiming surplus food. You can
          browse listings now, while Reserve remains disabled.
        </div>
      )}

      {/* Search, Diet, Category, Ending Soon Sort */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search food, category, or canteen..."
              className="min-h-[44px] w-full pl-10 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-green-700"
            />
          </div>

          <select
            aria-label="Filter by food category"
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as 'all' | FoodCategory)
            }
            className="min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-green-700"
          >
            <option value="all">All Categories</option>
            {Object.entries(FOOD_CATEGORY_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.emoji} {meta.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setSortEndingSoon((v) => !v)}
            className={`min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
              sortEndingSoon
                ? 'bg-green-50 border-green-300 text-green-900'
                : 'bg-slate-50 border-slate-300 text-slate-700'
            }`}
          >
            <ArrowUpDown className="w-4 h-4" />
            <span>{copy.endingSoon}</span>
          </button>
        </div>

        <div
          role="group"
          aria-label="Filter by diet type"
          className="flex flex-wrap items-center gap-1.5"
        >
          {(['all', 'veg', 'jain', 'non_veg', 'other'] as const).map((diet) => (
            <button
              key={diet}
              type="button"
              onClick={() => setDietFilter(diet)}
              className={`min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap cursor-pointer ${
                dietFilter === diet
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {diet === 'all' ? 'All Diets' : DIET_TYPE_LABELS[diet]}
            </button>
          ))}
        </div>
      </section>

      {/* Listings Grid or Skeletons / Empty State */}
      {isSkeletonLoading ? (
        <section
          aria-label="Loading donations"
          className="grid grid-cols-1 lg:grid-cols-2 gap-5"
        >
          {[1, 2].map((n) => (
            <div
              key={n}
              className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 animate-pulse"
            >
              <div className="h-4 w-1/2 bg-slate-200 rounded" />
              <div className="h-6 w-3/4 bg-slate-200 rounded" />
              <div className="h-3 w-full bg-slate-100 rounded" />
              <div className="h-10 w-full bg-slate-100 rounded-xl" />
            </div>
          ))}
        </section>
      ) : activeDonations.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-4">
          <h2 className="text-lg font-bold text-slate-900">
            No active surplus donations right now
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Only available or partially reserved items with a future pickup
            deadline are shown here. Expired items are automatically excluded.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            {(searchQuery || dietFilter !== 'all' || categoryFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setDietFilter('all');
                  setCategoryFilter('all');
                }}
                className="min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-green-700 rounded-xl hover:bg-green-800 cursor-pointer"
              >
                Clear All Filters
              </button>
            )}
            {currentProfile?.role === 'donor' && (
              <button
                type="button"
                onClick={() => navigateTo('offer')}
                className="min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 cursor-pointer"
              >
                Offer Surplus Food
              </button>
            )}
          </div>
        </section>
      ) : (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {activeDonations.map((donation) => {
            const donor = getPublicActor(donation.donor_id);
            const remaining = computeRemainingPortions(donation, reservations);
            const pctLeft = Math.round((remaining / donation.portions) * 100);
            const countdown = formatCountdown(donation.pickup_end, nowMs);
            const allergenInfo = getAllergenChips(donation);
            const categoryMeta = FOOD_CATEGORY_META[donation.food_category];

            const countdownColor =
              countdown.urgency === 'critical'
                ? 'text-red-700 bg-red-50 border-red-200'
                : countdown.urgency === 'soon'
                  ? 'text-amber-900 bg-amber-50 border-amber-200'
                  : 'text-emerald-900 bg-emerald-50 border-emerald-200';

            const orgReservation =
              currentProfile?.role === 'organization'
                ? reservations.find(
                    (r) =>
                      r.donation_id === donation.id &&
                      r.organization_id === currentProfile.id &&
                      (r.status === 'reserved' ||
                        r.status === 'picked_up' ||
                        r.status === 'completed'),
                  )
                : undefined;

            return (
              <article
                key={donation.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-xs"
              >
                <div className="space-y-3.5">
                  {/* Top Row: Category Emoji + Status Badge + Demo Badge */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                      <span className="text-lg" aria-hidden="true">
                        {categoryMeta.emoji}
                      </span>
                      <span>
                        {language === 'hi' ? categoryMeta.labelHi : categoryMeta.label}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{DIET_TYPE_LABELS[donation.diet_type]}</span>
                    </div>

                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                        donation.status === 'available'
                          ? 'bg-green-100 text-green-900 border-green-200'
                          : 'bg-amber-100 text-amber-900 border-amber-200'
                      }`}
                    >
                      {DONATION_STATUS_LABELS[donation.status]}
                    </span>
                  </div>

                  {/* Title & Source */}
                  <div className="space-y-1">
                    <h2 className="text-lg font-bold text-slate-900 leading-snug">
                      {donation.food}
                    </h2>
                    <p className="text-xs text-slate-500">
                      From{' '}
                      <span className="font-semibold text-slate-700">
                        {donor?.canteen_name || donor?.name || 'Registered Donor'}
                      </span>{' '}
                      · {STORAGE_CONDITION_LABELS[donation.storage_condition]}
                    </p>
                  </div>

                  {/* Portions Progress Bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800 tabular-nums">
                        {remaining} of {donation.portions} left
                      </span>
                      <span className="text-slate-500 tabular-nums">
                        {pctLeft}% remaining
                      </span>
                    </div>
                    <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-green-600 rounded-full transition-all"
                        style={{ width: `${pctLeft}%` }}
                      />
                    </div>
                  </div>

                  {/* Live Countdown */}
                  <div
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold tabular-nums ${countdownColor}`}
                  >
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>Pickup closes in {countdown.label}</span>
                    <span className="opacity-75 font-normal">
                      ({formatIstDateTime(donation.pickup_end)})
                    </span>
                  </div>

                  {/* Allergen Chips & Food Handling Check Badge */}
                  <div className="space-y-2 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {allergenInfo.chips.map((chip) => (
                        <span
                          key={chip}
                          className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium border ${
                            allergenInfo.isMissing
                              ? 'bg-amber-50 text-amber-950 border-amber-200'
                              : 'bg-slate-50 text-slate-700 border-slate-200'
                          }`}
                        >
                          {allergenInfo.isMissing ? chip : `Allergen: ${chip}`}
                        </span>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <StoredSafetyBadge donation={donation} />
                      <span className="text-[11px] text-slate-500">
                        Stored at publish (donor-declared)
                      </span>
                    </div>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => navigateTo('details', donation.id)}
                    className="min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-800 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors cursor-pointer"
                  >
                    {copy.detailsBtn}
                  </button>

                  {currentProfile?.role === 'organization' ? (
                    orgReservation ? (
                      <button
                        type="button"
                        onClick={() => navigateTo('my-pickups')}
                        className="min-h-[44px] px-4 py-2 text-sm font-semibold text-green-900 bg-green-50 border border-green-200 rounded-xl hover:bg-green-100 transition-colors cursor-pointer"
                      >
                        Reserved ({orgReservation.portions_requested}) · My Pickups
                      </button>
                    ) : currentOrganization?.verified ? (
                      <button
                        type="button"
                        disabled={remaining <= 0}
                        onClick={() => openReserveModal(donation)}
                        className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-green-700 rounded-xl hover:bg-green-800 disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors cursor-pointer"
                      >
                        {copy.reserveBtn}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="min-h-[44px] px-4 py-2 text-sm font-semibold text-amber-950 bg-amber-100 border border-amber-200 rounded-xl cursor-not-allowed"
                      >
                        {copy.verificationPending}
                      </button>
                    )
                  ) : !currentProfile ? (
                    <button
                      type="button"
                      onClick={() => navigateTo('auth')}
                      className="min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 cursor-pointer"
                    >
                      Sign In
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Reserve Modal with Portion Stepper & Mandatory Responsibility Acknowledgement */}
      {modalDonation && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reserve-modal-heading"
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div className="bg-white border border-slate-200 rounded-t-3xl sm:rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-xl">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="reserve-modal-heading"
                  className="text-lg font-bold text-slate-900"
                >
                  Reserve Portions
                </h2>
                <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-100 text-amber-900 border border-amber-200">
                  Demo data
                </span>
              </div>
              <p className="text-sm text-slate-600">{modalDonation.food}</p>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs text-slate-700 space-y-1">
              <p className="font-semibold text-slate-900">
                {getAllergenChips(modalDonation).summary}
              </p>
              <p>
                Pickup closes: {formatIstDateTime(modalDonation.pickup_end)} ·{' '}
                {STORAGE_CONDITION_LABELS[modalDonation.storage_condition]}
              </p>
            </div>

            <form onSubmit={handleConfirmReservation} className="space-y-4">
              {(() => {
                const maxPortions = computeRemainingPortions(
                  modalDonation,
                  reservations,
                );
                return (
                  <div className="space-y-1.5">
                    <label className="block text-sm font-semibold text-slate-800">
                      Select Portions (1 to {maxPortions} remaining)
                    </label>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        aria-label="Decrease portions"
                        onClick={() =>
                          setPortionsInput((p) => Math.max(1, p - 1))
                        }
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-300 bg-white hover:bg-slate-50 cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>

                      <input
                        type="number"
                        min={1}
                        max={maxPortions}
                        value={portionsInput}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          if (Number.isFinite(val)) {
                            setPortionsInput(
                              Math.min(maxPortions, Math.max(1, Math.round(val))),
                            );
                          }
                        }}
                        className="min-h-[44px] w-24 text-center border border-slate-300 rounded-xl text-base font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-green-700"
                      />

                      <button
                        type="button"
                        aria-label="Increase portions"
                        onClick={() =>
                          setPortionsInput((p) => Math.min(maxPortions, p + 1))
                        }
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-300 bg-white hover:bg-slate-50 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })()}

              <label className="flex items-start gap-3 min-h-[44px] p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={acknowledged}
                  onChange={(e) => setAcknowledged(e.target.checked)}
                  className="mt-0.5 h-5 w-5 rounded border-slate-300 text-green-700 focus:ring-green-700 shrink-0"
                />
                <span>
                  I acknowledge the donor-declared allergen details, pickup
                  deadline, and food-handling responsibility upon pickup (general
                  guidance, does not certify food safety).
                </span>
              </label>

              <div className="flex items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setModalDonation(null)}
                  className="min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-green-700 rounded-xl hover:bg-green-800 cursor-pointer"
                >
                  Confirm Reservation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
