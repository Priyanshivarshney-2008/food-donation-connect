import {
  BarChart3,
  ChevronDown,
  ChevronUp,
  Clock,
  FastForward,
  FolderHeart,
  Home,
  PackageCheck,
  PlusCircle,
  RotateCcw,
  User,
  Utensils,
} from 'lucide-react';
import { useState } from 'react';
import { useStage2App } from '../context/Stage2AppContext';
import type { AppPage } from '../types/domain';
import { UI_COPY } from '../utils/i18n';
import { formatIstDateTime } from '../utils/time';

export function Navbar() {
  const {
    nowMs,
    nowOffsetMs,
    language,
    setLanguage,
    currentPage,
    navigateTo,
    currentProfile,
    currentOrganization,
    allProfiles,
    switchPreviewPersona,
    fastForwardTwoHours,
    resetDemo,
  } = useStage2App();

  const [demoControlsOpen, setDemoControlsOpen] = useState(true);
  const copy = UI_COPY[language];

  const isDonor = currentProfile?.role === 'donor';
  const isOrg = currentProfile?.role === 'organization';

  // Exact role-based navigation links:
  // Donor = Home, Offer Food, My Donations, Impact
  // Organization = Available, My Pickups, Impact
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
              <span className="hidden sm:inline">{copy.accountNav}</span>
            </button>
          </div>
        </header>

        {/* Collapsible Demo Controls Bar */}
        <div className="bg-amber-50/70 border-t border-amber-200/80">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="flex items-center justify-between gap-2 py-1.5">
              <div className="flex items-center gap-2 min-w-0">
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-100 text-amber-900 border border-amber-200 whitespace-nowrap shrink-0">
                  Demo data
                </span>
                <span className="text-xs text-slate-700 truncate">
                  {currentProfile
                    ? `${currentProfile.canteen_name || currentProfile.name} (${
                        currentProfile.role === 'donor'
                          ? 'Donor'
                          : currentOrganization?.verified
                            ? 'Verified Org'
                            : 'Unverified Org'
                      })`
                    : 'Signed out'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setDemoControlsOpen((v) => !v)}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold text-slate-700 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Demo controls</span>
                {demoControlsOpen ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
            </div>

            {demoControlsOpen && (
              <div className="pb-3 pt-1 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 border-t border-amber-200/60">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <label className="flex items-center gap-2 text-xs text-slate-700 min-w-0">
                    <span className="font-medium whitespace-nowrap shrink-0">
                      Persona:
                    </span>
                    <select
                      aria-label="Switch demo persona"
                      value={currentProfile?.id ?? ''}
                      onChange={(e) => {
                        if (e.target.value) switchPreviewPersona(e.target.value);
                      }}
                      className="min-h-[44px] min-w-0 flex-1 sm:flex-initial sm:w-auto bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-green-700"
                    >
                      {!currentProfile && <option value="">Signed out</option>}
                      {allProfiles.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.role === 'donor'
                            ? `Donor · ${p.canteen_name || p.name}`
                            : p.name.includes('Seva')
                              ? `Unverified Org · ${p.name}`
                              : `Verified Org · ${p.name}`}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="inline-flex items-center gap-1.5 text-xs text-slate-600 tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>{formatIstDateTime(new Date(nowMs).toISOString())}</span>
                    {nowOffsetMs > 0 && (
                      <span className="text-amber-800 font-semibold">
                        (+{Math.round(nowOffsetMs / 3_600_000)}h)
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={fastForwardTwoHours}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-950 bg-amber-100 border border-amber-300 rounded-xl hover:bg-amber-200 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <FastForward className="w-3.5 h-3.5" />
                    <span>Fast-forward 2 hours</span>
                  </button>

                  <button
                    type="button"
                    onClick={resetDemo}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset demo</span>
                  </button>
                </div>
              </div>
            )}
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
