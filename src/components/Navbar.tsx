import {
  BarChart3,
  Clock,
  FolderHeart,
  Home,
  LogOut,
  PackageCheck,
  PlusCircle,
  User,
  Utensils,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AppPage } from '../types/domain';
import { UI_COPY } from '../utils/i18n';
import { formatIstDateTime } from '../utils/time';

export function Navbar() {
  const {
    nowMs,
    language,
    setLanguage,
    currentPage,
    navigateTo,
    currentUser,
    logout,
  } = useApp();

  const copy = UI_COPY[language];

  const isDonor = currentUser?.role === 'donor';
  const isOrg = currentUser?.role === 'organization';

  const navItems: {
    page: AppPage;
    label: string;
    icon: typeof Utensils;
  }[] = isDonor
    ? [
        { page: 'available', label: copy.homeNav, icon: Home },
        { page: 'offer', label: copy.offerNav, icon: PlusCircle },
        { page: 'my-donations', label: copy.myDonationsNav, icon: FolderHeart },
        { page: 'impact', label: copy.impactNav, icon: BarChart3 },
      ]
    : isOrg
      ? [
          { page: 'available', label: copy.availableNav, icon: Utensils },
          { page: 'my-pickups', label: copy.pickupsNav, icon: PackageCheck },
          { page: 'impact', label: copy.impactNav, icon: BarChart3 },
        ]
      : [
          { page: 'available', label: copy.availableNav, icon: Utensils },
          { page: 'impact', label: copy.impactNav, icon: BarChart3 },
          { page: 'auth', label: copy.accountNav, icon: User },
        ];

  return (
    <>
      <div className="bg-white border-b border-slate-200">
        {/* Desktop & Mobile Top Header */}
        <header className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-8">
          <button
            type="button"
            onClick={() => navigateTo('available')}
            className="text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 hover:text-green-700 transition-colors min-h-[44px] flex items-center cursor-pointer"
          >
            {copy.brand}
          </button>

          <nav
            aria-label="Desktop navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            {navItems.map((link) => {
              const active = currentPage === link.page;
              return (
                <button
                  key={link.page}
                  type="button"
                  onClick={() => navigateTo(link.page)}
                  className={`min-h-[44px] px-1 inline-flex items-center border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'text-green-800 border-green-700 font-semibold'
                      : 'border-transparent hover:text-slate-900 hover:border-slate-300'
                  }`}
                >
                  {link.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div
              role="group"
              aria-label="Language toggle"
              className="inline-flex items-center bg-slate-100 rounded-xl p-1"
            >
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`min-h-[36px] px-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  language === 'en'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLanguage('hi')}
                className={`min-h-[36px] px-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  language === 'hi'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                हिं
              </button>
            </div>

            <button
              type="button"
              onClick={() => navigateTo('auth')}
              aria-label={copy.accountNav}
              className="inline-flex min-h-[44px] items-center gap-1.5 px-3 sm:px-4 py-2 text-xs font-semibold text-white bg-green-700 rounded-xl hover:bg-green-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <User className="w-3.5 h-3.5 md:hidden" />
              <span className="hidden sm:inline">
                {currentUser ? copy.accountNav : 'Sign In'}
              </span>
            </button>
          </div>
        </header>

        {/* Real Session & IST Clock Bar */}
        <div className="bg-slate-50 border-t border-slate-200/80">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
            <div className="flex items-center gap-2 min-w-0">
              {currentUser ? (
                <>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border whitespace-nowrap shrink-0 ${
                      currentUser.role === 'donor'
                        ? 'bg-green-50 text-green-900 border-green-200'
                        : currentUser.verified
                          ? 'bg-green-50 text-green-900 border-green-200'
                          : 'bg-amber-100 text-amber-950 border-amber-200'
                    }`}
                  >
                    {currentUser.role === 'donor'
                      ? 'Donor'
                      : currentUser.verified
                        ? 'Verified Org'
                        : 'Verification pending'}
                  </span>
                  <span className="font-semibold text-slate-900 truncate">
                    {currentUser.canteen_name || currentUser.name}
                  </span>
                </>
              ) : (
                <span className="text-slate-600">
                  Signed out — sign in as a donor or organization to publish or
                  reserve food.
                </span>
              )}
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <span className="inline-flex items-center gap-1.5 text-slate-600 tabular-nums">
                <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>{formatIstDateTime(new Date(nowMs).toISOString())}</span>
              </span>

              {currentUser && (
                <button
                  type="button"
                  onClick={logout}
                  className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Fixed Bottom Tab Bar */}
      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200"
      >
        <div
          className="grid items-center h-16"
          style={{
            gridTemplateColumns: `repeat(${navItems.length}, minmax(0, 1fr))`,
          }}
        >
          {navItems.map((tab) => {
            const Icon = tab.icon;
            const active = currentPage === tab.page;
            return (
              <button
                key={tab.page}
                type="button"
                onClick={() => navigateTo(tab.page)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors cursor-pointer ${
                  active ? 'text-green-700 font-semibold' : 'text-slate-600'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] leading-tight truncate max-w-full">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
