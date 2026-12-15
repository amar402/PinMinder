import { productFields } from '../components/product';
import { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { CooldownHours } from '../config/cooldowns';
import { Button, CooldownPicker, Field, styles } from '../components/controls';
import { capturePhoto } from '../components/capturePhoto';
import type { Draft } from '../db/reminders';
import { getCurrentPin } from '../engine/geofenceManager';
import { brands, categories, type TargetType } from '../engine/places';

const modes = { BRAND: 'Retailer', CATEGORY: 'Store type', EXACT_PIN: 'Exact pin' } as const;
export function CaptureScreen({ initial, onSave, onClose }: { initial: ReturnType<typeof productFields>; onSave: (draft: Draft) => void; onClose: () => void }) {
  const [title, setTitle] = useState(initial.title);
  const [notes, setNotes] = useState(initial.notes);
  const [url, setUrl] = useState(initial.url);
  const [mode, setMode] = useState<TargetType>('BRAND');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState(Object.keys(categories)[0] ?? '');
  const [cooldownHours, setCooldownHours] = useState<CooldownHours>(24);
  const [pin, setPin] = useState('');
  const [jpeg, setJpeg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function perform(action: () => Promise<void> | void) {
    setBusy(true);
    setError('');
    try { await action(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Please try again.'); }
    finally { setBusy(false); }
  }

  return <SafeAreaView style={styles.page}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <View style={styles.spread}><Text accessibilityRole="header" style={styles.subheading}>New reminder</Text><Button secondary label="Cancel" onPress={onClose} disabled={busy} /></View>
        <Button secondary label="Scan price tag" disabled={busy} onPress={() => void perform(async () => {
          const photo = await capturePhoto(true);
          if (!photo) return;
          if (!jpeg) setJpeg(photo.jpeg);
          if (!photo.text) throw new Error('No text found. Try better lighting or enter details manually.');
          const fields = productFields(photo.text);
          setTitle(old => old || fields.title);
          setNotes(old => [old, title ? photo.text : fields.notes].filter(Boolean).join('\n').slice(0,4000));
          setUrl(old => old || fields.url);
        })} />
        <Field label="What do you need?" value={title} onChangeText={setTitle} maxLength={160} placeholder="Navy fleece pullover" />
        <View style={styles.field}><Text style={styles.label}>Remind me near</Text>
          <View style={styles.options}>{(Object.keys(modes) as TargetType[]).map(key =>
            <Button key={key} secondary={mode !== key} selected={mode === key} label={modes[key]} onPress={() => setMode(key)} />)}</View>
        </View>
        {mode === 'BRAND' && <View style={styles.field}>
          <Field label="Retailer name" value={brand} onChangeText={setBrand} maxLength={80} />
          <View style={styles.options}>{Object.keys(brands).map(name => <Button key={name} secondary label={name} onPress={() => setBrand(name)} />)}</View>
        </View>}
        {mode === 'CATEGORY' && <View style={styles.options}>{Object.keys(categories).map(name =>
          <Button key={name} secondary={category !== name} selected={category === name} label={name} onPress={() => setCategory(name)} />)}</View>}
        {mode === 'EXACT_PIN' && <View style={styles.field}>
          <Field label="Latitude, longitude" placeholder="12.9716, 77.5946" value={pin} onChangeText={setPin} autoCorrect={false} autoCapitalize="none" />
          <Button secondary label="Use current location" disabled={busy} onPress={() => void perform(async () => {
            const point = await getCurrentPin(); setPin(point.latitude.toFixed(6) + ', ' + point.longitude.toFixed(6));
          })} />
        </View>}
        <CooldownPicker hours={cooldownHours} onChange={setCooldownHours} />
        <Field label="Notes (optional)" placeholder="Size, target price or SKU" value={notes} onChangeText={setNotes} multiline maxLength={4000} />
        <Field label="Reference link (optional)" placeholder="https://" value={url} onChangeText={setUrl} keyboardType="url" autoCapitalize="none" autoCorrect={false} maxLength={2048} />
        {jpeg && <Image accessibilityLabel="Reference photo" style={styles.photo} source={{ uri: 'data:image/jpeg;base64,' + jpeg }} resizeMode="contain" />}
        <View style={styles.options}><Button secondary label={jpeg ? 'Retake photo' : 'Take a photo'} disabled={busy} onPress={() => void perform(async () => {
          const photo = await capturePhoto(); if (photo) setJpeg(photo.jpeg);
        })} />{jpeg && <Button secondary label="Remove photo" disabled={busy} onPress={() => setJpeg(null)} />}</View>
      </ScrollView>
      <View style={styles.dock}>
        {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        <Button label={busy ? "Please wait…" : "Save reminder"} disabled={busy} onPress={() => void perform(() =>
          onSave({ title, notes, cooldownHours, sourceUrl: url, targetType: mode, targetValue: mode === 'BRAND' ? brand : mode === 'CATEGORY' ? category : pin, jpeg }))} />
      </View>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}
