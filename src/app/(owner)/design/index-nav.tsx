"use client";

import { useEffect, useState } from "react";
import { Select } from "@/components/ui/pickers";
import { cx } from "@/components/ui/cx";

export function IndexNav({ sections }: { sections: { id: string; label: string }[] }) {
  const [current, setCurrent] = useState(sections[0].id);
  useEffect(() => {
    const seen = new IntersectionObserver(
      (es) => es.forEach((e) => { if (e.isIntersecting) setCurrent(e.target.id); }),
      { rootMargin: "-20% 0% -70% 0%" },
    );
    sections.forEach((s) => { const el = document.getElementById(s.id); if (el) seen.observe(el); });
    return () => seen.disconnect();
  }, [sections]);
  return (
    <nav aria-label="On this page" className="sticky top-0 z-10 max-lg:-mx-4 max-lg:border-b max-lg:bg-canvas max-lg:px-4 max-lg:py-2 lg:top-8 lg:self-start">
      <div className="lg:hidden">
        <Select aria-label="Jump to a section" value={current} onValueChange={(id) => document.getElementById(id)?.scrollIntoView()} options={sections.map((s) => ({ value: s.id, label: s.label }))} />
      </div>
      <ul className="grid gap-1 max-lg:hidden">
        {sections.map((s) => (
          <li key={s.id} className="relative">
            {current === s.id && <span aria-hidden className="engraved-mark absolute inset-y-1 left-0" />}
            <a href={`#${s.id}`} aria-current={current === s.id ? "location" : undefined} className={cx("block rounded-control py-1 pl-4 text-ui-sm transition-colors hover:text-text", current === s.id ? "text-text" : "text-muted")}>{s.label}</a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
