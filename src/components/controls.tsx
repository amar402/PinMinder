import { useState } from 'react';
import { Pressable, Text, TextInput, View, type TextInputProps } from 'react-native';
import { cooldownOptions, type CooldownHours } from '../config/cooldowns';
import { useAppTheme } from './theme';

type ButtonProps = {
  label: string; onPress: () => void; secondary?: boolean; quiet?: boolean; destructive?: boolean;
  compact?: boolean; disabled?: boolean; selected?: boolean; expanded?: boolean; accessibilityLabel?: string;
};
export function Button({ label, onPress, secondary, quiet, destructive, compact, disabled, selected, expanded, accessibilityLabel }: ButtonProps) {
  const { styles, colors } = useAppTheme();
  const fill = selected ? colors.accent : colors.action;
  const ink = selected ? colors.onAccent : colors.onAction;
  const backgroundColor = quiet ? 'transparent' : secondary ? colors.soft : fill;
  const color = destructive ? colors.error : quiet || secondary ? colors.accent : ink;
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label}
    accessibilityState={{ disabled, selected, expanded }} onPress={onPress} disabled={disabled}
    style={({ pressed }) => [styles.button, compact && { paddingHorizontal: 8 }, { backgroundColor, opacity: disabled ? 0.55 : pressed ? 0.72 : 1 }]}>
    <Text style={[styles.buttonText, { color }]}>{selected ? '✓ ' : ''}{label}</Text>
  </Pressable>;
}

export function CooldownPicker({ hours, onChange }: { hours: number; onChange: (hours: CooldownHours) => void }) {
  const { styles } = useAppTheme();
  return <View style={styles.field}>
    <Text style={styles.label}>Minimum time between arrival alerts</Text>
    <View style={styles.options}>{cooldownOptions.map(option =>
      <Button key={option.hours} label={option.label} selected={hours === option.hours}
        secondary={hours !== option.hours} onPress={() => onChange(option.hours)} />)}</View>
  </View>;
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const { styles, colors } = useAppTheme();
  const [focused, setFocused] = useState(false);
  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <TextInput {...props} accessibilityLabel={label} placeholderTextColor={colors.muted}
      selectionColor={colors.accent} onFocus={event => { setFocused(true); props.onFocus?.(event); }}
      onBlur={event => { setFocused(false); props.onBlur?.(event); }}
      style={[styles.input, focused && { borderColor: colors.accent, borderWidth: 2 },
        props.multiline && { minHeight: 84, textAlignVertical: 'top' }]} />
  </View>;
}
