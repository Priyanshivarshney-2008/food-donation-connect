import { AlertTriangle, CheckCircle2, Clock, OctagonAlert } from 'lucide-react';
import type { Donation } from '../types/domain';
import type { FoodHandlingEvaluation } from '../utils/foodHandlingCheck';

export function FoodHandlingBadge({
  evaluation,
}: {
  evaluation: FoodHandlingEvaluation;
}) {
  if (evaluation.result === 'hold') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-red-100 text-red-900 border border-red-200">
        <OctagonAlert className="w-3.5 h-3.5 shrink-0" />
        <span>Do Not Distribute - Hold</span>
      </span>
    );
  }
  if (evaluation.result === 'review_required') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-100 text-amber-950 border border-amber-200">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        <span>Review Required</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-green-100 text-green-900 border border-green-200">
      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
      <span>No rule-based warning detected</span>
    </span>
  );
}

/**
 * Renders the stored publish-time safety_result on a donation.
 * Past donations show the stored result or "Not applicable" if expired/no active check applies.
 */
export function StoredSafetyBadge({
  donation,
  isPast,
}: {
  donation: Donation;
  isPast?: boolean;
}) {
  if (isPast && donation.status === 'expired' && donation.safety_warnings.length === 0) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>Not applicable (past)</span>
      </span>
    );
  }

  if (donation.safety_result === 'hold') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-red-100 text-red-900 border border-red-200">
        <OctagonAlert className="w-3.5 h-3.5 shrink-0" />
        <span>Do Not Distribute - Hold</span>
      </span>
    );
  }
  if (donation.safety_result === 'review_required') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-100 text-amber-950 border border-amber-200">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        <span>Review Required</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-green-100 text-green-900 border border-green-200">
      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
      <span>No rule-based warning detected</span>
    </span>
  );
}

export function buildStoredFoodHandlingEvaluation(
  donation: Donation,
  isPast: boolean,
): FoodHandlingEvaluation {
  if (isPast && donation.status === 'expired' && donation.safety_warnings.length === 0) {
    return {
      result: donation.safety_result,
      headline: 'Not applicable (past pickup deadline)',
      subline:
        'This listing has expired. At publish time, no rule-based warnings were detected (donor-declared, unverified).',
      warnings: [],
      guidanceFooter: 'General guidance (WHO/FDA/FSSAI), to be verified',
      serverNotice: 'Stored publish-time result. Final check runs server-side in Stage 3.',
    };
  }

  if (donation.safety_result === 'hold') {
    return {
      result: 'hold',
      headline: 'Do Not Distribute - Hold',
      subline:
        'Stored publish-time evaluation flagged critical rule conditions (donor-declared, unverified).',
      warnings: donation.safety_warnings,
      guidanceFooter: 'General guidance (WHO/FDA/FSSAI), to be verified',
      serverNotice: 'Stored publish-time result. Final check runs server-side in Stage 3.',
    };
  }

  if (donation.safety_result === 'review_required') {
    return {
      result: 'review_required',
      headline: 'Review Required',
      subline:
        'Important details needed donor/recipient review at publish time. All details are donor-declared and unverified.',
      warnings: donation.safety_warnings,
      guidanceFooter: 'General guidance (WHO/FDA/FSSAI), to be verified',
      serverNotice: 'Stored publish-time result. Final check runs server-side in Stage 3.',
    };
  }

  return {
    result: 'no_warning',
    headline: 'No rule-based warning detected',
    subline:
      'Does not guarantee safety. Stored at publish time; all details are donor-declared and unverified.',
    warnings: donation.safety_warnings,
    guidanceFooter: 'General guidance (WHO/FDA/FSSAI), to be verified',
    serverNotice: 'Stored publish-time result. Final check runs server-side in Stage 3.',
  };
}

export function FoodHandlingPanel({
  evaluation,
  compact = false,
  storedLabel,
}: {
  evaluation: FoodHandlingEvaluation;
  compact?: boolean;
  storedLabel?: string;
}) {
  const containerStyles =
    evaluation.result === 'hold'
      ? 'bg-red-50 border-red-200 text-red-950'
      : evaluation.result === 'review_required'
        ? 'bg-amber-50 border-amber-200 text-amber-950'
        : 'bg-green-50 border-green-200 text-green-950';

  const Icon =
    evaluation.result === 'hold'
      ? OctagonAlert
      : evaluation.result === 'review_required'
        ? AlertTriangle
        : CheckCircle2;

  return (
    <section
      aria-label="Food Handling Check"
      className={`border rounded-2xl p-4 sm:p-5 space-y-3 ${containerStyles}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <Icon className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="text-xs font-semibold uppercase tracking-wide opacity-80">
              {storedLabel ?? 'Food Handling Check'}
            </p>
            <h3 className="text-base font-bold leading-snug">
              {evaluation.headline}
            </h3>
            <p className="text-xs sm:text-sm leading-relaxed">
              {evaluation.subline}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-white/80 text-slate-800 border border-slate-200">
          Demo data
        </span>
      </div>

      {evaluation.warnings.length > 0 && (
        <ul className="space-y-2 bg-white/85 border border-black/10 rounded-xl p-3 text-xs sm:text-sm text-slate-800">
          {evaluation.warnings.map((w) => (
            <li key={w.rule_id} className="flex items-start gap-2">
              <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white text-[11px] font-semibold shrink-0 tabular-nums">
                {w.rule_id}
              </span>
              <span>{w.reason}</span>
            </li>
          ))}
        </ul>
      )}

      {!compact && (
        <div className="text-xs opacity-90 space-y-0.5 pt-1 border-t border-black/10">
          <p className="font-medium">{evaluation.guidanceFooter}</p>
          <p>{evaluation.serverNotice}</p>
        </div>
      )}
    </section>
  );
}
