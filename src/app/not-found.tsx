import Link from "next/link";
import { Opening } from "@/components/shell/opening";
import { Button } from "@/components/ui/button";

/** For addresses that match no page at all. Only the owner ever sees it. */
export default function NotFound() {
  return <main><Opening title="Uncharted" seed={3}><p>Nothing lives at this address.</p><Button asChild look="primary" className="mt-6 font-ui"><Link href="/">Go home</Link></Button></Opening></main>;
}
