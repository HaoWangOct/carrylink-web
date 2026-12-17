import type { Metadata } from "next";
import { headers } from "next/headers";
import localFont from "next/font/local";
import "./globals.css";
import { LocalAccountDemo } from "@/components/auth/demo-mode";
import { LanguageProvider } from "@/components/language-provider";
import { MockProvider } from "@/mock/provider";
import { authMode, isLocalHost, privateAccounts } from "@/server/auth/mode";

const inter = localFont({
  src: "./fonts/inter-latin.woff2",
  variable: "--font-inter",
  display: "swap",
  weight: "100 900",
});

export const metadata: Metadata = {
  title: "CarryLink — Someone is flying your way",
  description:
    "Discover CarryLink, a peer-to-peer carrying marketplace connecting travelers and senders between China and Germany.",
  icons: { icon: "/carrylink-mark.svg" },
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const host = (await headers()).get("host") ?? "";
  const localAccounts = privateAccounts(host) ? "supabase" : authMode() === "demo" && isLocalHost(host) ? "demo" : "disabled";
  const today = new Date().toISOString().slice(0, 10);
  return (
    <html lang="en">
      <body className={inter.variable}>
        <LanguageProvider>
          <LocalAccountDemo value={localAccounts}>
            <MockProvider today={today}>{children}</MockProvider>
          </LocalAccountDemo>
        </LanguageProvider>
      </body>
    </html>
  );
}
