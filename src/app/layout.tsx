import type { Metadata, Viewport } from "next";
import { Cinzel, Inter, Literata } from "next/font/google";
import { ToastProvider } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/overlays";
import "@/styles/globals.css";

const cinzel = Cinzel({ subsets: ["latin", "latin-ext"], variable: "--font-cinzel" });
const literata = Literata({ subsets: ["latin", "latin-ext"], style: ["normal", "italic"], variable: "--font-literata" });
const inter = Inter({ subsets: ["latin", "latin-ext"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: { default: "Demiurge", template: "%s | Demiurge" },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { colorScheme: "dark" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${cinzel.variable} ${literata.variable} ${inter.variable}`}>
      <body className="min-h-dvh font-ui">
        <TooltipProvider><ToastProvider>{children}</ToastProvider></TooltipProvider>
      </body>
    </html>
  );
}
