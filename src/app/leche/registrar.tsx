import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, TextInput, View, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FechaRapida } from '@/components/fecha-rapida';
import { Button, ChipGroup, EmptyState, Field, Input, Text } from '@/components/ui';
import {
  guardarOrdeno,
  modoRegistrado,
  totalHatoRegistrado,
  vacasParaOrdeno,
  type VacaOrdeno,
} from '@/db/leche';
import { retirosLecheMap } from '@/db/sanidad';
import { formatLitros, formatShortDate, parseNumero, today, TURNOS, type Turno } from '@/lib/domain';
import { recordado, recordar } from '@/lib/recordar';
import { Fonts, Radius, Spacing, TouchMin, useTheme } from '@/theme';

type Modo = 'vaca' | 'total';

const fmtInput = (n: number | null) => (n === null ? '' : String(n).replace('.', ','));

export default function RegistrarLecheScreen() {
  const params = useLocalSearchParams<{ fecha?: string; turno?: Turno }>();
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const [fecha, setFecha] = useState(params.fecha ?? today());
  const [turno, setTurno] = useState<Turno>(params.turno ?? 'unico');
  const [modo, setModo] = useState<Modo>('vaca');
  const [vacas, setVacas] = useState<VacaOrdeno[]>([]);
  const [valores, setValores] = useState<Record<string, string>>({});
  const [total, setTotal] = useState('');
  const [retiros, setRetiros] = useState<Map<string, string>>(new Map());
  const [saving, setSaving] = useState(false);
  const inputs = useRef<Record<string, TextInputInstance | null>>({});

  // Turno: el que viene de la pantalla anterior, o el último usado.
  useEffect(() => {
    if (params.turno) return;
    recordado(db, 'leche_turno').then((t) => {
      if (t && TURNOS.some((x) => x.value === t)) setTurno(t as Turno);
    });
  }, [db, params.turno]);

  // Cargar lo ya registrado para esta fecha y turno.
  useEffect(() => {
    let cancel = false;
    (async () => {
      const [lista, tot, m, ret] = await Promise.all([
        vacasParaOrdeno(db, fecha, turno),
        totalHatoRegistrado(db, fecha, turno),
        modoRegistrado(db, fecha, turno),
        retirosLecheMap(db, fecha),
      ]);
      if (cancel) return;
      setVacas(lista);
      setValores(Object.fromEntries(lista.map((v) => [v.id, fmtInput(v.litros)])));
      setTotal(fmtInput(tot));
      setRetiros(ret);
      // Si ya hay registro, se usa su forma; si no, la última que usó la persona.
      const ultimoModo = m ?? ((await recordado(db, 'leche_modo')) as Modo | null);
      if (!cancel && ultimoModo) setModo(ultimoModo);
    })();
    return () => {
      cancel = true;
    };
  }, [db, fecha, turno]);

  const sumaVacas = vacas.reduce((acc, v) => {
    const n = parseNumero(valores[v.id] ?? '');
    return acc + (n && !Number.isNaN(n) ? n : 0);
  }, 0);
  const vacasConDato = vacas.filter((v) => (valores[v.id] ?? '').trim()).length;

  const guardar = async () => {
    try {
      setSaving(true);
      if (modo === 'vaca') {
        const litrosPorVaca: Record<string, number | null> = {};
        for (const v of vacas) {
          const n = parseNumero(valores[v.id] ?? '');
          if (n !== null && Number.isNaN(n)) {
            Alert.alert('Valor inválido', `Revisa los litros de la vaca ${v.arete}.`);
            return;
          }
          litrosPorVaca[v.id] = n;
        }
        await guardarOrdeno(db, fecha, turno, { modo: 'vaca', litrosPorVaca });
      } else {
        const n = parseNumero(total);
        if (n !== null && Number.isNaN(n)) {
          Alert.alert('Valor inválido', 'Revisa el total de litros.');
          return;
        }
        await guardarOrdeno(db, fecha, turno, { modo: 'total', total: n });
      }
      await Promise.all([recordar(db, 'leche_turno', turno), recordar(db, 'leche_modo', modo)]);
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
          <FechaRapida value={fecha} onChange={setFecha} />
        </Field>

        <Field label="Ordeño">
          <ChipGroup<Turno> value={turno} onChange={(t) => t && setTurno(t)} options={TURNOS} />
        </Field>

        <Field
          label="¿Cómo vas a registrar?"
          hint={
            modo === 'vaca'
              ? 'Litros de cada vaca. Deja en blanco las que no se ordeñaron.'
              : 'Solo el total del tanque o cantina, sin detalle por vaca.'
          }>
          <ChipGroup<Modo>
            value={modo}
            onChange={(m) => m && setModo(m)}
            options={[
              { value: 'vaca', label: 'Por vaca', icon: 'list' },
              { value: 'total', label: 'Total del hato', icon: 'beaker' },
            ]}
          />
        </Field>

        {modo === 'total' ? (
          <Field label="Litros totales">
            <Input
              value={total}
              onChangeText={setTotal}
              keyboardType="decimal-pad"
              placeholder="0"
              style={{ fontSize: 28, fontFamily: Fonts.extrabold, textAlign: 'center' }}
            />
          </Field>
        ) : vacas.length === 0 ? (
          <EmptyState
            icon="water"
            title="No hay vacas registradas"
            message='Registra animales con la categoría "Vaca" para anotar su leche, o usa "Total del hato".'
          />
        ) : (
          <View style={{ gap: Spacing.sm }}>
            {vacas.map((v, i) => {
              const retiro = retiros.get(v.id);
              return (
                <View
                  key={v.id}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: Spacing.md,
                    padding: Spacing.md,
                    borderRadius: Radius.md,
                    backgroundColor: colors.surface,
                    borderWidth: 1,
                    borderColor: retiro ? colors.accent : colors.border,
                  }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontFamily: Fonts.extrabold, fontSize: 20 }}>{v.arete}</Text>
                    {v.nombre && (
                      <Text variant="caption" muted numberOfLines={1}>
                        {v.nombre}
                      </Text>
                    )}
                    {retiro && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Ionicons name="warning" size={14} color={colors.accent} />
                        <Text variant="caption">Retiro: no vender hasta {formatShortDate(retiro)}</Text>
                      </View>
                    )}
                  </View>
                  <TextInput
                    ref={(r) => {
                      inputs.current[v.id] = r;
                    }}
                    value={valores[v.id] ?? ''}
                    onChangeText={(t) => setValores((s) => ({ ...s, [v.id]: t }))}
                    keyboardType="decimal-pad"
                    placeholder="—"
                    placeholderTextColor={colors.textMuted}
                    returnKeyType={i < vacas.length - 1 ? 'next' : 'done'}
                    submitBehavior={i < vacas.length - 1 ? 'submit' : 'blurAndSubmit'}
                    onSubmitEditing={() => {
                      const next = vacas[i + 1];
                      if (next) inputs.current[next.id]?.focus();
                    }}
                    selectTextOnFocus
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
                  <Text muted>L</Text>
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
        {modo === 'vaca' && vacas.length > 0 && (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text muted>
              {vacasConDato} de {vacas.length} vacas
            </Text>
            <Text variant="heading">Total: {formatLitros(sumaVacas)}</Text>
          </View>
        )}
        <Button title="Guardar ordeño" icon="checkmark" onPress={guardar} loading={saving} />
      </View>
    </KeyboardAvoidingView>
  );
}
