import { Image, type ImageProps } from 'expo-image';

import { useFotoUri } from '@/lib/fotos-archivos';

/** Imagen de una foto de la finca (archivo local en el celular; desde la nube en el computador). */
export function FotoImagen({ archivo, ...props }: Omit<ImageProps, 'source'> & { archivo: string }) {
  const uri = useFotoUri(archivo);
  return <Image {...props} source={uri ? { uri } : null} />;
}
