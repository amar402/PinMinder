import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, useColorScheme } from 'react-native';

const light = {
  canvas: '#F6F5F0', surface: '#FFFFFF', text: '#172F29', muted: '#4A6259',
  action: '#006FCF', onAction: '#FFFFFF',
  accent: '#145A43', onAccent: '#FFFFFF', soft: '#E0EEE5', edge: '#CCD6CD', line: '#77897D', error: '#973624',
};
const dark = {
  canvas: '#10231D', surface: '#1C332B', text: '#F1F5EF', muted: '#B4C8BB',
  action: '#83C1FF', onAction: '#0A2138',
  accent: '#A5DFBC', onAccent: '#123424', soft: '#294738', edge: '#3D584A', line: '#789684', error: '#FFB4A6',
};

function makeTheme(colors: typeof light, isDark: boolean) {
  const styles = StyleSheet.create({
    page: { flex: 1, backgroundColor: colors.canvas },
    content: { width: '100%', maxWidth: 680, alignSelf: 'center', padding: 16, gap: 16 },
    frame: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 16 },
    dock: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 8, gap: 8,
      backgroundColor: colors.canvas, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
    row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
    spread: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    heading: { fontFamily: 'DMBold', fontSize: 30, color: colors.text, letterSpacing: -0.8, flexShrink: 1 },
    subheading: { fontFamily: 'DMBold', fontSize: 21, color: colors.text, flexShrink: 1 },
    label: { fontFamily: 'DMBold', fontSize: 16, color: colors.text, flexShrink: 1 },
    body: { fontFamily: 'DMRegular', fontSize: 16, color: colors.text, flexShrink: 1 },
    fine: { fontFamily: 'DMRegular', fontSize: 14, color: colors.muted, flexShrink: 1 },
    error: { fontFamily: 'DMRegular', fontSize: 15, color: colors.error },
    card: { padding: 16, gap: 12, borderRadius: 18, backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth, borderColor: colors.edge },
    field: { gap: 8 },
    input: { minHeight: 48, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, borderWidth: 1,
      borderColor: colors.line, color: colors.text, backgroundColor: colors.surface, fontFamily: 'DMRegular', fontSize: 16 },
    options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    photo: { width: '100%', aspectRatio: 1.6, borderRadius: 14, backgroundColor: colors.soft },
    thumbnail: { width: 48, height: 48, borderRadius: 12, backgroundColor: colors.soft },
    button: { minHeight: 48, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12,
      justifyContent: 'center', alignItems: 'center', maxWidth: '100%', backgroundColor: colors.action },
    buttonText: { fontFamily: 'DMBold', fontSize: 15, color: colors.onAction, textAlign: 'center', flexShrink: 1 },
  });
  return { colors, styles, isDark };
}
const themes = { light: makeTheme(light, false), dark: makeTheme(dark, true) };
export const useAppTheme = () => themes[useColorScheme() === 'dark' ? 'dark' : 'light'];

export function useReducedMotion() {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let current = true;
    let changed = false;
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', value => {
      changed = true;
      setReduced(value);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (current && !changed) setReduced(value);
    }).catch(() => {});
    return () => { current = false; sub.remove(); };
  }, []);
  return reduced;
}
