import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DateField } from '@/components/date-field';
import { MasDatos } from '@/components/mas-datos';
import { Button, ChipGroup, Field, Input, Text } from '@/components/ui';
import {
  actualizarInsumo,
  crearInsumo,
  eliminarInsumo,
  InsumoDuplicadoError,
  obtenerInsumo,
  registrarEntrada,
} from '@/db/insumos';
import { parseNumero, today } from '@/lib/domain';
import { CATEGORIAS_INSUMO, categoriaInsumo, UNIDADES, type CategoriaInsumo } from '@/lib/insumos';
import { formatPesos, parsePesos } from '@/lib/movimientos';
import { Spacing, useTheme } from '@/theme';

const FUTURO = new Date(2100, 0, 1);

export default function EditarInsumoScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const editando = !!params.id;

  const [nombre, setNombre] = useState('');
  const [categoria, setCategoria] = useState<CategoriaInsumo>('vacuna');
  const [unidad, setUnidad] = useState(categoriaInsumo('vacuna').unidad);
  const [minimo, setMinimo] = useState('');
  const [notas, setNotas] = useState('');
  // Solo al crear: existencia inicial
  const [cantidad, setCantidad] = useState('');
  const [costo, setCosto] = useState('');
  const [vencimiento, setVencimiento] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!params.id) return;
    obtenerInsumo(db, params.id).then((i) => {
      if (!i) return;
      setNombre(i.nombre);
      setCategoria(i.categoria);
      setUnidad(i.unidad);
      setMinimo(i.stock_minimo !== null ? String(i.stock_minimo).replace('.', ',') : '');
      setNotas(i.notas ?? '');
    });
  }, [db, params.id]);

  const costoNum = parsePesos(costo);

  const guardar = async () => {
    setError(null);
    if (!nombre.trim()) return setError('Escribe el nombre del insumo');
    if (!unidad.trim()) return setError('Elige la unidad');
    const min = parseNumero(minimo);
    if (min !== null && Number.isNaN(min)) return setError('Revisa el stock mínimo');
    const cant = parseNumero(cantidad);
    if (cant !== null && (Number.isNaN(cant) || cant <= 0)) return setError('Revisa la cantidad');
    if (costoNum !== null && (Number.isNaN(costoNum) || costoNum <= 0)) return setError('Revisa el valor');
    if (costoNum && !cant) return setError('Escribe la cantidad comprada');

    const data = { nombre, categoria, unidad, stock_minimo: min, notas };
    setSaving(true);
    try {
      if (params.id) {
        await actualizarInsumo(db, params.id, data);
        router.back();
      } else {
        const id = await crearInsumo(db, data);
        if (cant) {
          await registrarEntrada(db, { insumo_id: id, fecha: today(), cantidad: cant, costo: costoNum, vencimiento, notas: null });
        }
        router.replace({ pathname: '/insumos/[id]', params: { id } });
      }
    } catch (e) {
      if (e instanceof InsumoDuplicadoError) setError(e.message);
      else throw e;
    } finally {
      setSaving(false);
    }
  };

  const eliminar = () =>
    Alert.alert('Eliminar insumo', `¿Eliminar ${nombre} del inventario? Los gastos ya registrados en Finanzas se conservan.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          await eliminarInsumo(db, params.id!);
          router.dismissTo('/insumos');
        },
      },
    ]);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: editando ? 'Editar insumo' : 'Nuevo insumo' }} />
      <ScrollView contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.xl, paddingBottom: 140 }} keyboardShouldPersistTaps="handled">
        <Field label="Tipo" required>
          <ChipGroup<CategoriaInsumo>
            value={categoria}
            onChange={(c) => {
              if (!c) return;
              setCategoria(c);
              if (!editando) setUnidad(categoriaInsumo(c).unidad);
            }}
            options={CATEGORIAS_INSUMO.map((c) => ({ value: c.value, label: c.label, icon: c.icon }))}
          />
        </Field>

        <Field label="Nombre" required hint={categoria === 'semen' ? 'El código o nombre del toro, como lo escribes en el servicio.' : undefined}>
          <Input
            value={nombre}
            onChangeText={(t) => {
              setNombre(t);
              setError(null);
            }}
            placeholder={categoria === 'semen' ? 'Ej: GYR-204' : categoria === 'vacuna' ? 'Ej: Aftosa' : 'Nombre del producto'}
          />
        </Field>

        {!editando && (
          <Field label={`¿Cuánto tienes hoy? (${unidad || 'unidad'})`} hint="Lo que hay en bodega. Opcional.">
            <Input value={cantidad} onChangeText={setCantidad} keyboardType="decimal-pad" placeholder="0" />
          </Field>
        )}

        <MasDatos abierto={editando || (!!error && !unidad.trim())} resumen="Unidad, stock mínimo, valor pagado, vencimiento, notas">
          <Field label="Unidad" required>
            <ChipGroup<string>
              scroll
              value={UNIDADES.includes(unidad) ? unidad : null}
              onChange={(u) => u && setUnidad(u)}
              options={UNIDADES.map((u) => ({ value: u, label: u }))}
            />
            <Input value={unidad} onChangeText={setUnidad} placeholder="Otra unidad" autoCapitalize="none" />
          </Field>

          <Field label="Stock mínimo" hint="Opcional. Cuando quede esta cantidad o menos, te avisamos para comprar.">
            <Input value={minimo} onChangeText={setMinimo} keyboardType="decimal-pad" placeholder={`Ej: 10 ${unidad}`} />
          </Field>

          {!editando && (
            <>
                <Field label="Valor pagado" hint={costoNum && !Number.isNaN(costoNum) ? `${formatPesos(costoNum)} · se registra como gasto de hoy en Finanzas` : 'Opcional. Si lo escribes, se registra como gasto.'}>
                  <Input
                    value={costo}
                    onChangeText={setCosto}
                    onBlur={() => {
                      const n = parsePesos(costo);
                      if (n !== null && !Number.isNaN(n)) setCosto(Math.round(n).toLocaleString('es-CO'));
                    }}
                    keyboardType="number-pad"
                    placeholder="$ 0"
                  />
                </Field>
                <Field label="Vence">
                  <DateField value={vencimiento} onChange={setVencimiento} placeholder="Sin fecha de vencimiento" maximumDate={FUTURO} />
                </Field>
            </>
          )}

          <Field label="Notas">
            <Input value={notas} onChangeText={setNotas} placeholder="Proveedor, dónde se guarda, refrigeración…" multiline />
          </Field>
        </MasDatos>

        {editando && <Button title="Eliminar insumo" icon="trash-outline" kind="danger" onPress={eliminar} />}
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
