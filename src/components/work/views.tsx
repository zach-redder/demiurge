"use client";

import type { ReactNode } from "react";
import type { Workspace } from "@/lib/work";
import { PartNotice, PartText } from "./part-text";
import { Board, ReadThrough, Target, Write } from "./manuscript";
import { ProgressView } from "./progress";
import { useFacts, useWork } from "./context";

export type View = { value: string; label: string; show: () => ReactNode };
const progress: View = { value: "progress", label: "Progress", show: () => <ProgressView /> };

/** The piece's own text, for work that is one page long. */
function Page() {
  const { root } = useWork(), { number, title } = useFacts();
  return <div className="mx-auto max-w-measure"><PartNotice id={root.id} /><PartText id={root.id} label={`Text of ${title(root)}`} placeholder="Write, or type [[ to link a page" /><div className="mt-8 w-menu"><Target words={root.words} target={number(root, "word_target")} /></div></div>;
}
const page: View[] = [{ value: "write", label: "Write", show: () => <Page /> }, progress];

const all: Partial<Record<Workspace, View[]>> = {
  manuscript: [{ value: "write", label: "Write", show: () => <Write binder="Chapters and scenes" /> }, { value: "read", label: "Read through", show: () => <ReadThrough /> }, { value: "board", label: "Board", show: () => <Board columns="chapter" cards="scene" /> }, progress],
  page,
};
export const viewsOf = (kind: Workspace): View[] => all[kind] ?? page;
