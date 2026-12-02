import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';

/**
 * Writes locks.txt into the app's Documents folder. app.json opens that folder to the Files app
 * (On My iPhone > LevelUp), which is where the Shortcuts automation reads it from.
 */
export function writeGateFile(text: string) {
  if (Platform.OS === 'web') return;
  try {
    const f = new File(Paths.document, 'locks.txt');
    if (!f.exists) f.create();
    f.writeSync(text);
  } catch {
    // ponytail: a failed write is not reported. The automation then finds no line for today and keeps the apps locked.
  }
}
