import { KeyRound, LogIn, ShieldCheck, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../context/AppContext';
import type { DonorType, UserRole } from '../types/domain';

const SEEDED_DEMO_ACCOUNTS = [
  {
    label: 'Donor · GLA Central Canteen',
    role: 'donor' as const,
    email: 'canteen@gla.demo',
    demoPassword: 'DemoDonor!2026',
    note: 'Publish surplus offers, view QR Food Passports, and verify pickup codes.',
  },
  {
    label: 'Verified Org · Asha Welfare Foundation',
    role: 'organization' as const,
    email: 'asha@ngo.demo',
    demoPassword: 'DemoOrgA!2026',
    note: 'Pre-verified recipient (verified = 1). Holds 8 portions on seeded rice/dal.',
  },
  {
    label: 'Verified Org · Mathura Community Kitchen',
    role: 'organization' as const,
    email: 'mathura@ngo.demo',
    demoPassword: 'DemoOrgB!2026',
    note: 'Pre-verified recipient (verified = 1). Holds 7 portions on seeded rice/dal.',
  },
  {
    label: 'Unverified Org · Seva Youth Volunteers',
    role: 'organization' as const,
    email: 'seva@ngo.demo',
    demoPassword: 'DemoOrgUnv!2026',
    note: 'Starts unverified (verified = 0). Reserve disabled; API enforces 403.',
  },
];

export function AuthPage() {
  const { currentUser, login, register, logout, navigateTo } = useApp();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [regRole, setRegRole] = useState<UserRole>('organization');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regCanteenName, setRegCanteenName] = useState('');
  const [regDonorType, setRegDonorType] = useState<DonorType>('canteen');

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    const res = await login(loginEmail, loginPassword);
    setSubmitting(false);
    setFeedback({ ok: res.ok, text: res.message });
  };

  const handleDemoAccountSignIn = async (email: string, password: string) => {
    setLoginEmail(email);
    setLoginPassword(password);
    setSubmitting(true);
    setFeedback(null);
    const res = await login(email, password);
    setSubmitting(false);
    setFeedback({ ok: res.ok, text: res.message });
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    const res = await register({
      email: regEmail,
      password: regPassword,
      role: regRole,
      name: regName,
      phone: regPhone,
      canteen_name: regCanteenName,
      donor_type: regDonorType,
    });
    setSubmitting(false);
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) {
      setRegPassword('');
    }
  };

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 pb-28 md:pb-20">
      <div className="space-y-1.5">
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          Account Sign In &amp; Registration
        </h1>
        <p className="text-sm text-slate-600 max-w-2xl">
          Authenticated via Express + SQLite with bcrypt password hashing and
          signed JWT sessions. New organizations initialize unverified until
          approved by an administrator.
        </p>
      </div>

      {/* Current Session */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-slate-500">Current Session</p>
          {currentUser ? (
            <>
              <h2 className="text-lg font-bold text-slate-900">
                {currentUser.canteen_name || currentUser.name}
              </h2>
              <p className="text-sm text-slate-600">
                {currentUser.email} ·{' '}
                {currentUser.role === 'donor'
                  ? 'Donor account'
                  : currentUser.verified
                    ? 'Verified Organization'
                    : 'Organization · Verification pending'}
              </p>
            </>
          ) : (
            <p className="text-sm text-slate-700">
              Signed out. Sign in or register an account below.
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
          {currentUser && (
            <button
              type="button"
              onClick={logout}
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
          onClick={() => {
            setMode('login');
            setFeedback(null);
          }}
          className={`min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
            mode === 'login'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <LogIn className="w-4 h-4" />
          <span>Sign In</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('register');
            setFeedback(null);
          }}
          className={`min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
            mode === 'register'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <UserPlus className="w-4 h-4" />
          <span>Register</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-sm ${
            feedback.ok
              ? 'bg-green-50 border-green-200 text-green-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {mode === 'login' ? (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Sign In</h2>
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1">
                    Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="min-h-[44px] w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-green-700"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1">
                    Password *
                  </label>
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter password"
                    className="min-h-[44px] w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-green-700"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-green-700 rounded-xl hover:bg-green-800 disabled:bg-slate-300 cursor-pointer"
              >
                {submitting ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          </section>

          {/* Clearly labelled Demo Accounts */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-amber-700" />
                <h2 className="text-base font-bold text-slate-900">
                  Demo accounts
                </h2>
              </div>
              <span className="px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-200">
                Seeded DEMO credentials
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Seeded into SQLite on initial startup with DEMO passwords only (no
              real passwords). Clicking Sign in calls the real{' '}
              <span className="font-semibold">/api/auth/login</span> endpoint.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {SEEDED_DEMO_ACCOUNTS.map((acc) => {
                const isActive = currentUser?.email === acc.email;
                return (
                  <div
                    key={acc.email}
                    className={`border rounded-2xl p-4 flex flex-col justify-between gap-3 ${
                      isActive
                        ? 'border-green-700 bg-green-50/40'
                        : 'border-slate-200 bg-slate-50/70'
                    }`}
                  >
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-slate-900">
                        {acc.label}
                      </p>
                      <p className="text-xs text-slate-600">{acc.note}</p>
                      <div className="pt-1 text-xs text-slate-700 space-y-0.5">
                        <p>
                          Email:{' '}
                          <span className="font-semibold text-slate-900">
                            {acc.email}
                          </span>
                        </p>
                        <p>
                          DEMO password:{' '}
                          <span className="font-semibold text-slate-900">
                            {acc.demoPassword}
                          </span>
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() =>
                        handleDemoAccountSignIn(acc.email, acc.demoPassword)
                      }
                      className={`min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-green-100 text-green-900 border border-green-300'
                          : 'bg-slate-900 text-white hover:bg-slate-800'
                      }`}
                    >
                      {isActive ? 'Signed In' : 'Sign in with Demo Account'}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      ) : (
        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900">
              Create Account
            </h2>
            <p className="text-xs text-slate-600">
              Organizations start unverified (verified = 0) and require admin
              approval (<span className="font-semibold">npm run verify-org</span>{' '}
              or <span className="font-semibold">/api/admin/verify</span>).
            </p>
          </div>

          <form onSubmit={handleRegister} className="space-y-4">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setRegRole('organization')}
                className={`min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg cursor-pointer ${
                  regRole === 'organization'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                Organization (NGO)
              </button>
              <button
                type="button"
                onClick={() => setRegRole('donor')}
                className={`min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg cursor-pointer ${
                  regRole === 'donor'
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
                  Email *
                </label>
                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  className="min-h-[44px] w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1">
                  Password (min 6 chars) *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  className="min-h-[44px] w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1">
                  {regRole === 'donor' ? 'Contact Name *' : 'Organization Name *'}
                </label>
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  className="min-h-[44px] w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1">
                  Private Phone
                </label>
                <input
                  type="tel"
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  className="min-h-[44px] w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>
            </div>

            {regRole === 'donor' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1">
                    Canteen / Kitchen Name
                  </label>
                  <input
                    type="text"
                    value={regCanteenName}
                    onChange={(e) => setRegCanteenName(e.target.value)}
                    className="min-h-[44px] w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1">
                    Donor Type
                  </label>
                  <select
                    value={regDonorType}
                    onChange={(e) =>
                      setRegDonorType(e.target.value as DonorType)
                    }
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
              disabled={submitting}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-green-700 rounded-xl hover:bg-green-800 disabled:bg-slate-300 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{submitting ? 'Creating account...' : 'Create Account'}</span>
            </button>
          </form>
        </section>
      )}
    </main>
  );
}
