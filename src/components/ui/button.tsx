import type { ComponentProps, ReactNode } from "react";
import { CircleNotchIcon } from "@phosphor-icons/react/dist/ssr";
import { Slot } from "radix-ui";
import { cx } from "./cx";

const base =
  "inline-flex shrink-0 select-none items-center justify-center gap-2 rounded-control font-medium transition enabled:active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:opacity-50";
const looks = {
  primary: "bg-brass bg-brass-plate text-canvas shadow-key enabled:hover:brightness-110 enabled:active:brightness-95",
  secondary: "border border-control bg-raised text-text shadow-lit enabled:hover:border-muted enabled:hover:bg-overlay enabled:active:shadow-well",
  quiet: "text-muted hover:bg-raised hover:text-text",
  danger: "border border-danger/50 bg-panel text-danger shadow-lit enabled:hover:border-danger enabled:hover:bg-danger/10",
};
const sizes = { md: "h-control px-4 text-ui-sm max-md:h-touch", sm: "h-8 px-3 text-ui-xs max-md:h-touch" };

type ButtonProps = ComponentProps<"button"> & {
  look?: keyof typeof looks;
  size?: keyof typeof sizes;
  loading?: boolean;
  asChild?: boolean;
};

export function Button({ look = "secondary", size = "md", loading, asChild, className, children, disabled, ...rest }: ButtonProps) {
  const cls = cx(base, looks[look], sizes[size], className);
  if (asChild) return <Slot.Root className={cls} {...rest}>{children}</Slot.Root>;
  return (
    <button type="button" className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading && <CircleNotchIcon aria-hidden className="size-4 animate-turn motion-reduce:animate-none" />}
      {children}
    </button>
  );
}

export function IconButton({ label, className, children, ...rest }: ComponentProps<"button"> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      className={cx(base, looks.quiet, "size-control max-md:size-touch aria-pressed:bg-raised aria-pressed:text-brass [&_svg]:size-icon", className)}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-6 min-w-6 items-center justify-center rounded-control border border-line bg-panel px-1 font-ui shadow-lit text-ui-xs text-muted">
      {children}
    </kbd>
  );
}
