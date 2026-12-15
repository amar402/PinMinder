import { useState } from 'react';
import { Alert, Image, Linking, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { eq } from 'drizzle-orm';
import type { CooldownHours } from '../config/cooldowns';
import { Button, CooldownPicker } from '../components/controls';
import { openSettings } from '../components/MonitoringCard';
import { placeDescription } from '../components/ReminderCard';
import { useAppTheme } from '../components/theme';
import type { Database } from '../db/database';
import { reminderPhoto, type Reminder } from '../db/reminders';
import { items } from '../db/schema';
import { AlertSettingsError, sendTestAlert } from '../engine/alerts';

const message = (reason: unknown) => reason instanceof Error ? reason.message : 'Please try again.';

function TestAlert({ itemId }: { itemId: string }) {
  const { styles } = useAppTheme();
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

type Props = { db: Database; item: Reminder; onCooldownChange: (hours: CooldownHours) => void; close: () => void; edit: () => void; toggle: () => void; deleted: () => void };
export function ReminderDetail({ db, item, onCooldownChange, close, edit, toggle, deleted }: Props) {
  const { styles } = useAppTheme();
  const photo = item.photoId ? reminderPhoto(db, item.id) : null;
  function remove() {
    Alert.alert('Delete this reminder?', item.title, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => {
        try { db.delete(items).where(eq(items.id, item.id)).run(); deleted(); }
        catch (reason) { Alert.alert('Could not delete reminder', message(reason)); }
      } },
    ]);
  }
  return <SafeAreaView style={styles.page}><ScrollView contentContainerStyle={styles.content}>
    <View style={styles.spread}><Text style={styles.fine}>{item.status === 'COMPLETED' ? 'Completed reminder' : 'Active reminder'}</Text>
      <Button quiet label="Close" onPress={close} /></View>
    <Text accessibilityRole="header" style={styles.heading}>{item.title}</Text>
    <View style={styles.card}>
      <Text style={styles.label}>{placeDescription(item)}</Text>
      {item.targetType === 'EXACT_PIN' && <Text selectable style={styles.fine}>{item.targetValue}</Text>}
      {photo && <Image accessibilityLabel="Saved reference photo" source={{ uri: 'data:image/jpeg;base64,' + photo }} style={styles.photo} resizeMode="contain" />}
      {!!item.notes && <Text selectable style={styles.body}>{item.notes}</Text>}
      {item.sourceUrl && <Button secondary label="Open reference link" onPress={() => void Linking.openURL(item.sourceUrl!)
        .catch(() => Alert.alert('Could not open the reference link.'))} />}
    </View>
    <View style={styles.card}><CooldownPicker hours={item.cooldownHours} onChange={onCooldownChange} /></View>
    <Button label={item.status === 'COMPLETED' ? 'Reopen reminder' : 'Mark complete'} onPress={toggle} />
    <Button secondary label="Edit reminder" onPress={edit} />
    {item.status === 'ACTIVE' && <TestAlert key={item.id} itemId={item.id} />}
    <Button quiet destructive label="Delete reminder" onPress={remove} />
  </ScrollView></SafeAreaView>;
}
