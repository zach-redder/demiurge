"use client";

import { createContext, useContext } from "react";

/** What the text can ask the page around it for: pickers that open over the editor. */
export type Tools = { media: (kind: "image" | "audio", multiple: boolean, use: (ids: string[]) => void) => void; page: (title: string, use: (id: string) => void) => void; video: (use: (v: { assetId: string; url: string }) => void) => void };
export const ToolsContext = createContext<Tools>({ media: () => {}, page: () => {}, video: () => {} });
export const useTools = () => useContext(ToolsContext);
