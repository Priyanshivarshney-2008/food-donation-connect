import { ArrowLeft, QrCode, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import type { PassportData } from '../types/domain';
import {
  DIET_TYPE_LABELS,
  DONATION_STATUS_LABELS,
  FOOD_CATEGORY_META,
  getAllergenChips,
} from '../utils/formatters';
import { formatIstDateTime } from '../utils/time';

/**
 * Public read-only /passport/:token page fetching GET /api/passport/:token.
 * Displays strictly non-PII food passport details and never mutates any status.
 */
export function PassportPage() {
  const { passportToken, fetchPassport, navigateTo } = useApp();
  const [loading, setLoading] = useState(true);
  const [passport, setPassport] = useState<PassportData | null>(null);

  useEffect(() => {
    let active = true;
    if (!passportToken) {
      setPassport(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    fetchPassport(passportToken).then((data) => {
      if (!active) return;
      setPassport(data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [passportToken, fetchPassport]);

  if (loading) {
    return (
      <main className="max-w-xl mx-auto px-4 py-12 pb-28 md:pb-20">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 space-y-4 animate-pulse">
          <div className="h-5 w-1/3 bg-slate-200 rounded" />
          <div className="h-7 w-2/3 bg-slate-200 rounded" />
          <div className="h-24 w-full bg-slate-100 rounded-xl" />
        </div>
      </main>
    );
  }

  if (!passport) {
    return (
      <main className="max-w-xl mx-auto px-4 py-12 pb-28 md:pb-20">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
          <h1 className="text-xl font-bold text-slate-900">
            Food Passport Not Found
          </h1>
          <p className="text-sm text-slate-600">
            No surplus food batch matched passport token{' '}
            <span className="font-semibold">{passportToken ?? 'unknown'}</span>.
          </p>
          <button
            type="button"
            onClick={() => navigateTo('available')}
            className="min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-green-700 rounded-xl cursor-pointer"
          >
            Back to Available Donations
          </button>
        </div>
      </main>
    );
  }

  const allergens = getAllergenChips({
    allergens: passport.allergens,
    allergens_none_declared: passport.allergens_none_declared,
  });

  return (
    <main className="max-w-xl mx-auto px-4 py-8 space-y-5 pb-28 md:pb-20">
      <button
        type="button"
        onClick={() => navigateTo('available')}
        className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Available Donations</span>
      </button>

      <article className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-green-800 font-bold text-sm">
            <QrCode className="w-4 h-4" />
            <span>Food Passport (Read-Only)</span>
          </div>
          <span className="px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-green-50 text-green-900 border border-green-200">
            Public Tray Label
          </span>
        </div>

        <div className="space-y-1">
          <p className="text-xs font-semibold text-slate-500">
            {FOOD_CATEGORY_META[passport.food_category].emoji}{' '}
            {FOOD_CATEGORY_META[passport.food_category].label} ·{' '}
            {DIET_TYPE_LABELS[passport.diet_type]}
          </p>
          <h1 className="text-2xl font-bold text-slate-900 leading-snug">
            {passport.food}
          </h1>
        </div>

        <dl className="divide-y divide-slate-100 border-y border-slate-100 text-sm">
          <div className="py-3 flex justify-between gap-4">
            <dt className="text-slate-500">Source canteen</dt>
            <dd className="font-semibold text-slate-900 text-right">
              {passport.canteen_name}
            </dd>
          </div>
          <div className="py-3 flex justify-between gap-4">
            <dt className="text-slate-500">Preparation time (IST)</dt>
            <dd className="font-semibold text-slate-900 tabular-nums text-right">
              {formatIstDateTime(passport.prepared_at)}
            </dd>
          </div>
          <div className="py-3 flex justify-between gap-4">
            <dt className="text-slate-500">Pickup deadline (IST)</dt>
            <dd className="font-semibold text-slate-900 tabular-nums text-right">
              {formatIstDateTime(passport.pickup_end)}
            </dd>
          </div>
          <div className="py-3 flex justify-between gap-4">
            <dt className="text-slate-500">Status</dt>
            <dd className="font-semibold text-slate-900 text-right">
              {DONATION_STATUS_LABELS[passport.status]}
            </dd>
          </div>
        </dl>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-700">
            Donor-declared allergens
          </p>
          <div className="flex flex-wrap gap-1.5">
            {allergens.chips.map((chip) => (
              <span
                key={chip}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                  allergens.isMissing
                    ? 'bg-amber-50 text-amber-950 border-amber-200'
                    : 'bg-slate-50 text-slate-800 border-slate-200'
                }`}
              >
                {chip}
              </span>
            ))}
          </div>
        </div>

        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-amber-950">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">
              General guidance, does not certify food safety.
            </p>
            <p>
              All information is donor-declared and unverified. No phone, email,
              or recipient data is exposed on this page.
            </p>
          </div>
        </div>
      </article>
    </main>
  );
}
