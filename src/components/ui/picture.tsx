import type { ComponentProps } from "react";
import { fileUrl } from "@/lib/api";

/** A picture from the library. Files sit behind the owner check, so they can't go through the public image optimizer. */
// eslint-disable-next-line @next/next/no-img-element
export const Picture = ({ id, alt, ...p }: { id: string; alt: string } & ComponentProps<"img">) => <img src={fileUrl(id)} alt={alt} loading="lazy" decoding="async" {...p} />;
