import { useState } from 'react';
import { useStage2App } from '../context/Stage2AppContext';
import type { DonorType, UserRole } from '../types/domain';

export function AuthPage() {
  const {
    currentProfile,
    currentOrganization,
    allProfiles,
    allOrganizations,
    switchPreviewPersona,
    signOutPreview,
    registerPreviewAccount,
    navigateTo,
  } = useStage2App();

  const [mode, setMode] = useState<'personas' | 'register'>('personas');
  const [role, setRole] = useState<UserRole>('organization');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [canteenName, setCanteenName] = useState('');
  const [donorType, setDonorType] = useState<DonorType>('canteen');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    const res = registerPreviewAccount({
      role,
      name,
      phone,
      canteen_name: canteenName,
      donor_type: donorType,
    });
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) {
      setName('');
      setPhone('');
      setCanteenName('');
    }
  };

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 pb-36 md:pb-24">
      <div className="space-y-1.5">
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-200">
          Demo data
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          Account & Demo Personas
        </h1>
        <p className="text-sm text-slate-600 max-w-2xl">
          Local browser preview for role-based navigation and organization
          verification gates. Real Supabase Auth connects in Stage 3.
        </p>
      </div>

      {/* Current Session */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-slate-500">Active Persona</p>
          {currentProfile ? (
            <>
              <h2 className="text-lg font-bold text-slate-900">
                {currentProfile.canteen_name || currentProfile.name}
              </h2>
              <p className="text-sm text-slate-600">
                {currentProfile.role === 'donor'
                  ? 'Donor account'
                  : currentOrganization?.verified
                    ? 'Verified Organization'
                    : 'Organization · Verification pending'}
              </p>
            </>
          ) : (
            <p className="text-sm text-slate-700">
              Signed out. Choose a demo persona below.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigateTo('available')}
            className="min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-800 bg-slate-100 rounded-xl hover:bg-slate-200 cursor-pointer"
          >
            Available Donations
          </button>
          {currentProfile && (
            <button
              type="button"
              onClick={signOutPreview}
              className="min-h-[44px] px-4 py-2 text-sm font-semibold text-red-700 border border-red-200 rounded-xl hover:bg-red-50 cursor-pointer"
            >
              Sign Out
            </button>
          )}
        </div>
      </section>

      {/* Tabs */}
      <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
        <button
          type="button"
          onClick={() => setMode('personas')}
          className={`min-h-[44px] px-4 py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
            mode === 'personas'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Demo Personas
        </button>
        <button
          type="button"
          onClick={() => setMode('register')}
          className={`min-h-[44px] px-4 py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
            mode === 'register'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Register Preview Account
        </button>
      </div>

      {mode === 'personas' ? (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {allProfiles.map((p) => {
            const org = allOrganizations.find((o) => o.id === p.id);
            const isCurrent = currentProfile?.id === p.id;
            return (
              <div
                key={p.id}
                className={`bg-white border rounded-2xl p-5 flex flex-col justify-between gap-4 ${
                  isCurrent
                    ? 'border-green-700 ring-1 ring-green-700'
                    : 'border-slate-200'
                }`}
              >
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-slate-500">
                    {p.role === 'donor'
                      ? 'Donor Account'
                      : org?.verified
                        ? 'Verified Organization'
                        : 'Unverified Organization'}
                  </p>
                  <h3 className="text-base font-bold text-slate-900">
                    {p.canteen_name || p.name}
                  </h3>
                  <p className="text-xs text-slate-600">
                    {p.role === 'donor'
                      ? 'Publish offers, print QR tray labels, and verify pickup codes.'
                      : org?.verified
                        ? 'Reserve available portions and view demo pickup codes.'
                        : 'Can browse listings; Reserve is blocked ("Verification pending").'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    switchPreviewPersona(p.id);
                    navigateTo('available');
                  }}
                  className={`min-h-[44px] px-4 py-2 text-sm font-semibold rounded-xl transition-colors cursor-pointer ${
                    isCurrent
                      ? 'bg-green-50 text-green-900 border border-green-200'
                      : 'bg-green-700 text-white hover:bg-green-800'
                  }`}
                >
                  {isCurrent ? 'Active Persona' : 'Switch to Persona'}
                </button>
              </div>
            );
          })}
        </section>
      ) : (
        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900">
              Create Preview Account
            </h2>
            <p className="text-xs text-slate-600">
              New organizations initialize unverified (Verification pending) and
              cannot self-verify.
            </p>
          </div>

          {feedback && (
            <div
              className={`p-3 rounded-xl border text-sm ${
                feedback.ok
                  ? 'bg-green-50 border-green-200 text-green-900'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <form onSubmit={handleRegister} className="space-y-4">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setRole('organization')}
                className={`min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg cursor-pointer ${
                  role === 'organization'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                Organization (NGO)
              </button>
              <button
                type="button"
                onClick={() => setRole('donor')}
                className={`min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg cursor-pointer ${
                  role === 'donor'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                Donor (Canteen)
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1">
                  {role === 'donor' ? 'Contact Name *' : 'Organization Name *'}
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="min-h-[44px] w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1">
                  Private Phone
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="min-h-[44px] w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>
            </div>

            {role === 'donor' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1">
                    Canteen / Kitchen Name
                  </label>
                  <input
                    type="text"
                    value={canteenName}
                    onChange={(e) => setCanteenName(e.target.value)}
                    className="min-h-[44px] w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1">
                    Donor Type
                  </label>
                  <select
                    value={donorType}
                    onChange={(e) => setDonorType(e.target.value as DonorType)}
                    className="min-h-[44px] w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm"
                  >
                    <option value="canteen">College Canteen</option>
                    <option value="restaurant">Restaurant</option>
                    <option value="hotel">Hotel</option>
                    <option value="event">Event Organizer</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>
            )}

            <button
              type="submit"
              className="min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-green-700 rounded-xl hover:bg-green-800 cursor-pointer"
            >
              Create Demo Account
            </button>
          </form>
        </section>
      )}
    </main>
  );
}
