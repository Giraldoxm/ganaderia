import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DateField } from '@/components/date-field';
import { FechaRapida } from '@/components/fecha-rapida';
import { MasDatos } from '@/components/mas-datos';
import { Button, Card, ChipGroup, Field, Input, Text } from '@/components/ui';
import { ajustarStock, registrarEntrada, registrarSalida, resumenInsumo, type InsumoResumen } from '@/db/insumos';
import { parseNumero, today } from '@/lib/domain';
import { categoriaInsumo, formatCantidad, type TipoMovInsumo } from '@/lib/insumos';
import { formatPesos, parsePesos } from '@/lib/movimientos';
import { Fonts, Spacing, useTheme } from '@/theme';

const FUTURO = new Date(2100, 0, 1);

const TITULOS: Record<TipoMovInsumo, string> = { entrada: 'Compra / entrada', salida: 'Uso / salida', ajuste: 'Conteo' };

export default function MovimientoInsumoScreen() {
  const params = useLocalSearchParams<{ insumoId: string; tipo?: TipoMovInsumo }>();
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const [insumo, setInsumo] = useState<InsumoResumen | null>(null);
  const [tipo, setTipo] = useState<TipoMovInsumo>(params.tipo ?? 'entrada');
  const [fecha, setFecha] = useState(today());
  const [cantidad, setCantidad] = useState('');
  const [costo, setCosto] = useState('');
  const [vencimiento, setVencimiento] = useState<string | null>(null);
  const [notas, setNotas] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    resumenInsumo(db, params.insumoId).then(setInsumo);
  }, [db, params.insumoId]);

  if (!insumo) return null;

  const cant = parseNumero(cantidad);
  const cantOk = cant !== null && !Number.isNaN(cant);
  const costoNum = parsePesos(costo);
  const u = insumo.unidad;

  const guardar = async () => {
    setError(null);
    if (!cantOk || (tipo !== 'ajuste' && cant! <= 0)) return setError('Escribe la cantidad');
    if (costoNum !== null && (Number.isNaN(costoNum) || costoNum <= 0)) return setError('Revisa el valor');
    setSaving(true);
    try {
      if (tipo === 'entrada') {
        await registrarEntrada(db, { insumo_id: insumo.id, fecha, cantidad: cant!, costo: costoNum, vencimiento, notas });
      } else if (tipo === 'salida') {
        await registrarSalida(db, { insumo_id: insumo.id, fecha, cantidad: cant!, notas });
      } else {
        await ajustarStock(db, { insumo_id: insumo.id, fecha, conteo: cant!, notas });
      }
      router.back();
    } finally {
      setSaving(false);
    }
  };

  let resultado: string | null = null;
  if (cantOk) {
    if (tipo === 'entrada') resultado = `Quedarán ${formatCantidad(insumo.stock + cant!, u)}`;
    else if (tipo === 'salida') resultado = `Quedarán ${formatCantidad(insumo.stock - cant!, u)}`;
    else {
      const dif = Math.round((cant! - insumo.stock) * 1000) / 1000;
      resultado = dif === 0 ? 'Coincide con el inventario' : `Diferencia: ${dif > 0 ? '+' : ''}${formatCantidad(dif, u)}`;
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: insumo.nombre }} />
      <ScrollView contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.xl, paddingBottom: 140 }} keyboardShouldPersistTaps="handled">
        <ChipGroup<TipoMovInsumo>
          value={tipo}
          onChange={(t) => t && setTipo(t)}
          options={[
            { value: 'entrada', label: 'Compra', icon: 'add-circle' },
            { value: 'salida', label: 'Uso', icon: 'remove-circle' },
            { value: 'ajuste', label: 'Conteo', icon: 'clipboard' },
          ]}
        />

        <Card style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text muted>En inventario</Text>
          <Text variant="heading">{formatCantidad(insumo.stock, u)}</Text>
        </Card>

        <Field
          label={tipo === 'ajuste' ? `Cantidad contada (${u})` : `Cantidad (${u})`}
          required
          hint={tipo === 'ajuste' ? 'Cuenta lo que hay en bodega; se corrige la diferencia.' : undefined}>
          <Input
            value={cantidad}
            onChangeText={(t) => {
              setCantidad(t);
              setError(null);
            }}
            keyboardType="decimal-pad"
            placeholder="0"
            style={{ fontSize: 28, fontFamily: Fonts.extrabold, textAlign: 'center' }}
          />
          {resultado && (
            <Text variant="caption" muted style={{ textAlign: 'center' }}>
              {resultado}
            </Text>
          )}
        </Field>

        <Field label="Fecha">
          <FechaRapida value={fecha} onChange={setFecha} />
        </Field>

        <MasDatos resumen={tipo === 'entrada' ? 'Valor pagado, vencimiento, notas' : 'Notas'}>
          {tipo === 'entrada' && (
            <>
              <Field
                label="Valor pagado (total)"
                hint={
                  costoNum && !Number.isNaN(costoNum)
                    ? `${formatPesos(costoNum)}${cantOk && cant! > 0 ? ` · ${formatPesos(costoNum / cant!)} por ${u}` : ''} · gasto en Finanzas (${categoriaInsumo(insumo.categoria).categoriaGasto})`
                    : 'Opcional. Si lo escribes, se registra como gasto en Finanzas.'
                }>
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
              <Field label="Vence" hint="Fecha de vencimiento del lote. Te avisaremos antes.">
                <DateField value={vencimiento} onChange={setVencimiento} placeholder="Sin fecha de vencimiento" maximumDate={FUTURO} />
              </Field>
            </>
          )}

          <Field label="Notas">
            <Input
              value={notas}
              onChangeText={setNotas}
              placeholder={tipo === 'entrada' ? 'Proveedor, factura…' : tipo === 'salida' ? 'Ej: sal para el lote de novillas' : 'Observaciones'}
            />
          </Field>
        </MasDatos>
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
        <Button title={`Guardar ${TITULOS[tipo].toLowerCase()}`} icon="checkmark" onPress={guardar} loading={saving} />
      </View>
    </KeyboardAvoidingView>
  );
}
