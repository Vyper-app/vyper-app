import { useState } from 'react';
import { CaretDown, CaretUp, Calculator } from '@phosphor-icons/react';
import type { MathFormulaStep } from '@shared/types';

export function MathAuditDrawer({
  steps,
  defaultOpen = false,
}: {
  steps: MathFormulaStep[];
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);

  if (!steps || steps.length === 0) return null;

  return (
    <div className="hairline-b bg-[#090B0E]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-4 sm:px-5 py-3 flex items-center justify-between text-left cursor-pointer hover:bg-white/[0.02] transition-colors"
      >
        <div className="flex items-center gap-2">
          <Calculator size={15} weight="duotone" className="text-[#3B82F6]" />
          <span className="text-[12px] font-semibold text-[#F4F6FA]">Verify Math</span>
          <span className="text-[11px] text-[#636E80]">{steps.length} proofs</span>
        </div>
        {open ? (
          <CaretUp size={14} className="text-[#98A2B3]" />
        ) : (
          <CaretDown size={14} className="text-[#98A2B3]" />
        )}
      </button>

      {open && (
        <div>
          {steps.map((step, i) => (
            <div key={`${step.label}_${i}`} className="hairline-t px-4 sm:px-5 py-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#F4F6FA]">{step.label}</span>
                <span className="text-[11px] font-mono-num font-semibold text-[#3B82F6]">
                  {step.result}
                </span>
              </div>
              <div className="text-[11px] font-mono-num text-[#98A2B3]">{step.formula}</div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {Object.entries(step.inputs).map(([k, v]) => (
                  <span
                    key={k}
                    className="px-2 py-0.5 rounded-md bg-[#111620] text-[10px] font-mono-num text-[#98A2B3]"
                  >
                    {k}: <span className="text-[#F4F6FA]">{String(v)}</span>
                  </span>
                ))}
              </div>
              <div className="text-[10px] text-[#636E80] pt-0.5">Source: {step.source}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
