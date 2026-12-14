import { File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

function removeCacheCopy(uri: string) {
  const file = new File(uri);
  if (file.uri.startsWith(Paths.cache.uri.replace(/\/$/, '') + '/') && file.exists) file.delete();
}

export async function capturePhoto(): Promise<string | null> {
  if (!(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new Error('Allow camera access in Settings to take a reference photo.');
  const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], exif: false });
  const asset = result.assets?.[0];
  if (!asset) return null;
  let thumbnailUri: string | undefined;
  try {
    const context = ImageManipulator.manipulate(asset.uri);
    try {
      if (Math.max(asset.width, asset.height) > 960) context.resize(asset.width > asset.height ? { width: 960 } : { height: 960 });
      const image = await context.renderAsync();
      try {
        const jpeg = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.72, base64: true });
        thumbnailUri = jpeg.uri;
        if (!jpeg.base64) throw new Error('The camera could not prepare the photo.');
        return jpeg.base64;
      } finally { image.release(); }
    } finally { context.release(); }
  } finally {
    try { if (thumbnailUri) removeCacheCopy(thumbnailUri); }
    finally { removeCacheCopy(asset.uri); }
  }
}
