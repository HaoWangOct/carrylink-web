'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { anonymousView, type AuthCommand, type AuthResult, type AuthView, type ProfileInput } from '@/auth/contracts';
import { validateCommand } from '@/auth/validation';
import { useLocalAccounts } from './demo-mode';

function validDemoView(view?: AuthView): view is AuthView {
  if (!view || !Number.isFinite(view.retryAt) || !Number.isFinite(view.expiresAt)) return false;
  const { identity, profile, stage } = view;
  if (stage === 'anonymous') return identity === null && profile === null;
  if (identity?.provider !== 'demo' || typeof identity.subject !== 'string' || !identity.subject ||
      !['email', 'phone', 'google'].includes(identity.method) ||
      typeof identity.email !== 'string' || typeof identity.phone !== 'string') return false;
  if (stage === 'verify') return identity.demoVerified === false && profile === null;
  if (identity.demoVerified !== true) return false;
  if (stage === 'profile') return profile === null;
  return stage === 'complete' && profile?.authUserId === identity.subject &&
    Object.keys(blankProfile).every(key => typeof profile[key as keyof ProfileInput] === 'string');
}

const blankProfile: ProfileInput = { firstName: '', lastName: '', dateOfBirth: '', country: 'DE', city: '', address: '', email: '', phone: '' };
function useOnboarding() {
  const localAccounts = useLocalAccounts();
  const [state, setState] = useState<AuthView>(anonymousView);
  const [availability, setAvailability] = useState<'loading' | 'ready' | 'disabled' | 'failed'>(localAccounts ? 'loading' : 'disabled');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<AuthResult>({});
  const [credentials, setCredentials] = useState({ email: '', dial: '+49', number: '', password: '', confirm: '' });
  const [profile, setProfile] = useState<ProfileInput>(blankProfile);
  const active = useRef(false);
  const subject = useRef<string | null>(null);
  const apply = useCallback((next: AuthView) => {
    setState(next);
    if (next.profile) setProfile(next.profile);
    else if (next.identity) {
      const changed = subject.current !== next.identity.subject;
      setProfile(p => ({ ...(changed ? blankProfile : p), email: next.identity!.email || (changed ? '' : p.email), phone: next.identity!.phone || (changed ? '' : p.phone) }));
    }
    subject.current = next.identity?.subject || null;
  }, []);
  useEffect(() => {
    if (!localAccounts || availability !== 'loading') return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]);
    async function checkAvailability() {
      try {
        const response = await fetch('/api/auth/demo', { cache: 'no-store', signal });
        const result: AuthResult = await response.json();
        if (controller.signal.aborted) return;
        if (result.error === 'unavailable') return setAvailability('disabled');
        if (!response.ok || result.error || !validDemoView(result.state)) return setAvailability('failed');
        apply(result.state);
        setAvailability('ready');
      } catch {
        if (!controller.signal.aborted) setAvailability('failed');
      }
    }
    void checkAvailability();
    return () => controller.abort();
  }, [apply, availability, localAccounts]);
  async function send(command: AuthCommand): Promise<AuthResult> {
    if (!localAccounts || availability !== 'ready' || active.current) return {};
    const checked = validateCommand(command);
    if ('error' in checked) { setFeedback(checked); return checked; }
    active.current = true;
    setBusy(true); setFeedback({});
    try {
      const response = await fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(checked.command) });
      const result: AuthResult = await response.json();
      if (result.error === 'unavailable') {
        setAvailability('disabled');
        return { error: 'unavailable' };
      }
      if (result.error) {
        const failure = { error: result.error, fields: result.fields, retryAt: result.retryAt };
        if (failure.retryAt) setState(p => ({ ...p, retryAt: failure.retryAt! }));
        if (failure.error === 'session') setState(anonymousView);
        setFeedback(failure);
        return failure;
      }
      if (!response.ok || !validDemoView(result.state)) throw new Error('Invalid demo response');
      apply(result.state);
      if (command.action === 'signup' || command.action === 'login' || command.action === 'google') setCredentials(p => ({ ...p, password: '', confirm: '' }));
      if (command.action === 'reset') { setCredentials({ email: '', dial: '+49', number: '', password: '', confirm: '' }); setProfile(blankProfile); }
      return result;
    } catch { const result: AuthResult = { error: 'failed' }; setFeedback(result); return result; }
    finally { active.current = false; setBusy(false); }
  }
  return { state, availability, retry: () => setAvailability('loading'), busy, feedback, credentials, setCredentials, profile, setProfile, send, clearFeedback: () => setFeedback({}) };
}
const Context = createContext<ReturnType<typeof useOnboarding> | null>(null);
export function AuthProvider({ children }: { children: ReactNode }) {
  return <Context.Provider value={useOnboarding()}>{children}</Context.Provider>;
}
export function useAuth() { const value = useContext(Context); if (!value) throw new Error('Missing account provider'); return value; }
