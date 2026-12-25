import { Check } from 'lucide-react';

const STEPS = [
  { num: 1, label: 'Activation key' },
  { num: 2, label: 'Your details' },
  { num: 3, label: 'Destination URL' },
] as const;

export function ActivationSteps({ current }: { current: 1 | 2 | 3 }) {
  return (
    <ol aria-label="Activation progress" className="grid grid-cols-3 gap-2 mb-6">
      {STEPS.map((step) => {
        const done = step.num < current;
        const active = step.num === current;
        return (
          <li key={step.num} className="flex flex-col gap-1.5">
            <div
              className={`h-1 rounded-full transition-colors ${
                done || active ? 'bg-[#2563EB]' : 'bg-slate-200'
              }`}
            />
            <div className="flex items-center gap-1.5 text-[11px] font-medium">
              <span
                className={`w-4 h-4 rounded-full inline-flex items-center justify-center shrink-0 text-[10px] ${
                  done
                    ? 'bg-emerald-600 text-white'
                    : active
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-slate-200 text-slate-600'
                }`}
              >
                {done ? <Check className="w-2.5 h-2.5" aria-hidden="true" /> : step.num}
              </span>
              <span className={active ? 'text-[#0F172A]' : done ? 'text-emerald-700' : 'text-slate-500'}>
                {step.label}
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
