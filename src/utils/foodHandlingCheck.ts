import type {
  FoodCategory,
  SafetyResult,
  SafetyWarningItem,
  StorageCondition,
} from '../types/domain';
import { getIstDateKey } from './time';

export interface FoodHandlingInput {
  food_category: FoodCategory;
  prepared_at: string;
  pickup_end: string;
  storage_condition: StorageCondition;
  room_temp_minutes: number | null;
  kept_continuously_cold: boolean | null;
  ambient_temp_c: number | null;
  allergens: string | null;
  allergens_none_declared: boolean;
  handling_notes: string | null;
}

export interface FoodHandlingEvaluation {
  result: SafetyResult;
  headline: string;
  subline: string;
  warnings: SafetyWarningItem[];
  guidanceFooter: string;
  serverNotice: string;
}

const NON_COOKED_PERISHABLE_CATEGORIES: FoodCategory[] = [
  'dairy_sweets',
  'fruits_salads',
  'rice_breads_bakery',
  'beverages',
  'other',
];

function hasPackagedExpiryConfirmation(notes: string | null): boolean {
  if (!notes) return false;
  const lower = notes.toLowerCase();
  return (
    lower.includes('best before') ||
    lower.includes('use by') ||
    lower.includes('expiry') ||
    lower.includes('expires') ||
    lower.includes('exp ') ||
    lower.includes('exp:')
  );
}

/**
 * Single source of truth for Food Handling Check rules (FHC-01 to FHC-08).
 * Amendment applied: FHC-07 (responsibility checkbox) is form validation,
 * not a hold rule here. Date comparisons use Asia/Kolkata.
 */
export function evaluateFoodHandlingCheck(
  input: FoodHandlingInput,
  nowMs: number,
): FoodHandlingEvaluation {
  const warnings: SafetyWarningItem[] = [];

  const prepMs = new Date(input.prepared_at).getTime();
  const endMs = new Date(input.pickup_end).getTime();
  const validDates = !Number.isNaN(prepMs) && !Number.isNaN(endMs);
  const windowMs = validDates ? endMs - prepMs : 0;

  // FHC-01: Future prep time, past/current pickup deadline, or deadline <= prep time
  if (!validDates || prepMs > nowMs || endMs <= nowMs || endMs <= prepMs) {
    warnings.push({
      rule_id: 'FHC-01',
      outcome: 'hold',
      reason:
        'Preparation time cannot be in the future, and pickup deadline must be in the future and later than preparation time.',
    });
  }

  // FHC-02A: Donor-declared cumulative room-temp exposure > 120 minutes
  if (input.room_temp_minutes !== null && input.room_temp_minutes > 120) {
    warnings.push({
      rule_id: 'FHC-02A',
      outcome: 'hold',
      reason:
        'Donor-declared room-temperature exposure exceeds 120 minutes (2 hours).',
    });
  }

  // FHC-02B: Incomplete room-temp or continuous cold handling history
  const roomTempMissingOver2h =
    input.storage_condition === 'room_temperature' &&
    input.room_temp_minutes === null &&
    validDates &&
    windowMs > 120 * 60_000;

  const refrigeratedMissingColdHistory =
    input.storage_condition === 'refrigerated' &&
    (input.kept_continuously_cold === null ||
      (input.kept_continuously_cold === false && input.room_temp_minutes === null));

  if (roomTempMissingOver2h || refrigeratedMissingColdHistory) {
    warnings.push({
      rule_id: 'FHC-02B',
      outcome: 'review_required',
      reason:
        'Handling history is incomplete. Enter cumulative room-temperature minutes or confirm whether cold storage was continuous (donor-declared, unverified).',
    });
  }

  // FHC-03: Room temperature with donor-declared ambient_temp_c > 32.0 C (1-hour rule)
  if (
    input.storage_condition === 'room_temperature' &&
    input.ambient_temp_c !== null &&
    input.ambient_temp_c > 32.0
  ) {
    if (input.room_temp_minutes === null) {
      warnings.push({
        rule_id: 'FHC-03',
        outcome: 'review_required',
        reason:
          'Ambient temperature exceeds 32°C and room-temperature minutes are missing. Enter cumulative room-temperature minutes to evaluate the 60-minute limit.',
      });
    } else if (input.room_temp_minutes > 60) {
      warnings.push({
        rule_id: 'FHC-03',
        outcome: 'hold',
        reason:
          'Donor-declared room-temperature exposure exceeds 60 minutes while ambient temperature is above 32°C.',
      });
    }
  }

  // FHC-04: Unknown or other storage condition (FSSAI <= 7°C vs WHO < 5°C; hot >= 60°C)
  if (input.storage_condition === 'unknown' || input.storage_condition === 'other') {
    warnings.push({
      rule_id: 'FHC-04',
      outcome: 'review_required',
      reason:
        'Storage condition is unspecified or non-standard. General cold-chain guidance specifies <= 7°C (or preferably < 5°C for cooked/perishable items), or hot holding >= 60°C.',
    });
  }

  // FHC-05A: Cooked meals & curries refrigerated 72h-96h (review) or >96h (hold)
  if (
    input.food_category === 'cooked_meals_curries' &&
    input.storage_condition === 'refrigerated' &&
    validDates
  ) {
    const hours = windowMs / 3_600_000;
    if (hours > 96) {
      warnings.push({
        rule_id: 'FHC-05A',
        outcome: 'hold',
        reason:
          'Window exceeds 96 hours (4 days) for refrigerated cooked meals. General guidance is not a shelf-life guarantee.',
      });
    } else if (hours > 72) {
      warnings.push({
        rule_id: 'FHC-05A',
        outcome: 'review_required',
        reason:
          'Window is between 72 and 96 hours for refrigerated cooked meals. Verify continuous cold holding and remaining shelf life before handover.',
      });
    }
  }

  // FHC-05B: Non-cooked perishable categories crossing IST calendar day, or packaged items lacking expiry note
  if (validDates) {
    const prepIstDay = getIstDateKey(prepMs);
    const endIstDay = getIstDateKey(endMs);

    const crossesDayRefrigerated =
      NON_COOKED_PERISHABLE_CATEGORIES.includes(input.food_category) &&
      input.storage_condition === 'refrigerated' &&
      endIstDay > prepIstDay;

    const packagedLacksExpiry =
      input.food_category === 'snacks_dry_packaged' &&
      !hasPackagedExpiryConfirmation(input.handling_notes);

    if (crossesDayRefrigerated || packagedLacksExpiry) {
      warnings.push({
        rule_id: 'FHC-05B',
        outcome: 'review_required',
        reason:
          input.food_category === 'snacks_dry_packaged'
            ? 'Packaged items require Best-Before / Use-By confirmation in handling notes; cooked-leftover timelines do not apply.'
            : 'Cooked-leftover timelines do not apply universally to dairy, cut fruits/salads, bakery, or beverages held across days. Manually verify item-specific shelf life.',
      });
    }
  }

  // FHC-06: Missing allergen declaration
  const allergenBlank = (input.allergens?.trim() ?? '') === '';
  if (!input.allergens_none_declared && allergenBlank) {
    warnings.push({
      rule_id: 'FHC-06',
      outcome: 'review_required',
      reason:
        'Allergen information not specified. Blank entries are never treated as allergen-free.',
    });
  }

  // Overall outcome precedence: hold > review_required > no_warning (FHC-08)
  const hasHold = warnings.some((w) => w.outcome === 'hold');
  const hasReview = warnings.some((w) => w.outcome === 'review_required');

  let result: SafetyResult = 'no_warning';
  let headline = 'No rule-based warning detected';
  let subline =
    'Does not guarantee safety. All details are donor-declared and unverified.';

  if (hasHold) {
    result = 'hold';
    headline = 'Do Not Distribute - Hold';
    subline =
      'One or more critical rule conditions were triggered. Publishing is blocked until corrected.';
  } else if (hasReview) {
    result = 'review_required';
    headline = 'Review Required';
    subline =
      'Important details need donor/recipient review before collection. All details are donor-declared and unverified.';
  }

  return {
    result,
    headline,
    subline,
    warnings,
    guidanceFooter: 'General guidance (WHO/FDA/FSSAI), to be verified',
    serverNotice: 'Evaluated using shared Food Handling Check rules (server-enforced).',
  };
}
