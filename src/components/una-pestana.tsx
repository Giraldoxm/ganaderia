import { useEffect, useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';

import { Text } from '@/components/ui';
import { Spacing, useTheme } from '@/theme';

/**
 * En el navegador, la base de datos solo puede estar abierta en una pestaña a la vez.
 * Si ya hay otra pestaña con la app, se avisa y se espera: al cerrarla, esta continúa sola.
 */
const USA_CANDADO = Platform.OS === 'web' && typeof navigator !== 'undefined' && !!navigator.locks;

export function UnaPestana({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<'esperando' | 'otra' | 'lista'>(USA_CANDADO ? 'esperando' : 'lista');

  useEffect(() => {
    if (!USA_CANDADO) return;
    let soltar: () => void = () => {};
    const tomar = () =>
      navigator.locks.request('ganaderia-db', () => {
        setEstado('lista');
        // Se mantiene mientras la pestaña esté abierta.
        return new Promise<void>((r) => (soltar = r));
      });
    navigator.locks.request('ganaderia-db', { ifAvailable: true }, async (lock) => {
      if (lock) {
        setEstado('lista');
        await new Promise<void>((r) => (soltar = r));
      } else {
        setEstado('otra');
        tomar();
      }
    });
    return () => soltar();
  }, []);

  if (estado === 'lista') return children;
  return estado === 'otra' ? <AvisoOtraPestana /> : null;
}

function AvisoOtraPestana() {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xl, backgroundColor: colors.background }}>
      <View style={{ maxWidth: 480, gap: Spacing.md }}>
        <Text variant="title">La app ya está abierta en otra pestaña</Text>
        <Text>Usa la otra pestaña, o ciérrala y esta se abrirá sola.</Text>
      </View>
    </View>
  );
}
