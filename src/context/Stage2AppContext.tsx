import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { buildSeedDemoState, SEED_IDS } from '../data/stage2PreviewData';
import {
  MAX_ATTEMPTS,
  type AppPage,
  type DemoMilestones,
  type DietType,
  type Donation,
  type DonorType,
  type FoodCategory,
  type Language,
  type Organization,
  type PickupEvent,
  type Profile,
  type PublicActorProfile,
  type Reservation,
  type StorageCondition,
  type ToastMessage,
  type UserRole,
} from '../types/domain';
import { evaluateFoodHandlingCheck } from '../utils/foodHandlingCheck';
import {
  computeAllocatedPortions,
  computeRemainingPortions,
  isDonationActive,
} from '../utils/formatters';

export interface PublishDonationInput {
  food: string;
  food_category: FoodCategory;
  diet_type: DietType;
  portions: number;
  prepared_at: string;
  pickup_end: string;
  allergens: string;
  allergens_none_declared: boolean;
  photo_url: string | null;
  storage_condition: StorageCondition;
  room_temp_minutes: number | null;
  kept_continuously_cold: boolean | null;
  ambient_temp_c: number | null;
  handling_notes: string;
  responsibility_acknowledged: boolean;
}

export interface RegisterPreviewInput {
  role: UserRole;
  name: string;
  phone: string;
  canteen_name?: string;
  donor_type?: DonorType;
}

interface ActionResult {
  ok: boolean;
  message: string;
  id?: string;
  attemptsLeft?: number;
  locked?: boolean;
}

type DetailsFocus = 'top' | 'verify' | 'qr';

interface Stage2AppContextValue {
  nowMs: number;
  nowOffsetMs: number;
  language: Language;
  setLanguage: (lang: Language) => void;
  currentPage: AppPage;
  selectedDonationId: string | null;
  detailsFocus: DetailsFocus;
  passportToken: string | null;
  isSkeletonLoading: boolean;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  addToast: (type: ToastMessage['type'], text: string) => void;
  navigateTo: (page: AppPage, param?: string, focus?: DetailsFocus) => void;
  currentProfile: Profile | null;
  currentOrganization: Organization | null;
  allProfiles: Profile[];
  allOrganizations: Organization[];
  publicActors: PublicActorProfile[];
  donations: Donation[];
  reservations: Reservation[];
  pickupEvents: PickupEvent[];
  demoMilestones: DemoMilestones;
  markMilestone: (key: keyof DemoMilestones) => void;
  goToDemoStep: (stepNumber: 1 | 2 | 3 | 4 | 5 | 6 | 7) => void;
  getPublicActor: (userId: string) => PublicActorProfile | undefined;
  switchPreviewPersona: (userId: string) => void;
  signOutPreview: () => void;
  registerPreviewAccount: (input: RegisterPreviewInput) => ActionResult;
  publishDonation: (input: PublishDonationInput) => ActionResult;
  reserveDonation: (
    donationId: string,
    portionsRequested: number,
    acknowledged: boolean,
  ) => ActionResult;
  cancelReservation: (reservationId: string) => ActionResult;
  verifyPickupCodeDemo: (
    reservationId: string,
    submittedCode: string,
  ) => ActionResult;
  completeHandover: (
    reservationId: string,
    donorAcknowledged: boolean,
  ) => ActionResult;
  fastForwardTwoHours: () => void;
  resetDemo: () => void;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateDemoCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

function parseInitialRoute(): { page: AppPage; token: string | null } {
  const path = window.location.pathname;
  if (path.startsWith('/passport/')) {
    const token = decodeURIComponent(path.replace('/passport/', '').trim());
    if (token) return { page: 'passport', token };
  }
  if (path === '/impact') return { page: 'impact', token: null };
  if (path === '/offer') return { page: 'offer', token: null };
  if (path === '/my-donations') return { page: 'my-donations', token: null };
  if (path === '/my-pickups') return { page: 'my-pickups', token: null };
  if (path === '/auth') return { page: 'auth', token: null };
  return { page: 'available', token: null };
}

function createInitialMilestones(seedRes: Reservation[]): DemoMilestones {
  const hasOrgA = seedRes.some(
    (r) =>
      r.donation_id === SEED_IDS.donationAId &&
      r.organization_id === SEED_IDS.orgAId &&
      r.portions_requested === 8,
  );
  const hasOrgB = seedRes.some(
    (r) =>
      r.donation_id === SEED_IDS.donationAId &&
      r.organization_id === SEED_IDS.orgBId &&
      r.portions_requested === 7,
  );
  return {
    step1DonorPublished20: false,
    step2OrgsReserved8And7: hasOrgA && hasOrgB,
    step3UnverifiedBlocked: false,
    step4FhcChecked: false,
    step5QrPassportViewed: false,
    step6VerifyLockoutAndHandover: false,
    step7ImpactViewed: false,
  };
}

const Stage2AppContext = createContext<Stage2AppContextValue | null>(null);

export function Stage2AppProvider({ children }: { children: React.ReactNode }) {
  const initialRoute = useMemo(() => parseInitialRoute(), []);
  const [seedState, setSeedState] = useState(() => buildSeedDemoState(Date.now()));

  const [profiles, setProfiles] = useState<Profile[]>(seedState.profiles);
  const [organizations, setOrganizations] = useState<Organization[]>(
    seedState.organizations,
  );
  const [publicActors, setPublicActors] = useState<PublicActorProfile[]>(
    seedState.publicActors,
  );
  const [donations, setDonations] = useState<Donation[]>(seedState.donations);
  const [reservations, setReservations] = useState<Reservation[]>(
    seedState.reservations,
  );
  const [pickupEvents, setPickupEvents] = useState<PickupEvent[]>(
    seedState.pickupEvents,
  );
  const [demoMilestones, setDemoMilestones] = useState<DemoMilestones>(() =>
    createInitialMilestones(seedState.reservations),
  );

  // Shared "now" clock across all components + demo time-jump offset
  const [realNowMs, setRealNowMs] = useState(() => Date.now());
  const [nowOffsetMs, setNowOffsetMs] = useState(0);
  const nowMs = realNowMs + nowOffsetMs;

  useEffect(() => {
    const timer = window.setInterval(() => {
      setRealNowMs(Date.now());
    }, 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const [language, setLanguage] = useState<Language>('en');
  const [currentUserId, setCurrentUserId] = useState<string | null>(
    seedState.profiles[1].id, // Default: Asha Welfare Foundation (Verified Org A)
  );
  const [currentPage, setCurrentPage] = useState<AppPage>(initialRoute.page);
  const [selectedDonationId, setSelectedDonationId] = useState<string | null>(
    seedState.donations[0].id,
  );
  const [detailsFocus, setDetailsFocus] = useState<DetailsFocus>('top');
  const [passportToken, setPassportToken] = useState<string | null>(
    initialRoute.token,
  );
  const [isSkeletonLoading, setIsSkeletonLoading] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const markMilestone = useCallback((key: keyof DemoMilestones) => {
    setDemoMilestones((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback((type: ToastMessage['type'], text: string) => {
    const id = crypto.randomUUID();
    setToasts((prev) => [...prev, { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const applyLazyExpiry = useCallback(
    (
      targetNowMs: number,
      curDonations: Donation[],
      curReservations: Reservation[],
      curEvents: PickupEvent[],
    ) => {
      const expiredDonationIds = new Set<string>();
      const nextDonations = curDonations.map((d) => {
        if (
          (d.status === 'available' ||
            d.status === 'partially_reserved' ||
            d.status === 'fully_reserved') &&
          new Date(d.pickup_end).getTime() <= targetNowMs
        ) {
          expiredDonationIds.add(d.id);
          return { ...d, status: 'expired' as const };
        }
        return d;
      });

      if (expiredDonationIds.size === 0) {
        return {
          donations: curDonations,
          reservations: curReservations,
          pickupEvents: curEvents,
        };
      }

      const addedEvents: PickupEvent[] = [];
      const nowIso = new Date(targetNowMs).toISOString();
      const nextReservations = curReservations.map((r) => {
        if (r.status === 'reserved' && expiredDonationIds.has(r.donation_id)) {
          addedEvents.push({
            id: crypto.randomUUID(),
            reservation_id: r.id,
            actor_id: r.organization_id,
            event_type: 'reservation_expired',
            detail: 'Reservation expired past pickup deadline',
            created_at: nowIso,
          });
          return { ...r, status: 'expired' as const };
        }
        return r;
      });

      return {
        donations: nextDonations,
        reservations: nextReservations,
        pickupEvents: [...addedEvents, ...curEvents],
      };
    },
    [],
  );

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseInitialRoute();
      setCurrentPage(parsed.page);
      setPassportToken(parsed.token);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const currentProfile = useMemo(
    () => profiles.find((p) => p.id === currentUserId) ?? null,
    [profiles, currentUserId],
  );

  const currentOrganization = useMemo(() => {
    if (!currentProfile || currentProfile.role !== 'organization') return null;
    return organizations.find((o) => o.id === currentProfile.id) ?? null;
  }, [currentProfile, organizations]);

  // Auto-tick milestone 3 when unverified org views Available Donations,
  // milestone 5 when opening Passport, milestone 7 when opening Impact
  useEffect(() => {
    if (
      currentPage === 'available' &&
      currentProfile?.role === 'organization' &&
      !currentOrganization?.verified
    ) {
      markMilestone('step3UnverifiedBlocked');
    }
    if (currentPage === 'passport') {
      markMilestone('step5QrPassportViewed');
    }
    if (currentPage === 'impact') {
      markMilestone('step7ImpactViewed');
    }
  }, [currentPage, currentProfile, currentOrganization, markMilestone]);

  const triggerBriefSkeleton = () => {
    setIsSkeletonLoading(true);
    window.setTimeout(() => setIsSkeletonLoading(false), 220);
  };

  const navigateTo = useCallback(
    (page: AppPage, param?: string, focus: DetailsFocus = 'top') => {
      if (page === 'details') {
        if (param) setSelectedDonationId(param);
        setDetailsFocus(focus);
      }
      if (page === 'passport' && param) {
        setPassportToken(param);
        window.history.pushState(
          {},
          '',
          `/passport/${encodeURIComponent(param)}`,
        );
      } else if (page !== 'passport') {
        const urlMap: Record<Exclude<AppPage, 'passport'>, string> = {
          available: '/',
          offer: '/offer',
          'my-donations': '/my-donations',
          details: '/details',
          'my-pickups': '/my-pickups',
          impact: '/impact',
          auth: '/auth',
        };
        window.history.pushState({}, '', urlMap[page]);
      }
      setCurrentPage(page);
      if (page !== 'details' || focus === 'top') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [],
  );

  const getPublicActor = useCallback(
    (userId: string) => publicActors.find((a) => a.id === userId),
    [publicActors],
  );

  const switchPreviewPersona = (userId: string) => {
    const target = profiles.find((p) => p.id === userId);
    if (!target) return;
    setCurrentUserId(target.id);
    if (target.role === 'donor' && currentPage === 'my-pickups') {
      navigateTo('available');
    } else if (
      target.role === 'organization' &&
      (currentPage === 'offer' || currentPage === 'my-donations')
    ) {
      navigateTo('available');
    }
    addToast(
      'info',
      `Switched demo persona to ${target.canteen_name || target.name}`,
    );
  };

  const goToDemoStep = (stepNumber: 1 | 2 | 3 | 4 | 5 | 6 | 7) => {
    switch (stepNumber) {
      case 1:
        setCurrentUserId(SEED_IDS.donorId);
        navigateTo('offer');
        break;
      case 2:
        setCurrentUserId(SEED_IDS.orgAId);
        navigateTo('available');
        break;
      case 3:
        setCurrentUserId(SEED_IDS.orgUnverifiedId);
        navigateTo('available');
        break;
      case 4:
        setCurrentUserId(SEED_IDS.donorId);
        navigateTo('offer');
        markMilestone('step4FhcChecked');
        break;
      case 5:
        setCurrentUserId(SEED_IDS.donorId);
        navigateTo('my-donations');
        break;
      case 6:
        setCurrentUserId(SEED_IDS.donorId);
        navigateTo('details', SEED_IDS.donationAId, 'verify');
        break;
      case 7:
        navigateTo('impact');
        break;
    }
  };

  const signOutPreview = () => {
    setCurrentUserId(null);
    navigateTo('auth');
  };

  const registerPreviewAccount = (input: RegisterPreviewInput): ActionResult => {
    const cleanName = input.name.trim();
    if (!cleanName) {
      return { ok: false, message: 'Name is required.' };
    }
    const id = crypto.randomUUID();
    const nowIso = new Date(nowMs).toISOString();

    const newProfile: Profile = {
      id,
      role: input.role,
      name: cleanName,
      phone: input.phone.trim() || null,
      canteen_name:
        input.role === 'donor' ? input.canteen_name?.trim() || null : null,
      donor_type: input.role === 'donor' ? input.donor_type ?? 'canteen' : null,
      created_at: nowIso,
    };

    setProfiles((prev) => [...prev, newProfile]);

    if (input.role === 'organization') {
      setOrganizations((prev) => [
        ...prev,
        {
          id,
          name: cleanName,
          verified: false,
          reliability_percent_demo: 100,
          created_at: nowIso,
        },
      ]);
    }

    setPublicActors((prev) => [
      ...prev,
      {
        id,
        role: input.role,
        name: cleanName,
        canteen_name: newProfile.canteen_name,
        donor_type: newProfile.donor_type,
        verified: input.role === 'organization' ? false : null,
        reliability_percent_demo: input.role === 'organization' ? 100 : null,
      },
    ]);

    setCurrentUserId(id);
    navigateTo('available');
    const msg =
      input.role === 'organization'
        ? 'Demo organization created with verified = false (Verification pending).'
        : 'Demo donor account created.';
    addToast('success', msg);
    return { ok: true, message: msg, id };
  };

  const publishDonation = (input: PublishDonationInput): ActionResult => {
    if (!currentProfile || currentProfile.role !== 'donor') {
      return { ok: false, message: 'Only signed-in donors can publish food offers.' };
    }
    if (!input.food.trim()) {
      return { ok: false, message: 'Food item name is required.' };
    }
    if (!Number.isInteger(input.portions) || input.portions <= 0) {
      return { ok: false, message: 'Portions must be greater than zero.' };
    }

    const prepMs = new Date(input.prepared_at).getTime();
    const endMs = new Date(input.pickup_end).getTime();
    if (Number.isNaN(prepMs) || Number.isNaN(endMs)) {
      return { ok: false, message: 'Valid preparation and pickup times are required.' };
    }
    if (prepMs > nowMs) {
      return { ok: false, message: 'Preparation time cannot be in the future.' };
    }
    if (endMs <= nowMs) {
      return { ok: false, message: 'Pickup deadline must be in the future.' };
    }
    if (endMs <= prepMs) {
      return { ok: false, message: 'Pickup deadline must be after preparation time.' };
    }
    if (!input.responsibility_acknowledged) {
      return {
        ok: false,
        message: 'Please check the donor responsibility acknowledgement.',
      };
    }

    // Stored safetyResult computed at publish time
    const fhcEval = evaluateFoodHandlingCheck(input, nowMs);
    if (fhcEval.result === 'hold') {
      markMilestone('step4FhcChecked');
      const msg =
        'Blocked by Food Handling Check (Hold). Resolve flagged rules before publishing.';
      addToast('error', msg);
      return { ok: false, message: msg };
    }

    const id = crypto.randomUUID();
    const newDonation: Donation = {
      id,
      donor_id: currentProfile.id,
      food: input.food.trim(),
      food_category: input.food_category,
      diet_type: input.diet_type,
      portions: input.portions,
      prepared_at: new Date(prepMs).toISOString(),
      pickup_end: new Date(endMs).toISOString(),
      allergens: input.allergens_none_declared
        ? null
        : input.allergens.trim() || null,
      allergens_none_declared: input.allergens_none_declared,
      photo_url: input.photo_url,
      storage_condition: input.storage_condition,
      room_temp_minutes: input.room_temp_minutes,
      kept_continuously_cold: input.kept_continuously_cold,
      ambient_temp_c: input.ambient_temp_c,
      handling_notes: input.handling_notes.trim() || null,
      safety_result: fhcEval.result,
      safety_warnings: fhcEval.warnings,
      responsibility_acknowledged: true,
      status: 'available',
      qr_demo_token: `demo-token-${id}`,
      created_at: new Date(nowMs).toISOString(),
    };

    setDonations((prev) => [newDonation, ...prev]);
    if (input.portions >= 20) {
      markMilestone('step1DonorPublished20');
    }
    addToast('success', 'Surplus donation published to demo listings.');
    navigateTo('details', id);
    return { ok: true, message: 'Published successfully.', id };
  };

  const reserveDonation = (
    donationId: string,
    portionsRequested: number,
    acknowledged: boolean,
  ): ActionResult => {
    if (!currentProfile || currentProfile.role !== 'organization') {
      return { ok: false, message: 'Only verified organizations can reserve food.' };
    }
    if (!currentOrganization?.verified) {
      markMilestone('step3UnverifiedBlocked');
      return { ok: false, message: 'Verification pending. Cannot reserve yet.' };
    }
    if (!acknowledged) {
      return {
        ok: false,
        message: 'Please confirm allergen & handling responsibility acknowledgement.',
      };
    }

    const donation = donations.find((d) => d.id === donationId);
    if (!donation || !isDonationActive(donation, nowMs)) {
      return { ok: false, message: 'Donation is inactive or deadline has passed.' };
    }
    if (donation.donor_id === currentProfile.id) {
      return { ok: false, message: 'Donors cannot reserve their own donations.' };
    }

    const dup = reservations.find(
      (r) =>
        r.donation_id === donationId &&
        r.organization_id === currentProfile.id &&
        (r.status === 'reserved' ||
          r.status === 'picked_up' ||
          r.status === 'completed'),
    );
    if (dup) {
      return {
        ok: false,
        message: 'Your organization already holds an active reservation on this item.',
      };
    }

    const remaining = computeRemainingPortions(donation, reservations);
    if (
      !Number.isInteger(portionsRequested) ||
      portionsRequested <= 0 ||
      portionsRequested > remaining
    ) {
      return {
        ok: false,
        message: `Select between 1 and ${remaining} remaining portions.`,
      };
    }

    const nowIso = new Date(nowMs).toISOString();
    const demoCode = generateDemoCode();
    const newReservation: Reservation = {
      id: crypto.randomUUID(),
      donation_id: donation.id,
      organization_id: currentProfile.id,
      portions_requested: portionsRequested,
      status: 'reserved',
      demo_pickup_code: demoCode,
      pickup_code_expires_at: donation.pickup_end,
      pickup_attempts: 0,
      locked_at: null,
      picked_up_at: null,
      completed_at: null,
      org_acknowledged_at: nowIso,
      donor_acknowledged_at: null,
      created_at: nowIso,
    };

    const nextReservations = [newReservation, ...reservations];
    const nextAllocated = computeAllocatedPortions(donation.id, nextReservations);
    const nextStatus =
      nextAllocated >= donation.portions ? 'fully_reserved' : 'partially_reserved';

    setReservations(nextReservations);
    setDonations((prev) =>
      prev.map((d) => (d.id === donation.id ? { ...d, status: nextStatus } : d)),
    );
    setPickupEvents((prev) => [
      {
        id: crypto.randomUUID(),
        reservation_id: newReservation.id,
        actor_id: currentProfile.id,
        event_type: 'code_issued',
        detail: `Demo code ${demoCode} issued for ${currentProfile.name} (${portionsRequested} portions)`,
        created_at: nowIso,
      },
      ...prev,
    ]);

    markMilestone('step2OrgsReserved8And7');

    const msg = `Reserved ${portionsRequested} portion(s). Demo pickup code: ${demoCode}`;
    addToast('success', msg);
    return { ok: true, message: msg, id: newReservation.id };
  };

  const cancelReservation = (reservationId: string): ActionResult => {
    if (!currentProfile || currentProfile.role !== 'organization') {
      return { ok: false, message: 'Only the owning organization can cancel.' };
    }
    const target = reservations.find((r) => r.id === reservationId);
    if (!target || target.organization_id !== currentProfile.id) {
      return { ok: false, message: 'Reservation not found.' };
    }
    if (target.status !== 'reserved') {
      return { ok: false, message: 'Only reserved pickups can be cancelled.' };
    }
    const donation = donations.find((d) => d.id === target.donation_id);
    if (!donation || new Date(donation.pickup_end).getTime() <= nowMs) {
      return { ok: false, message: 'Cannot cancel after the pickup deadline.' };
    }

    const nowIso = new Date(nowMs).toISOString();
    const nextReservations = reservations.map((r) =>
      r.id === reservationId ? { ...r, status: 'cancelled' as const } : r,
    );
    const nextAllocated = computeAllocatedPortions(donation.id, nextReservations);
    const nextDonationStatus =
      nextAllocated === 0 ? 'available' : 'partially_reserved';

    setReservations(nextReservations);
    setDonations((prev) =>
      prev.map((d) =>
        d.id === donation.id ? { ...d, status: nextDonationStatus } : d,
      ),
    );
    setPickupEvents((prev) => [
      {
        id: crypto.randomUUID(),
        reservation_id: reservationId,
        actor_id: currentProfile.id,
        event_type: 'reservation_cancelled',
        detail: `${currentProfile.name} cancelled ${target.portions_requested} portion(s); portions restored`,
        created_at: nowIso,
      },
      ...prev,
    ]);

    addToast('info', 'Reservation cancelled and portions restored.');
    return { ok: true, message: 'Reservation cancelled and portions restored.' };
  };

  const verifyPickupCodeDemo = (
    reservationId: string,
    submittedCode: string,
  ): ActionResult => {
    if (!currentProfile || currentProfile.role !== 'donor') {
      return { ok: false, message: 'Only the owning donor can verify pickup codes.' };
    }
    const target = reservations.find((r) => r.id === reservationId);
    const donation = target
      ? donations.find((d) => d.id === target.donation_id)
      : undefined;
    if (!target || !donation || donation.donor_id !== currentProfile.id) {
      return { ok: false, message: 'Reservation not found for your donation.' };
    }

    if (target.locked_at || target.pickup_attempts >= MAX_ATTEMPTS) {
      return {
        ok: false,
        message: 'Reservation is locked after 5 failed attempts.',
        attemptsLeft: 0,
        locked: true,
      };
    }
    if (target.status !== 'reserved') {
      return {
        ok: false,
        message: `Cannot verify: reservation is ${target.status}.`,
      };
    }
    if (new Date(target.pickup_code_expires_at).getTime() <= nowMs) {
      return {
        ok: false,
        message: 'Pickup code has expired.',
      };
    }

    const cleanCode = submittedCode.trim().toUpperCase();
    if (!cleanCode) {
      return { ok: false, message: 'Enter the 6-character pickup code.' };
    }

    const nowIso = new Date(nowMs).toISOString();
    const orgActor = getPublicActor(target.organization_id);

    if (cleanCode === target.demo_pickup_code) {
      setReservations((prev) =>
        prev.map((r) =>
          r.id === reservationId
            ? { ...r, status: 'picked_up', picked_up_at: nowIso }
            : r,
        ),
      );
      setPickupEvents((prev) => [
        {
          id: crypto.randomUUID(),
          reservation_id: reservationId,
          actor_id: currentProfile.id,
          event_type: 'code_verify_success',
          detail: `Pickup code verified for ${orgActor?.name ?? 'Organization'}`,
          created_at: nowIso,
        },
        ...prev,
      ]);
      markMilestone('step6VerifyLockoutAndHandover');
      addToast('success', 'Pickup code verified! Confirm handover to complete.');
      return {
        ok: true,
        message: 'Code verified. Status updated to Picked up.',
        attemptsLeft: MAX_ATTEMPTS - target.pickup_attempts,
      };
    }

    const nextAttempts = target.pickup_attempts + 1;
    const attemptsLeft = Math.max(0, MAX_ATTEMPTS - nextAttempts);
    const shouldLock = nextAttempts >= MAX_ATTEMPTS;

    setReservations((prev) =>
      prev.map((r) =>
        r.id === reservationId
          ? {
              ...r,
              pickup_attempts: nextAttempts,
              locked_at: shouldLock ? nowIso : null,
            }
          : r,
      ),
    );

    const newEvents: PickupEvent[] = [
      {
        id: crypto.randomUUID(),
        reservation_id: reservationId,
        actor_id: currentProfile.id,
        event_type: 'code_verify_failed',
        detail: `Wrong code attempt ${nextAttempts}/${MAX_ATTEMPTS} (${attemptsLeft} left)`,
        created_at: nowIso,
      },
    ];
    if (shouldLock) {
      newEvents.unshift({
        id: crypto.randomUUID(),
        reservation_id: reservationId,
        actor_id: currentProfile.id,
        event_type: 'reservation_locked',
        detail: `Reservation locked after ${MAX_ATTEMPTS} wrong attempts`,
        created_at: nowIso,
      });
      markMilestone('step6VerifyLockoutAndHandover');
    }
    setPickupEvents((prev) => [...newEvents, ...prev]);

    const errMsg = shouldLock
      ? 'Locked after 5 wrong attempts. Verification disabled.'
      : `Wrong code. ${attemptsLeft} attempt${attemptsLeft === 1 ? '' : 's'} left`;
    addToast('error', errMsg);
    return {
      ok: false,
      message: errMsg,
      attemptsLeft,
      locked: shouldLock,
    };
  };

  const completeHandover = (
    reservationId: string,
    donorAcknowledged: boolean,
  ): ActionResult => {
    if (!currentProfile || currentProfile.role !== 'donor') {
      return { ok: false, message: 'Only the owning donor can confirm handover.' };
    }
    if (!donorAcknowledged) {
      return {
        ok: false,
        message: 'Please check the donor handover acknowledgement box.',
      };
    }
    const target = reservations.find((r) => r.id === reservationId);
    const donation = target
      ? donations.find((d) => d.id === target.donation_id)
      : undefined;
    if (!target || !donation || donation.donor_id !== currentProfile.id) {
      return { ok: false, message: 'Donation ownership check failed.' };
    }
    if (target.status !== 'picked_up') {
      return {
        ok: false,
        message: 'Verify pickup code first before completing handover.',
      };
    }

    const nowIso = new Date(nowMs).toISOString();
    const nextReservations = reservations.map((r) =>
      r.id === reservationId
        ? {
            ...r,
            status: 'completed' as const,
            completed_at: nowIso,
            donor_acknowledged_at: nowIso,
          }
        : r,
    );

    const activeForDonation = nextReservations.filter(
      (r) =>
        r.donation_id === donation.id &&
        (r.status === 'reserved' ||
          r.status === 'picked_up' ||
          r.status === 'completed'),
    );
    const allocated = activeForDonation.reduce(
      (sum, r) => sum + r.portions_requested,
      0,
    );
    const allDone =
      allocated >= donation.portions &&
      activeForDonation.every((r) => r.status === 'completed');

    setReservations(nextReservations);
    if (allDone) {
      setDonations((prev) =>
        prev.map((d) =>
          d.id === donation.id ? { ...d, status: 'completed' } : d,
        ),
      );
    }

    const orgActor = getPublicActor(target.organization_id);
    setPickupEvents((prev) => [
      {
        id: crypto.randomUUID(),
        reservation_id: reservationId,
        actor_id: currentProfile.id,
        event_type: 'handover_completed',
        detail: `Handover confirmed for ${orgActor?.name ?? 'Organization'} (${target.portions_requested} portions)`,
        created_at: nowIso,
      },
      ...prev,
    ]);

    markMilestone('step6VerifyLockoutAndHandover');
    addToast('success', 'Handover confirmed and reservation completed.');
    return { ok: true, message: 'Handover confirmed.' };
  };

  const fastForwardTwoHours = () => {
    triggerBriefSkeleton();
    const nextOffset = nowOffsetMs + 2 * 3_600_000;
    const nextNow = realNowMs + nextOffset;
    setNowOffsetMs(nextOffset);
    const expired = applyLazyExpiry(nextNow, donations, reservations, pickupEvents);
    setDonations(expired.donations);
    setReservations(expired.reservations);
    setPickupEvents(expired.pickupEvents);
    addToast(
      'info',
      'Fast-forwarded demo clock by +2 hours. Expired offers moved out of Available Donations.',
    );
  };

  const resetDemo = () => {
    triggerBriefSkeleton();
    const freshNow = Date.now();
    const fresh = buildSeedDemoState(freshNow);
    setSeedState(fresh);
    setRealNowMs(freshNow);
    setNowOffsetMs(0);
    setProfiles(fresh.profiles);
    setOrganizations(fresh.organizations);
    setPublicActors(fresh.publicActors);
    setDonations(fresh.donations);
    setReservations(fresh.reservations);
    setPickupEvents(fresh.pickupEvents);
    setDemoMilestones(createInitialMilestones(fresh.reservations));
    setCurrentUserId(fresh.profiles[1].id);
    setSelectedDonationId(fresh.donations[0].id);
    navigateTo('available');
    addToast('success', 'Demo state reset to the 20-portion baseline scenario.');
  };

  return (
    <Stage2AppContext.Provider
      value={{
        nowMs,
        nowOffsetMs,
        language,
        setLanguage,
        currentPage,
        selectedDonationId,
        detailsFocus,
        passportToken,
        isSkeletonLoading,
        toasts,
        dismissToast,
        addToast,
        navigateTo,
        currentProfile,
        currentOrganization,
        allProfiles: profiles,
        allOrganizations: organizations,
        publicActors,
        donations,
        reservations,
        pickupEvents,
        demoMilestones,
        markMilestone,
        goToDemoStep,
        getPublicActor,
        switchPreviewPersona,
        signOutPreview,
        registerPreviewAccount,
        publishDonation,
        reserveDonation,
        cancelReservation,
        verifyPickupCodeDemo,
        completeHandover,
        fastForwardTwoHours,
        resetDemo,
      }}
    >
      {children}
    </Stage2AppContext.Provider>
  );
}

export function useStage2App() {
  const ctx = useContext(Stage2AppContext);
  if (!ctx) {
    throw new Error('useStage2App must be used inside Stage2AppProvider');
  }
  return ctx;
}
