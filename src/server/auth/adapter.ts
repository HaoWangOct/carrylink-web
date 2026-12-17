import 'server-only';
import type { AuthCommand, AuthResult, AuthView } from '@/auth/contracts';
import { demoAdapter } from './demo-adapter';
import { authMode } from './mode';
export interface AdapterResponse { result: AuthResult; sessionId?: string; clearCookie?: boolean; status?: number }
export interface AuthAdapter {
  read(sessionId?: string): AuthView;
  execute(command: AuthCommand, sessionId?: string): AdapterResponse;
}
// This adapter serves the demo endpoint only. Private accounts use /api/account.
export function getAuthAdapter(): AuthAdapter | null { return authMode() === 'demo' ? demoAdapter : null; }
