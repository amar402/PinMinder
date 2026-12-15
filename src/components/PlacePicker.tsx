import { useState } from 'react';
import { Text, View } from 'react-native';
import { brands, categories, type TargetType } from '../engine/places';
import { Button, Field } from './controls';
import { useAppTheme } from './theme';

const choices = [
  { type: 'BRAND', label: 'Store chain', hint: 'Any branch of one retailer, like Walmart.' },
  { type: 'CATEGORY', label: 'Store type', hint: 'Any shop in a category, like a grocery store.' },
  { type: 'EXACT_PIN', label: 'One spot', hint: 'One specific place, like the library. Works offline.' },
] as const;

type Props = {
  type: TargetType; value: string; onType: (type: TargetType) => void; onValue: (value: string) => void;
  onLocate: () => void; busy: boolean; locating: boolean;
};
export function PlacePicker({ type, value, onType, onValue, onLocate, busy, locating }: Props) {
  const { styles } = useAppTheme();
  const [manual, setManual] = useState(false);
  return <View style={styles.card}>
    <Text accessibilityRole="header" style={styles.subheading}>Where?</Text>
    <View style={styles.options}>{choices.map(choice =>
      <Button compact key={choice.type} label={choice.label} selected={type === choice.type} secondary={type !== choice.type}
        disabled={busy} onPress={() => onType(choice.type)} />)}</View>
    <Text style={styles.fine}>{choices.find(choice => choice.type === type)?.hint}</Text>
    {type === 'BRAND' && <>
      <Field label="Retailer name" value={value} onChangeText={onValue} placeholder="e.g. Walmart" maxLength={80} />
      <View style={styles.options}>{Object.keys(brands).map(name =>
        <Button key={name} secondary={name !== value} selected={name === value} label={name} onPress={() => onValue(name)} />)}</View>
    </>}
    {type === 'CATEGORY' && <View style={styles.options}>{Object.keys(categories).map(name =>
      <Button key={name} secondary={value !== name} selected={value === name} label={name} onPress={() => onValue(name)} />)}</View>}
    {type === 'EXACT_PIN' && <>
      <Button label={locating ? 'Finding your location…' : 'Use current location'} secondary onPress={onLocate} disabled={busy} />
      {!!value && !manual && <Text accessibilityLiveRegion="polite" style={styles.fine}>Selected spot · {value}</Text>}
      <Button label={manual ? 'Hide manual entry' : 'Enter a spot manually'} quiet expanded={manual} onPress={() => setManual(!manual)} />
      {manual && <Field label="Latitude, longitude" value={value} onChangeText={onValue} placeholder="12.9716, 77.5946"
        autoCorrect={false} autoCapitalize="none" />}
    </>}
  </View>;
}
