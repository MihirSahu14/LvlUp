import { Linking } from 'react-native';
import { SleepRecord, dayKey } from './game';
import { getSecret, setSecret } from './secrets';

// WHOOP's OAuth, done entirely on the phone. WHOOP's docs say a client secret belongs on a server;
// this app has no server and only its owner uses it, so the secret is kept in the iPhone Keychain instead.
// ponytail: untested against the live API until a real WHOOP app is connected. Endpoints are from developer.whoop.com (v2).
export const WHOOP_REDIRECT = 'levelup://whoop';
const AUTH = 'https://api.prod.whoop.com/oauth/oauth2/auth';
const TOKEN = 'https://api.prod.whoop.com/oauth/oauth2/token';
const API = 'https://api.prod.whoop.com/developer/v2';
const SCOPE = 'offline read:sleep read:recovery';

export const form = (o: Record<string, string>) =>
  Object.entries(o)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');

/** The ?a=b&c=d part of a redirect link. */
export const query = (url: string) =>
  new Map(
    (url.split('?')[1] ?? '').split('&').map((kv) => {
      const [k, v = ''] = kv.split('=');
      return [k, decodeURIComponent(v)] as const;
    }),
  );

export const isWhoopRedirect = (url: string) => url.startsWith(WHOOP_REDIRECT);
export const whoopConnected = async () => !!(await getSecret('whoop_refresh'));

/** Step 1: open WHOOP's sign-in page. WHOOP then sends the user back to levelup://whoop?code=... */
export async function startWhoopLogin() {
  const id = await getSecret('whoop_id');
  if (!id || !(await getSecret('whoop_secret'))) throw new Error('Enter your WHOOP Client ID and Client Secret first.');
  const state = Math.random().toString(36).slice(2, 10).padEnd(8, '0'); // WHOOP requires exactly 8 characters
  await setSecret('whoop_state', state);
  await Linking.openURL(`${AUTH}?${form({ response_type: 'code', client_id: id, redirect_uri: WHOOP_REDIRECT, scope: SCOPE, state })}`);
}

async function token(params: Record<string, string>): Promise<string> {
  const res = await fetch(TOKEN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form({ ...params, client_id: await getSecret('whoop_id'), client_secret: await getSecret('whoop_secret') }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.access_token) throw new Error(`WHOOP sign-in failed (${res.status}). ${json.error_description ?? json.error ?? ''}`.trim());
  if (json.refresh_token) await setSecret('whoop_refresh', json.refresh_token); // refresh tokens rotate: always keep the newest
  return json.access_token;
}

/** Step 2: the app was opened by the redirect. Trade the code for tokens. */
export async function finishWhoopLogin(url: string) {
  const q = query(url);
  if (q.get('error')) throw new Error(`WHOOP said: ${q.get('error_description') ?? q.get('error')}`);
  if (!q.get('code') || q.get('state') !== (await getSecret('whoop_state'))) throw new Error('WHOOP sign-in did not match this app. Try Connect again.');
  await token({ grant_type: 'authorization_code', code: q.get('code')!, redirect_uri: WHOOP_REDIRECT });
}

export const disconnectWhoop = () => setSecret('whoop_refresh', '');

let inFlight: Promise<Record<string, SleepRecord>> | null = null;

/** Sleep for the last few days, keyed by the day the user woke up. Empty when WHOOP is not connected. */
export function fetchWhoopSleep(): Promise<Record<string, SleepRecord>> {
  // One at a time: two refreshes with the same refresh token make the second one fail.
  inFlight ??= load().finally(() => (inFlight = null));
  return inFlight;
}

async function load(): Promise<Record<string, SleepRecord>> {
  const refresh = await getSecret('whoop_refresh');
  if (!refresh) return {};
  const access = await token({ grant_type: 'refresh_token', refresh_token: refresh, scope: 'offline' });
  const get = async (path: string) => {
    const res = await fetch(`${API}${path}?limit=10`, { headers: { Authorization: `Bearer ${access}` } });
    if (!res.ok) throw new Error(`WHOOP data request failed (${res.status}).`);
    return ((await res.json()).records ?? []) as any[];
  };
  const [sleeps, recoveries] = await Promise.all([get('/activity/sleep'), get('/recovery')]);
  const recoveryBySleep = new Map(recoveries.filter((r) => r.score_state === 'SCORED').map((r) => [r.sleep_id, r.score?.recovery_score]));

  const out: Record<string, SleepRecord> = {};
  // Oldest first, so that if a day has two main sleeps the latest one wins.
  for (const sl of sleeps.filter((x) => !x.nap && x.score_state === 'SCORED' && x.score?.stage_summary).reverse()) {
    const st = sl.score.stage_summary;
    const asleepMs = (st.total_light_sleep_time_milli ?? 0) + (st.total_slow_wave_sleep_time_milli ?? 0) + (st.total_rem_sleep_time_milli ?? 0);
    const [start, end] = [new Date(sl.start), new Date(sl.end)];
    out[dayKey(end)] = {
      hours: Math.round((asleepMs / 3_600_000) * 10) / 10,
      performance: sl.score.sleep_performance_percentage,
      recovery: recoveryBySleep.get(sl.id),
      // ponytail: phone time zone, not the zone the sleep happened in. Use sl.timezone_offset if travel makes these wrong.
      bed: start.getHours() * 60 + start.getMinutes(),
      wake: end.getHours() * 60 + end.getMinutes(),
      source: 'whoop',
    };
  }
  return out;
}
