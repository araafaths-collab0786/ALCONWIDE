import type { CareerMilestone } from '../types.ts';

interface CareerTimelineProps {
  milestones: CareerMilestone[];
}

export function CareerTimeline({ milestones }: CareerTimelineProps) {
  if (!milestones || milestones.length === 0) {
    return (
      <p className="text-sm text-[#5C403B]">
        Career timeline has not been added yet.
      </p>
    );
  }

  return (
    <ol className="relative space-y-6 before:absolute before:left-[15px] before:top-2 before:bottom-2 before:w-px before:bg-[#D5B290]">
      {milestones.map((step, idx) => {
        const isCurrent = idx === milestones.length - 1;
        return (
          <li key={`${step.year}-${step.title}-${idx}`} className="relative pl-10">
            <span
              aria-hidden="true"
              className={`absolute left-[9px] top-1.5 h-3.5 w-3.5 rounded-full border-2 ${
                isCurrent
                  ? 'bg-[#6C151E] border-[#6C151E]'
                  : 'bg-[#FBF3EA] border-[#0F3D3A]'
              }`}
            />
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <span className="text-xs font-semibold tracking-wide text-[#6C151E] tabular-nums">
                {step.year}
              </span>
              <h4 className="font-serif text-base font-semibold text-[#2B1714]">
                {step.title}
              </h4>
              <span className="text-sm text-[#0F3D3A] font-medium">
                {step.organization}
              </span>
            </div>
            {step.description && (
              <p className="mt-1 text-sm leading-relaxed text-[#5C403B]">
                {step.description}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
