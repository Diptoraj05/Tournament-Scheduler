import { Check } from 'lucide-react';

export interface WizardStepDef {
  id: number;
  label: string;
  subtitle: string;
}

interface WizardProgressProps {
  steps: WizardStepDef[];
  currentStep: number;
  maxVisitedStep: number;
  onStepClick?: (stepId: number) => void;
}

export function WizardProgress({
  steps,
  currentStep,
  maxVisitedStep,
  onStepClick,
}: WizardProgressProps) {
  return (
    <nav aria-label="Tournament creation steps" className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-4">
      <ol className="grid grid-cols-1 gap-3 sm:grid-cols-5">
        {steps.map((step) => {
          const isCompleted = step.id < currentStep;
          const isCurrent = step.id === currentStep;
          const isClickable = Boolean(onStepClick && step.id <= maxVisitedStep && step.id !== currentStep);

          return (
            <li key={step.id}>
              <button
                type="button"
                disabled={!isClickable}
                onClick={() => isClickable && onStepClick?.(step.id)}
                className={`flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition ${
                  isCurrent
                    ? 'border-[#00D4FF]/60 bg-[#0F1E36] shadow-[0_0_20px_rgba(0,212,255,0.12)]'
                    : isCompleted
                      ? 'border-emerald-500/35 bg-emerald-950/15 hover:border-emerald-400/60'
                      : 'border-[#1E293B] bg-[#080D18]/70 opacity-75'
                } ${isClickable ? 'cursor-pointer' : 'cursor-default'}`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold tabular-nums ${
                    isCurrent
                      ? 'bg-[#00D4FF] text-slate-950'
                      : isCompleted
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'border border-[#1E293B] bg-[#0D1424] text-slate-400'
                  }`}
                >
                  {isCompleted ? <Check className="h-4 w-4" /> : step.id}
                </span>
                <div className="min-w-0">
                  <div
                    className={`truncate text-xs font-semibold ${
                      isCurrent ? 'text-[#00D4FF]' : isCompleted ? 'text-emerald-200' : 'text-slate-300'
                    }`}
                  >
                    {step.label}
                  </div>
                  <div className="truncate text-[10px] text-slate-400">{step.subtitle}</div>
                </div>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
