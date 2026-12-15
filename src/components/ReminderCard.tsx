import { memo, useMemo } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import type { Database } from '../db/database';
import { reminderPhoto, type Reminder } from '../db/reminders';
import { ItemArt } from './Icons';
import { useAppTheme } from './theme';

export function placeDescription(item: Reminder) {
  if (item.targetType === 'EXACT_PIN') return 'At your saved spot';
  if (item.targetType === 'CATEGORY') return 'Store type · ' + item.targetValue;
  return 'Any ' + item.targetValue + ' branch';
}

type Props = { db: Database; item: Reminder; onOpen: (item: Reminder) => void; onToggle: (item: Reminder) => void };
export const ReminderCard = memo(function ReminderCard({ db, item, onOpen, onToggle }: Props) {
  const { styles, colors } = useAppTheme();
  const done = item.status === 'COMPLETED';
  const place = placeDescription(item);
  const jpeg = useMemo(() => item.photoId ? reminderPhoto(db, item.id) : null, [db, item]);
  return <View style={[styles.card, { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 8, marginBottom: 8 }]}>
    <Pressable accessibilityRole="button" accessibilityLabel={item.title + ', ' + place}
      onPress={() => onOpen(item)} style={({ pressed }) => ({
        flex: 1, flexDirection: 'row', alignItems: 'center', padding: 4, gap: 10, minHeight: 56, opacity: pressed ? 0.7 : 1,
      })}>
      {jpeg ? <Image accessible={false} style={styles.thumbnail} source={{ uri: 'data:image/jpeg;base64,' + jpeg }} /> :
        <ItemArt title={item.title} target={item.targetValue} />}
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={[styles.label, done && { textDecorationLine: 'line-through', color: colors.muted }]}>{item.title}</Text>
        <Text style={styles.fine}>{place}</Text>
        {!!item.notes && <Text numberOfLines={1} style={styles.fine}>{item.notes}</Text>}
      </View>
    </Pressable>
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: done }}
      accessibilityLabel={(done ? 'Reopen ' : 'Complete ') + item.title}
      onPress={() => onToggle(item)} style={({ pressed }) => ({
        width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.65 : 1,
      })}>
      <View style={{ width: 26, height: 26, borderRadius: 13, borderColor: colors.accent, borderWidth: 2,
        alignItems: 'center', justifyContent: 'center', backgroundColor: done ? colors.accent : colors.surface }}>
        {done && <Text accessible={false} allowFontScaling={false} style={{ color: colors.onAccent, fontSize: 15 }}>✓</Text>}
      </View>
    </Pressable>
  </View>;
});
