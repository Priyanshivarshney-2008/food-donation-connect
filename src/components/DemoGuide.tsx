import { ArrowRight, CheckCircle2, Circle, ListChecks, X } from 'lucide-react';
import { useState } from 'react';
import { useStage2App } from '../context/Stage2AppContext';
import type { DemoMilestones } from '../types/domain';

interface DemoGuideStep {
  stepNumber: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  key: keyof DemoMilestones;
  label: string;
}

const DEMO_STEPS: DemoGuideStep[] = [
  {
    stepNumber: 1,
    key: 'step1DonorPublished20',
    label: 'Donor publishes 20 portions (Offer Food)',
  },
  {
    stepNumber: 2,
    key: 'step2OrgsReserved8And7',
    label: 'Org A reserves 8, Org B reserves 7',
  },
  {
    stepNumber: 3,
    key: 'step3UnverifiedBlocked',
    label: 'Unverified org is blocked',
  },
  {
    stepNumber: 4,
    key: 'step4FhcChecked',
    label: 'Food Handling Check outcomes',
  },
  {
    stepNumber: 5,
    key: 'step5QrPassportViewed',
    label: 'QR Food Passport',
  },
  {
    stepNumber: 6,
    key: 'step6VerifyLockoutAndHandover',
    label: 'Pickup code verify (5-attempt lockout) and handover',
  },
  {
    stepNumber: 7,
    key: 'step7ImpactViewed',
    label: 'Impact Dashboard',
  },
];

export function DemoGuide() {
  const { demoMilestones, goToDemoStep } = useStage2App();
  const [open, setOpen] = useState(false);

  const completedCount = DEMO_STEPS.filter((s) => demoMilestones[s.key]).length;

  return (
    <div className="fixed bottom-20 md:bottom-5 left-3 sm:left-4 z-30">
      {open ? (
        <div
          role="dialog"
          aria-label="Demo Guide"
          className="w-[min(23rem,calc(100vw-1.5rem))] bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden"
        >
          <div className="bg-green-800 text-white px-4 py-3 flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <p className="text-sm font-bold leading-tight">Demo Guide</p>
                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-950 text-[10px] font-semibold">
                  Demo data
                </span>
              </div>
              <p className="text-[11px] text-green-100 tabular-nums">
                {completedCount} of {DEMO_STEPS.length} walkthrough steps ticked
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close Demo Guide"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <ul className="p-3 space-y-2 max-h-[60vh] overflow-y-auto">
            {DEMO_STEPS.map((item) => {
              const done = demoMilestones[item.key];
              return (
                <li
                  key={item.key}
                  className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-xs ${
                    done
                      ? 'bg-green-50/70 border-green-200 text-green-950'
                      : 'bg-slate-50 border-slate-200 text-slate-800'
                  }`}
                >
                  <div className="flex items-start gap-2 min-w-0">
                    {done ? (
                      <CheckCircle2 className="w-4 h-4 text-green-700 shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    )}
                    <span className="leading-snug">
                      <span className="font-bold tabular-nums mr-1">
                        {item.stepNumber}.
                      </span>
                      <span className={done ? 'font-semibold' : ''}>
                        {item.label}
                      </span>
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      goToDemoStep(item.stepNumber);
                      setOpen(false);
                    }}
                    className="min-h-[44px] min-w-[52px] inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs font-semibold text-slate-900 hover:bg-slate-100 shrink-0 cursor-pointer"
                  >
                    <span>Go</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="min-h-[44px] inline-flex items-center gap-2 px-3.5 sm:px-4 py-2.5 rounded-2xl bg-green-700 text-white text-xs sm:text-sm font-semibold shadow-lg hover:bg-green-800 transition-colors cursor-pointer"
        >
          <ListChecks className="w-4 h-4 text-amber-200 shrink-0" />
          <span>Demo Guide</span>
          <span className="px-1.5 py-0.5 rounded-md bg-white/15 text-[11px] font-bold tabular-nums">
            {completedCount}/{DEMO_STEPS.length}
          </span>
        </button>
      )}
    </div>
  );
}
