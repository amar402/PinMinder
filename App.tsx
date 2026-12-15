import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, FlatList, Linking, Modal, Platform, Pressable, StatusBar, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold';
import { clearSharedPayloads, getSharedPayloads } from 'expo-sharing';
import * as Notifications from 'expo-notifications';
import { and, eq } from 'drizzle-orm';
import { Pin } from './src/components/Icons';
import { Button } from './src/components/controls';
import { Feedback, type FeedbackMessage } from './src/components/Feedback';
import { PRIVACY_URL } from './src/components/locationConsent';
import { MonitoringCard } from './src/components/MonitoringCard';
import { productFields } from './src/components/product';
import { ReminderCard } from './src/components/ReminderCard';
import { useAppTheme, useReducedMotion } from './src/components/theme';
import { database, type Database } from './src/db/database';
import { addReminder, getRadar, listReminders, reminderPhoto, setReminderCooldown, updateReminder, type Draft, type Reminder } from './src/db/reminders';
import { items } from './src/db/schema';
import { AlertSettingsError } from './src/engine/alerts';
import { refreshRadar, setMonitoring } from './src/engine/geofenceManager';
import { CaptureScreen } from './src/screens/CaptureScreen';
import { ReminderDetail } from './src/screens/ReminderDetail';

const message = (reason: unknown) => reason instanceof Error ? reason.message : 'Please try again.';
function newDraft(text = ''): Draft {
  const fields = productFields(text);
  return { title: fields.title, notes: fields.notes, sourceUrl: fields.url, targetType: 'BRAND', targetValue: '', jpeg: null };
}

function Home() {
  const { styles, colors, isDark } = useAppTheme();
  const reducedMotion = useReducedMotion();
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);
  const [privacy, setPrivacy] = useState(false);
  const [db, setDb] = useState<Database | null>(null);
  const [rows, setRows] = useState<Reminder[]>([]);
  const [enabled, setEnabled] = useState(false);
  const [requesting, setRequesting] = useState(false);
  // A pending refresh has no result yet. Keep the label and spinner in sync.
  const [status, setStatus] = useState<string | null>('Off. Turn on alerts to get a reminder when you arrive.');
  const [showSettings, setShowSettings] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<{ itemId: string; targetId?: string } | null>(null);
  const [capture, setCapture] = useState<{ initial: Draft; item?: Reminder } | null>(null);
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
        setCapture({ initial: newDraft(text) });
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
    setSelected(typeof itemId === 'string' ? { itemId } : null);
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

  function changed(refreshPlaces = true) {
    if (!db) return;
    setRows(listReminders(db));
    if (refreshPlaces && getRadar(db).enabled) void sync();
  }
  async function toggle() {
    if (!db || requesting) return;
    setRequesting(true);
    try { await sync(() => setMonitoring(!enabled, value => { setEnabled(value); setRequesting(false); })); }
    finally { setEnabled(getRadar(db).enabled); setRequesting(false); }
  }
  function toggleItem(item: Reminder) {
    if (!db) return;
    const status = item.status === 'COMPLETED' ? 'ACTIVE' : 'COMPLETED';
    try {
      const updated = db.update(items).set({ status }).where(and(eq(items.id, item.id), eq(items.status, item.status)))
        .returning({ id: items.id }).get();
      changed();
      setSelected(null);
      if (updated) setFeedback({
        text: status === 'COMPLETED' ? 'Reminder completed.' : 'Reminder reopened.',
        undo: () => {
          try {
            db.update(items).set({ status: item.status }).where(and(eq(items.id, item.id), eq(items.status, status))).run();
            changed();
            setFeedback(null);
          } catch (reason) { Alert.alert('Could not undo change', message(reason)); }
        },
      });
    } catch (reason) { Alert.alert('Could not update reminder', message(reason)); }
  }
  function save(draft: Draft) {
    if (!db || !capture) return;
    let refreshPlaces = true;
    if (capture.item) {
      const targetChanged = updateReminder(db, capture.item, draft);
      refreshPlaces = targetChanged && capture.item.status === 'ACTIVE';
    } else {
      addReminder(db, draft);
      setCompleted(false);
    }
    changed(refreshPlaces);
    setSelected(null);
    setCapture(null);
    setFeedback({ text: capture.item ? 'Changes saved.' : 'Reminder saved.' });
  }
  function edit(item: Reminder) {
    if (!db) return;
    try {
      setCapture({ item, initial: {
        title: item.title, notes: item.notes, sourceUrl: item.sourceUrl ?? '', targetType: item.targetType,
        targetValue: item.targetValue, jpeg: item.photoId ? reminderPhoto(db, item.id) : null,
      } });
    } catch (reason) { Alert.alert('Could not open reminder', message(reason)); }
  }
  const visible = rows.filter(item => (item.status === 'COMPLETED') === completed);
  const detail = rows.find(item => item.id === selected?.itemId && (!selected.targetId || item.targetId === selected.targetId));
  const activeCount = new Set(rows.filter(item => item.status !== 'COMPLETED').map(item => item.id)).size;
  const completedCount = new Set(rows.filter(item => item.status === 'COMPLETED').map(item => item.id)).size;
  const brand = <View style={[styles.row, { paddingVertical: 8 }]}>
    <Pin /><Text accessibilityRole="header" style={[styles.heading, { fontSize: 25 }]}>PinMinder</Text>
  </View>;
  const closeSheet = () => { if (capture) setCapture(null); else setSelected(null); };
  return <SafeAreaView style={styles.page}>
    <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
    <View style={styles.frame}>
      {!db ? <>{brand}<View style={styles.card}>
        {loadError ? <><Text accessibilityRole="alert" style={styles.error}>{loadError}</Text><Button label="Try again"
          onPress={() => { setLoadError(''); setAttempt(n => n + 1); }} /></> :
          <ActivityIndicator accessibilityLabel="Opening reminders" color={colors.accent} />}
      </View></> : <>
        <FlatList data={visible} keyExtractor={item => item.targetId} initialNumToRender={8} windowSize={5}
          contentContainerStyle={{ paddingBottom: 8 }} keyboardShouldPersistTaps="handled"
          ListHeaderComponent={<View style={{ gap: 8, paddingBottom: 12 }}>
            {brand}
            <MonitoringCard enabled={enabled} requesting={requesting} status={status} settings={showSettings}
              onToggle={() => void toggle()} onRefresh={() => void sync()} />
            <View style={styles.row}>{['Active', 'Completed'].map((label, index) => {
              const activeTab = completed === Boolean(index);
              const count = index ? completedCount : activeCount;
              return <Pressable key={label} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: activeTab }}
                accessibilityValue={{ text: count + (count === 1 ? ' reminder' : ' reminders') }} onPress={() => setCompleted(Boolean(index))}
                style={({ pressed }) => [styles.button, { backgroundColor: activeTab ? colors.text : 'transparent', opacity: pressed ? 0.7 : 1 }]}>
                <Text style={[styles.buttonText, { color: activeTab ? colors.canvas : colors.muted }]}>{label} · {count}</Text>
              </Pressable>;
            })}</View>
          </View>}
          ListEmptyComponent={<View style={styles.card}>
            <Text accessibilityRole="header" style={styles.subheading}>{completed ? 'No completed reminders' : 'Remember it when you’re there'}</Text>
            <Text style={styles.body}>{completed ? 'Complete an active reminder to find it here. You can reopen it anytime.' :
              'Add what you need and choose the store or spot where you want a reminder.'}</Text>
          </View>}
          renderItem={({ item }) => <ReminderCard db={db} item={item} onOpen={chosen => setSelected({ itemId: chosen.id, targetId: chosen.targetId })} onToggle={toggleItem} />}
          ListFooterComponent={<View style={{ paddingVertical: 8 }}>
            <View style={styles.row}><Button quiet label="Location & privacy" expanded={privacy} onPress={() => setPrivacy(!privacy)} />
              <Pressable accessibilityRole="link" onPress={() => void Linking.openURL('https://www.openstreetmap.org/copyright')
                .catch(() => Alert.alert('Could not open OpenStreetMap.'))} style={{ minHeight: 48, justifyContent: 'center' }}>
                <Text style={styles.fine}>© OpenStreetMap contributors</Text>
              </Pressable>
            </View>
            {privacy && <View style={styles.card}>
              <Text style={styles.body}>Exact spots work offline. Store searches share a rounded area and store filters with Overpass. Your reminders and photos stay on this device.</Text>
              <Button quiet label="Privacy policy" onPress={() => void Linking.openURL(PRIVACY_URL).catch(() => Alert.alert('Could not open the privacy policy.'))} />
            </View>}
          </View>} />
        <View style={{ gap: 8, paddingVertical: 8 }}>
          {feedback && <Feedback message={feedback} reducedMotion={reducedMotion} dismiss={() => setFeedback(null)} />}
          <Button label="Add reminder" onPress={() => { setFeedback(null); setCapture({ initial: newDraft() }); }} />
        </View>
      </>}
    </View>
    {db && (capture || detail) && <Modal visible presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'} animationType={reducedMotion ? 'none' : 'slide'} onRequestClose={closeSheet}>
      {capture ? <CaptureScreen key={capture.item?.id ?? 'new'} initial={capture.initial} existingCooldownHours={capture.item?.cooldownHours} editing={!!capture.item} onClose={closeSheet} onSave={save} /> :
        detail && <ReminderDetail db={db} item={detail} close={closeSheet} edit={() => edit(detail)}
          onCooldownChange={hours => {
            try { setReminderCooldown(db, detail.id, hours); changed(false); }
            catch (reason) { Alert.alert('Could not update alert interval', message(reason)); }
          }} toggle={() => toggleItem(detail)} deleted={() => { changed(); setSelected(null); setFeedback({ text: 'Reminder deleted.' }); }} />}
    </Modal>}
  </SafeAreaView>;
}

export default function App() {
  const [loaded, error] = useFonts({ DMRegular: DMSans_400Regular, DMBold: DMSans_700Bold });
  const { colors } = useAppTheme();
  if (!loaded && !error) return <ActivityIndicator accessibilityLabel="Opening PinMinder" color={colors.accent} />;
  return <SafeAreaProvider><Home /></SafeAreaProvider>;
}
