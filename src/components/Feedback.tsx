import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, Text } from 'react-native';
import { Button } from './controls';
import { useAppTheme } from './theme';

export type FeedbackMessage = { text: string; undo?: () => void };
export function Feedback({ message, reducedMotion, dismiss }: { message: FeedbackMessage; reducedMotion: boolean; dismiss: () => void }) {
  const { colors, styles } = useAppTheme();
  const [opacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message.text);
    if (reducedMotion) { opacity.setValue(1); return; }
    opacity.setValue(0);
    const animation = Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [message, opacity, reducedMotion]);
  return <Animated.View style={[styles.row, { opacity, backgroundColor: colors.soft, borderRadius: 12, paddingHorizontal: 12 }]}>
    <Text accessibilityLiveRegion="polite" style={[styles.body, { flex: 1 }]}>{message.text}</Text>
    {message.undo && <Button quiet label="Undo" onPress={message.undo} />}
    <Button quiet label="Dismiss" onPress={dismiss} />
  </Animated.View>;
}
