import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

// API keys and tokens live in the iPhone Keychain, never in the game save or the repo.
// The web preview has no Keychain, so it falls back to the browser's storage.
export type SecretName = 'claude_key' | 'whoop_id' | 'whoop_secret' | 'whoop_refresh' | 'whoop_state' | 'google_id' | 'google_refresh' | 'google_refresh_money' | 'google_pkce';

const web = Platform.OS === 'web';

export async function getSecret(name: SecretName): Promise<string> {
  try {
    return (web ? globalThis.localStorage?.getItem(`secret:${name}`) : await SecureStore.getItemAsync(name)) ?? '';
  } catch {
    return '';
  }
}

export async function setSecret(name: SecretName, value: string): Promise<void> {
  const v = value.trim();
  if (web) {
    if (v) globalThis.localStorage?.setItem(`secret:${name}`, v);
    else globalThis.localStorage?.removeItem(`secret:${name}`);
  } else if (v) await SecureStore.setItemAsync(name, v);
  else await SecureStore.deleteItemAsync(name);
}
