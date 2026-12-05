import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { BotonesAgregarFoto, MiniaturasFotos, VisorFotos, type FotoItem } from '@/components/fotos';
import { Text } from '@/components/ui';
import { agregarFotos, eliminarFoto, fotosDeAnimal, marcarPrincipal } from '@/db/fotos';
import { fotoUri } from '@/lib/fotos-archivos';
import { Radius, Spacing, useTheme } from '@/theme';

/** Fotos en la ficha del animal: foto grande, miniaturas, visor y agregar al instante. */
export function FotosAnimal({ animalId }: { animalId: string }) {
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const [fotos, setFotos] = useState<FotoItem[]>([]);
  const [visor, setVisor] = useState<number | null>(null);

  const cargar = useCallback(() => {
    fotosDeAnimal(db, animalId).then((f) =>
      setFotos(f.map((x) => ({ key: x.id, archivo: x.archivo, principal: !!x.principal })))
    );
  }, [db, animalId]);

  useFocusEffect(cargar);

  const principal = fotos[0];

  const eliminar = (f: FotoItem) =>
    Alert.alert('Eliminar foto', '¿Quitar esta foto del animal?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          await eliminarFoto(db, f.key);
          if (fotos.length <= 1) setVisor(null);
          cargar();
        },
      },
    ]);

  return (
    <View style={{ gap: Spacing.sm }}>
      {principal ? (
        <Pressable onPress={() => setVisor(0)}>
          <Image
            source={{ uri: fotoUri(principal.archivo) }}
            style={{ width: '100%', height: 240, borderRadius: Radius.lg, backgroundColor: colors.surfaceAlt }}
            contentFit="cover"
            transition={150}
          />
          {fotos.length > 1 && (
            <View
              style={{
                position: 'absolute',
                right: 10,
                bottom: 10,
                backgroundColor: 'rgba(0,0,0,0.6)',
                borderRadius: 8,
                paddingHorizontal: 8,
                paddingVertical: 3,
              }}>
              <Text variant="caption" color="#fff">
                {fotos.length} fotos
              </Text>
            </View>
          )}
        </Pressable>
      ) : null}
      {fotos.length > 1 && <MiniaturasFotos fotos={fotos.slice(1)} size={64} onPress={(i) => setVisor(i + 1)} />}
      <BotonesAgregarFoto onAgregadas={(a) => agregarFotos(db, animalId, a).then(cargar)} />

      <VisorFotos
        fotos={fotos}
        index={visor}
        onClose={() => setVisor(null)}
        onPrincipal={(f) =>
          marcarPrincipal(db, f.key).then(() => {
            setVisor(0);
            cargar();
          })
        }
        onEliminar={eliminar}
      />
    </View>
  );
}
