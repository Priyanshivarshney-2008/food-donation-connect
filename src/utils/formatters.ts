import type {
  DietType,
  DonationStatus,
  FoodCategory,
  ReservationStatus,
  StorageCondition,
} from '../types/domain';

export const FOOD_CATEGORY_META: Record<
  FoodCategory,
  { label: string; labelHi: string; emoji: string }
> = {
  cooked_meals_curries: {
    label: 'Cooked Meals & Curries',
    labelHi: 'पका भोजन और करी',
    emoji: '🍛',
  },
  rice_breads_bakery: {
    label: 'Rice, Breads & Bakery',
    labelHi: 'चावल, रोटी और बेकरी',
    emoji: '🍚',
  },
  dairy_sweets: {
    label: 'Dairy & Sweets',
    labelHi: 'डेयरी और मिठाई',
    emoji: '🥛',
  },
  fruits_salads: {
    label: 'Fruits & Salads',
    labelHi: 'फल और सलाद',
    emoji: '🥗',
  },
  snacks_dry_packaged: {
    label: 'Snacks & Packaged',
    labelHi: 'नाश्ता और पैकेज्ड',
    emoji: '🥨',
  },
  beverages: {
    label: 'Beverages',
    labelHi: 'पेय पदार्थ',
    emoji: '🥤',
  },
  other: {
    label: 'Other Surplus',
    labelHi: 'अन्य भोजन',
    emoji: '🍱',
  },
};

export const DIET_TYPE_LABELS: Record<DietType, string> = {
  veg: 'Vegetarian',
  non_veg: 'Non-Vegetarian',
  jain: 'Jain',
  other: 'Other',
};

export const STORAGE_CONDITION_LABELS: Record<StorageCondition, string> = {
  refrigerated: 'Refrigerated (donor-declared)',
  room_temperature: 'Room temperature (donor-declared)',
  other: 'Other storage (donor-declared)',
  unknown: 'Unknown / Unspecified',
};

export const DONATION_STATUS_LABELS: Record<DonationStatus, string> = {
  available: 'Available',
  partially_reserved: 'Partially Reserved',
  fully_reserved: 'Fully Reserved',
  completed: 'Completed',
  expired: 'Expired',
};

export const RESERVATION_STATUS_LABELS: Record<ReservationStatus, string> = {
  reserved: 'Reserved',
  picked_up: 'Picked Up',
  completed: 'Completed',
  cancelled: 'Cancelled',
  expired: 'Expired',
};

export function getAllergenChips(item: {
  allergens?: string | null;
  allergens_none_declared: boolean;
}): {
  chips: string[];
  summary: string;
  isMissing: boolean;
} {
  if (item.allergens_none_declared) {
    return {
      chips: ['No known allergens declared by donor'],
      summary: 'No known allergens declared by donor.',
      isMissing: false,
    };
  }
  const raw = item.allergens?.trim() ?? '';
  if (!raw) {
    return {
      chips: ['Allergen information not specified'],
      summary: 'Allergen information not specified.',
      isMissing: true,
    };
  }
  const chips = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return {
    chips,
    summary: `Donor-declared allergens: ${chips.join(', ')}`,
    isMissing: false,
  };
}
