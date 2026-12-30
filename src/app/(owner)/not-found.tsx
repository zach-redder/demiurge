import Link from "next/link";
import { Opening } from "@/components/shell/opening";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return <main><Opening title="Uncharted" seed={3}><p>Nothing lives at this address. It may have been renamed or moved to the trash.</p><Button asChild look="primary" className="mt-6 font-ui"><Link href="/">Go home</Link></Button></Opening></main>;
}
