import 'server-only';
import type { AuthCommand, AuthResult, AuthView } from '@/auth/contracts';
import { demoAdapter } from './demo-adapter';
import { authMode } from './mode';
export interface AdapterResponse { result: AuthResult; sessionId?: string; clearCookie?: boolean; status?: number }
export interface AuthAdapter {
  read(sessionId?: string): AuthView;
  execute(command: AuthCommand, sessionId?: string): AdapterResponse;
}
// No partial live implementation: credentials alone must never turn on sending.
export function getAuthAdapter(): AuthAdapter | null { return authMode() === 'demo' ? demoAdapter : null; }
