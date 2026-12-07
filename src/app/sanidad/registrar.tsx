import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimalMultiPicker } from '@/components/animal-multi-picker';
import { cantidadConsumo, ConsumoInsumo, type ConsumoElegido } from '@/components/consumo-insumo';
import { DateField } from '@/components/date-field';
import { FechaRapida } from '@/components/fecha-rapida';
import { MasDatos } from '@/components/mas-datos';
import { NumberStepper } from '@/components/number-stepper';
import { Button, ChipGroup, Field, Input, Text } from '@/components/ui';
import {
  animalesDelEvento,
  crearEvento,
  obtenerEvento,
  productosUsados,
  ultimoConProducto,
} from '@/db/sanidad';
import { addDays, formatDate, TIPOS_SANIDAD, today, type TipoSanidad } from '@/lib/domain';
import { Radius, Spacing, useTheme } from '@/theme';

const PROXIMA_OPCIONES = [
  { value: '0', label: 'No' },
  { value: '21', label: '21 días' },
  { value: '30', label: '1 mes' },
  { value: '90', label: '3 meses' },
  { value: '180', label: '6 meses' },
  { value: '365', label: '1 año' },
];

const FUTURO = new Date(2100, 0, 1);

export default function RegistrarSanidadScreen() {
  const params = useLocalSearchParams<{ animalId?: string; desde?: string }>();
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const [tipo, setTipo] = useState<TipoSanidad>('vacuna');
  const [producto, setProducto] = useState('');
  const [usados, setUsados] = useState<string[]>([]);
  const [fecha, setFecha] = useState(today());
  const [animales, setAnimales] = useState<string[]>(params.animalId ? [params.animalId] : []);
  const [dosis, setDosis] = useState('');
  const [motivo, setMotivo] = useState('');
  const [retiroLeche, setRetiroLeche] = useState(0);
  const [retiroCarne, setRetiroCarne] = useState(0);
  const [proxima, setProxima] = useState<string | null>(null);
  const [notas, setNotas] = useState('');
  const [consumo, setConsumo] = useState<ConsumoElegido>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Si viene desde un recordatorio de "próxima dosis", precargar ese evento.
  useEffect(() => {
    if (!params.desde) return;
    (async () => {
      const ev = await obtenerEvento(db, params.desde!);
      if (!ev) return;
      const ids = (await animalesDelEvento(db, ev.id)).map((a) => a.id);
      setTipo(ev.tipo);
      setProducto(ev.producto);
      setDosis(ev.dosis ?? '');
      setRetiroLeche(ev.retiro_leche_dias);
      setRetiroCarne(ev.retiro_carne_dias);
      setAnimales(ids);
    })();
  }, [db, params.desde]);

  useEffect(() => {
    productosUsados(db, tipo).then(setUsados);
  }, [db, tipo]);

  const tipoInfo = TIPOS_SANIDAD.find((t) => t.value === tipo)!;
  const sugeridos = [...new Set([...usados, ...tipoInfo.sugeridos])].slice(0, 10);

  // Al elegir un producto ya usado, copiar dosis y retiros de la última vez.
  const elegirProducto = async (p: string | null) => {
    setProducto(p ?? '');
    setError(null);
    if (!p) return;
    const prev = await ultimoConProducto(db, p);
    if (prev) {
      setDosis(prev.dosis ?? '');
      setRetiroLeche(prev.retiro_leche_dias);
      setRetiroCarne(prev.retiro_carne_dias);
    }
  };

  const proximaDias = proxima ? String(Math.round((Date.parse(proxima) - Date.parse(fecha)) / 86_400_000)) : '0';

  const guardar = async () => {
    if (!producto.trim()) return setError('Escribe o elige el producto');
    if (animales.length === 0) return setError('Selecciona al menos un animal');
    const cantidadUsada = cantidadConsumo(consumo);
    if (consumo && cantidadUsada === null) return setError('Escribe la cantidad usada del inventario');
    setSaving(true);
    try {
      await crearEvento(
        db,
        {
          fecha,
          tipo,
          producto,
          dosis,
          motivo,
          retiro_leche_dias: retiroLeche,
          retiro_carne_dias: retiroCarne,
          proxima_fecha: proxima,
          notas,
        },
        animales,
        params.desde,
        consumo && cantidadUsada ? { insumo_id: consumo.insumo.id, cantidad: cantidadUsada } : null
      );
      router.back();
    } finally {
      setSaving(false);
    }
  };

  const resumenOpcional = [
    dosis ? `Dosis: ${dosis}` : 'Dosis',
    retiroLeche || retiroCarne ? 'retiros' : 'retiros (0 días)',
    proxima ? `próxima: ${formatDate(proxima)}` : 'próxima dosis',
    consumo ? `descuenta ${consumo.insumo.nombre}` : 'descontar de Insumos',
    'notas',
  ].join(' · ');

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.xl, paddingBottom: 140 }}
        keyboardShouldPersistTaps="handled">
        <Field label="Tipo" required>
          <ChipGroup<TipoSanidad>
            value={tipo}
            onChange={(t) => {
              if (!t) return;
              setTipo(t);
              setProducto('');
            }}
            options={TIPOS_SANIDAD.map((t) => ({ value: t.value, label: t.label, icon: t.icon }))}
          />
        </Field>

        <Field label="Producto" required>
          {sugeridos.length > 0 && (
            <ChipGroup<string>
              value={sugeridos.includes(producto) ? producto : null}
              onChange={elegirProducto}
              allowNone
              options={sugeridos.map((p) => ({ value: p, label: p }))}
            />
          )}
          <Input
            value={producto}
            onChangeText={(t) => {
              setProducto(t);
              setError(null);
            }}
            onEndEditing={() => producto.trim() && elegirProducto(producto.trim())}
            placeholder="Nombre del producto o vacuna"
          />
        </Field>

        <Field label="Animales" required>
          <AnimalMultiPicker
            value={animales}
            onChange={(ids) => {
              setAnimales(ids);
              setError(null);
              // Vacuna por dosis: una por animal
              if (consumo?.insumo.unidad === 'dosis' && ids.length) setConsumo({ ...consumo, cantidad: String(ids.length) });
            }}
          />
        </Field>

        <Field label="Fecha de aplicación">
          <FechaRapida value={fecha} onChange={setFecha} />
        </Field>

        {(retiroLeche > 0 || retiroCarne > 0) && (
          <View
            style={{
              flexDirection: 'row',
              gap: Spacing.md,
              padding: Spacing.md,
              borderRadius: Radius.md,
              backgroundColor: colors.accentSoft,
              borderWidth: 1.5,
              borderColor: colors.accent,
            }}>
            <Ionicons name="warning" size={22} color={colors.onAccentSoft} />
            <Text style={{ flex: 1 }} color={colors.onAccentSoft}>
              {[
                retiroLeche > 0 && `Leche: no vender hasta el ${formatDate(addDays(fecha, retiroLeche))}`,
                retiroCarne > 0 && `Carne: no vender hasta el ${formatDate(addDays(fecha, retiroCarne))}`,
              ]
                .filter(Boolean)
                .join('\n')}
            </Text>
          </View>
        )}

        <MasDatos abierto={!!error && !!consumo} resumen={resumenOpcional}>
          <Field label="Dosis" hint="Ej: 5 ml subcutánea, 1 ml por 50 kg">
            <Input value={dosis} onChangeText={setDosis} placeholder="Dosis y vía" />
          </Field>

          {(tipo === 'tratamiento' || tipo === 'otro') && (
            <Field label="Motivo / diagnóstico">
              <Input value={motivo} onChangeText={setMotivo} placeholder="Ej: mastitis cuarto delantero" />
            </Field>
          )}

          <Field
            label="Retiro de leche"
            hint={
              retiroLeche > 0
                ? `La leche de estos animales no se puede vender hasta el ${formatDate(addDays(fecha, retiroLeche))}.`
                : 'Días que indica la etiqueta del producto. 0 = sin retiro.'
            }>
            <NumberStepper value={retiroLeche} onChange={setRetiroLeche} suffix="días" />
          </Field>

          <Field
            label="Retiro de carne"
            hint={
              retiroCarne > 0
                ? `No sacrificar ni vender para carne hasta el ${formatDate(addDays(fecha, retiroCarne))}.`
                : '0 = sin retiro.'
            }>
            <NumberStepper value={retiroCarne} onChange={setRetiroCarne} suffix="días" />
          </Field>

          <Field label="Próxima dosis" hint={proxima ? `Te avisaremos en Alertas.` : undefined}>
            <ChipGroup<string>
              scroll
              value={PROXIMA_OPCIONES.some((o) => o.value === proximaDias) ? proximaDias : null}
              onChange={(v) => setProxima(!v || v === '0' ? null : addDays(fecha, Number(v)))}
              options={PROXIMA_OPCIONES}
            />
            <DateField
              value={proxima}
              onChange={setProxima}
              placeholder="O elige una fecha"
              maximumDate={FUTURO}
            />
          </Field>

          <ConsumoInsumo
            categorias={['vacuna', 'medicamento', 'otro']}
            value={consumo}
            onChange={(c) => {
              setConsumo(c);
              setError(null);
              if (c && !producto.trim()) elegirProducto(c.insumo.nombre);
            }}
            nombreSugerido={producto}
            // Vacunas por dosis: una por animal
            cantidadPara={(i) => (i.unidad === 'dosis' ? animales.length || undefined : undefined)}
            hint="Opcional. Se descuenta del inventario de Insumos."
          />

          <Field label="Notas">
            <Input value={notas} onChangeText={setNotas} placeholder="Observaciones" multiline />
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
        <Button
          title={`Guardar${animales.length > 1 ? ` · ${animales.length} animales` : ''}`}
          icon="checkmark"
          onPress={guardar}
          loading={saving}
        />
      </View>
    </KeyboardAvoidingView>
  );
}
