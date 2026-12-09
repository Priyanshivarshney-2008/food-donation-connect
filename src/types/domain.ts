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

export interface Profile {
  id: string;
  role: UserRole;
  name: string;
  phone: string | null;
  canteen_name: string | null;
  donor_type: DonorType | null;
  created_at: string;
}

export interface Organization {
  id: string;
  name: string;
  verified: boolean;
  reliability_percent_demo: number;
  created_at: string;
}

export interface PublicActorProfile {
  id: string;
  role: UserRole;
  name: string;
  canteen_name: string | null;
  donor_type: DonorType | null;
  verified: boolean | null;
  reliability_percent_demo: number | null;
}

export interface SafetyWarningItem {
  rule_id: string;
  outcome: Exclude<SafetyResult, 'no_warning'>;
  reason: string;
}

export interface Donation {
  id: string;
  donor_id: string;
  food: string;
  food_category: FoodCategory;
  diet_type: DietType;
  portions: number;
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
  qr_demo_token: string;
  created_at: string;
}

export interface Reservation {
  id: string;
  donation_id: string;
  organization_id: string;
  portions_requested: number;
  status: ReservationStatus;
  demo_pickup_code: string;
  pickup_code_expires_at: string;
  pickup_attempts: number;
  locked_at: string | null;
  picked_up_at: string | null;
  completed_at: string | null;
  org_acknowledged_at: string;
  donor_acknowledged_at: string | null;
  created_at: string;
}

export interface PickupEvent {
  id: string;
  reservation_id: string;
  actor_id: string;
  event_type:
    | 'code_issued'
    | 'code_verify_success'
    | 'code_verify_failed'
    | 'reservation_locked'
    | 'handover_completed'
    | 'reservation_cancelled'
    | 'reservation_expired';
  detail: string;
  created_at: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

export interface DemoMilestones {
  step1DonorPublished20: boolean;
  step2OrgsReserved8And7: boolean;
  step3UnverifiedBlocked: boolean;
  step4FhcChecked: boolean;
  step5QrPassportViewed: boolean;
  step6VerifyLockoutAndHandover: boolean;
  step7ImpactViewed: boolean;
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
