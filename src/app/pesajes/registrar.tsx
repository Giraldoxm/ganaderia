import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, TextInput, View, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DateField } from '@/components/date-field';
import { Button, ChipGroup, EmptyState, Field, Input, Text } from '@/components/ui';
import { animalesConPeso, guardarPesajes, type AnimalPeso } from '@/db/pesajes';
import { CATEGORIAS, categoriaLabel, formatShortDate, parseNumero, today, type Categoria } from '@/lib/domain';
import { formatGdp, formatKg, gdp, TIPOS_PESAJE, type TipoPesaje } from '@/lib/pesajes';
import { Fonts, Radius, Spacing, TouchMin, useTheme } from '@/theme';

const fmtInput = (n: number | null) => (n === null ? '' : String(n).replace('.', ','));

export default function RegistrarPesajeScreen() {
  const params = useLocalSearchParams<{ animalId?: string; fecha?: string }>();
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const [fecha, setFecha] = useState(params.fecha ?? today());
  const [tipo, setTipo] = useState<TipoPesaje>('control');
  const [categoria, setCategoria] = useState<Categoria | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const [soloUno, setSoloUno] = useState(!!params.animalId);
  const [animales, setAnimales] = useState<AnimalPeso[]>([]);
  const [valores, setValores] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const inputs = useRef<Record<string, TextInputInstance | null>>({});

  useEffect(() => {
    let cancel = false;
    animalesConPeso(db, { fecha }).then((lista) => {
      if (cancel) return;
      setAnimales(lista);
      setValores(Object.fromEntries(lista.map((a) => [a.id, fmtInput(a.pesoEnFecha)])));
      // Al corregir el pesaje de un animal, conservar su tipo (ej: nacimiento).
      const propio = params.animalId ? lista.find((a) => a.id === params.animalId) : undefined;
      if (propio?.tipoEnFecha) setTipo(propio.tipoEnFecha);
    });
    return () => {
      cancel = true;
    };
  }, [db, fecha, params.animalId]);

  const visibles = useMemo(() => {
    if (soloUno && params.animalId) return animales.filter((a) => a.id === params.animalId);
    const q = busqueda.trim().toLowerCase();
    return animales.filter(
      (a) =>
        (!categoria || a.categoria === categoria) &&
        (!q || a.arete.toLowerCase().includes(q) || a.nombre?.toLowerCase().includes(q))
    );
  }, [animales, soloUno, params.animalId, categoria, busqueda]);

  const pesados = animales.filter((a) => (valores[a.id] ?? '').trim()).length;

  const guardar = async () => {
    const pesos: Record<string, number | null> = {};
    for (const a of animales) {
      const texto = valores[a.id] ?? '';
      const n = parseNumero(texto);
      if (n !== null && (Number.isNaN(n) || n <= 0)) {
        Alert.alert('Valor inválido', `Revisa el peso del arete ${a.arete}.`);
        return;
      }
      // Solo enviar lo que cambió: nuevos, modificados o borrados.
      if (n !== a.pesoEnFecha) pesos[a.id] = n;
    }
    setSaving(true);
    try {
      await guardarPesajes(db, fecha, tipo, pesos);
      router.back();
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.xl, paddingBottom: 140 }}
        keyboardShouldPersistTaps="handled">
        <Field label="Fecha">
          <DateField value={fecha} onChange={(v) => v && setFecha(v)} clearable={false} />
        </Field>

        <Field label="Tipo de pesaje">
          <ChipGroup<TipoPesaje> value={tipo} onChange={(t) => t && setTipo(t)} options={TIPOS_PESAJE} />
        </Field>

        {soloUno ? (
          <Button title="Pesar más animales" icon="people" kind="secondary" onPress={() => setSoloUno(false)} />
        ) : (
          <View style={{ gap: Spacing.md }}>
            <Input value={busqueda} onChangeText={setBusqueda} placeholder="Buscar arete o nombre" />
            <ChipGroup<Categoria>
              scroll
              allowNone
              value={categoria}
              onChange={setCategoria}
              options={CATEGORIAS.map((c) => ({ value: c.value, label: c.plural }))}
            />
          </View>
        )}

        {visibles.length === 0 ? (
          <EmptyState icon="scale" title="Sin animales" message="No hay animales activos con este filtro." />
        ) : (
          <View style={{ gap: Spacing.sm }}>
            {visibles.map((a, i) => {
              const anterior = a.resumen.ultimo;
              const n = parseNumero(valores[a.id] ?? '');
              const ganancia =
                anterior && n && !Number.isNaN(n) ? gdp(anterior, { fecha, peso_kg: n }) : null;
              return (
                <View
                  key={a.id}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: Spacing.md,
                    padding: Spacing.md,
                    borderRadius: Radius.md,
                    backgroundColor: colors.surface,
                    borderWidth: 1,
                    borderColor: colors.border,
                  }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontFamily: Fonts.extrabold, fontSize: 20 }}>
                      {a.arete}
                      <Text variant="caption" muted>
                        {'  '}
                        {a.nombre ?? categoriaLabel(a.categoria)}
                      </Text>
                    </Text>
                    <Text variant="caption" muted>
                      {anterior
                        ? `Anterior: ${formatKg(anterior.peso_kg)} · ${formatShortDate(anterior.fecha)}`
                        : 'Sin pesajes anteriores'}
                    </Text>
                    {ganancia !== null && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Ionicons
                          name={ganancia >= 0 ? 'trending-up' : 'trending-down'}
                          size={14}
                          color={ganancia >= 0 ? colors.success : colors.danger}
                        />
                        <Text variant="caption" color={ganancia >= 0 ? colors.text : colors.danger}>
                          {formatGdp(ganancia)}
                        </Text>
                      </View>
                    )}
                  </View>
                  <TextInput
                    ref={(r) => {
                      inputs.current[a.id] = r;
                    }}
                    value={valores[a.id] ?? ''}
                    onChangeText={(t) => setValores((s) => ({ ...s, [a.id]: t }))}
                    keyboardType="decimal-pad"
                    placeholder="—"
                    placeholderTextColor={colors.textMuted}
                    returnKeyType={i < visibles.length - 1 ? 'next' : 'done'}
                    submitBehavior={i < visibles.length - 1 ? 'submit' : 'blurAndSubmit'}
                    onSubmitEditing={() => {
                      const next = visibles[i + 1];
                      if (next) inputs.current[next.id]?.focus();
                    }}
                    selectTextOnFocus
                    autoFocus={soloUno}
                    style={{
                      width: 96,
                      height: TouchMin,
                      borderRadius: Radius.md,
                      borderWidth: 1.5,
                      borderColor: colors.border,
                      backgroundColor: colors.background,
                      color: colors.text,
                      fontFamily: Fonts.bold,
                      fontSize: 22,
                      textAlign: 'center',
                    }}
                  />
                  <Text muted>kg</Text>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          padding: Spacing.lg,
          paddingBottom: Spacing.lg + insets.bottom,
          gap: Spacing.md,
          backgroundColor: colors.background,
          borderTopWidth: 1,
          borderTopColor: colors.border,
        }}>
        {!soloUno && (
          <Text muted style={{ textAlign: 'center' }}>
            {pesados} {pesados === 1 ? 'animal pesado' : 'animales pesados'} en esta fecha
          </Text>
        )}
        <Button title="Guardar pesajes" icon="checkmark" onPress={guardar} loading={saving} />
      </View>
    </KeyboardAvoidingView>
  );
}
