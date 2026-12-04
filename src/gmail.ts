import { Linking } from 'react-native';
import * as Crypto from 'expo-crypto';
import { Email } from './ai';
import { dayKey } from './game';
import { getSecret, setSecret } from './secrets';
import { form, query } from './whoop';

// Gmail, read-only, signed in on the phone with Google's flow for installed apps: PKCE, no client secret, nothing on a server.
// ponytail: untested against Google until a real OAuth client is connected. The redirect uses the bundle ID as its scheme.
// If Google answers redirect_uri_mismatch, use the client's reversed ID instead (com.googleusercontent.apps.<id>:/oauthredirect)
// and add that scheme to app.json.
export const GOOGLE_REDIRECT = 'com.levelup.quest:/oauthredirect';
const AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN = 'https://oauth2.googleapis.com/token';
const API = 'https://gmail.googleapis.com/gmail/v1/users/me';
const SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';

/** Two inboxes, one Google client: `main` is everyday mail (to-dos), `money` is the one kept for bills and receipts. */
export type Inbox = 'main' | 'money';
const KEY = { main: 'google_refresh', money: 'google_refresh_money' } as const;

export const isGmailRedirect = (url: string) => url.startsWith(GOOGLE_REDIRECT);
export const gmailConnected = async (box: Inbox) => !!(await getSecret(KEY[box]));
export const disconnectGmail = (box: Inbox) => setSecret(KEY[box], '');
/** The inbox a check reads: the one meant for that kind, or the other one when only one account is connected. */
export async function inboxFor(kind: 'bills' | 'todos'): Promise<Inbox | null> {
  const [want, other]: Inbox[] = kind === 'bills' ? ['money', 'main'] : ['main', 'money'];
  return (await gmailConnected(want)) ? want : (await gmailConnected(other)) ? other : null;
}

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** Step 1: open Google's sign-in page. Google then sends the user back to the app with ?code=... */
export async function startGmailLogin(box: Inbox) {
  const id = await getSecret('google_id');
  if (!id) throw new Error('Enter your Google Client ID first.');
  const verifier = hex(Crypto.getRandomBytes(32));
  const state = hex(Crypto.getRandomBytes(8));
  const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, { encoding: Crypto.CryptoEncoding.BASE64 });
  await setSecret('google_pkce', `${state}.${verifier}.${box}`);
  await Linking.openURL(
    `${AUTH}?${form({
      client_id: id,
      redirect_uri: GOOGLE_REDIRECT,
      response_type: 'code',
      scope: SCOPE,
      code_challenge: digest.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
      code_challenge_method: 'S256',
      state,
      access_type: 'offline',
      prompt: 'consent select_account', // the chooser, so the second account is not signed in as the first
    })}`,
  );
}

async function token(params: Record<string, string>, box: Inbox): Promise<string> {
  const res = await fetch(TOKEN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form({ ...params, client_id: await getSecret('google_id') }),
  });
  const json = await res.json().catch(() => ({}));
  if (json.error === 'invalid_grant') {
    // Google signs an app in "Testing" out after 7 days.
    await setSecret(KEY[box], '');
    throw new Error(`Access to your ${box} Gmail has run out. Connect it again on the Quests tab under Connections.`);
  }
  if (!res.ok || !json.access_token) throw new Error(`Gmail sign-in failed (${res.status}). ${json.error_description ?? json.error ?? ''}`.trim());
  if (json.refresh_token) await setSecret(KEY[box], json.refresh_token);
  return json.access_token;
}

/** Step 2: the app was opened by the redirect. Trade the code for tokens. Answers which inbox was connected. */
export async function finishGmailLogin(url: string): Promise<Inbox> {
  const q = query(url);
  const [state, verifier, saved] = (await getSecret('google_pkce')).split('.');
  const box: Inbox = saved === 'money' ? 'money' : 'main';
  if (q.get('error')) throw new Error(`Google said: ${q.get('error')}`);
  if (!q.get('code') || !verifier || q.get('state') !== state) throw new Error('Gmail sign-in did not match this app. Try Connect again.');
  await token({ grant_type: 'authorization_code', code: q.get('code')!, code_verifier: verifier, redirect_uri: GOOGLE_REDIRECT }, box);
  await setSecret('google_pkce', '');
  return box;
}

// Gmail sends bodies as base64url. The bytes are UTF-8.
const decode = (data: string) => {
  try {
    const bin = atob(data.replace(/-/g, '+').replace(/_/g, '/'));
    return decodeURIComponent(Array.from(bin, (c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`).join(''));
  } catch {
    return '';
  }
};
const part = (p: any, type: string): string =>
  p?.mimeType === type && p.body?.data ? decode(p.body.data) : ((p?.parts ?? []) as any[]).map((k) => part(k, type)).find(Boolean) ?? '';
const strip = (html: string) =>
  html
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#?\w+;/g, ' ');

/** Up to 20 emails from the last week that the app has not read yet, newest first. Promotions and social mail are left out. */
export async function fetchMail(seen: string[], box: Inbox): Promise<Email[]> {
  const refresh = await getSecret(KEY[box]);
  if (!refresh) throw new Error('Connect Gmail first: Quests tab, under Connections.');
  const access = await token({ grant_type: 'refresh_token', refresh_token: refresh }, box);
  const get = async (path: string) => {
    const res = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${access}` } });
    if (!res.ok) throw new Error(`Gmail request failed (${res.status}).`);
    return res.json();
  };
  const skip = new Set(seen);
  const list = await get(`/messages?maxResults=40&q=${encodeURIComponent('newer_than:7d -category:promotions -category:social -in:chats -from:me')}`);
  const ids = ((list.messages ?? []) as { id: string }[]).map((m) => m.id).filter((id) => !skip.has(id));
  return Promise.all(
    ids.slice(0, 20).map(async (id) => {
      const m = await get(`/messages/${id}?format=full`);
      const head = (name: string) => ((m.payload?.headers ?? []) as { name: string; value: string }[]).find((h) => h.name.toLowerCase() === name)?.value ?? '';
      // ponytail: the first 1500 characters. A total printed below that is missed; raise it if bills come back without amounts.
      const text = (part(m.payload, 'text/plain') || strip(part(m.payload, 'text/html')) || m.snippet || '').replace(/\s+/g, ' ').trim().slice(0, 1500);
      return { id, from: head('from'), subject: head('subject'), day: dayKey(new Date(Number(m.internalDate) || Date.now())), text };
    }),
  );
}
