import type { Metadata } from "next";
import { SettingsHome } from "@/components/world/settings-home";
import { ToolPage } from "@/components/world/tool-page";

export const metadata: Metadata = { title: "Settings" };
async function Loaded({ search }: { search: PageProps<"/settings">["searchParams"] }) { const { tab } = await search; return <SettingsHome tab={typeof tab === "string" ? tab : undefined} />; }
export default function SettingsPage({ searchParams }: PageProps<"/settings">) { return <ToolPage href="/settings"><Loaded search={searchParams} /></ToolPage>; }
