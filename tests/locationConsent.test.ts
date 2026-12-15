import { Alert } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { confirmNearbyAlerts, LOCATION_DISCLOSURE } from '../src/components/locationConsent';

jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn() }));
const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue(null);
  jest.mocked(SecureStore.setItemAsync).mockResolvedValue(undefined);
});

async function press(label: string) {
  // Let the persisted-consent lookup finish before inspecting the dialog.
  await Promise.resolve();
  const buttons = alert.mock.calls[0]?.[2];
  const button = buttons?.find(b => b.text === label);
  expect(button).toBeDefined();
  button!.onPress!();
}

test('declining the background-location disclosure leaves consent unset', async () => {
  const result = confirmNearbyAlerts();
  await press('Not now');
  expect(await result).toBe(false);
  expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
  expect(alert).toHaveBeenCalledWith('Allow nearby reminders?', LOCATION_DISCLOSURE, expect.any(Array), { cancelable: false });
});

test('continuing records consent and subsequent enables skip the disclosure', async () => {
  const result = confirmNearbyAlerts();
  await press('Continue');
  expect(await result).toBe(true);
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith(expect.any(String), 'accepted');
  alert.mockClear();
  jest.mocked(SecureStore.getItemAsync).mockResolvedValueOnce('accepted');
  expect(await confirmNearbyAlerts()).toBe(true);
  expect(alert).not.toHaveBeenCalled();
});

test('a failed consent write blocks enabling instead of silently proceeding', async () => {
  jest.mocked(SecureStore.setItemAsync).mockRejectedValueOnce(new Error('secure storage unavailable'));
  const result = expect(confirmNearbyAlerts()).rejects.toThrow('secure storage unavailable');
  await press('Continue');
  await result;
});
