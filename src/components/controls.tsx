import { Pressable, StyleSheet, Text, View, type TextInputProps, TextInput } from 'react-native';
import { cooldownOptions, type CooldownHours } from '../config/cooldowns';

export const color = { paper: '#F7F6EF', white: '#FFFFFF', ink: '#172E25', muted: '#52655A', line: '#CFD8CF', green: '#16543D', blue: '#006FCF', tint: '#E4F1FF', error: '#9D322C' };
export const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.paper },
  content: { width: '100%', maxWidth: 650, alignSelf: 'center', padding: 20, paddingBottom: 20, gap: 18 },
  dock: { width: '100%', maxWidth: 650, alignSelf: 'center', paddingHorizontal: 18, paddingVertical: 10, gap: 6, borderTopWidth: 1, borderColor: color.line },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  spread: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  heading: { fontFamily: 'DMBold', fontSize: 33, lineHeight: 42, color: color.ink, letterSpacing: -1.2 },
  subheading: { fontFamily: 'DMBold', fontSize: 21, color: color.ink },
  label: { fontFamily: 'DMBold', fontSize: 15, color: color.ink },
  body: { fontFamily: 'DMRegular', fontSize: 16, lineHeight: 23, color: color.muted },
  fine: { fontFamily: 'DMRegular', fontSize: 14, lineHeight: 21, color: color.muted },
  error: { fontFamily: 'DMRegular', fontSize: 15, color: color.error },
  card: { backgroundColor: color.white, padding: 18, borderRadius: 16, borderWidth: 1, borderColor: color.line, gap: 8 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  field: { gap: 7 },
  input: { minHeight: 48, borderWidth: 1, borderColor: color.line, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: color.white, color: color.ink, fontSize: 16, fontFamily: 'DMRegular' },
  button: { minHeight: 48, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 13, paddingVertical: 10, borderRadius: 12, backgroundColor: color.blue },
  secondary: { backgroundColor: color.tint },
  buttonText: { textAlign: 'center', flexShrink: 1, fontFamily: 'DMBold', color: color.white, fontSize: 15 },
  photo: { width: '100%', aspectRatio: 1.6, borderRadius: 12, backgroundColor: color.tint },
});

type ButtonProps = { label: string; onPress: () => void; secondary?: boolean; disabled?: boolean; selected?: boolean };
export function Button({ label, onPress, secondary, disabled, selected }: ButtonProps) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled, selected }} onPress={onPress} disabled={disabled}
    style={({ pressed }) => [styles.button, secondary && styles.secondary, { opacity: disabled ? 0.5 : pressed ? 0.75 : 1 }]}>
    <Text style={[styles.buttonText, secondary && { color: '#0057A8' }]}>{label}</Text>
  </Pressable>;
}

export function CooldownPicker({ hours, onChange }: { hours: number; onChange: (hours: CooldownHours) => void }) {
  return <View style={styles.field}>
    <Text style={styles.label}>Minimum time between arrival alerts</Text>
    <View style={styles.options}>{cooldownOptions.map(option =>
      <Button key={option.hours} label={option.label} selected={hours === option.hours}
        secondary={hours !== option.hours} onPress={() => onChange(option.hours)} />)}</View>
  </View>;
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <TextInput {...props} accessibilityLabel={label} placeholderTextColor={color.muted}
      style={[styles.input, props.multiline && { minHeight: 84, textAlignVertical: 'top' }]} />
  </View>;
}
