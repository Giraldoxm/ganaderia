import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';

import { DateField } from '@/components/date-field';
import { Button, Card, Field, Input, SectionHeader, Text } from '@/components/ui';
import { eliminarPrecioLeche, fijarPrecioLeche, preciosLeche, type PrecioLeche } from '@/db/finanzas';
import { formatDate, today } from '@/lib/domain';
import { formatPesos, parsePesos } from '@/lib/movimientos';
import { Fonts, Spacing, useTheme } from '@/theme';

export default function PrecioLecheScreen() {
  const db = useSQLiteContext();
  const { colors, modulos } = useTheme();
  const [historial, setHistorial] = useState<PrecioLeche[]>([]);
  const [precio, setPrecio] = useState('');
  const [desde, setDesde] = useState(today());
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(() => {
    preciosLeche(db).then((h) => {
      setHistorial(h);
      // Si es el primer precio, por defecto que rija desde el primer día del mes.
      if (h.length === 0) setDesde(`${today().slice(0, 8)}01`);
    });
  }, [db]);

  useFocusEffect(cargar);

  const guardar = async () => {
    const n = parsePesos(precio);
    if (n === null || Number.isNaN(n) || n <= 0) return setError('Escribe el precio por litro');
    await fijarPrecioLeche(db, desde, n);
    setPrecio('');
    setError(null);
    cargar();
  };

  const eliminar = (p: PrecioLeche) =>
    Alert.alert('Eliminar precio', `¿Eliminar el precio de ${formatPesos(p.precio)} desde ${formatDate(p.desde)}?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: () => eliminarPrecioLeche(db, p.id).then(cargar) },
    ]);

  const actual = historial[0];

  return (
    <ScrollView contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.lg, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <Card style={{ alignItems: 'center', gap: 4, backgroundColor: modulos.leche.soft }}>
        <Text variant="caption" muted>
          Precio actual por litro
        </Text>
        <Text style={{ fontFamily: Fonts.extrabold, fontSize: 34 }} color={modulos.leche.color}>
          {actual ? formatPesos(actual.precio) : 'Sin precio'}
        </Text>
        {actual && (
          <Text variant="caption" muted>
            desde el {formatDate(actual.desde)}
          </Text>
        )}
      </Card>

      <Text muted>
        Cuando el comprador cambie el precio, registra el nuevo con la fecha desde la que rige. Los meses anteriores conservan
        su precio.
      </Text>

      <Field label="Nuevo precio por litro" error={error}>
        <Input
          value={precio}
          onChangeText={(t) => {
            setPrecio(t);
            setError(null);
          }}
          keyboardType="number-pad"
          placeholder="Ej: 1.850"
          style={{ fontSize: 24, fontFamily: Fonts.extrabold, textAlign: 'center' }}
        />
      </Field>
      <Field label="Rige desde">
        <DateField value={desde} onChange={(v) => v && setDesde(v)} clearable={false} />
      </Field>
      <Button title="Guardar precio" icon="checkmark" onPress={guardar} />

      {historial.length > 0 && (
        <>
          <SectionHeader title="Historial de precios" />
          <Card style={{ padding: 0, overflow: 'hidden' }}>
            {historial.map((p, i) => (
              <Pressable
                key={p.id}
                onLongPress={() => eliminar(p)}
                onPress={() => eliminar(p)}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  padding: Spacing.lg,
                  gap: Spacing.md,
                  backgroundColor: pressed ? colors.surfaceAlt : 'transparent',
                  borderBottomWidth: i < historial.length - 1 ? 1 : 0,
                  borderBottomColor: colors.border,
                })}>
                <View style={{ flex: 1 }}>
                  <Text variant="label">{formatPesos(p.precio)} / L</Text>
                  <Text variant="caption" muted>
                    desde el {formatDate(p.desde)}
                  </Text>
                </View>
                {i === 0 && (
                  <Text variant="caption" color={colors.primary}>
                    vigente
                  </Text>
                )}
                <Ionicons name="trash-outline" size={18} color={colors.textMuted} />
              </Pressable>
            ))}
          </Card>
        </>
      )}
    </ScrollView>
  );
}
