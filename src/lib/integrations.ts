import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { Run, updateRun } from './runs';

export type Provider = 'strava' | 'whoop';
type Token = { access_token: string; refresh_token?: string; expires_at?: number; expires_in?: number; savedAt?: number };
const base = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');
let tokenQueue: Promise<unknown> = Promise.resolve();
function withTokenLock<T>(job: () => Promise<T>): Promise<T> {
  const result = tokenQueue.then(job);
  tokenQueue = result.catch(() => undefined);
  return result;
}
export const configured = !!base;
const api = async (path: string, data?: object) => {
  if (!base) throw new Error('Set EXPO_PUBLIC_API_URL to your HTTPS OAuth service address.');
  const response = await fetch(`${base}${path}`, data ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) } : undefined);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Service unavailable');
  return result;
};
export const available = (): Promise<{ strava: boolean; whoop: boolean }> => api('/config');
export async function getToken(provider: Provider): Promise<Token | null> {
  const raw = await SecureStore.getItemAsync(`dayone.${provider}`);
  return raw ? JSON.parse(raw) as Token : null;
}
export async function disconnect(provider: Provider) { await withTokenLock(() => SecureStore.deleteItemAsync(`dayone.${provider}`)); }
async function store(provider: Provider, token: Token) { await withTokenLock(() => SecureStore.setItemAsync(`dayone.${provider}`, JSON.stringify({ ...token, savedAt: Date.now() }))); }
export async function connect(provider: Provider) {
  if (!base) throw new Error('The OAuth service has not been configured.');
  const verifier = Array.from(Crypto.getRandomBytes(32), b => b.toString(16).padStart(2, '0')).join('');
  const challenge = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier);
  const result = await WebBrowser.openAuthSessionAsync(`${base}/oauth/${provider}/start?challenge=${challenge}`, 'dayone://connect');
  if (result.type !== 'success') return false;
  const callback = new URL(result.url);
  if (callback.protocol !== 'dayone:' || callback.host !== 'connect' || callback.searchParams.get('provider') !== provider) throw new Error('Unexpected authorization redirect');
  if (callback.searchParams.get('error')) throw new Error(callback.searchParams.get('error')!);
  const ticket = callback.searchParams.get('ticket');
  if (!ticket) throw new Error('No authorization ticket returned');
  await store(provider, await api('/oauth/redeem', { ticket, verifier }));
  return true;
}
async function access(provider: Provider) {
  return withTokenLock(async () => {
  let token = await getToken(provider);
  if (!token) throw new Error(`Connect ${provider.toUpperCase()} first.`);
  const expiresAt = token.expires_at || ((token.savedAt || 0) / 1000 + (token.expires_in || 0));
  if (expiresAt && expiresAt < Date.now() / 1000 + 120) {
    if (!token.refresh_token) throw new Error('Connection expired. Reconnect to continue.');
    token = await api(`/oauth/${provider}/refresh`, { refresh_token: token.refresh_token });
    await SecureStore.setItemAsync(`dayone.${provider}`, JSON.stringify({ ...token, savedAt: Date.now() }));
  }
  return token!.access_token;
  });
}
export async function getRecovery(): Promise<number | null> {
  const response = await api('/whoop/recovery', { access_token: await access('whoop') });
  return response.recovery?.score?.recovery_score ?? null;
}
export async function uploadRun(run: Run) {
  if (run.stravaUploadId) throw new Error('This run was already sent to Strava.');
  const response = await api('/strava/upload', { access_token: await access('strava'), run });
  if (!response.id) throw new Error('Strava did not confirm the upload. Check Strava before retrying.');
  await updateRun({ ...run, stravaUploadId: response.id });
  return response;
}
