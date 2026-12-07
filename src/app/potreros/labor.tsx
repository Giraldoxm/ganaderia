import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FechaRapida } from '@/components/fecha-rapida';
import { MasDatos } from '@/components/mas-datos';
import { Button, ChipGroup, Field, Input, Text } from '@/components/ui';
import { actualizarLabor, crearLabor, eliminarLabor, obtenerLabor } from '@/db/potreros';
import { today } from '@/lib/domain';
import { formatPesos, parsePesos } from '@/lib/movimientos';
import { TIPOS_LABOR, tipoLabor, type TipoLabor } from '@/lib/potreros';
import { Fonts, Spacing, useTheme } from '@/theme';

export default function LaborScreen() {
  const params = useLocalSearchParams<{ potreroId?: string; id?: string }>();
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const [potreroId, setPotreroId] = useState(params.potreroId ?? '');
  const [tipo, setTipo] = useState<TipoLabor>('fertilizacion');
  const [fecha, setFecha] = useState(today());
  const [descripcion, setDescripcion] = useState('');
  const [costo, setCosto] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!params.id) return;
    obtenerLabor(db, params.id).then((l) => {
      if (!l) return;
      setPotreroId(l.potrero_id);
      setTipo(l.tipo);
      setFecha(l.fecha);
      setDescripcion(l.descripcion ?? '');
      setCosto(l.costo ? Math.round(l.costo).toLocaleString('es-CO') : '');
    });
  }, [db, params.id]);

  const costoNum = parsePesos(costo);

  const guardar = async () => {
    setError(null);
    if (costoNum !== null && (Number.isNaN(costoNum) || costoNum <= 0)) return setError('Revisa el costo');
    if (!potreroId) return;
    setSaving(true);
    try {
      const data = { potrero_id: potreroId, fecha, tipo, descripcion, costo: costoNum };
      if (params.id) await actualizarLabor(db, params.id, data);
      else await crearLabor(db, data);
      router.back();
    } finally {
      setSaving(false);
    }
  };

  const eliminar = () =>
    Alert.alert('Eliminar labor', '¿Eliminar esta labor? Si tenía costo, también se elimina el gasto en Finanzas.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          await eliminarLabor(db, params.id!);
          router.back();
        },
      },
    ]);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: params.id ? 'Editar labor' : 'Registrar labor' }} />
      <ScrollView contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.xl, paddingBottom: 140 }} keyboardShouldPersistTaps="handled">
        <Field label="Labor" required>
          <ChipGroup<TipoLabor>
            value={tipo}
            onChange={(t) => t && setTipo(t)}
            options={TIPOS_LABOR.map((t) => ({ value: t.value, label: t.label, icon: t.icon }))}
          />
        </Field>

        <Field label="Fecha">
          <FechaRapida value={fecha} onChange={setFecha} />
        </Field>

        <MasDatos abierto={!!params.id || !!error} resumen="Detalle y costo (el costo se anota en Finanzas)">
          <Field label="Detalle" hint="Opcional. Ej: 2 bultos de urea, control de maleza con herbicida">
            <Input value={descripcion} onChangeText={setDescripcion} placeholder="Qué se hizo" />
          </Field>

          <Field label="Costo" hint={`Opcional. Se registra como gasto en Finanzas (${tipoLabor(tipo).categoriaGasto}).`}>
            <Input
              value={costo}
              onChangeText={(t) => {
                setCosto(t);
                setError(null);
              }}
              onBlur={() => {
                const n = parsePesos(costo);
                if (n !== null && !Number.isNaN(n)) setCosto(Math.round(n).toLocaleString('es-CO'));
              }}
              keyboardType="number-pad"
              placeholder="$ 0"
              style={{ fontFamily: Fonts.bold }}
            />
            {costoNum !== null && !Number.isNaN(costoNum) && costoNum > 0 && (
              <Text variant="caption" muted>
                {formatPesos(costoNum)}
              </Text>
            )}
          </Field>
        </MasDatos>

        {params.id && <Button title="Eliminar labor" icon="trash-outline" kind="danger" onPress={eliminar} />}
      </ScrollView>

      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          padding: Spacing.lg,
          paddingBottom: Spacing.lg + insets.bottom,
          gap: Spacing.sm,
          backgroundColor: colors.background,
          borderTopWidth: 1,
          borderTopColor: colors.border,
        }}>
        {error && (
          <Text variant="label" color={colors.danger} style={{ textAlign: 'center' }}>
            {error}
          </Text>
        )}
        <Button title="Guardar" icon="checkmark" onPress={guardar} loading={saving} disabled={!potreroId} />
      </View>
    </KeyboardAvoidingView>
  );
}
