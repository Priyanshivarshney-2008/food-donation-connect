import { MessageCircle, X } from 'lucide-react';
import { useState } from 'react';

interface CannedPrompt {
  id: string;
  question: string;
  answer: string;
}

const CANNED_ANSWERS: CannedPrompt[] = [
  {
    id: 'q-verify',
    question: 'How does pickup code verification work?',
    answer:
      'When a verified organization reserves portions, a 6-character demo pickup code appears in My Pickups. At collection, the donor selects that organization’s reservation in Donation Details and enters the code. Five wrong attempts lock the reservation. In Stage 3, codes use server-side HMAC verification.',
  },
  {
    id: 'q-fhc',
    question: 'What do Food Handling Check badges mean?',
    answer:
      'Badges reflect deterministic time, storage, and allergen guidance checks (WHO/FDA/FSSAI). "No rule-based warning detected" does not guarantee food safety—all preparation, temperature, and allergen details are donor-declared and unverified.',
  },
  {
    id: 'q-unverified',
    question: 'Why is Reserve disabled as "Verification pending"?',
    answer:
      'New recipient organizations start unverified so canteens only hand over food to approved community partners. Switch to Asha Welfare Foundation or Mathura Community Kitchen in Demo controls to test verified reservations.',
  },
  {
    id: 'q-safety',
    question: 'Can this assistant check if a meal is ready to eat?',
    answer:
      'No. This mock assistant cannot judge food quality, certify food safety, or determine allergens. Always inspect physical packaging, donor-declared timestamps, and declared allergens directly.',
  },
];

export function DemoAssistant() {
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string>(CANNED_ANSWERS[0].id);

  const selected =
    CANNED_ANSWERS.find((item) => item.id === selectedId) ?? CANNED_ANSWERS[0];

  return (
    <div className="fixed bottom-20 md:bottom-5 right-3 sm:right-4 z-30">
      {open ? (
        <div
          role="dialog"
          aria-label="Food Donation Assistant"
          className="w-[min(22rem,calc(100vw-1.5rem))] bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden"
        >
          <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold leading-tight">
                Food Donation Assistant
              </p>
              <p className="text-[11px] text-amber-300 font-medium">
                Mock Assistant (not real AI)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close assistant"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 space-y-3">
            <p className="text-xs text-slate-500">
              Select a canned topic (local replies only; never makes food-safety
              verdicts or invents allergens):
            </p>

            <div className="space-y-1.5">
              {CANNED_ANSWERS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full text-left min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                    selectedId === item.id
                      ? 'bg-green-50 border-green-300 text-green-900 font-semibold'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {item.question}
                </button>
              ))}
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-800 leading-relaxed">
              {selected.answer}
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Food Donation Assistant"
          className="min-h-[44px] inline-flex items-center gap-2 px-3 sm:px-4 py-2.5 rounded-2xl bg-slate-900 text-white text-xs sm:text-sm font-semibold shadow-lg hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <MessageCircle className="w-4 h-4 text-green-400 shrink-0" />
          <span className="sm:hidden">Assistant</span>
          <span className="hidden sm:inline">Food Donation Assistant</span>
        </button>
      )}
    </div>
  );
}
