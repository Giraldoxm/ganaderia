import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Aparecer, Card, Grid, IconBadge, Text, type IconName } from '@/components/ui';
import { Spacing, useTheme, type Modulo } from '@/theme';

type Accion = {
  icon: IconName;
  modulo: Modulo;
  title: string;
  subtitle: string;
  onPress: () => void;
};

export default function RegistrarScreen() {
  const { colors, modulos, isDark } = useTheme();

  const acciones: Accion[] = [
    {
      icon: 'paw',
      modulo: 'animales',
      title: 'Nuevo animal',
      subtitle: 'Con fotos y genealogía',
      onPress: () => router.push('/animal/nuevo'),
    },
    {
      icon: 'water',
      modulo: 'leche',
      title: 'Ordeño',
      subtitle: 'Por vaca o total',
      onPress: () => router.push('/leche/registrar'),
    },
    {
      icon: 'medkit',
      modulo: 'sanidad',
      title: 'Sanidad',
      subtitle: 'Vacuna, purga, tratamiento',
      onPress: () => router.push('/sanidad/registrar'),
    },
    {
      icon: 'heart',
      modulo: 'reproduccion',
      title: 'Reproducción',
      subtitle: 'Celo, servicio, palpación',
      onPress: () => router.push('/reproduccion/registrar'),
    },
    {
      icon: 'happy',
      modulo: 'reproduccion',
      title: 'Parto',
      subtitle: 'Registra la cría sola',
      onPress: () => router.push({ pathname: '/reproduccion/registrar', params: { tipo: 'parto' } }),
    },
    {
      icon: 'scale',
      modulo: 'pesajes',
      title: 'Pesaje',
      subtitle: 'Uno o varios animales',
      onPress: () => router.push('/pesajes/registrar'),
    },
    {
      icon: 'wallet',
      modulo: 'finanzas',
      title: 'Gasto',
      subtitle: 'Concentrado, jornales, droga…',
      onPress: () => router.push({ pathname: '/finanzas/registrar', params: { tipo: 'gasto' } }),
    },
    {
      icon: 'swap-horizontal',
      modulo: 'movimientos',
      title: 'Movimiento',
      subtitle: 'Venta, compra, muerte, traslado',
      onPress: () => router.push('/movimientos/registrar'),
    },
  ];

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.lg, paddingBottom: 32 }}>
        <Aparecer>
          <View style={{ gap: 2 }}>
            <Text variant="title">Registro rápido</Text>
            <Text muted>¿Qué quieres anotar hoy?</Text>
          </View>
        </Aparecer>
        <Aparecer index={1}>
          <Grid columns={2}>
            {acciones.map((a) => {
              const m = modulos[a.modulo];
              return (
                <Card key={a.title} onPress={a.onPress} style={{ flex: 1, minHeight: 150, gap: Spacing.sm, overflow: 'hidden' }}>
                  {/* Círculo decorativo del color del módulo */}
                  <View
                    style={{
                      position: 'absolute',
                      right: -28,
                      top: -28,
                      width: 96,
                      height: 96,
                      borderRadius: 48,
                      backgroundColor: m.soft,
                      opacity: 0.7,
                    }}
                  />
                  <IconBadge name={a.icon} color={isDark ? colors.background : '#FFFFFF'} background={m.color} size={50} />
                  <View style={{ flex: 1 }} />
                  <Text variant="heading">{a.title}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Text variant="caption" muted style={{ flex: 1 }} numberOfLines={2}>
                      {a.subtitle}
                    </Text>
                    <Ionicons name="arrow-forward" size={16} color={m.color} />
                  </View>
                </Card>
              );
            })}
          </Grid>
        </Aparecer>
      </ScrollView>
    </SafeAreaView>
  );
}
