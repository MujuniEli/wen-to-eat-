import React from "react";

export type ScheduleId = "16/8" | "20/4";
export type FastingSchedule = ScheduleId | null;

interface Option {
  id: ScheduleId;
  label: string;
  description: string;
}

const OPTIONS: Option[] = [
  { id: "16/8", label: "16 / 8", description: "A daily intermittent fasting schedule where you fast (no calories) for 16 hours and eat all your meals within an 8-hour window." },
  { id: "20/4", label: "20 / 4", description: "An advanced time-restricted eating schedule where you fast for 20 hours and eat all your daily food within a 4-hour window." },
];

interface Props {
  value: FastingSchedule;
  onChange: (s: ScheduleId) => void;
}

/**
 * ScheduleSelector
 * - role="radiogroup" + role="radio" for accessibility
 * - only one option can be selected; onChange receives '16/8' or '20/4'
 */
export default function ScheduleSelector({ value, onChange }: Props) {
  const groupId = React.useId();
  return (
    <div role="radiogroup" aria-label="Choose fasting schedule" className="flex gap-4">
      {OPTIONS.map((opt) => {
        const selected = value === opt.id;
        const descriptionId = `${groupId}-${opt.id}`;

        return (
          <div
            key={opt.id}
            role="radio"
            aria-checked={selected}
            aria-label={opt.label}
            aria-describedby={descriptionId}
            tabIndex={0}
            onClick={() => onChange(opt.id)}
            onKeyDown={(e: React.KeyboardEvent) => {
              // support Enter and Space to toggle selection
              if (e.key === "Enter" || e.code === "Space") {
                e.preventDefault();
                onChange(opt.id);
              }
            }}
            className={
              "group/card relative cursor-pointer select-none rounded-lg border-2 p-4 pb-7 w-56 transition-shadow flex items-start gap-3 " +
              (selected
                ? "border-primary bg-primary/10 shadow-md"
                : "border-primary hover:shadow-sm")
            }
          >
            <div className="flex size-8 flex-none items-center justify-center border-2 border-primary bg-white text-slate-900">
              {selected && (
                /* check mark */
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M5 13l4 4L19 7" />
                </svg>
              )}
            </div>

            <div className="text-left">
              <div className="font-semibold text-lg leading-tight">{opt.label}</div>
            </div>
            <span className="group/info absolute right-1 bottom-1 cursor-help rounded-full bg-white p-1 text-slate-900">
              <svg aria-hidden="true" data-icon="ios-information-circle-outline" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                <circle cx="12" cy="12" r="9.75" />
                <circle cx="12" cy="7.5" r="1.1" fill="currentColor" stroke="none" />
                <path d="M10.5 11H12v6m-1.75 0h3.5" />
              </svg>
              <span
                id={descriptionId}
                role="tooltip"
                className="invisible absolute right-0 bottom-full z-10 w-52 max-w-[40vw] rounded-lg bg-slate-900 p-3 text-left text-sm text-white shadow-lg group-hover/info:visible group-focus-visible/card:visible"
              >
                {opt.description}
              </span>
            </span>
          </div>
        );
      })}
    </div>
  );
}
