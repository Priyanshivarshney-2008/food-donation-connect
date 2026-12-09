import { Camera, Clock, RefreshCw } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  FoodHandlingBadge,
  FoodHandlingPanel,
} from '../components/FoodHandlingPanel';
import { useApp } from '../context/AppContext';
import type { DietType, FoodCategory, StorageCondition } from '../types/domain';
import { evaluateFoodHandlingCheck } from '../utils/foodHandlingCheck';
import {
  DIET_TYPE_LABELS,
  FOOD_CATEGORY_META,
  STORAGE_CONDITION_LABELS,
} from '../utils/formatters';
import {
  formatCountdown,
  formatIstDateTime,
  parseIstDateTimeLocalInput,
  toIstDateTimeLocalInput,
} from '../utils/time';

interface RepeatDonationPreset {
  id: string;
  label: string;
  food: string;
  food_category: FoodCategory;
  diet_type: DietType;
  portions: number;
  storage_condition: StorageCondition;
  room_temp_minutes: number | null;
  kept_continuously_cold: boolean | null;
  allergens: string;
  allergens_none_declared: boolean;
  handling_notes: string;
}

const REPEAT_DONATION_PRESETS: RepeatDonationPreset[] = [
  {
    id: 'preset-dal-rice',
    label: 'Dal-Rice Meal Trays (20 portions)',
    food: 'Vegetable Pulao & Dal Tadka Meal Trays',
    food_category: 'cooked_meals_curries',
    diet_type: 'veg',
    portions: 20,
    storage_condition: 'refrigerated',
    room_temp_minutes: 15,
    kept_continuously_cold: true,
    allergens: 'Ghee (Dairy), Cashews',
    allergens_none_declared: false,
    handling_notes: 'Packed in covered stainless steel food-grade trays.',
  },
  {
    id: 'preset-roti-sabzi',
    label: 'Roti & Sabzi (15 portions)',
    food: 'Whole Wheat Rotis & Mixed Vegetable Sabzi',
    food_category: 'rice_breads_bakery',
    diet_type: 'jain',
    portions: 15,
    storage_condition: 'room_temperature',
    room_temp_minutes: 25,
    kept_continuously_cold: null,
    allergens: 'Wheat (Gluten)',
    allergens_none_declared: false,
    handling_notes: 'Packed in insulated foil-lined boxes.',
  },
];

export function OfferFoodPage() {
  const { nowMs, currentUser, navigateTo, publishDonation } = useApp();

  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Food details
  const [food, setFood] = useState('');
  const [foodCategory, setFoodCategory] = useState<FoodCategory>(
    'cooked_meals_curries',
  );
  const [dietType, setDietType] = useState<DietType>('veg');
  const [portions, setPortions] = useState<number>(20);

  // Step 2: Time & storage
  const [preparedAtInput, setPreparedAtInput] = useState(() =>
    toIstDateTimeLocalInput(nowMs - 20 * 60_000),
  );
  const [pickupEndInput, setPickupEndInput] = useState(() =>
    toIstDateTimeLocalInput(nowMs + 95 * 60_000),
  );
  const [storageCondition, setStorageCondition] =
    useState<StorageCondition>('refrigerated');
  const [keptContinuouslyCold, setKeptContinuouslyCold] = useState<
    'yes' | 'no' | 'unsure'
  >('yes');
  const [roomTempMinutes, setRoomTempMinutes] = useState('15');
  const [ambientTempC, setAmbientTempC] = useState('');
  const [handlingNotes, setHandlingNotes] = useState('');

  // Step 3: Allergens & confirm
  const [allergensNoneDeclared, setAllergensNoneDeclared] = useState(false);
  const [allergens, setAllergens] = useState('');
  const [responsibilityAcknowledged, setResponsibilityAcknowledged] =
    useState(false);

  // Optional Mock Photo-to-Listing state (explicitly labelled mock)
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [mockAiName, setMockAiName] = useState('Vegetable Pulao & Dal Meal Trays');
  const [mockAiCategory, setMockAiCategory] = useState<FoodCategory>(
    'cooked_meals_curries',
  );
  const [mockAiAllergens, setMockAiAllergens] = useState(
    'Possible Dairy (Ghee) — suggested only, verify directly',
  );
  const [mockAiReviewed, setMockAiReviewed] = useState(false);

  const [stepError, setStepError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const parsedPreparedMs = parseIstDateTimeLocalInput(preparedAtInput);
  const parsedPickupMs = parseIstDateTimeLocalInput(pickupEndInput);

  const parsedRoomMins =
    roomTempMinutes.trim() === ''
      ? null
      : Number.isFinite(Number(roomTempMinutes))
        ? Math.round(Number(roomTempMinutes))
        : null;

  const parsedAmbientC =
    storageCondition === 'room_temperature' &&
    ambientTempC.trim() !== '' &&
    Number.isFinite(Number(ambientTempC))
      ? Number(ambientTempC)
      : null;

  const keptColdBool =
    storageCondition === 'refrigerated'
      ? keptContinuouslyCold === 'yes'
        ? true
        : keptContinuouslyCold === 'no'
          ? false
          : null
      : null;

  const liveFhc = useMemo(
    () =>
      evaluateFoodHandlingCheck(
        {
          food_category: foodCategory,
          prepared_at: Number.isNaN(parsedPreparedMs)
            ? ''
            : new Date(parsedPreparedMs).toISOString(),
          pickup_end: Number.isNaN(parsedPickupMs)
            ? ''
            : new Date(parsedPickupMs).toISOString(),
          storage_condition: storageCondition,
          room_temp_minutes: parsedRoomMins,
          kept_continuously_cold: keptColdBool,
          ambient_temp_c: parsedAmbientC,
          allergens: allergensNoneDeclared ? null : allergens,
          allergens_none_declared: allergensNoneDeclared,
          handling_notes: handlingNotes,
        },
        nowMs,
      ),
    [
      foodCategory,
      parsedPreparedMs,
      parsedPickupMs,
      storageCondition,
      parsedRoomMins,
      keptColdBool,
      parsedAmbientC,
      allergensNoneDeclared,
      allergens,
      handlingNotes,
      nowMs,
    ],
  );

  const formErrors = useMemo(() => {
    const errs: string[] = [];
    if (!food.trim()) errs.push('Food item name is required.');
    if (!Number.isInteger(portions) || portions <= 0) {
      errs.push('Portions must be greater than 0.');
    }
    if (Number.isNaN(parsedPreparedMs)) {
      errs.push('Valid preparation date/time is required.');
    } else if (parsedPreparedMs > nowMs) {
      errs.push('Preparation time cannot be in the future.');
    }
    if (Number.isNaN(parsedPickupMs)) {
      errs.push('Valid pickup deadline is required.');
    } else {
      if (parsedPickupMs <= nowMs) {
        errs.push('Pickup deadline must be in the future.');
      }
      if (!Number.isNaN(parsedPreparedMs) && parsedPickupMs <= parsedPreparedMs) {
        errs.push('Pickup deadline must be after preparation time.');
      }
    }
    if (
      roomTempMinutes.trim() !== '' &&
      (!Number.isFinite(Number(roomTempMinutes)) || Number(roomTempMinutes) < 0)
    ) {
      errs.push('Room-temperature minutes must be 0 or greater.');
    }
    if (!responsibilityAcknowledged) {
      errs.push(
        'Donor responsibility acknowledgement checkbox is required before publishing.',
      );
    }
    return errs;
  }, [
    food,
    portions,
    parsedPreparedMs,
    parsedPickupMs,
    nowMs,
    roomTempMinutes,
    responsibilityAcknowledged,
  ]);

  if (!currentUser || currentUser.role !== 'donor') {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-10 pb-28 md:pb-20">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
          <h1 className="text-xl font-bold text-slate-900">
            Donor Account Required
          </h1>
          <p className="text-sm text-slate-600">
            Sign in with a donor account to publish surplus food offers.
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
              Sign In
            </button>
          </div>
        </div>
      </main>
    );
  }

  const applyRepeatPreset = (preset: RepeatDonationPreset) => {
    setFood(preset.food);
    setFoodCategory(preset.food_category);
    setDietType(preset.diet_type);
    setPortions(preset.portions);
    setStorageCondition(preset.storage_condition);
    setRoomTempMinutes(
      preset.room_temp_minutes !== null ? String(preset.room_temp_minutes) : '',
    );
    setKeptContinuouslyCold(
      preset.kept_continuously_cold === true
        ? 'yes'
        : preset.kept_continuously_cold === false
          ? 'no'
          : 'unsure',
    );
    setAllergens(preset.allergens);
    setAllergensNoneDeclared(preset.allergens_none_declared);
    setHandlingNotes(preset.handling_notes);
    setPreparedAtInput(toIstDateTimeLocalInput(nowMs - 15 * 60_000));
    setPickupEndInput(toIstDateTimeLocalInput(nowMs + 95 * 60_000));
    setStepError(null);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const localUrl = URL.createObjectURL(file);
    setPhotoPreviewUrl(localUrl);
    setMockAiReviewed(false);
    const lower = file.name.toLowerCase();
    if (lower.includes('roti') || lower.includes('bread')) {
      setMockAiName('Whole Wheat Rotis & Sabzi');
      setMockAiCategory('rice_breads_bakery');
      setMockAiAllergens('Wheat (Gluten) — suggested only');
    } else if (lower.includes('fruit') || lower.includes('salad')) {
      setMockAiName('Cut Seasonal Fruit Bowls');
      setMockAiCategory('fruits_salads');
      setMockAiAllergens('None obvious in photo — verify directly');
    } else {
      setMockAiName('Mixed Cooked Rice & Curry Trays');
      setMockAiCategory('cooked_meals_curries');
      setMockAiAllergens('Possible Dairy (Ghee) — suggested only');
    }
  };

  const applyMockSuggestion = () => {
    if (!mockAiReviewed) return;
    setFood(mockAiName);
    setFoodCategory(mockAiCategory);
    setAllergensNoneDeclared(false);
    setAllergens(mockAiAllergens);
  };

  const validateAndAdvance = (nextStep: 1 | 2 | 3) => {
    setStepError(null);
    if (step === 1 && nextStep > 1) {
      if (!food.trim()) {
        setStepError('Enter the food item name before continuing.');
        return;
      }
      if (!Number.isInteger(portions) || portions <= 0) {
        setStepError('Portions must be a whole number greater than 0.');
        return;
      }
    }
    if (step === 2 && nextStep > 2) {
      if (Number.isNaN(parsedPreparedMs) || parsedPreparedMs > nowMs) {
        setStepError('Preparation time must be valid and cannot be in the future.');
        return;
      }
      if (
        Number.isNaN(parsedPickupMs) ||
        parsedPickupMs <= nowMs ||
        parsedPickupMs <= parsedPreparedMs
      ) {
        setStepError(
          'Pickup deadline must be in the future and later than preparation time.',
        );
        return;
      }
    }
    setStep(nextStep);
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formErrors.length > 0 || liveFhc.result === 'hold') {
      setStepError(formErrors[0] ?? 'Blocked by Food Handling Check Hold.');
      return;
    }

    setSubmitting(true);
    const out = await publishDonation({
      food,
      food_category: foodCategory,
      diet_type: dietType,
      portions,
      prepared_at: new Date(parsedPreparedMs).toISOString(),
      pickup_end: new Date(parsedPickupMs).toISOString(),
      allergens,
      allergens_none_declared: allergensNoneDeclared,
      photo_url: null, // Local mock preview URL is not uploaded to server
      storage_condition: storageCondition,
      room_temp_minutes: parsedRoomMins,
      kept_continuously_cold: keptColdBool,
      ambient_temp_c: parsedAmbientC,
      handling_notes: handlingNotes,
      responsibility_acknowledged: responsibilityAcknowledged,
    });
    setSubmitting(false);
    if (!out.ok) {
      setStepError(out.message);
    }
  };

  const previewCountdown = Number.isNaN(parsedPickupMs)
    ? { label: '--', urgency: 'normal' as const }
    : formatCountdown(new Date(parsedPickupMs).toISOString(), nowMs);

  const canPublish =
    formErrors.length === 0 && liveFhc.result !== 'hold' && !submitting;

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 pb-28 md:pb-20">
      <div className="space-y-1.5">
        <span className="text-xs text-slate-500">
          Publishing as {currentUser.canteen_name || currentUser.name}
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          Offer Surplus Food
        </h1>
      </div>

      {/* One-Tap Repost Chips */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
          <RefreshCw className="w-3.5 h-3.5 text-green-700" />
          <span>Quick templates (sets prep/pickup times relative to now)</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {REPEAT_DONATION_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyRepeatPreset(preset)}
              className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium bg-green-50 text-green-900 border border-green-200 hover:bg-green-100 transition-colors cursor-pointer"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: 3-Step Wizard */}
        <form
          onSubmit={handlePublish}
          className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-6"
        >
          {/* Wizard Step Indicator */}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { n: 1, label: '1. Food details' },
                { n: 2, label: '2. Time & storage' },
                { n: 3, label: '3. Allergens & confirm' },
              ] as const
            ).map((item) => (
              <button
                key={item.n}
                type="button"
                onClick={() => setStep(item.n)}
                className={`min-h-[44px] px-2 py-2 rounded-xl text-xs font-semibold border text-center transition-colors cursor-pointer ${
                  step === item.n
                    ? 'bg-green-700 text-white border-green-700'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {stepError && (
            <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-900">
              {stepError}
            </div>
          )}

          {/* STEP 1 */}
          {step === 1 && (
            <div className="space-y-4">
              {/* Optional Mock Photo-to-Listing */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                    <Camera className="w-4 h-4 text-green-700" />
                    Optional Photo-to-Listing
                  </span>
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-100 text-amber-900 border border-amber-200">
                    Mock AI suggestion (not real Gemini)
                  </span>
                </div>

                <label className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer">
                  <span>Upload Food Photo (Optional)</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="sr-only"
                  />
                </label>

                {photoPreviewUrl && (
                  <div className="space-y-3 pt-2 border-t border-slate-200">
                    <img
                      src={photoPreviewUrl}
                      alt="Uploaded food preview"
                      className="w-full h-36 object-cover rounded-xl border border-slate-200"
                    />
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-amber-900">
                        Mock AI suggestion (not real Gemini) — editable suggestions
                        only:
                      </p>
                      <input
                        type="text"
                        value={mockAiName}
                        onChange={(e) => setMockAiName(e.target.value)}
                        className="min-h-[44px] w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          value={mockAiCategory}
                          onChange={(e) =>
                            setMockAiCategory(e.target.value as FoodCategory)
                          }
                          className="min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                        >
                          {Object.entries(FOOD_CATEGORY_META).map(([k, m]) => (
                            <option key={k} value={k}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={mockAiAllergens}
                          onChange={(e) => setMockAiAllergens(e.target.value)}
                          className="min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                        />
                      </div>
                      <label className="flex items-center gap-2 min-h-[44px] text-xs text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={mockAiReviewed}
                          onChange={(e) => setMockAiReviewed(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-green-700"
                        />
                        <span>I reviewed these suggestions</span>
                      </label>
                      <button
                        type="button"
                        disabled={!mockAiReviewed}
                        onClick={applyMockSuggestion}
                        className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 disabled:bg-slate-300 disabled:cursor-not-allowed cursor-pointer"
                      >
                        Apply Suggestion to Form
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1">
                  Food Item Name *
                </label>
                <input
                  type="text"
                  value={food}
                  onChange={(e) => setFood(e.target.value)}
                  placeholder="e.g., Dal Tadka & Steamed Rice Trays"
                  className="min-h-[44px] w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-green-700"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1">
                    Category *
                  </label>
                  <select
                    value={foodCategory}
                    onChange={(e) =>
                      setFoodCategory(e.target.value as FoodCategory)
                    }
                    className="min-h-[44px] w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-green-700"
                  >
                    {Object.entries(FOOD_CATEGORY_META).map(([k, meta]) => (
                      <option key={k} value={k}>
                        {meta.emoji} {meta.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1">
                    Diet Type *
                  </label>
                  <select
                    value={dietType}
                    onChange={(e) => setDietType(e.target.value as DietType)}
                    className="min-h-[44px] w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-green-700"
                  >
                    {Object.entries(DIET_TYPE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1">
                    Portions *
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={portions}
                    onChange={(e) => setPortions(Number(e.target.value))}
                    className="min-h-[44px] w-full px-3 py-2 border border-slate-300 rounded-xl text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-green-700"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => validateAndAdvance(2)}
                  className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-green-700 rounded-xl hover:bg-green-800 cursor-pointer"
                >
                  Next: Time &amp; Storage
                </button>
              </div>
            </div>
          )}

          {/* STEP 2 */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1">
                    Prepared At (IST) *
                  </label>
                  <input
                    type="datetime-local"
                    value={preparedAtInput}
                    onChange={(e) => setPreparedAtInput(e.target.value)}
                    className="min-h-[44px] w-full px-3 py-2 border border-slate-300 rounded-xl text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-green-700"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1">
                    Pickup Deadline (IST) *
                  </label>
                  <input
                    type="datetime-local"
                    value={pickupEndInput}
                    onChange={(e) => setPickupEndInput(e.target.value)}
                    className="min-h-[44px] w-full px-3 py-2 border border-slate-300 rounded-xl text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-green-700"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1">
                    Storage Condition *
                  </label>
                  <select
                    value={storageCondition}
                    onChange={(e) =>
                      setStorageCondition(e.target.value as StorageCondition)
                    }
                    className="min-h-[44px] w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-green-700"
                  >
                    <option value="refrigerated">Refrigerated</option>
                    <option value="room_temperature">Room temperature</option>
                    <option value="other">Other</option>
                    <option value="unknown">Unknown</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1">
                    Cumulative Room-Temp Minutes
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={roomTempMinutes}
                    onChange={(e) => setRoomTempMinutes(e.target.value)}
                    placeholder="Optional, e.g., 20"
                    className="min-h-[44px] w-full px-3 py-2 border border-slate-300 rounded-xl text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-green-700"
                  />
                </div>
              </div>

              {storageCondition === 'refrigerated' && (
                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1">
                    Kept continuously refrigerated? (donor-declared)
                  </label>
                  <select
                    value={keptContinuouslyCold}
                    onChange={(e) =>
                      setKeptContinuouslyCold(
                        e.target.value as 'yes' | 'no' | 'unsure',
                      )
                    }
                    className="min-h-[44px] w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-green-700"
                  >
                    <option value="yes">
                      Yes — donor-declared continuously cold (temperature unverified)
                    </option>
                    <option value="no">No — had unrefrigerated gap</option>
                    <option value="unsure">Unsure / Not specified</option>
                  </select>
                </div>
              )}

              {storageCondition === 'room_temperature' && (
                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1">
                    Ambient Temperature in °C (optional)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={ambientTempC}
                    onChange={(e) => setAmbientTempC(e.target.value)}
                    placeholder="Leave blank if unmeasured"
                    className="min-h-[44px] w-full sm:max-w-xs px-3 py-2 border border-slate-300 rounded-xl text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-green-700"
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1">
                  Handling Notes
                </label>
                <textarea
                  rows={2}
                  value={handlingNotes}
                  onChange={(e) => setHandlingNotes(e.target.value)}
                  placeholder="Container type, or Best-Before / Use-By date for packaged items..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-green-700"
                />
              </div>

              <div className="flex justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => validateAndAdvance(3)}
                  className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-green-700 rounded-xl hover:bg-green-800 cursor-pointer"
                >
                  Next: Allergens &amp; Confirm
                </button>
              </div>
            </div>
          )}

          {/* STEP 3 */}
          {step === 3 && (
            <div className="space-y-4">
              <label className="flex items-center gap-3 min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allergensNoneDeclared}
                  onChange={(e) => setAllergensNoneDeclared(e.target.checked)}
                  className="h-5 w-5 rounded border-slate-300 text-green-700"
                />
                <span>No known allergens declared by donor</span>
              </label>

              {!allergensNoneDeclared && (
                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1">
                    Allergens (comma-separated, leave blank if unknown)
                  </label>
                  <input
                    type="text"
                    value={allergens}
                    onChange={(e) => setAllergens(e.target.value)}
                    placeholder="e.g., Dairy (Ghee), Cashews, Wheat"
                    className="min-h-[44px] w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-green-700"
                  />
                </div>
              )}

              <label className="flex items-start gap-3 min-h-[44px] p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={responsibilityAcknowledged}
                  onChange={(e) =>
                    setResponsibilityAcknowledged(e.target.checked)
                  }
                  className="mt-0.5 h-5 w-5 rounded border-slate-300 text-green-700 shrink-0"
                />
                <span>
                  I confirm this surplus food is unserved and donor-declared
                  preparation, storage, and allergen details are accurate.
                </span>
              </label>

              {formErrors.length > 0 && (
                <ul className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-950 space-y-1">
                  {formErrors.map((err) => (
                    <li key={err}>• {err}</li>
                  ))}
                </ul>
              )}

              <div className="flex justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={!canPublish}
                  className="min-h-[44px] px-6 py-2.5 text-sm font-semibold text-white bg-green-700 rounded-xl hover:bg-green-800 disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  {submitting
                    ? 'Publishing...'
                    : liveFhc.result === 'hold'
                      ? 'Publish Blocked (Hold)'
                      : 'Publish Surplus Donation'}
                </button>
              </div>
            </div>
          )}
        </form>

        {/* Right: Food Handling Check Panel + Live Card Preview */}
        <aside className="lg:col-span-5 space-y-5">
          <FoodHandlingPanel evaluation={liveFhc} />

          <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <span className="text-xs font-semibold text-slate-500">
              Live Listing Preview
            </span>

            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <span>{FOOD_CATEGORY_META[foodCategory].emoji}</span>
                <span>{FOOD_CATEGORY_META[foodCategory].label}</span>
                <span>·</span>
                <span>{DIET_TYPE_LABELS[dietType]}</span>
              </div>
              <h3 className="text-base font-bold text-slate-900">
                {food.trim() || 'Untitled Surplus Meal'}
              </h3>
              <p className="text-xs text-slate-600">
                {STORAGE_CONDITION_LABELS[storageCondition]}
              </p>
              <div className="text-xs font-semibold text-slate-800 tabular-nums">
                {Math.max(0, portions)} of {Math.max(0, portions)} left
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs text-slate-700 tabular-nums">
                <Clock className="w-3.5 h-3.5" />
                <span>Pickup closes in {previewCountdown.label}</span>
                {!Number.isNaN(parsedPickupMs) && (
                  <span className="text-slate-500">
                    ({formatIstDateTime(new Date(parsedPickupMs).toISOString())})
                  </span>
                )}
              </div>
              <div>
                <FoodHandlingBadge evaluation={liveFhc} />
              </div>
            </div>
          </section>
        </aside>
      </div>
    </main>
  );
}
