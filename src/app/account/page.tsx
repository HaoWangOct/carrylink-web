import { PrivateAccount } from "@/components/auth/private-account";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { privateAccounts } from "@/server/auth/mode";

export const metadata = { title: "CarryLink — My drafts", robots: { index: false, follow: false } };

export default async function AccountPage() {
  if (!privateAccounts((await headers()).get("host") ?? "")) redirect("/dashboard");
  return <PrivateAccount />;
}
