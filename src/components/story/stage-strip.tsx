"use client";

import { CheckIcon } from "@phosphor-icons/react/dist/ssr";
import { cx } from "@/components/ui/cx";

/** The road from idea to release. Choosing a stage moves the piece there. */
export function StageStrip({ stages, value, onChange }: { stages: string[]; value: string; onChange: (stage: string | null) => void }) {
  const at = stages.indexOf(value);
  return (
    <div role="group" aria-label="Stage" className="overflow-x-auto pb-1">
      <ol className="flex min-w-max">
        {stages.map((s, i) => (
          <li key={s} className="flex items-center">
            {i > 0 && <span aria-hidden className={cx("h-px w-4 md:w-6", i <= at ? "bg-brass" : "bg-control")} />}
            <button type="button" aria-pressed={i === at} onClick={() => onChange(i === at ? null : s)} className={cx("flex h-8 items-center gap-1 rounded-full border px-3 text-ui-xs transition-colors max-md:h-touch", i === at ? "border-brass bg-brass bg-brass-plate font-medium text-canvas" : i < at ? "border-brass/50 text-brass hover:bg-raised" : "border-line text-muted hover:border-control hover:text-text")}>
              {i < at && <CheckIcon aria-hidden weight="bold" className="size-3" />}{s}
            </button>
          </li>
        ))}
      </ol>
      {value && at < 0 && <p className="mt-2 text-ui-xs text-muted">Now at “{value}”, a stage that no longer exists.</p>}
    </div>
  );
}
