import { Image } from 'react-native';

const icons = {
  next: require('../assets/next.png'),
  bell: require('../assets/bell.png'),
  refresh: require('../assets/refresh.png'),
};

export function Pin() {
  return <Image accessible={false} source={require('../assets/pin.png')} style={{ width: 28, height: 36 }} />;
}

export function Icon({ name }: { name: keyof typeof icons }) {
  return <Image accessible={false} source={icons[name]} style={{ width: 22, height: 22 }} />;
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
