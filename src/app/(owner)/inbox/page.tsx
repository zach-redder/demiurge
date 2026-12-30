import type { Metadata } from "next";
import { Opening } from "@/components/shell/opening";

export const metadata: Metadata = { title: "Inbox" };

export default function InboxPage() {
  return <main><Opening title="Inbox" icon="tray" seed={5}><p>Ideas you catch in a hurry wait here until you sort them.</p><p className="mt-3 text-ui-sm">Quick capture arrives with entries.</p></Opening></main>;
}
