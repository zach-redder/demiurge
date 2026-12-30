import type { Metadata } from "next";
import { CalendarEditor } from "@/components/world/calendar-editor";

export const metadata: Metadata = { title: "Calendar" };
export default function CalendarPage() { return <main><CalendarEditor /></main>; }
