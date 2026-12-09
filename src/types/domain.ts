export const MAX_ATTEMPTS = 5;

export type UserRole = 'donor' | 'organization';
export type DonorType = 'canteen' | 'restaurant' | 'hotel' | 'event' | 'other';
export type Language = 'en' | 'hi';

export type FoodCategory =
  | 'cooked_meals_curries'
  | 'rice_breads_bakery'
  | 'dairy_sweets'
  | 'fruits_salads'
  | 'snacks_dry_packaged'
  | 'beverages'
  | 'other';

export type DietType = 'veg' | 'non_veg' | 'jain' | 'other';
export type StorageCondition = 'refrigerated' | 'room_temperature' | 'other' | 'unknown';
export type SafetyResult = 'no_warning' | 'review_required' | 'hold';

export type DonationStatus =
  | 'available'
  | 'partially_reserved'
  | 'fully_reserved'
  | 'completed'
  | 'expired';

export type ReservationStatus =
  | 'reserved'
  | 'picked_up'
  | 'completed'
  | 'cancelled'
  | 'expired';

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  name: string;
  phone: string | null;
  canteen_name: string | null;
  donor_type: DonorType | null;
  created_at: string;
  verified: boolean | null;
}

export interface SafetyWarningItem {
  rule_id: string;
  outcome: Exclude<SafetyResult, 'no_warning'>;
  reason: string;
}

export interface Donation {
  id: string;
  donor_id: string;
  donor_name: string;
  donor_canteen_name: string | null;
  donor_type: DonorType | null;
  food: string;
  food_category: FoodCategory;
  diet_type: DietType;
  portions: number;
  remaining_portions: number;
  reservations_count?: number;
  prepared_at: string;
  pickup_end: string;
  allergens: string | null;
  allergens_none_declared: boolean;
  photo_url: string | null;
  storage_condition: StorageCondition;
  room_temp_minutes: number | null;
  kept_continuously_cold: boolean | null;
  ambient_temp_c: number | null;
  handling_notes: string | null;
  safety_result: SafetyResult;
  safety_warnings: SafetyWarningItem[];
  responsibility_acknowledged: boolean;
  status: DonationStatus;
  qr_token: string | null;
  created_at: string;
  my_reservation?: {
    id: string;
    portions_requested: number;
    status: ReservationStatus;
  } | null;
}

export interface Reservation {
  id: string;
  donation_id: string;
  organization_id: string;
  organization_name?: string;
  organization_reliability?: number;
  portions_requested: number;
  status: ReservationStatus;
  pickup_code_expires_at: string;
  pickup_attempts: number;
  locked_at: string | null;
  picked_up_at: string | null;
  completed_at: string | null;
  org_acknowledged_at: string;
  donor_acknowledged_at: string | null;
  created_at: string;
  // Optional summary fields returned on /api/my-pickups
  food?: string;
  food_category?: FoodCategory;
  diet_type?: DietType;
  pickup_end?: string;
  allergens?: string | null;
  allergens_none_declared?: boolean;
  storage_condition?: StorageCondition;
  donor_name?: string;
  donor_canteen_name?: string | null;
}

export interface PickupEvent {
  id: string;
  reservation_id: string;
  actor_id: string;
  event_type: string;
  detail: string;
  created_at: string;
}

export interface ImpactResponse {
  donated: number;
  collected: number;
  pending: number;
  expired: number;
  verified_partners: {
    id: string;
    name: string;
    collected_portions: number;
    reliability_percent: number;
  }[];
}

export interface PassportData {
  food: string;
  food_category: FoodCategory;
  diet_type: DietType;
  canteen_name: string;
  prepared_at: string;
  pickup_end: string;
  allergens: string | null;
  allergens_none_declared: boolean;
  status: DonationStatus;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

export type AppPage =
  | 'available'
  | 'offer'
  | 'my-donations'
  | 'details'
  | 'my-pickups'
  | 'impact'
  | 'passport'
  | 'auth';
