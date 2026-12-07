import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FechaRapida } from '@/components/fecha-rapida';
import { MasDatos } from '@/components/mas-datos';
import { Button, ChipGroup, Field, Input, Text } from '@/components/ui';
import {
  actualizarTransaccion,
  categoriasUsadas,
  crearTransaccion,
  eliminarTransaccion,
  obtenerTransaccion,
} from '@/db/finanzas';
import { today } from '@/lib/domain';
import { CATEGORIAS_GASTO, CATEGORIAS_INGRESO, type TipoFinanza } from '@/lib/finanzas';
import { formatPesos, parsePesos } from '@/lib/movimientos';
import { Fonts, Spacing, useTheme } from '@/theme';

export default function RegistrarFinanzaScreen() {
  const params = useLocalSearchParams<{ tipo?: TipoFinanza; id?: string }>();
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const [tipo, setTipo] = useState<TipoFinanza>(params.tipo ?? 'gasto');
  const [monto, setMonto] = useState('');
  const [categoria, setCategoria] = useState<string | null>(null);
  const [fecha, setFecha] = useState(today());
  const [descripcion, setDescripcion] = useState('');
  const [usadas, setUsadas] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Edición: cargar el registro
  useEffect(() => {
    if (!params.id) return;
    obtenerTransaccion(db, params.id).then((t) => {
      if (!t) return;
      setTipo(t.tipo);
      setMonto(Math.round(t.monto).toLocaleString('es-CO'));
      setCategoria(t.categoria);
      setFecha(t.fecha);
      setDescripcion(t.descripcion ?? '');
    });
  }, [db, params.id]);

  useEffect(() => {
    categoriasUsadas(db, tipo).then(setUsadas);
  }, [db, tipo]);

  const base = tipo === 'gasto' ? CATEGORIAS_GASTO : CATEGORIAS_INGRESO;
  // Primero las más usadas, luego el resto; incluye una categoría propia ya guardada.
  const categorias = [...new Set([...usadas, ...base, ...(categoria ? [categoria] : [])])];
  const montoNum = parsePesos(monto);

  const guardar = async () => {
    setError(null);
    if (montoNum === null || Number.isNaN(montoNum) || montoNum <= 0) return setError('Escribe el valor');
    if (!categoria) return setError('Elige una categoría');
    setSaving(true);
    try {
      const data = { fecha, tipo, categoria, monto: montoNum, descripcion };
      if (params.id) await actualizarTransaccion(db, params.id, data);
      else await crearTransaccion(db, data);
      router.back();
    } finally {
      setSaving(false);
    }
  };

  const eliminar = () =>
    Alert.alert('Eliminar registro', '¿Eliminar este registro de finanzas?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          await eliminarTransaccion(db, params.id!);
          router.back();
        },
      },
    ]);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: params.id ? 'Editar registro' : tipo === 'gasto' ? 'Nuevo gasto' : 'Nuevo ingreso' }} />
      <ScrollView contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.xl, paddingBottom: 140 }} keyboardShouldPersistTaps="handled">
        <ChipGroup<TipoFinanza>
          value={tipo}
          onChange={(t) => {
            if (!t || t === tipo) return;
            setTipo(t);
            setCategoria(null);
          }}
          options={[
            { value: 'gasto', label: 'Gasto', icon: 'arrow-up' },
            { value: 'ingreso', label: 'Ingreso', icon: 'arrow-down' },
          ]}
        />

        <Field label="Valor" required>
          <Input
            value={monto}
            onChangeText={(t) => {
              setMonto(t);
              setError(null);
            }}
            onBlur={() => {
              const n = parsePesos(monto);
              if (n !== null && !Number.isNaN(n)) setMonto(Math.round(n).toLocaleString('es-CO'));
            }}
            keyboardType="number-pad"
            placeholder="$ 0"
            style={{ fontSize: 30, fontFamily: Fonts.extrabold, textAlign: 'center' }}
          />
          {montoNum !== null && !Number.isNaN(montoNum) && montoNum > 0 && (
            <Text variant="caption" muted style={{ textAlign: 'center' }}>
              {formatPesos(montoNum)}
            </Text>
          )}
        </Field>

        <Field label="Categoría" required>
          <ChipGroup<string>
            value={categoria}
            onChange={(c) => {
              setCategoria(c);
              setError(null);
            }}
            options={categorias.map((c) => ({ value: c, label: c }))}
          />
        </Field>

        <Field label="Fecha">
          <FechaRapida value={fecha} onChange={setFecha} />
        </Field>

        <MasDatos abierto={!!descripcion} resumen="Descripción">
          <Field label="Descripción" hint="Opcional. Ej: 10 bultos de concentrado, jornal de Pedro">
            <Input value={descripcion} onChangeText={setDescripcion} placeholder="Detalle" />
          </Field>
        </MasDatos>

        {params.id && <Button title="Eliminar registro" icon="trash-outline" kind="danger" onPress={eliminar} />}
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
        <Button title="Guardar" icon="checkmark" onPress={guardar} loading={saving} />
      </View>
    </KeyboardAvoidingView>
  );
}
