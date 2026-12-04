import { Alert, Platform } from 'react-native';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

/** Camera or library, the user's choice. Gives back a small JPEG as base64, or null when they back out. The photo is not kept. */
export async function pickPhoto(): Promise<string | null> {
  // The web preview has no camera sheet, so it goes straight to the file picker.
  const camera =
    Platform.OS !== 'web' &&
    (await new Promise<boolean | null>((done) =>
      Alert.alert(
        'Add a photo',
        undefined,
        [
          { text: 'Take photo', onPress: () => done(true) },
          { text: 'Choose from library', onPress: () => done(false) },
          { text: 'Cancel', style: 'cancel', onPress: () => done(null) },
        ],
        { cancelable: true, onDismiss: () => done(null) },
      ),
    ));
  if (camera === null) return null;
  if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
    throw new Error('Camera access is off. Turn it on in Settings > LvlUp, or choose a photo from the library.');
  }
  const shot = await (camera ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync)({ mediaTypes: ['images'] });
  if (shot.canceled) return null;
  // A phone photo is far bigger than the API accepts or needs: 2000 px still shows the small print on a receipt.
  const small = await ImageManipulator.manipulate(shot.assets[0].uri, { maxWidth: 2000, maxHeight: 2000 }).renderAsync();
  return (await small.saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true })).base64 ?? null;
}
