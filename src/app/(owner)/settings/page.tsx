import type { Metadata } from "next";
import { SettingsHome } from "@/components/world/settings-home";
import { ToolPage } from "@/components/world/tool-page";

export const metadata: Metadata = { title: "Settings" };
export default function SettingsPage() { return <ToolPage href="/settings"><SettingsHome /></ToolPage>; }
