import 'server-only';

export function authMode() {
  return process.env.CARRYLINK_AUTH_MODE ?? (process.env.NODE_ENV === 'development' ? 'demo' : 'disabled');
}

export function isLocalHost(host: string) {
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/.test(host);
}

export function privateAccounts(host: string) {
  return process.env.NODE_ENV === 'development' && authMode() === 'supabase' && isLocalHost(host);
}
