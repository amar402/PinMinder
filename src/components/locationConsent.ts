import { Alert } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export const PRIVACY_URL = 'https://pinminder-privacy.builtflamingo5.chatgpt.site/privacy/';
export const LOCATION_DISCLOSURE = 'PinMinder uses location to alert you near saved pins and matching stores, even when the app is closed or not in use. Store searches send a rounded area and store filters to Overpass. Reminders, photos and exact pins stay on this device.';
const consentKey = 'pinminder-background-location-disclosure-v1';

export async function confirmNearbyAlerts(): Promise<boolean> {
  if (await SecureStore.getItemAsync(consentKey) === 'accepted') return true;
  return new Promise((resolve, reject) => {
    Alert.alert('Allow nearby reminders?', LOCATION_DISCLOSURE, [
      { text: 'Not now', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Continue', onPress: () => {
        void SecureStore.setItemAsync(consentKey, 'accepted').then(() => resolve(true), reject);
      } },
    ], { cancelable: false });
  });
}
