import Ionicons from '@expo/vector-icons/Ionicons';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, ChipGroup, EmptyState, Input, Text } from '@/components/ui';
import { listarAnimales, type Animal } from '@/db/animales';
import { CATEGORIAS, categoriaLabel, type Categoria } from '@/lib/domain';
import { Fonts, Radius, Spacing, TouchMin, useTheme } from '@/theme';

/** Campo para elegir uno o varios animales activos (ej: vacunar todo un lote). */
export function AnimalMultiPicker({
  value,
  onChange,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [todos, setTodos] = useState<Animal[]>([]);
  const [busqueda, setBusqueda] = useState('');
  const [categoria, setCategoria] = useState<Categoria | null>(null);
  const [draft, setDraft] = useState<Set<string>>(new Set());

  useEffect(() => {
    listarAnimales(db, { estado: 'activo' }).then(setTodos);
  }, [db]);

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return todos.filter(
      (a) =>
        (!categoria || a.categoria === categoria) &&
        (!q ||
          a.arete.toLowerCase().includes(q) ||
          a.nombre?.toLowerCase().includes(q) ||
          a.potrero?.toLowerCase().includes(q))
    );
  }, [todos, busqueda, categoria]);

  const seleccionados = todos.filter((a) => value.includes(a.id));
  const todosVisiblesMarcados = visibles.length > 0 && visibles.every((a) => draft.has(a.id));

  const abrir = () => {
    setDraft(new Set(value));
    setOpen(true);
  };

  const toggle = (id: string) =>
    setDraft((d) => {
      const n = new Set(d);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const toggleVisibles = () =>
    setDraft((d) => {
      const n = new Set(d);
      for (const a of visibles) {
        if (todosVisiblesMarcados) n.delete(a.id);
        else n.add(a.id);
      }
      return n;
    });

  const resumen =
    seleccionados.length === 0
      ? 'Seleccionar animales'
      : seleccionados.length <= 3
        ? seleccionados.map((a) => a.arete).join(', ')
        : `${seleccionados.length} animales`;

  return (
    <>
      <Pressable
        onPress={abrir}
        style={({ pressed }) => ({
          minHeight: TouchMin,
          borderRadius: Radius.md,
          borderWidth: 1.5,
          borderColor: colors.border,
          backgroundColor: pressed ? colors.surfaceAlt : colors.surface,
          paddingHorizontal: Spacing.lg,
          flexDirection: 'row',
          alignItems: 'center',
          gap: Spacing.md,
        })}>
        <Ionicons name="paw" size={20} color={colors.primary} />
        <Text color={seleccionados.length ? colors.text : colors.textMuted} style={{ flex: 1 }} numberOfLines={1}>
          {resumen}
        </Text>
        <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
      </Pressable>

      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
          <View style={{ padding: Spacing.lg, gap: Spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
              <Pressable
                onPress={() => setOpen(false)}
                accessibilityLabel="Cerrar"
                style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="close" size={28} color={colors.text} />
              </Pressable>
              <Text variant="title">Animales</Text>
            </View>
            <Input placeholder="Buscar arete, nombre o potrero" value={busqueda} onChangeText={setBusqueda} />
            <ChipGroup<Categoria>
              scroll
              allowNone
              value={categoria}
              onChange={setCategoria}
              options={CATEGORIAS.map((c) => ({ value: c.value, label: c.plural }))}
            />
            <Pressable
              onPress={toggleVisibles}
              style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md, minHeight: 44 }}>
              <Check checked={todosVisiblesMarcados} />
              <Text variant="label">
                {todosVisiblesMarcados ? 'Quitar' : 'Marcar'} {categoria || busqueda ? 'los filtrados' : 'todo el hato'} ({visibles.length})
              </Text>
            </Pressable>
          </View>

          <FlatList
            data={visibles}
            keyExtractor={(a) => a.id}
            contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: 120, gap: Spacing.sm }}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<EmptyState icon="search" title="Sin resultados" />}
            renderItem={({ item }) => {
              const on = draft.has(item.id);
              return (
                <Pressable
                  onPress={() => toggle(item.id)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: Spacing.md,
                    padding: Spacing.md,
                    borderRadius: Radius.md,
                    borderWidth: 1.5,
                    borderColor: on ? colors.primary : colors.border,
                    backgroundColor: on ? colors.primarySoft : colors.surface,
                  }}>
                  <Check checked={on} />
                  <Text style={{ fontFamily: Fonts.extrabold, fontSize: 18, minWidth: 56 }}>{item.arete}</Text>
                  <View style={{ flex: 1 }}>
                    <Text variant="label" numberOfLines={1}>
                      {item.nombre || categoriaLabel(item.categoria)}
                    </Text>
                    <Text variant="caption" muted numberOfLines={1}>
                      {[item.nombre ? categoriaLabel(item.categoria) : null, item.potrero].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                </Pressable>
              );
            }}
          />

          <View
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              padding: Spacing.lg,
              backgroundColor: colors.background,
              borderTopWidth: 1,
              borderTopColor: colors.border,
            }}>
            <Button
              title={`Listo · ${draft.size} ${draft.size === 1 ? 'animal' : 'animales'}`}
              icon="checkmark"
              onPress={() => {
                onChange([...draft]);
                setOpen(false);
              }}
            />
          </View>
        </SafeAreaView>
      </Modal>
    </>
  );
}

function Check({ checked }: { checked: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: 28,
        height: 28,
        borderRadius: 8,
        borderWidth: 2,
        borderColor: checked ? colors.primary : colors.border,
        backgroundColor: checked ? colors.primary : 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      {checked && <Ionicons name="checkmark" size={18} color={colors.onPrimary} />}
    </View>
  );
}
