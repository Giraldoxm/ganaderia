import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimalPicker } from '@/components/animal-picker';
import { DateField } from '@/components/date-field';
import { BotonesAgregarFoto, MiniaturasFotos, type FotoItem } from '@/components/fotos';
import { MasDatos } from '@/components/mas-datos';
import { Button, ChipGroup, Field, Input } from '@/components/ui';
import type { AnimalInput } from '@/db/animales';
import type { Foto } from '@/db/fotos';
import { potrerosConocidos } from '@/db/movimientos';
import {
  CATEGORIAS,
  ESTADOS,
  RAZAS_SUGERIDAS,
  type Categoria,
  type Estado,
  type Origen,
} from '@/lib/domain';
import { Spacing, useTheme } from '@/theme';

export const ANIMAL_VACIO: AnimalInput = {
  arete: '',
  nombre: null,
  sexo: 'H',
  categoria: 'vaca',
  raza: null,
  fecha_nacimiento: null,
  madre_id: null,
  padre: null,
  potrero: null,
  origen: 'nacido',
  estado: 'activo',
  notas: null,
};

export type CambiosFotos = { nuevas: string[]; eliminadas: string[] };

export function AnimalForm({
  initial,
  editingId,
  fotosIniciales = [],
  submitLabel,
  onSubmit,
  abrirMasDatos = false,
}: {
  initial: AnimalInput;
  /** Mostrar abiertos los datos opcionales (al venir de "Completar datos"). */
  abrirMasDatos?: boolean;
  editingId?: string;
  fotosIniciales?: Foto[];
  submitLabel: string;
  /** Devuelve un mensaje de error para el arete, o null si se guardó. */
  onSubmit: (data: AnimalInput, fotos: CambiosFotos) => Promise<string | null>;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const db = useSQLiteContext();
  const [data, setData] = useState<AnimalInput>(initial);
  const [potreros, setPotreros] = useState<string[]>([]);

  useEffect(() => {
    potrerosConocidos(db).then(setPotreros);
  }, [db]);
  const [areteError, setAreteError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // Fotos: las existentes (al editar) + las nuevas (ya guardadas en disco, pendientes de asociar).
  const [existentes, setExistentes] = useState<Foto[]>(fotosIniciales);
  const [eliminadas, setEliminadas] = useState<string[]>([]);
  const [nuevas, setNuevas] = useState<string[]>([]);
  const fotos: FotoItem[] = [
    ...existentes.map((f) => ({ key: f.id, archivo: f.archivo, principal: !!f.principal })),
    ...nuevas.map((a, i) => ({ key: a, archivo: a, principal: existentes.length === 0 && i === 0 })),
  ];
  const quitarFoto = (f: FotoItem) => {
    const existente = existentes.find((e) => e.id === f.key);
    if (existente) {
      setExistentes((l) => l.filter((e) => e.id !== existente.id));
      setEliminadas((l) => [...l, existente.id]);
    } else {
      setNuevas((l) => l.filter((a) => a !== f.archivo));
    }
  };

  const set = <K extends keyof AnimalInput>(key: K, value: AnimalInput[K]) =>
    setData((d) => ({ ...d, [key]: value }));

  /** Un solo toque define categoría y sexo (una vaca es hembra, un toro es macho). */
  const cambiarTipo = (categoria: Categoria) =>
    setData((d) => ({ ...d, categoria, sexo: CATEGORIAS.find((c) => c.value === categoria)!.sexo }));

  const guardar = async () => {
    if (!data.arete.trim()) {
      setAreteError('El número de arete es obligatorio');
      return;
    }
    setSaving(true);
    try {
      const error = await onSubmit(data, { nuevas, eliminadas });
      setAreteError(error);
    } finally {
      setSaving(false);
    }
  };

  // Al editar un animal que ya tiene datos opcionales, se muestran (para no "esconder" lo que tiene).
  const masDatosAbierto =
    abrirMasDatos ||
    (!!editingId &&
      (fotosIniciales.length > 0 ||
        [initial.nombre, initial.raza, initial.fecha_nacimiento, initial.madre_id, initial.padre, initial.notas].some(Boolean)));

  const razaEsSugerida = data.raza ? RAZAS_SUGERIDAS.includes(data.raza) : false;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.xl, paddingBottom: 120 }}
        keyboardShouldPersistTaps="handled">
        <Field label="Número de arete" required error={areteError}>
          <Input
            value={data.arete}
            onChangeText={(t) => {
              set('arete', t);
              setAreteError(null);
            }}
            placeholder="Ej: 125"
            autoCapitalize="characters"
            autoFocus={!editingId}
            invalid={!!areteError}
            style={{ fontSize: 22 }}
          />
        </Field>

        <Field label="¿Qué animal es?" required>
          <ChipGroup<Categoria>
            value={data.categoria}
            onChange={(c) => c && cambiarTipo(c)}
            options={CATEGORIAS.map((c) => ({
              value: c.value,
              label: c.label,
              icon: c.sexo === 'H' ? 'female' : 'male',
              color: c.sexo === 'H' ? colors.female : colors.male,
            }))}
          />
        </Field>

        <Field label="Potrero" hint={potreros.length ? undefined : 'Opcional'}>
          {potreros.length > 0 && (
            <ChipGroup<string>
              value={potreros.includes(data.potrero ?? '') ? data.potrero : null}
              onChange={(p) => set('potrero', p ?? '')}
              allowNone
              scroll
              options={potreros.map((p) => ({ value: p, label: p }))}
            />
          )}
          <Input
            value={data.potrero ?? ''}
            onChangeText={(t) => set('potrero', t)}
            placeholder={potreros.length ? 'Otro potrero' : 'Ej: La Loma'}
            autoCapitalize="words"
          />
        </Field>

        {editingId && (
          <Field label="Estado">
            <ChipGroup<Estado>
              value={data.estado}
              onChange={(e) => e && set('estado', e)}
              options={ESTADOS.map((e) => ({ value: e.value, label: e.label }))}
            />
          </Field>
        )}

        <MasDatos abierto={masDatosAbierto} resumen="Fotos, nombre, raza, nacimiento, madre, padre, notas">
          <Field label="Fotos" hint={fotos.length ? undefined : 'Ayudan a reconocer al animal en el potrero.'}>
            <MiniaturasFotos fotos={fotos} onQuitar={quitarFoto} />
            <BotonesAgregarFoto onAgregadas={(a) => setNuevas((l) => [...l, ...a])} />
          </Field>

          <Field label="Nombre">
            <Input
              value={data.nombre ?? ''}
              onChangeText={(t) => set('nombre', t)}
              placeholder="Ej: Mariposa"
              autoCapitalize="words"
            />
          </Field>

          <Field label="Raza">
            <ChipGroup<string>
              value={razaEsSugerida ? data.raza : null}
              onChange={(r) => set('raza', r)}
              allowNone
              options={RAZAS_SUGERIDAS.map((r) => ({ value: r, label: r }))}
            />
            <Input
              value={razaEsSugerida ? '' : (data.raza ?? '')}
              onChangeText={(t) => set('raza', t)}
              placeholder="Otra raza o cruce (ej: Gyr x Holstein)"
            />
          </Field>

          <Field label="Fecha de nacimiento">
            <DateField value={data.fecha_nacimiento} onChange={(v) => set('fecha_nacimiento', v)} />
          </Field>

          <Field label="Origen">
            <ChipGroup<Origen>
              value={data.origen}
              onChange={(o) => o && set('origen', o)}
              options={[
                { value: 'nacido', label: 'Nacido en la finca', icon: 'home' },
                { value: 'comprado', label: 'Comprado', icon: 'cart' },
              ]}
            />
          </Field>

          <Field label="Madre" hint="Busca entre las hembras registradas">
            <AnimalPicker
              value={data.madre_id}
              onChange={(id) => set('madre_id', id)}
              sexo="H"
              excludeId={editingId}
              placeholder="Seleccionar madre"
              title="Seleccionar madre"
            />
          </Field>

          <Field label="Padre" hint="Nombre del toro o código de la pajilla">
            <Input
              value={data.padre ?? ''}
              onChangeText={(t) => set('padre', t)}
              placeholder="Ej: Toro Lucero / Pajilla GYR-204"
            />
          </Field>

          <Field label="Notas">
            <Input
              value={data.notas ?? ''}
              onChangeText={(t) => set('notas', t)}
              placeholder="Señas particulares, observaciones…"
              multiline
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
          backgroundColor: colors.background,
          borderTopWidth: 1,
          borderTopColor: colors.border,
        }}>
        <Button title={submitLabel} icon="checkmark" onPress={guardar} loading={saving} />
      </View>
    </KeyboardAvoidingView>
  );
}
