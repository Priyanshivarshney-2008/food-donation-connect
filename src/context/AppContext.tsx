import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type {
  AppPage,
  AuthUser,
  DietType,
  Donation,
  DonorType,
  FoodCategory,
  ImpactResponse,
  Language,
  PassportData,
  PickupEvent,
  Reservation,
  StorageCondition,
  ToastMessage,
  UserRole,
} from '../types/domain';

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

export interface RegisterAccountInput {
  email: string;
  password: string;
  role: UserRole;
  name: string;
  phone?: string;
  canteen_name?: string;
  donor_type?: DonorType;
}

export interface ActionResult {
  ok: boolean;
  message: string;
  id?: string;
  attemptsLeft?: number;
  locked?: boolean;
  pickupCode?: string;
}

type DetailsFocus = 'top' | 'verify' | 'qr';

interface AppContextValue {
  nowMs: number;
  language: Language;
  setLanguage: (lang: Language) => void;
  currentPage: AppPage;
  selectedDonationId: string | null;
  detailsFocus: DetailsFocus;
  passportToken: string | null;
  isLoading: boolean;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  addToast: (type: ToastMessage['type'], text: string) => void;
  navigateTo: (page: AppPage, param?: string, focus?: DetailsFocus) => void;
  authToken: string | null;
  currentUser: AuthUser | null;
  donations: Donation[];
  myDonations: Donation[];
  myPickups: Reservation[];
  impactData: ImpactResponse | null;
  refreshPublicData: () => Promise<void>;
  refreshRoleData: () => Promise<void>;
  login: (email: string, password: string) => Promise<ActionResult>;
  register: (input: RegisterAccountInput) => Promise<ActionResult>;
  logout: () => void;
  publishDonation: (input: PublishDonationInput) => Promise<ActionResult>;
  reserveDonation: (
    donationId: string,
    portionsRequested: number,
    acknowledged: boolean,
  ) => Promise<ActionResult>;
  cancelReservation: (reservationId: string) => Promise<ActionResult>;
  fetchDonationDetails: (donationId: string) => Promise<{
    donation: Donation;
    my_reservation: Reservation | null;
    reservations: Reservation[];
    pickup_events: PickupEvent[];
  } | null>;
  fetchPickupCode: (reservationId: string) => Promise<{
    masked: boolean;
    pickup_code: string | null;
    status: string;
    locked: boolean;
  } | null>;
  verifyPickupCode: (
    reservationId: string,
    code: string,
  ) => Promise<ActionResult>;
  completeHandover: (
    reservationId: string,
    donorAcknowledged: boolean,
  ) => Promise<ActionResult>;
  fetchPassport: (token: string) => Promise<PassportData | null>;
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

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const initialRoute = useMemo(() => parseInitialRoute(), []);

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const [language, setLanguage] = useState<Language>('en');
  const [currentPage, setCurrentPage] = useState<AppPage>(initialRoute.page);
  const [selectedDonationId, setSelectedDonationId] = useState<string | null>(null);
  const [detailsFocus, setDetailsFocus] = useState<DetailsFocus>('top');
  const [passportToken, setPassportToken] = useState<string | null>(
    initialRoute.token,
  );
  const [isLoading, setIsLoading] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // JWT token kept strictly in React memory (never persisted to localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);

  const [donations, setDonations] = useState<Donation[]>([]);
  const [myDonations, setMyDonations] = useState<Donation[]>([]);
  const [myPickups, setMyPickups] = useState<Reservation[]>([]);
  const [impactData, setImpactData] = useState<ImpactResponse | null>(null);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback((type: ToastMessage['type'], text: string) => {
    const id = crypto.randomUUID();
    setToasts((prev) => [...prev, { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseInitialRoute();
      setCurrentPage(parsed.page);
      setPassportToken(parsed.token);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const apiFetch = useCallback(
    async (url: string, options: RequestInit = {}, tokenOverride?: string | null) => {
      const activeToken =
        tokenOverride !== undefined ? tokenOverride : authToken;
      const headers = new Headers(options.headers);
      if (!headers.has('Content-Type') && options.body) {
        headers.set('Content-Type', 'application/json');
      }
      if (activeToken) {
        headers.set('Authorization', `Bearer ${activeToken}`);
      }
      const res = await fetch(url, { ...options, headers });
      const data = await res.json().catch(() => ({}));
      return { res, data };
    },
    [authToken],
  );

  const refreshPublicData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [donOut, impOut] = await Promise.all([
        apiFetch('/api/donations'),
        apiFetch('/api/impact'),
      ]);
      if (donOut.res.ok && Array.isArray(donOut.data.donations)) {
        setDonations(donOut.data.donations);
      }
      if (impOut.res.ok) {
        setImpactData(impOut.data);
      }
    } finally {
      setIsLoading(false);
    }
  }, [apiFetch]);

  const refreshRoleData = useCallback(
    async (tokenOverride?: string | null, userOverride?: AuthUser | null) => {
      const u = userOverride !== undefined ? userOverride : currentUser;
      const tok = tokenOverride !== undefined ? tokenOverride : authToken;
      if (!u || !tok) {
        setMyDonations([]);
        setMyPickups([]);
        return;
      }
      if (u.role === 'donor') {
        const { res, data } = await apiFetch('/api/my-donations', {}, tok);
        if (res.ok && Array.isArray(data.donations)) {
          setMyDonations(data.donations);
        }
      } else if (u.role === 'organization') {
        const { res, data } = await apiFetch('/api/my-pickups', {}, tok);
        if (res.ok && Array.isArray(data.pickups)) {
          setMyPickups(data.pickups);
        }
      }
    },
    [apiFetch, authToken, currentUser],
  );

  useEffect(() => {
    refreshPublicData();
  }, [refreshPublicData]);

  useEffect(() => {
    refreshRoleData();
  }, [refreshRoleData]);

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

  const login = async (email: string, password: string): Promise<ActionResult> => {
    const { res, data } = await apiFetch(
      '/api/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      },
      null,
    );
    if (!res.ok) {
      const msg = data.error || 'Login failed.';
      addToast('error', msg);
      return { ok: false, message: msg };
    }
    setAuthToken(data.token);
    setCurrentUser(data.user);
    await Promise.all([
      refreshPublicData(),
      refreshRoleData(data.token, data.user),
    ]);
    addToast(
      'success',
      `Signed in as ${data.user.canteen_name || data.user.name}`,
    );
    navigateTo('available');
    return { ok: true, message: 'Signed in successfully.' };
  };

  const register = async (
    input: RegisterAccountInput,
  ): Promise<ActionResult> => {
    const { res, data } = await apiFetch(
      '/api/auth/register',
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
      null,
    );
    if (!res.ok) {
      const msg = data.error || 'Registration failed.';
      addToast('error', msg);
      return { ok: false, message: msg };
    }
    setAuthToken(data.token);
    setCurrentUser(data.user);
    await Promise.all([
      refreshPublicData(),
      refreshRoleData(data.token, data.user),
    ]);
    const msg =
      data.user.role === 'organization'
        ? 'Organization registered (Verification pending until verified by admin).'
        : 'Donor account registered.';
    addToast('success', msg);
    navigateTo('available');
    return { ok: true, message: msg, id: data.user.id };
  };

  const logout = () => {
    setAuthToken(null);
    setCurrentUser(null);
    setMyDonations([]);
    setMyPickups([]);
    navigateTo('auth');
    addToast('info', 'Signed out.');
  };

  const publishDonation = async (
    input: PublishDonationInput,
  ): Promise<ActionResult> => {
    const { res, data } = await apiFetch('/api/donations', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      const msg = data.error || 'Could not publish donation.';
      addToast('error', msg);
      return { ok: false, message: msg };
    }
    await Promise.all([refreshPublicData(), refreshRoleData()]);
    addToast('success', 'Surplus donation published.');
    navigateTo('details', data.donation.id);
    return { ok: true, message: 'Published.', id: data.donation.id };
  };

  const reserveDonation = async (
    donationId: string,
    portionsRequested: number,
    acknowledged: boolean,
  ): Promise<ActionResult> => {
    const { res, data } = await apiFetch('/api/reservations', {
      method: 'POST',
      body: JSON.stringify({
        donation_id: donationId,
        portions_requested: portionsRequested,
        acknowledged,
      }),
    });
    if (!res.ok) {
      const msg = data.error || 'Reservation failed.';
      addToast('error', msg);
      return { ok: false, message: msg };
    }
    await Promise.all([refreshPublicData(), refreshRoleData()]);
    const code = data.reservation?.pickup_code;
    const msg = code
      ? `Reserved ${portionsRequested} portion(s). Pickup code: ${code}`
      : `Reserved ${portionsRequested} portion(s).`;
    addToast('success', msg);
    return {
      ok: true,
      message: msg,
      id: data.reservation?.id,
      pickupCode: code,
    };
  };

  const cancelReservation = async (
    reservationId: string,
  ): Promise<ActionResult> => {
    const { res, data } = await apiFetch(
      `/api/reservations/${encodeURIComponent(reservationId)}/cancel`,
      { method: 'POST' },
    );
    if (!res.ok) {
      const msg = data.error || 'Cancellation failed.';
      addToast('error', msg);
      return { ok: false, message: msg };
    }
    await Promise.all([refreshPublicData(), refreshRoleData()]);
    addToast('info', data.message || 'Reservation cancelled.');
    return { ok: true, message: data.message || 'Reservation cancelled.' };
  };

  const fetchDonationDetails = useCallback(
    async (donationId: string) => {
      const { res, data } = await apiFetch(
        `/api/donations/${encodeURIComponent(donationId)}`,
      );
      if (!res.ok) return null;
      return {
        donation: data.donation as Donation,
        my_reservation: (data.my_reservation as Reservation | null) ?? null,
        reservations: (data.reservations as Reservation[]) ?? [],
        pickup_events: (data.pickup_events as PickupEvent[]) ?? [],
      };
    },
    [apiFetch],
  );

  const fetchPickupCode = useCallback(
    async (reservationId: string) => {
      const { res, data } = await apiFetch(
        `/api/reservations/${encodeURIComponent(reservationId)}/pickup-code`,
      );
      if (!res.ok) return null;
      return data as {
        masked: boolean;
        pickup_code: string | null;
        status: string;
        locked: boolean;
      };
    },
    [apiFetch],
  );

  const verifyPickupCode = async (
    reservationId: string,
    code: string,
  ): Promise<ActionResult> => {
    const { res, data } = await apiFetch(
      `/api/reservations/${encodeURIComponent(reservationId)}/verify-code`,
      {
        method: 'POST',
        body: JSON.stringify({ code }),
      },
    );
    if (!res.ok) {
      const msg = data.error || 'Verification failed.';
      addToast('error', msg);
      return {
        ok: false,
        message: msg,
        attemptsLeft: data.attempts_left,
        locked: data.locked,
      };
    }
    await Promise.all([refreshPublicData(), refreshRoleData()]);
    addToast('success', data.message || 'Pickup code verified!');
    return {
      ok: true,
      message: data.message || 'Pickup code verified!',
      attemptsLeft: data.attempts_left,
      locked: false,
    };
  };

  const completeHandover = async (
    reservationId: string,
    donorAcknowledged: boolean,
  ): Promise<ActionResult> => {
    const { res, data } = await apiFetch(
      `/api/reservations/${encodeURIComponent(reservationId)}/complete`,
      {
        method: 'POST',
        body: JSON.stringify({ donor_acknowledged: donorAcknowledged }),
      },
    );
    if (!res.ok) {
      const msg = data.error || 'Handover confirmation failed.';
      addToast('error', msg);
      return { ok: false, message: msg };
    }
    await Promise.all([refreshPublicData(), refreshRoleData()]);
    addToast('success', data.message || 'Handover confirmed.');
    return { ok: true, message: data.message || 'Handover confirmed.' };
  };

  const fetchPassport = useCallback(
    async (token: string): Promise<PassportData | null> => {
      const { res, data } = await apiFetch(
        `/api/passport/${encodeURIComponent(token)}`,
        {},
        null,
      );
      if (!res.ok) return null;
      return data.passport as PassportData;
    },
    [apiFetch],
  );

  return (
    <AppContext.Provider
      value={{
        nowMs,
        language,
        setLanguage,
        currentPage,
        selectedDonationId,
        detailsFocus,
        passportToken,
        isLoading,
        toasts,
        dismissToast,
        addToast,
        navigateTo,
        authToken,
        currentUser,
        donations,
        myDonations,
        myPickups,
        impactData,
        refreshPublicData,
        refreshRoleData,
        login,
        register,
        logout,
        publishDonation,
        reserveDonation,
        cancelReservation,
        fetchDonationDetails,
        fetchPickupCode,
        verifyPickupCode,
        completeHandover,
        fetchPassport,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
