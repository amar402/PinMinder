import { AndroidImportance, IosAuthorizationStatus, getNotificationChannelAsync, getPermissionsAsync, requestPermissionsAsync, scheduleNotificationAsync, setNotificationChannelAsync } from 'expo-notifications';
import { Platform } from 'react-native';

export const CHANNEL = 'nearby-reminders';

export class AlertSettingsError extends Error {}

// Only a user action can request permission. Refreshes and region entries just
// read the current settings, which may have changed since alerts were enabled.
export async function notificationBlocker(request = false): Promise<string | null> {
  if (request && Platform.OS === 'android') {
    await setNotificationChannelAsync(CHANNEL, {
      name: 'Nearby reminders', importance: AndroidImportance.DEFAULT,
    });
  }
  const permission = request
    ? await requestPermissionsAsync()
    : await getPermissionsAsync();
  if (!permission.granted && permission.ios?.status !== IosAuthorizationStatus.PROVISIONAL) {
    return 'Allow PinMinder notifications in Settings.';
  }
  if (Platform.OS === 'android' && Number(Platform.Version) >= 26) {
    const channel = await getNotificationChannelAsync(CHANNEL);
    if (channel?.importance === AndroidImportance.NONE) {
      return 'Turn on Nearby reminders in notification settings.';
    }
  }
  return null;
}

const trigger = Platform.OS === 'android' ? { channelId: CHANNEL } : null;

export async function sendTestAlert(itemId: string) {
  const blocked = await notificationBlocker(true);
  if (blocked) throw new AlertSettingsError(blocked);
  // Use the real channel and tap destination, without claiming an arrival.
  await scheduleNotificationAsync({
    content: {
      title: 'PinMinder test alert',
      body: 'Tap to open your reminder. This test skips location.',
      data: { itemId },
    },
    trigger,
  });
}

export function sendArrivalAlert(claimed: string[]) {
  return scheduleNotificationAsync({
    content: {
      title: claimed.length === 1 ? 'A reminder is nearby' : `${claimed.length} reminders nearby`,
      body: 'Open PinMinder to see what you saved.',
      data: claimed.length === 1 ? { itemId: claimed[0] } : {},
    },
    trigger,
  });
}
