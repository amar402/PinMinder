import { Pin, Icon, ItemArt } from './src/components/Icons';
import { PRIVACY_URL } from './src/components/locationConsent';
import { clearSharedPayloads, getSharedPayloads } from 'expo-sharing';
import { productFields } from './src/components/product';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Switch, Alert, AppState, Image, Linking, Modal, Pressable, ScrollView, StatusBar, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold';
import * as Notifications from 'expo-notifications';
import { eq } from 'drizzle-orm';
import type { CooldownHours } from './src/config/cooldowns';
import { Button, CooldownPicker, color, styles } from './src/components/controls';
import { database, type Database } from './src/db/database';
import { addReminder, getRadar, listReminders, setReminderCooldown, type Reminder } from './src/db/reminders';
import { items, photos } from './src/db/schema';
import { AlertSettingsError, sendTestAlert } from './src/engine/alerts';
import { refreshRadar, setMonitoring } from './src/engine/geofenceManager';
import { CaptureScreen } from './src/screens/CaptureScreen';

const message = (reason: unknown) => reason instanceof Error ? reason.message : 'Please try again.';
const targetLabel = (item: Reminder) => item.targetType === 'EXACT_PIN' ? 'Pin · ' + item.targetValue : item.targetValue;

function openSettings() {
  void Linking.openSettings().catch(() => Alert.alert('Open PinMinder in your device settings.'));
}

function TestAlert({ itemId }: { itemId: string }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState('');
  const [settings, setSettings] = useState(false);
  async function test() {
    setBusy(true);
    setResult('');
    setSettings(false);
    try {
      await sendTestAlert(itemId);
      setResult('Check your notifications. This test skips location and leaves your next alert available.');
    } catch (reason) {
      setSettings(reason instanceof AlertSettingsError);
      setResult(message(reason));
    } finally {
      setBusy(false);
    }
  }
  return <>
    <Button label={busy ? 'Sending…' : 'Send test alert'} secondary disabled={busy} onPress={() => void test()} />
    {!!result && <Text accessibilityLiveRegion="polite" style={styles.body}>{result}</Text>}
    {settings && <Button secondary label="Open settings" onPress={openSettings} />}
  </>;
}

function Detail({ db, item, close, changed, onCooldownChange }: {
  db: Database; item: Reminder; close: () => void; changed: () => void;
  onCooldownChange: (hours: CooldownHours) => void;
}) {
  const photo = item.photoId ? db.select({ jpeg: photos.jpeg }).from(photos).where(eq(photos.itemId, item.id)).get()?.jpeg : null;
  const apply = (mutation: () => void) => {
    try { mutation(); changed(); close(); }
    catch (reason) { Alert.alert('Could not update reminder', message(reason)); }
  };
  return <SafeAreaView style={styles.page}><ScrollView contentContainerStyle={styles.content}>
    <View style={styles.spread}><Text accessibilityRole="header" style={[styles.subheading, { flex: 1 }]}>{item.title}</Text><Button label="Close" secondary onPress={close} /></View>
    <Text style={styles.body}>{targetLabel(item)}</Text>
    {photo && <Image accessibilityLabel="Saved reference photo" source={{ uri: 'data:image/jpeg;base64,' + photo }} style={styles.photo} resizeMode="contain" />}
    {!!item.notes && <Text selectable style={styles.body}>{item.notes}</Text>}
    {item.sourceUrl && <Button secondary label="Open reference link" onPress={() => {
      void Linking.openURL(item.sourceUrl!).catch(() => Alert.alert('Could not open the reference link.'));
    }} />}
    <CooldownPicker hours={item.cooldownHours} onChange={onCooldownChange} />
    <Button label={item.status === 'COMPLETED' ? 'Reopen reminder' : 'Mark complete'} onPress={() => apply(() => {
      db.update(items).set({ status: item.status === 'COMPLETED' ? 'ACTIVE' : 'COMPLETED' }).where(eq(items.id, item.id)).run();
    })} />
    {item.status === 'ACTIVE' && <TestAlert key={item.id} itemId={item.id} />}
    <Button secondary label="Delete reminder" onPress={() => Alert.alert('Delete this reminder?', item.title, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => apply(() => db.delete(items).where(eq(items.id, item.id)).run()) },
    ])} />
  </ScrollView></SafeAreaView>;
}

function Home() {
  const [db, setDb] = useState<Database | null>(null);
  const [rows, setRows] = useState<Reminder[]>([]);
  const [enabled, setEnabled] = useState(false);
  const [requesting, setRequesting] = useState(false);
  // A pending refresh has no result yet. Keep the label and spinner in sync.
  const [status, setStatus] = useState<string | null>('Nearby alerts off');
  const [showSettings, setShowSettings] = useState(false);
  const syncing = status === null;
  const alertLabel = status ?? 'Updating alerts…';
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [capture, setCapture] = useState<ReturnType<typeof productFields> | null>(null);
  useEffect(() => {
    if (!db || capture) return;
    function receive() {
      // Read raw text only. Resolving URLs would contact the shared website.
      const payload = getSharedPayloads();
      if (!payload.length) return;
      const text = payload.filter(p => p.shareType === 'text' || p.shareType === 'url')
        .map(p => p.value).join('\n').trim();
      clearSharedPayloads();
      if (text) {
        setSelected(null);
        setCapture(productFields(text));
      }
    }
    receive();
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') receive();
    });
    return () => listener.remove();
  }, [db, capture]);
  const [completed, setCompleted] = useState(false);
  const revision = useRef(0);
  const openNotification = useCallback((response: Notifications.NotificationResponse | null) => {
    if (!response) return;
    const itemId = response.notification.request.content.data?.itemId;
    setCapture(null);
    setCompleted(false);
    setSelected(typeof itemId === 'string' ? itemId : null);
    Notifications.clearLastNotificationResponse();
  }, []);

  const sync = useCallback(async (operation: () => Promise<string> = refreshRadar) => {
    const id = ++revision.current;
    setStatus(null);
    setShowSettings(false);
    try {
      const result = await operation();
      if (id === revision.current) setStatus(result);
    } catch (reason) {
      if (id === revision.current) {
        setStatus(message(reason));
        setShowSettings(reason instanceof AlertSettingsError);
      }
    }
  }, []);

  useEffect(() => {
    let alive = true;
    void database().then(store => {
      if (!alive) return;
      const reminders = listReminders(store);
      setDb(store); setRows(reminders); setEnabled(getRadar(store).enabled);
      openNotification(Notifications.getLastNotificationResponse());
      if (getRadar(store).enabled) void sync();
    }).catch(reason => { if (alive) setLoadError(message(reason)); });
    return () => { alive = false; };
  }, [attempt, openNotification, sync]);

  useEffect(() => {
    if (!db || requesting) return;
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active' && getRadar(db).enabled) void sync();
    });
    return () => sub.remove();
  }, [db, requesting, sync]);

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener(openNotification);
    return () => sub.remove();
  }, [openNotification]);

  function changed() {
    if (!db) return;
    setRows(listReminders(db));
    if (getRadar(db).enabled) void sync();
  }
  async function toggle() {
    if (!db || requesting) return;
    setRequesting(true);
    try { await sync(() => setMonitoring(!enabled, value => { setEnabled(value); setRequesting(false); })); }
    finally { setEnabled(getRadar(db).enabled); setRequesting(false); }
  }
  const visible = rows.filter(item => (item.status === 'COMPLETED') === completed);
  const detail = rows.find(item => item.id === selected);
  return <SafeAreaView style={styles.page}>
    <StatusBar barStyle="dark-content" />
    <View style={home.frame}>
      <View style={styles.row}><Pin/><Text accessibilityRole="header" style={styles.heading}>PinMinder</Text></View>
      {!db ? <View style={styles.card}>
        {loadError ? <><Text accessibilityRole="alert" style={styles.error}>{loadError}</Text><Button label="Try again" onPress={() => { setLoadError(''); setAttempt(n => n + 1); }} /></> : <ActivityIndicator accessibilityLabel="Opening reminders" color={color.blue} />}
      </View> : <>
        <FlatList data={visible} keyExtractor={item => item.id} initialNumToRender={8}
          contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false}
          ListHeaderComponent={<>
            <View style={home.alert}>
              <Icon name="bell"/>
              <Text key={alertLabel} accessibilityLiveRegion="polite" style={[styles.body, { flex: 1, color: color.ink }]}>
                {alertLabel}
              </Text>
              {enabled && <Pressable accessibilityRole="button" accessibilityLabel="Refresh" disabled={syncing}
                onPress={() => void sync()} style={home.refresh}>
                {syncing ? <ActivityIndicator color={color.blue}/> : <Icon name="refresh"/>}
              </Pressable>}
              <Switch accessibilityLabel={enabled ? 'Turn off alerts' : 'Enable nearby alerts'} value={enabled}
                trackColor={{true: color.blue, false: '#77867E'}} thumbColor={color.white}
                disabled={requesting} onValueChange={() => void toggle()}/>
            </View>
            {showSettings && <Button label="Open settings" secondary onPress={openSettings} />}
            <View style={home.tabs}>
              {['Active', 'Completed'].map((label, i) => {
                const selectedTab = completed === Boolean(i);
                return <Pressable key={label} accessibilityRole="tab" accessibilityState={{selected: selectedTab}}
                  style={[home.tab, selectedTab && {borderBottomColor: color.blue}]} onPress={() => setCompleted(Boolean(i))}>
                  <Text style={[styles.body, selectedTab && {color: color.blue, fontFamily: 'DMBold'}]}>{label}</Text>
                </Pressable>;
              })}
            </View>
          </>}
          ListEmptyComponent={<Text style={[styles.body, {paddingVertical: 28}]}>
            {completed ? 'No completed reminders.' : 'Add what you need and choose where to be reminded.'}
          </Text>}
          renderItem={({item}) => <Pressable accessibilityRole="button" accessibilityLabel={item.title + ', ' + targetLabel(item)}
            onPress={() => setSelected(item.id)} style={({pressed}) => [home.item, pressed && {backgroundColor: color.tint}]}>
            <ItemArt title={item.title} target={item.targetValue}/>
            <View style={{flex: 1, gap: 3}}>
              <Text style={home.title} numberOfLines={3}>{item.title}</Text>
              {item.targetType === 'EXACT_PIN' && !!item.notes && <Text style={styles.body} numberOfLines={2}>{item.notes}</Text>}
              <Text style={styles.body} numberOfLines={3}>{item.targetType === 'EXACT_PIN'
                ? item.targetValue.replace(/,\s*/, ', ') : [item.targetValue, item.notes].filter(Boolean).join(' · ')}</Text>
            </View>
            <Icon name="next"/>
          </Pressable>}
          ListFooterComponentStyle={{ marginTop: 'auto', paddingTop: 20 }}
          ListFooterComponent={<>
            <Text style={styles.fine}>Exact pins work offline. Store alerts share a rounded area and store filters with Overpass.</Text>
            <Text accessibilityRole="link" onPress={() => void Linking.openURL(PRIVACY_URL).catch(() => Alert.alert('Could not open the privacy policy.'))}
              style={[styles.fine, { color: color.blue, paddingVertical: 8 }]}>Privacy policy</Text>
            <Text accessibilityRole="link" onPress={() => void Linking.openURL('https://www.openstreetmap.org/copyright').catch(() => Alert.alert('Could not open OpenStreetMap.'))}
              style={[styles.fine, {paddingVertical: 12}]}>© OpenStreetMap contributors</Text>
          </>}/>
        <Pressable accessibilityRole="button" accessibilityLabel="Add reminder" onPress={() => setCapture(productFields(''))}
          style={({pressed}) => [styles.button, {minHeight: 54, opacity: pressed ? 0.8 : 1}]}>
          <Text style={[home.title, {color: color.white}]}>＋ Add reminder</Text>
        </Pressable>
      </>}
    </View>
    {db && capture && <Modal visible animationType="slide" onRequestClose={() => setCapture(null)}>
      <CaptureScreen initial={capture} onClose={() => setCapture(null)} onSave={draft => {
        addReminder(db, draft); changed(); setCompleted(false); setCapture(null);
      }} />
    </Modal>}
    {db && detail && !capture && <Modal visible animationType="slide" onRequestClose={() => setSelected(null)}>
      <Detail db={db} item={detail} changed={changed} close={() => setSelected(null)} onCooldownChange={hours => {
        try {
          setReminderCooldown(db, detail.id, hours);
          setRows(listReminders(db));
        } catch (reason) {
          Alert.alert('Could not update reminder', message(reason));
        }
      }} />
    </Modal>}
  </SafeAreaView>;
}

export default function App() {
  const [loaded, error] = useFonts({ DMRegular: DMSans_400Regular, DMBold: DMSans_700Bold });
  if (!loaded && !error) return <ActivityIndicator accessibilityLabel="Opening PinMinder" />;
  return <SafeAreaProvider><Home /></SafeAreaProvider>;
}

const home = StyleSheet.create({
  frame: { flex: 1, alignSelf: 'center', width: '100%', maxWidth: 720, paddingHorizontal: 18, paddingTop: 14, paddingBottom: 12, gap: 6 },
  alert: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 62, paddingVertical: 6, borderBottomWidth: 1, borderColor: color.line },
  refresh: { width: 48, height: 48, justifyContent: 'center', alignItems: 'center' },
  tabs: { flexDirection: 'row', gap: 16, borderBottomWidth: 1, borderColor: color.line },
  tab: { paddingHorizontal: 7, paddingVertical: 14, flexShrink: 1, borderBottomWidth: 3, borderBottomColor: 'transparent' },
  item: { flexDirection: 'row', alignItems: 'center', paddingVertical: 19, gap: 12, borderBottomWidth: 1, borderColor: color.line },
  title: { fontFamily: 'DMBold', color: color.ink, fontSize: 18, lineHeight: 24 },
});
