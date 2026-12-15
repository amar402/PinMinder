import { getNotificationChannelAsync, getPermissionsAsync, requestPermissionsAsync, scheduleNotificationAsync } from 'expo-notifications';
import { CHANNEL, notificationBlocker, sendArrivalAlert, sendTestAlert } from '../src/engine/alerts';

jest.mock('react-native', () => ({ Platform: { OS: 'android', Version: 33 } }));
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 5, NONE: 2 }, IosAuthorizationStatus: { PROVISIONAL: 3 },
  getNotificationChannelAsync: jest.fn(), setNotificationChannelAsync: jest.fn(),
  getPermissionsAsync: jest.fn(), requestPermissionsAsync: jest.fn(), scheduleNotificationAsync: jest.fn(),
}));

test('a disabled Android channel blocks alerts even with app permission', async () => {
  (getPermissionsAsync as jest.Mock).mockResolvedValue({ granted: true });
  (getNotificationChannelAsync as jest.Mock).mockResolvedValue({ importance: 2 });
  await expect(notificationBlocker()).resolves.toMatch(/Nearby reminders/);
  expect(getNotificationChannelAsync).toHaveBeenCalledWith(CHANNEL);
  expect(requestPermissionsAsync).not.toHaveBeenCalled();
});

test('test and arrival notifications use the same Android channel and item destination', async () => {
  (requestPermissionsAsync as jest.Mock).mockResolvedValue({ granted: true });
  (getNotificationChannelAsync as jest.Mock).mockResolvedValue({ importance: 5 });
  await sendTestAlert('123');
  await sendArrivalAlert(['123']);
  for (const [request] of jest.mocked(scheduleNotificationAsync).mock.calls) {
    expect(request.trigger).toEqual({ channelId: CHANNEL });
    expect(request.content.data).toEqual({ itemId: '123' });
  }
  expect(scheduleNotificationAsync).toHaveBeenCalledTimes(2);
});
