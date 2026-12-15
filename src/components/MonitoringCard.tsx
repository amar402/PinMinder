import { ActivityIndicator, Alert, Linking, Switch, Text, View } from 'react-native';
import { Button } from './controls';
import { useAppTheme } from './theme';

export function openSettings() {
  void Linking.openSettings().catch(() => Alert.alert('Open PinMinder in your device settings.'));
}

type Props = { enabled: boolean; requesting: boolean; status: string | null; settings: boolean; onToggle: () => void; onRefresh: () => void };
export function MonitoringCard({ enabled, requesting, status, settings, onToggle, onRefresh }: Props) {
  const { colors, styles } = useAppTheme();
  return <View style={[styles.card, { backgroundColor: colors.soft, gap: 4 }]}>
    <View style={[styles.spread, { minHeight: 44 }]}>
      <Text accessibilityRole="header" style={styles.label}>Nearby alerts</Text>
      <Switch accessibilityLabel={enabled ? 'Turn off alerts' : 'Enable nearby alerts'}
        accessibilityHint="Allow arrival reminders for your saved places" disabled={requesting} value={enabled}
        trackColor={{ true: colors.accent, false: colors.muted }} thumbColor={colors.surface}
        hitSlop={10} onValueChange={onToggle} />
    </View>
    <View style={styles.row}>
      {status === null && <ActivityIndicator color={colors.accent} />}
      <Text accessibilityLiveRegion="polite" style={styles.body}>{status ?? 'Updating alerts…'}</Text>
    </View>
    {(settings || enabled) && <View style={styles.row}>
      {settings && <Button quiet label="Open settings" onPress={openSettings} />}
      {enabled && <Button quiet label="Refresh" disabled={status === null} onPress={onRefresh} />}
    </View>}
  </View>;
}
