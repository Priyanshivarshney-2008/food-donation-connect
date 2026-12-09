import { CheckCircle2, Clock, PlusCircle, QrCode, ShieldCheck, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { StoredSafetyBadge } from '../components/FoodHandlingPanel';
import { QrPassportCard } from '../components/QrPassportCard';
import { useStage2App } from '../context/Stage2AppContext';
import type { Donation } from '../types/domain';
import {
  computeRemainingPortions,
  DIET_TYPE_LABELS,
  DONATION_STATUS_LABELS,
  FOOD_CATEGORY_META,
} from '../utils/formatters';
import { UI_COPY } from '../utils/i18n';
import { formatCountdown, formatIstDateTime } from '../utils/time';

export function MyDonationsPage() {
  const {
    nowMs,
    language,
    currentProfile,
    donations,
    reservations,
    navigateTo,
    markMilestone,
  } = useStage2App();

  const copy = UI_COPY[language];
  const [qrModalDonation, setQrModalDonation] = useState<Donation | null>(null);

  const myDonations = useMemo(() => {
    if (!currentProfile || currentProfile.role !== 'donor') return [];
    return donations.filter((d) => d.donor_id === currentProfile.id);
  }, [donations, currentProfile]);

  if (!currentProfile || currentProfile.role !== 'donor') {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-10 pb-36 md:pb-24">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
          <h1 className="text-xl font-bold text-slate-900">
            Donor Account Required
          </h1>
          <p className="text-sm text-slate-600">
            Switch to the donor persona (GLA Central Canteen) in Demo controls to
            manage your donations, verify pickup codes, and view QR Food Passports.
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
              Switch Persona
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 pb-36 md:pb-24">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-200">
              Demo data
            </span>
            <span className="text-xs text-slate-500">
              {currentProfile.canteen_name || currentProfile.name}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            {copy.myDonationsTitle}
          </h1>
          <p className="text-sm text-slate-600">
            Track portions remaining, verify organization pickup codes, and open QR
            Food Passports for your active and past surplus offers.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigateTo('offer')}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-green-700 rounded-xl hover:bg-green-800 whitespace-nowrap cursor-pointer"
        >
          <PlusCircle className="w-4 h-4" />
          <span>{copy.offerNav}</span>
        </button>
      </div>

      {myDonations.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-4">
          <h2 className="text-lg font-bold text-slate-900">
            No donations published yet
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Publish surplus canteen meals so verified recipient organizations can
            reserve portions and collect them before the deadline.
          </p>
          <button
            type="button"
            onClick={() => navigateTo('offer')}
            className="min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-green-700 rounded-xl hover:bg-green-800 cursor-pointer"
          >
            Offer Surplus Food
          </button>
        </section>
      ) : (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {myDonations.map((donation) => {
            const remaining = computeRemainingPortions(donation, reservations);
            const pctLeft = Math.round((remaining / donation.portions) * 100);
            const donationReservations = reservations.filter(
              (r) => r.donation_id === donation.id,
            );
            const isPast =
              donation.status === 'completed' ||
              donation.status === 'expired' ||
              new Date(donation.pickup_end).getTime() <= nowMs;
            const countdown = formatCountdown(donation.pickup_end, nowMs);
            const categoryMeta = FOOD_CATEGORY_META[donation.food_category];

            return (
              <article
                key={donation.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-xs"
              >
                <div className="space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                      <span className="text-lg" aria-hidden="true">
                        {categoryMeta.emoji}
                      </span>
                      <span>
                        {language === 'hi'
                          ? categoryMeta.labelHi
                          : categoryMeta.label}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{DIET_TYPE_LABELS[donation.diet_type]}</span>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                        donation.status === 'available' ||
                        donation.status === 'completed'
                          ? 'bg-green-100 text-green-900 border-green-200'
                          : donation.status === 'expired'
                            ? 'bg-red-100 text-red-900 border-red-200'
                            : 'bg-amber-100 text-amber-900 border-amber-200'
                      }`}
                    >
                      {donation.status === 'completed' && (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>{DONATION_STATUS_LABELS[donation.status]}</span>
                    </span>
                  </div>

                  <div className="space-y-1">
                    <h2 className="text-lg font-bold text-slate-900 leading-snug">
                      {donation.food}
                    </h2>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 tabular-nums">
                      <span className="font-semibold text-slate-800">
                        {donationReservations.length} reservation
                        {donationReservations.length === 1 ? '' : 's'}
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        {isPast
                          ? `Ended (${formatIstDateTime(donation.pickup_end)})`
                          : `Pickup closes in ${countdown.label}`}
                      </span>
                    </div>
                  </div>

                  {/* Portions Bar */}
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
                        className={`h-full rounded-full transition-all ${
                          isPast ? 'bg-slate-400' : 'bg-green-600'
                        }`}
                        style={{ width: `${pctLeft}%` }}
                      />
                    </div>
                  </div>

                  {/* Stored Publish-Time Safety Result */}
                  <div className="flex flex-wrap items-center gap-2">
                    <StoredSafetyBadge donation={donation} isPast={isPast} />
                    <span className="text-[11px] text-slate-500">
                      Stored at publish (donor-declared)
                    </span>
                  </div>
                </div>

                {/* Three Required Visible Buttons */}
                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => navigateTo('details', donation.id, 'verify')}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-green-700 rounded-xl hover:bg-green-800 transition-colors cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>Verify pickup</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      markMilestone('step5QrPassportViewed');
                      setQrModalDonation(donation);
                    }}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-900 bg-amber-100 border border-amber-200 rounded-xl hover:bg-amber-200 transition-colors cursor-pointer"
                  >
                    <QrCode className="w-4 h-4 shrink-0" />
                    <span>Show QR Passport</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateTo('details', donation.id, 'top')}
                    className="min-h-[44px] inline-flex items-center justify-center px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-800 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors cursor-pointer"
                  >
                    View details
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* QR Food Passport Modal */}
      {qrModalDonation && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="QR Food Passport"
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="relative max-w-2xl w-full bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-5 pt-4 pb-1">
              <span className="text-xs font-semibold text-slate-500">
                Donor Tray Passport Preview
              </span>
              <button
                type="button"
                onClick={() => setQrModalDonation(null)}
                aria-label="Close QR Passport modal"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-2 pb-2">
              <QrPassportCard
                donation={qrModalDonation}
                sourceName={
                  currentProfile.canteen_name || currentProfile.name
                }
              />
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
