import { useEffect, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { CooldownHours } from '../config/cooldowns';
import { Button, CooldownPicker, Field } from '../components/controls';
import { PlacePicker } from '../components/PlacePicker';
import { capturePhoto } from '../components/capturePhoto';
import { productFields } from '../components/product';
import { useAppTheme } from '../components/theme';
import type { Draft } from '../db/reminders';
import { getCurrentPin } from '../engine/geofenceManager';
import type { TargetType } from '../engine/places';

type Props = { initial: Draft; existingCooldownHours?: number; editing: boolean; onSave: (draft: Draft) => void; onClose: () => void };
export function CaptureScreen({ initial, existingCooldownHours, editing, onSave, onClose }: Props) {
  const { styles } = useAppTheme();
  const [title, setTitle] = useState(initial.title);
  const [notes, setNotes] = useState(initial.notes);
  const [url, setUrl] = useState(initial.sourceUrl);
  const [jpeg, setJpeg] = useState(initial.jpeg);
  const [type, setType] = useState(initial.targetType);
  const [targets, setTargets] = useState<Record<TargetType, string>>({
    BRAND: '', CATEGORY: '', EXACT_PIN: '', [initial.targetType]: initial.targetValue,
  });
  const [details, setDetails] = useState(Boolean(notes || url || jpeg));
  const [activity, setActivity] = useState('');
  const [cooldownHours, setCooldownHours] = useState<CooldownHours | undefined>(initial.cooldownHours);
  const operation = useRef<{ label: string } | null>(null);
  useEffect(() => () => { operation.current = null; }, []);
  const [error, setError] = useState('');
  const busy = Boolean(activity);

  async function perform(label: string, action: (isCurrent: () => boolean) => Promise<void> | void) {
    if (operation.current) return;
    const request = { label };
    operation.current = request;
    const isCurrent = () => operation.current === request;
    setActivity(label);
    setError('');
    try { await action(isCurrent); }
    catch (reason) { if (isCurrent()) setError(reason instanceof Error ? reason.message : 'Please try again.'); }
    finally {
      if (isCurrent()) {
        operation.current = null;
        setActivity('');
      }
    }
  }

  function changePlaceValue(value: string) {
    if (type === 'EXACT_PIN' && operation.current?.label === 'locate') {
      operation.current = null;
      setActivity('');
    }
    setTargets(old => ({ ...old, [type]: value }));
  }

  async function photo(scan: boolean) {
    const result = await capturePhoto(scan);
    if (!result) return;
    setDetails(true);
    if (!scan || !jpeg) setJpeg(result.jpeg);
    if (!scan) return;
    if (!result.text) throw new Error('No text found. Try better lighting or enter details yourself.');
    const fields = productFields(result.text);
    setTitle(old => old || fields.title);
    setNotes(old => [old, title ? result.text : fields.notes].filter(Boolean).join('\n').slice(0, 4000));
    setUrl(old => old || fields.url);
  }

  return <SafeAreaView style={styles.page}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <View style={styles.spread}>
          <Text accessibilityRole="header" style={styles.heading}>{editing ? 'Edit reminder' : 'New reminder'}</Text>
          <Button quiet label="Cancel" onPress={onClose} disabled={busy} />
        </View>
        <View style={styles.card}>
          <Field label="What do you need?" placeholder="e.g. Return library book" value={title} onChangeText={setTitle} maxLength={160} />
          <View style={styles.row}><Button quiet label={activity === 'scan' ? 'Reading price tag…' : 'Scan price tag'}
            disabled={busy} onPress={() => void perform('scan', () => photo(true))} /></View>
        </View>
        <PlacePicker type={type} value={targets[type]} onType={setType}
          onValue={changePlaceValue}
          busy={busy} locating={activity === 'locate'} onLocate={() => void perform('locate', async isCurrent => {
            const point = await getCurrentPin();
            if (!isCurrent()) return;
            setTargets(old => ({ ...old, EXACT_PIN: point.latitude.toFixed(6) + ', ' + point.longitude.toFixed(6) }));
          })} />
        <View style={styles.card}>
          <CooldownPicker hours={cooldownHours ?? existingCooldownHours ?? 24} onChange={setCooldownHours} />
        </View>
        <Button secondary label={details ? 'Hide details' : 'Add details'} expanded={details} onPress={() => setDetails(!details)} />
        {details && <View style={styles.card}>
          <Field label="Notes or target price" placeholder="Size, price or SKU" value={notes} onChangeText={setNotes} multiline maxLength={4000} />
          <Field label="Reference link" placeholder="https://" value={url} onChangeText={setUrl} keyboardType="url"
            autoCapitalize="none" autoCorrect={false} maxLength={2048} />
          {jpeg && <Image accessibilityLabel="Reference photo" style={styles.photo} source={{ uri: 'data:image/jpeg;base64,' + jpeg }} resizeMode="contain" />}
          <View style={styles.options}>
            <Button secondary label={activity === 'photo' ? 'Opening camera…' : jpeg ? 'Retake photo' : 'Take a photo'}
              disabled={busy} onPress={() => void perform('photo', () => photo(false))} />
            {jpeg && <Button quiet label="Remove photo" disabled={busy} onPress={() => setJpeg(null)} />}
          </View>
        </View>}
      </ScrollView>
      <View style={styles.dock}>
        {!!error && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
        <Button label={activity === 'save' ? 'Saving…' : editing ? 'Save changes' : 'Save reminder'} disabled={busy}
          onPress={() => void perform('save', () => onSave({ title, notes, sourceUrl: url, jpeg, cooldownHours, targetType: type, targetValue: targets[type] }))} />
      </View>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}
