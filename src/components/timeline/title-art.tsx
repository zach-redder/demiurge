import { cx } from "@/components/ui/cx";
import { titleFace } from "@/lib/title-face";
import type { TitleStyle } from "@/lib/story";

const looks: Record<TitleStyle, string> = {
  Engraved: "font-display font-semibold text-brass-bright text-shadow-engraved",
  Broadcast: "font-ui font-semibold uppercase tracking-broadcast text-text text-shadow-split",
  Neon: "font-ui font-medium text-accent text-shadow-neon",
  Storybook: "font-reading font-semibold italic text-text text-shadow-lift",
  Wide: "font-ui font-regular uppercase tracking-wide text-pale text-shadow-lift",
  Plain: "font-reading font-semibold text-text text-shadow-lift",
};
/** A title drawn in its series' or its own style. Without one, short names are engraved and long ones stay readable. */
export function TitleArt({ title, look, large }: { title: string; look: TitleStyle | null; large?: boolean }) {
  const style = look ?? (titleFace(title, "display") === "display" ? "Engraved" : "Plain");
  return <span className={cx("line-clamp-3 text-balance break-words", large ? "text-title-sm" : "text-section", looks[style])}>{title || "Untitled"}</span>;
}
