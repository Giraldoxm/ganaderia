import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MasDatos } from '@/components/mas-datos';
import { NumberStepper } from '@/components/number-stepper';
import { Button, ChipGroup, Field, Input, Text } from '@/components/ui';
import {
  actualizarPotrero,
  crearPotrero,
  eliminarPotrero,
  obtenerPotrero,
  PotreroConAnimalesError,
  PotreroDuplicadoError,
} from '@/db/potreros';
import { parseNumero } from '@/lib/domain';
import { DESCANSO_SUGERIDO, FORRAJES_SUGERIDOS, OCUPACION_SUGERIDA } from '@/lib/potreros';
import { Spacing, useTheme } from '@/theme';

export default function EditarPotreroScreen() {
  const params = useLocalSearchParams<{ id?: string; nombre?: string }>();
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const [nombre, setNombre] = useState(params.nombre ?? '');
  const [area, setArea] = useState('');
  const [forraje, setForraje] = useState('');
  const [descanso, setDescanso] = useState(DESCANSO_SUGERIDO);
  const [ocupacion, setOcupacion] = useState(OCUPACION_SUGERIDA);
  const [notas, setNotas] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!params.id) return;
    obtenerPotrero(db, params.id).then((p) => {
      if (!p) return;
      setNombre(p.nombre);
      setArea(p.area_ha ? String(p.area_ha).replace('.', ',') : '');
      setForraje(p.forraje ?? '');
      setDescanso(p.dias_descanso ?? DESCANSO_SUGERIDO);
      setOcupacion(p.dias_ocupacion ?? OCUPACION_SUGERIDA);
      setNotas(p.notas ?? '');
    });
  }, [db, params.id]);

  const guardar = async () => {
    setError(null);
    if (!nombre.trim()) return setError('Escribe el nombre del potrero');
    const areaNum = parseNumero(area);
    if (areaNum !== null && (Number.isNaN(areaNum) || areaNum <= 0)) return setError('Revisa el área');
    const data = {
      nombre,
      area_ha: areaNum,
      forraje,
      dias_descanso: descanso,
      dias_ocupacion: ocupacion,
      notas,
    };
    setSaving(true);
    try {
      if (params.id) {
        await actualizarPotrero(db, params.id, data);
        router.back();
      } else {
        const id = await crearPotrero(db, data);
        router.replace({ pathname: '/potreros/[id]', params: { id } });
      }
    } catch (e) {
      if (e instanceof PotreroDuplicadoError) setError(e.message);
      else throw e;
    } finally {
      setSaving(false);
    }
  };

  const eliminar = () =>
    Alert.alert('Eliminar potrero', `¿Eliminar ${nombre}? Sus labores se borran; los gastos en Finanzas se conservan.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          try {
            await eliminarPotrero(db, params.id!);
            router.dismissTo('/potreros');
          } catch (e) {
            if (e instanceof PotreroConAnimalesError) Alert.alert('No se puede eliminar', e.message);
            else throw e;
          }
        },
      },
    ]);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: params.id ? 'Editar potrero' : 'Nuevo potrero' }} />
      <ScrollView contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.xl, paddingBottom: 140 }} keyboardShouldPersistTaps="handled">
        <Field label="Nombre" required>
          <Input
            value={nombre}
            onChangeText={(t) => {
              setNombre(t);
              setError(null);
            }}
            placeholder="Ej: La Loma"
            autoCapitalize="words"
          />
        </Field>

        <MasDatos abierto={!!params.id} resumen="Área, pasto, días de descanso y de ocupación, notas">
          <Field label="Área (hectáreas)" hint="Opcional. Sirve para calcular la carga animal.">
            <Input value={area} onChangeText={setArea} keyboardType="decimal-pad" placeholder="Ej: 2,5" />
          </Field>

          <Field label="Pasto principal">
            <ChipGroup<string>
              value={FORRAJES_SUGERIDOS.includes(forraje) ? forraje : null}
              onChange={(f) => setForraje(f ?? '')}
              allowNone
              options={FORRAJES_SUGERIDOS.map((f) => ({ value: f, label: f }))}
            />
            <Input value={forraje} onChangeText={setForraje} placeholder="Otro pasto" autoCapitalize="words" />
          </Field>

          <Field label="Días de descanso" hint="Días que el potrero debe descansar antes de volver a meter ganado.">
            <NumberStepper value={descanso} onChange={setDescanso} min={1} max={180} suffix="días" />
          </Field>

          <Field label="Días de ocupación" hint="Máximo de días que el ganado debe estar en el potrero.">
            <NumberStepper value={ocupacion} onChange={setOcupacion} min={1} max={90} suffix="días" />
          </Field>

          <Field label="Notas">
            <Input value={notas} onChangeText={setNotas} placeholder="Aguadas, sombra, estado de cercas…" multiline />
          </Field>
        </MasDatos>

        {params.id && <Button title="Eliminar potrero" icon="trash-outline" kind="danger" onPress={eliminar} />}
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
