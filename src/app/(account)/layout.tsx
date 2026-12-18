import { headers } from 'next/headers';
import { privateAccounts } from '@/server/auth/mode';
import { PrivateAccount } from '@/components/auth/private-account';
import type { Metadata } from 'next';
import { AuthProvider } from '@/components/auth/provider';
import { AuthFrame } from '@/components/auth/frame';
export const metadata: Metadata = { title: 'CarryLink — Account', robots: { index: false, follow: false } };
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  if (privateAccounts((await headers()).get('host') ?? '')) {
    return <PrivateAccount sandbox={process.env.CARRYLINK_ORDER_SANDBOX === "enabled"} />;
  }
  return <AuthProvider><AuthFrame>{children}</AuthFrame></AuthProvider>;
}
