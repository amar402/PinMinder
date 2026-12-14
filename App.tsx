import { clearSharedPayloads, getSharedPayloads } from 'expo-sharing';
import { productFields } from './src/components/product';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Image, Linking, Modal, Pressable, ScrollView, StatusBar, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold';
import * as Notifications from 'expo-notifications';
import { eq } from 'drizzle-orm';
import { Button, color, styles } from './src/components/controls';
import { database, type Database } from './src/db/database';
import { addReminder, getRadar, listReminders, type Reminder } from './src/db/reminders';
import { items, photos } from './src/db/schema';
import { refreshRadar, setMonitoring } from './src/engine/geofenceManager';
import { CaptureScreen } from './src/screens/CaptureScreen';

const message = (reason: unknown) => reason instanceof Error ? reason.message : 'Please try again.';
const targetLabel = (item: Reminder) => item.targetType === 'EXACT_PIN' ? 'Pin · ' + item.targetValue : item.targetValue;

function Detail({ db, item, close, changed }: { db: Database; item: Reminder; close: () => void; changed: () => void }) {
  const photo = item.photoId ? db.select({ jpeg: photos.jpeg }).from(photos).where(eq(photos.itemId, item.id)).get()?.jpeg : null;
  const apply = (mutation: () => void) => {
    try { mutation(); changed(); close(); }
    catch (reason) { Alert.alert('Could not update reminder', message(reason)); }
  };
  return <SafeAreaView style={styles.page}><ScrollView contentContainerStyle={styles.content}>
    <View style={styles.spread}><Text style={styles.label}>Reminder details</Text><Button label="Close" secondary onPress={close} /></View>
    <Text accessibilityRole="header" style={styles.heading}>{item.title}</Text>
    <Text style={styles.body}>{targetLabel(item)}</Text>
    {photo && <Image accessibilityLabel="Saved reference photo" source={{ uri: 'data:image/jpeg;base64,' + photo }} style={styles.photo} resizeMode="contain" />}
    {!!item.notes && <Text selectable style={styles.body}>{item.notes}</Text>}
    {item.sourceUrl && <Button secondary label="Open reference link" onPress={() => {
      void Linking.openURL(item.sourceUrl!).catch(() => Alert.alert('Could not open the reference link.'));
    }} />}
    <Button label={item.status === 'COMPLETED' ? 'Reopen reminder' : 'Mark complete'} onPress={() => apply(() => {
      db.update(items).set({ status: item.status === 'COMPLETED' ? 'ACTIVE' : 'COMPLETED' }).where(eq(items.id, item.id)).run();
    })} />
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
  const [syncing, setSyncing] = useState(false);
  const [status, setStatus] = useState('');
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
    setSyncing(true);
    try {
      const result = await operation();
      if (id === revision.current) setStatus(result);
    } catch (reason) {
      if (id === revision.current) setStatus(message(reason));
    } finally {
      if (id === revision.current) setSyncing(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    void database().then(store => {
      if (!alive) return;
      const reminders = listReminders(store);
      setDb(store); setRows(reminders); setEnabled(getRadar(store).enabled);
      openNotification(Notifications.getLastNotificationResponse());
      void sync();
    }).catch(reason => { if (alive) setLoadError(message(reason)); });
    return () => { alive = false; };
  }, [attempt, openNotification, sync]);

  useEffect(() => {
    if (!db) return;
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active' && getRadar(db).enabled) void sync();
    });
    return () => sub.remove();
  }, [db, sync]);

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
    try { await sync(() => setMonitoring(!enabled)); }
    finally { setEnabled(getRadar(db).enabled); setRequesting(false); }
  }
  const visible = rows.filter(item => (item.status === 'COMPLETED') === completed);
  const detail = rows.find(item => item.id === selected);
  return <SafeAreaView style={styles.page}>
    <StatusBar barStyle="dark-content" />
    <ScrollView contentContainerStyle={styles.content}>
      <Text accessibilityRole="header" style={styles.heading}>PinMinder</Text>
      {!db ? <View style={styles.card}>
        {loadError ? <><Text accessibilityRole="alert" style={styles.error}>{loadError}</Text><Button label="Try again" onPress={() => { setLoadError(''); setAttempt(n => n + 1); }} /></> : <ActivityIndicator accessibilityLabel="Opening reminders" color={color.green} />}
      </View> : <>
        <View style={[styles.card, { backgroundColor: color.tint }]}>
          <Text style={styles.subheading}>Nearby alerts</Text>
          <Text accessibilityLiveRegion="polite" style={styles.body}>{syncing ? 'Updating nearby alerts…' : status || 'Nearby alerts are off.'}</Text>
          <Text style={styles.fine}>Exact pins work offline. For retailers and store types, enabling alerts shares a rounded search area and store filters with Overpass.</Text>
          <View style={styles.options}>
            <Button label={enabled ? 'Turn off alerts' : 'Enable nearby alerts'} onPress={() => void toggle()} disabled={requesting} />
            {enabled && <Button label="Refresh" secondary disabled={syncing} onPress={() => void sync()} />}
          </View>
        </View>
        <View style={styles.spread}><Text accessibilityRole="header" style={styles.subheading}>My reminders</Text><Button label="Add reminder" onPress={() => setCapture(productFields(''))} /></View>
        <View style={styles.options}>
          <Button label={'Active (' + rows.filter(item => item.status === 'ACTIVE').length + ')'} secondary={completed} selected={!completed} onPress={() => setCompleted(false)} />
          <Button label={'Completed (' + rows.filter(item => item.status === 'COMPLETED').length + ')'} secondary={!completed} selected={completed} onPress={() => setCompleted(true)} />
        </View>
        {!visible.length && <Text style={styles.body}>{completed ? 'Completed reminders will appear here.' : 'Add something you need and choose where you want to be reminded.'}</Text>}
        {visible.map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={item.title + ', ' + targetLabel(item)}
          onPress={() => setSelected(item.id)} style={({ pressed }) => [styles.card, { opacity: pressed ? 0.75 : 1 }]}>
          <Text style={styles.subheading}>{item.title}</Text><Text style={styles.body}>{targetLabel(item)}</Text>
          {!!item.notes && <Text style={styles.fine} numberOfLines={2}>{item.notes}</Text>}
        </Pressable>)}
        <Text accessibilityRole="link" onPress={() => void Linking.openURL('https://www.openstreetmap.org/copyright').catch(() => Alert.alert('Could not open OpenStreetMap.'))} style={styles.fine}>Store data © OpenStreetMap contributors</Text>
      </>}
    </ScrollView>
    {db && capture && <Modal visible animationType="slide" onRequestClose={() => setCapture(null)}>
      <CaptureScreen initial={capture} onClose={() => setCapture(null)} onSave={draft => {
        addReminder(db, draft); changed(); setCompleted(false); setCapture(null);
      }} />
    </Modal>}
    {db && detail && !capture && <Modal visible animationType="slide" onRequestClose={() => setSelected(null)}>
      <Detail db={db} item={detail} changed={changed} close={() => setSelected(null)} />
    </Modal>}
  </SafeAreaView>;
}

export default function App() {
  const [loaded, error] = useFonts({ DMRegular: DMSans_400Regular, DMBold: DMSans_700Bold });
  if (!loaded && !error) return <ActivityIndicator accessibilityLabel="Opening PinMinder" />;
  return <SafeAreaProvider><Home /></SafeAreaProvider>;
}
