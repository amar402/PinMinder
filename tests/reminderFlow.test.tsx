import { AccessibilityInfo } from 'react-native';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { getSharedPayloads } from 'expo-sharing';
import App from '../App';
import { useReducedMotion } from '../src/components/theme';
import { database } from '../src/db/database';
import { itemTargets, radar } from '../src/db/schema';
import { addReminder, listReminders, type Draft } from '../src/db/reminders';
import { getCurrentPin, refreshRadar, setMonitoring } from '../src/engine/geofenceManager';
import { AlertSettingsError } from '../src/engine/alerts';
import { testStore } from './storeHarness';

jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaProvider: View, SafeAreaView: View };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-notifications', () => ({
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponse: jest.fn(), clearLastNotificationResponse: jest.fn(),
}));
jest.mock('expo-sharing', () => ({ clearSharedPayloads: jest.fn(), getSharedPayloads: jest.fn(() => []) }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
jest.mock('../src/db/database', () => ({ database: jest.fn() }));
jest.mock('../src/engine/geofenceManager', () => ({ refreshRadar: jest.fn(), setMonitoring: jest.fn(), getCurrentPin: jest.fn() }));
jest.mock('../src/components/capturePhoto', () => ({ capturePhoto: jest.fn() }));

// These integration tests drive several native screens and accessibility queries in one flow.
jest.setTimeout(30_000);
let store: ReturnType<typeof testStore>;
const draft: Draft = { title: 'Library book', notes: '', sourceUrl: '', jpeg: null, targetType: 'EXACT_PIN', targetValue: '0,0' };
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
beforeEach(() => {
  jest.clearAllMocks();
  store = testStore();
  jest.mocked(database).mockResolvedValue(store.db);
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
});
afterEach(() => { jest.restoreAllMocks(); store.sqlite.close(); });

test('create a chain reminder, edit its place, complete it from the list and undo', async () => {
  await render(<App />);
  await press('Add reminder');
  expect(screen.queryByLabelText('Notes or target price')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('What do you need?'), 'Milk');
  await press('Walmart');
  await press('Save reminder');
  await press('Milk, Any Walmart branch');
  await press('Edit reminder');
  await press('Store type');
  await press('Groceries & Supermarkets');
  await press('Save changes');
  const [item] = listReminders(store.db);
  expect(item).toMatchObject({ title: 'Milk', targetType: 'CATEGORY', targetValue: 'Groceries & Supermarkets' });
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Complete Milk' }));
  expect(listReminders(store.db)[0]?.status).toBe('COMPLETED');
  await press('Undo');
  expect(listReminders(store.db)[0]?.status).toBe('ACTIVE');
  expect(setMonitoring).not.toHaveBeenCalled();
});

test('keeps a weekly interval when the place changes and saves detail interval changes immediately', async () => {
  await render(<App />);
  await press('Add reminder');
  expect(screen.getByRole('button', { name: '24 hours', selected: true })).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('What do you need?'), 'Library returns');
  await press('Walmart');
  await press('7 days');
  await press('Save reminder');
  expect(listReminders(store.db)[0]?.cooldownHours).toBe(168);
  await press('Library returns, Any Walmart branch');
  await press('Edit reminder');
  expect(screen.getByRole('button', { name: '7 days', selected: true })).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Retailer name'), 'Bookshop');
  await press('Save changes');
  await press('Library returns, Any Bookshop branch');
  expect(screen.getByRole('button', { name: '7 days', selected: true })).toBeTruthy();
  expect(listReminders(store.db)[0]).toMatchObject({ targetValue: 'Bookshop', cooldownHours: 168 });
  await press('1 hour');
  await press('Edit reminder');
  expect(screen.getByRole('button', { name: '1 hour', selected: true })).toBeTruthy();
  await press('7 days');
  await press('Cancel');
  expect(listReminders(store.db)[0]?.cooldownHours).toBe(1);
  expect(screen.getByRole('button', { name: '1 hour', selected: true })).toBeTruthy();
});

test('a delayed location fix cannot replace a manually entered spot', async () => {
  let finishFix!: (point: { latitude: number; longitude: number }) => void;
  jest.mocked(getCurrentPin).mockReturnValueOnce(new Promise(resolve => { finishFix = resolve; }));
  await render(<App />);
  await press('Add reminder');
  await fireEvent.changeText(screen.getByLabelText('What do you need?'), 'Book return');
  await press('One spot');
  await press('Use current location');
  await press('Enter a spot manually');
  await fireEvent.changeText(screen.getByLabelText('Latitude, longitude'), '12,34');
  expect(screen.getByRole('button', { name: 'Save reminder' })).toBeEnabled();
  await act(() => finishFix({ latitude: 45, longitude: 67 }));
  await press('Save reminder');
  expect(listReminders(store.db)[0]).toMatchObject({ targetType: 'EXACT_PIN', targetValue: '12,34' });
});

test('editing a place card changes only the selected stored target', async () => {
  const id = addReminder(store.db, draft);
  store.db.insert(itemTargets).values({ id: 'second-place', itemId: id, targetType: 'BRAND', targetValue: 'Walmart' }).run();
  await render(<App />);
  expect(screen.getByRole('tab', { name: 'Active' })).toHaveAccessibilityValue({ text: '1 reminder' });
  await press('Library book, Any Walmart branch');
  await press('Edit reminder');
  await fireEvent.changeText(screen.getByLabelText('Retailer name'), 'Bookshop');
  await press('Save changes');
  expect(listReminders(store.db).map(row => row.targetValue).sort()).toEqual(['0,0', 'Bookshop']);
});

test('a note-only edit saves without replacing native regions or looking up stores', async () => {
  addReminder(store.db, { ...draft, notes: 'Old note' });
  store.db.update(radar).set({ enabled: true }).run();
  jest.mocked(refreshRadar).mockResolvedValue('Watching 1 place.');
  await render(<App />);
  expect(refreshRadar).toHaveBeenCalledTimes(1);
  await press('Library book, At your saved spot');
  await press('Edit reminder');
  await fireEvent.changeText(screen.getByLabelText('Notes or target price'), 'Renew before Friday');
  await press('Save changes');
  expect(listReminders(store.db)[0]?.notes).toBe('Renew before Friday');
  expect(refreshRadar).toHaveBeenCalledTimes(1);
});

test('shared details open for review and a manual spot can be saved after a failed location fix', async () => {
  jest.mocked(getSharedPayloads).mockReturnValueOnce([{ shareType: 'text', value: 'Sweater\n$25\nhttps://example.org/item' }] as ReturnType<typeof getSharedPayloads>);
  jest.mocked(getCurrentPin).mockRejectedValueOnce(new Error('Location unavailable. Try manual entry.'));
  await render(<App />);
  expect(screen.getByDisplayValue('https://example.org/item')).toBeTruthy();
  await press('One spot');
  await press('Use current location');
  expect(screen.getByText(/Location unavailable/)).toBeTruthy();
  await press('Enter a spot manually');
  await fireEvent.changeText(screen.getByLabelText('Latitude, longitude'), '0, 2.5');
  await press('Save reminder');
  expect(listReminders(store.db)[0]).toMatchObject({ title: 'Sweater', notes: '$25', targetType: 'EXACT_PIN', targetValue: '0,2.5' });
});

test.each([true, false])('reads the system motion preference (%s)', async preference => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValueOnce(preference);
  const { result } = await renderHook(useReducedMotion);
  expect(result.current).toBe(preference);
});

test('a denied permission leaves an actionable message and no watching status', async () => {
  jest.mocked(setMonitoring).mockRejectedValueOnce(new AlertSettingsError('Allow background location in Settings.'));
  await render(<App />);
  await fireEvent(screen.getByLabelText('Enable nearby alerts'), 'valueChange', true);
  expect(screen.getByRole('button', { name: 'Open settings' })).toBeTruthy();
  expect(screen.getByText('Allow background location in Settings.')).toBeTruthy();
  expect(screen.queryByText(/Watching/)).toBeNull();
  expect(setMonitoring).toHaveBeenCalledTimes(1);
});

test('a notification opens the right reminder in a list of 30 and it can be completed', async () => {
  for (let i = 0; i < 29; i++) addReminder(store.db, { ...draft, title: 'Errand ' + i });
  const id = addReminder(store.db, draft);
  await render(<App />);
  expect(screen.getByRole('tab', { name: 'Active' })).toHaveAccessibilityValue({ text: '30 reminders' });
  const listener = jest.mocked(Notifications.addNotificationResponseReceivedListener).mock.calls[0]![0];
  await act(() => listener({ actionIdentifier: 'default', notification: { date: Date.now(), request: {
    identifier: 'arrival', trigger: null, content: { title: null, subtitle: null, body: null, categoryIdentifier: null, threadIdentifier: '', sound: null, data: { itemId: id } },
  } } }));
  expect(screen.getByRole('header', { name: 'Library book' })).toBeTruthy();
  await press('Mark complete');
  expect(listReminders(store.db).find(item => item.id === id)?.status).toBe('COMPLETED');
});
