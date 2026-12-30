import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/world/page-skeleton";
import { TypeEditor } from "@/components/world/type-editor";
import { typesHere } from "@/server/world/context";
import { FIXED_TYPES } from "@/server/world/settings";

export const metadata: Metadata = { title: "Type" };
type Props = { params: Promise<{ id: string }> };
async function Type({ params }: Props) {
  const { id } = await params, type = (await typesHere()).find((t) => t.id === id);
  if (!type) notFound();
  return <TypeEditor key={type.id} type={type} fixed={FIXED_TYPES.includes(type.key)} />;
}
export default function TypePage(props: Props) { return <main><Suspense fallback={<PageSkeleton />}><Type {...props} /></Suspense></main>; }
