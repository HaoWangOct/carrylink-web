import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { privateAccounts } from "@/server/auth/mode";
import { ConfirmEmail } from "@/components/auth/confirm-email";

export const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" as const };

export default async function Page() {
  if (!privateAccounts((await headers()).get("host") ?? "")) notFound();
  return <ConfirmEmail />;
}
