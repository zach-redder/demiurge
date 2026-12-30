"use client";

import { PlusIcon, XIcon } from "@phosphor-icons/react/dist/ssr";
import { NodeViewWrapper, type ReactNodeViewProps } from "@tiptap/react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { EntrySummary } from "@/components/ui/entry";
import { Skeleton } from "@/components/ui/feedback";
import { Picture } from "@/components/ui/picture";
import { useWorld } from "@/components/world/context";
import { useBrief } from "@/components/world/use-brief";
import { fileUrl } from "@/lib/api";
import { videoEmbed } from "@/lib/video";
import { useTools } from "./tools";

const frame = (selected: boolean) => cx("rounded-card", selected && "outline-2 outline-offset-4 outline-brass");

function Caption({ node, updateAttributes, editor }: Pick<ReactNodeViewProps, "node" | "updateAttributes" | "editor">) {
  const text = String(node.attrs.caption ?? "");
  if (!editor.isEditable) return text ? <figcaption className="mt-2 font-ui text-ui-sm text-muted">{text}</figcaption> : null;
  return <figcaption className="mt-2"><input aria-label="Caption" placeholder="Add a caption" value={text} onChange={(e) => updateAttributes({ caption: e.target.value })} className="w-full rounded-control bg-transparent font-ui text-ui-sm text-muted" /></figcaption>;
}
export const ImageView = (p: ReactNodeViewProps) => (
  <NodeViewWrapper as="figure">
    <div data-drag-handle className={frame(p.selected)}><Picture id={String(p.node.attrs.assetId)} alt={String(p.node.attrs.caption || "Picture without a caption")} className="max-w-full rounded-card" /></div>
    <Caption {...p} />
  </NodeViewWrapper>
);
export const AudioView = (p: ReactNodeViewProps) => (
  <NodeViewWrapper as="figure" className={frame(p.selected)}><audio controls preload="metadata" src={fileUrl(String(p.node.attrs.assetId))} aria-label={String(p.node.attrs.caption || "Sound")} className="w-full" /><Caption {...p} /></NodeViewWrapper>
);
export const VideoFrame = ({ url, title }: { url: string; title: string }) => {
  const src = videoEmbed(url);
  return src ? (
    <iframe src={src} title={title} loading="lazy" allowFullScreen allow="encrypted-media; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" className={cx("w-full rounded-card border bg-panel", src.includes("youtube") ? "aspect-video" : "mx-auto aspect-9/16 max-w-aside")} />
  ) : <a href={url} target="_blank" rel="noopener noreferrer">{url}</a>;
};
export const VideoView = (p: ReactNodeViewProps) => (
  <NodeViewWrapper as="figure"><div data-drag-handle className={frame(p.selected)}><VideoFrame url={String(p.node.attrs.url)} title={String(p.node.attrs.caption || "Video")} /></div><Caption {...p} /></NodeViewWrapper>
);
export function GalleryView({ node, updateAttributes, editor, selected }: ReactNodeViewProps) {
  const tools = useTools(), ids = (Array.isArray(node.attrs.assetIds) ? node.attrs.assetIds : []) as string[];
  return (
    <NodeViewWrapper as="figure" className={frame(selected)}>
      <ul data-gallery="" className="grid grid-cols-2 gap-2 md:grid-cols-3">
        {ids.map((id, i) => (
          <li key={id} className="group relative">
            <a href={fileUrl(id)} target="_blank" rel="noopener noreferrer"><Picture id={id} alt={`Picture ${i + 1} of ${ids.length}`} className="aspect-square w-full rounded-control object-cover" /></a>
            {editor.isEditable && <button type="button" aria-label={`Remove picture ${i + 1}`} onClick={() => updateAttributes({ assetIds: ids.filter((x) => x !== id) })} className="absolute right-1 top-1 grid size-8 place-items-center rounded-control border bg-overlay opacity-0 transition focus-visible:opacity-100 group-hover:opacity-100 max-md:opacity-100"><XIcon aria-hidden className="size-4" /></button>}
          </li>
        ))}
      </ul>
      {editor.isEditable && <Button data-edits size="sm" look="quiet" className="mt-2 font-ui" onClick={() => tools.media("image", true, (more) => updateAttributes({ assetIds: [...new Set([...ids, ...more])] }))}><PlusIcon aria-hidden className="size-4" />Add pictures</Button>}
    </NodeViewWrapper>
  );
}
export function CardView({ node, selected }: ReactNodeViewProps) {
  const { brief, loading } = useBrief(node.attrs.id as string | null), { lookOf } = useWorld();
  return (
    <NodeViewWrapper data-drag-handle className={cx("font-ui", frame(selected))}>
      {brief ? <Link href={`/e/${brief.id}`} data-card="" data-accent={lookOf(brief).accent} className="accent-light block rounded-card border bg-panel p-4 shadow-lit transition hover:border-accent-line"><EntrySummary title={brief.title} type={lookOf(brief)} summary={brief.summary} canon={brief.canon} /></Link>
        : loading ? <div className="rounded-card border bg-panel p-4"><Skeleton className="h-12" /></div>
        : <p className="rounded-card border bg-panel p-4 text-ui-sm text-muted">This page is in the trash.</p>}
    </NodeViewWrapper>
  );
}
