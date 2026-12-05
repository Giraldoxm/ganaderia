import Ionicons from '@expo/vector-icons/Ionicons';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { FlatList, Modal, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AnimalRow } from '@/components/animal-row';
import { EmptyState, Input, Text } from '@/components/ui';
import { listarAnimales, obtenerAnimal, type Animal } from '@/db/animales';
import type { Sexo } from '@/lib/domain';
import { Radius, Spacing, TouchMin, useTheme } from '@/theme';

/** Campo que abre un buscador de animales (por ejemplo, para elegir la madre). */
export function AnimalPicker({
  value,
  onChange,
  sexo,
  excludeId,
  placeholder = 'Seleccionar animal',
  title = 'Seleccionar animal',
  soloActivos = false,
}: {
  value: string | null;
  onChange: (id: string | null) => void;
  sexo?: Sexo;
  excludeId?: string;
  placeholder?: string;
  title?: string;
  soloActivos?: boolean;
}) {
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [items, setItems] = useState<Animal[]>([]);
  const [cargado, setCargado] = useState<Animal | null>(null);
  const selected = value && cargado?.id === value ? cargado : null;

  useEffect(() => {
    if (value) obtenerAnimal(db, value).then(setCargado);
  }, [db, value]);

  useEffect(() => {
    if (!open) return;
    listarAnimales(db, { busqueda, sexo, estado: soloActivos ? 'activo' : 'todos' }).then((rows) =>
      setItems(rows.filter((r) => r.id !== excludeId))
    );
  }, [db, open, busqueda, sexo, excludeId, soloActivos]);

  return (
    <>
      <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
        <Pressable
          onPress={() => setOpen(true)}
          style={({ pressed }) => ({
            flex: 1,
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
          <Ionicons name="search" size={20} color={colors.primary} />
          <Text color={selected ? colors.text : colors.textMuted} numberOfLines={1} style={{ flex: 1 }}>
            {selected
              ? `${selected.arete}${selected.nombre ? ` · ${selected.nombre}` : ''}`
              : placeholder}
          </Text>
        </Pressable>
        {value && (
          <Pressable
            onPress={() => onChange(null)}
            accessibilityLabel="Quitar selección"
            style={{
              width: TouchMin,
              minHeight: TouchMin,
              borderRadius: Radius.md,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.surfaceAlt,
            }}>
            <Ionicons name="close" size={22} color={colors.textMuted} />
          </Pressable>
        )}
      </View>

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
              <Text variant="title">{title}</Text>
            </View>
            <Input
              placeholder="Buscar por arete o nombre"
              value={busqueda}
              onChangeText={setBusqueda}
              autoFocus
            />
          </View>
          <FlatList
            data={items}
            keyExtractor={(a) => a.id}
            contentContainerStyle={{ padding: Spacing.lg, paddingTop: 0, gap: Spacing.sm }}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<EmptyState icon="search" title="Sin resultados" />}
            renderItem={({ item }) => (
              <AnimalRow
                animal={item}
                onPress={() => {
                  onChange(item.id);
                  setOpen(false);
                  setBusqueda('');
                }}
              />
            )}
          />
        </SafeAreaView>
      </Modal>
    </>
  );
}
