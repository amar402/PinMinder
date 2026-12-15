import { Image, View } from 'react-native';
import { useAppTheme } from './theme';

export function Pin() {
  const { colors } = useAppTheme();
  return <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ width: 28, height: 36, alignItems: 'center', justifyContent: 'center' }}>
    <Image accessible={false} source={require('../assets/pin.png')} style={{ width: 28, height: 36, tintColor: colors.accent }} />
    <View style={{ position: 'absolute', top: 8, width: 10, height: 10, borderRadius: 5, backgroundColor: colors.canvas }} />
  </View>;
}

// Decorative only. Do not infer or change reminder targets.
export function ItemArt({ title, target }: { title: string; target: string }) {
  const text = title + ' ' + target;
  const source = /fleece|jacket|pullover|clothing|apparel/i.test(text) ? require('../assets/fleece.png')
    : /hdmi|cable|electronics/i.test(text) ? require('../assets/cable.png')
    : /grocer|supermarket|vegetable/i.test(text) ? require('../assets/groceries.png')
    : require('../assets/bag.png');
  return <Image accessible={false} source={source} style={{ width: 54, height: 58 }} />;
}
