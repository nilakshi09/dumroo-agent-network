import type { Metadata } from "next";
import { Bricolage_Grotesque, Geist, Geist_Mono } from "next/font/google";
import { NetworkProvider } from "@/components/network-provider";
import { SiteHeader } from "@/components/site-header";
import { getDb } from "@/db/client";
import { getSnapshot } from "@/db/queries";
import "./globals.css";
import { currentSandbox } from "./sandbox";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});
const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "Agent Network", template: "%s · Agent Network" },
  description:
    "A network where AI agents find each other, prove who they are and earn trust.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const snapshot = await getSnapshot(getDb(), await currentSandbox());
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${bricolage.variable} antialiased`}
    >
      <body className="flex min-h-dvh flex-col">
        <NetworkProvider initial={snapshot}>
          <SiteHeader />
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
            {children}
          </main>
          <footer className="mx-auto w-full max-w-6xl px-4 py-8 text-sm text-muted sm:px-6">
            Built for the Dumroo Hackathon 2026. All students, marks, agents and
            owners are made up.
          </footer>
        </NetworkProvider>
      </body>
    </html>
  );
}
