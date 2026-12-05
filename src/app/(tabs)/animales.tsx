import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AnimalRow } from '@/components/animal-row';
import { Button, ChipGroup, EmptyState, Input, Text } from '@/components/ui';
import { listarAnimales, type Animal } from '@/db/animales';
import { CATEGORIAS, type Categoria, type Estado } from '@/lib/domain';
import { Radius, Spacing, useTheme } from '@/theme';

export default function AnimalesScreen() {
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ categoria?: Categoria }>();

  const [busqueda, setBusqueda] = useState('');
  const [categoria, setCategoria] = useState<Categoria | null>(params.categoria ?? null);
  const [estado, setEstado] = useState<Estado | 'todos'>('activo');
  const [items, setItems] = useState<Animal[]>([]);

  // Si se llega desde Inicio tocando una categoría, aplicar ese filtro.
  const [paramPrevio, setParamPrevio] = useState(params.categoria);
  if (params.categoria !== paramPrevio) {
    setParamPrevio(params.categoria);
    if (params.categoria) setCategoria(params.categoria);
  }

  const cargar = useCallback(() => {
    listarAnimales(db, { busqueda, categoria, estado }).then(setItems);
  }, [db, busqueda, categoria, estado]);

  useFocusEffect(cargar);

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ padding: Spacing.lg, paddingBottom: Spacing.sm, gap: Spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text variant="title">Animales</Text>
          <Pressable
            onPress={() => router.push('/animal/nuevo')}
            accessibilityLabel="Nuevo animal"
            style={({ pressed }) => ({
              width: 48,
              height: 48,
              borderRadius: Radius.md,
              backgroundColor: pressed ? colors.primaryPressed : colors.primary,
              alignItems: 'center',
              justifyContent: 'center',
            })}>
            <Ionicons name="add" size={28} color={colors.onPrimary} />
          </Pressable>
        </View>
        <View>
          <Input
            value={busqueda}
            onChangeText={setBusqueda}
            placeholder="Buscar arete, nombre o potrero"
            style={{ paddingLeft: 46 }}
            returnKeyType="search"
          />
          <Ionicons
            name="search"
            size={20}
            color={colors.textMuted}
            style={{ position: 'absolute', left: 16, top: 16 }}
          />
        </View>
        <ChipGroup<Categoria>
          scroll
          allowNone
          value={categoria}
          onChange={setCategoria}
          options={CATEGORIAS.map((c) => ({ value: c.value, label: c.plural }))}
        />
        <ChipGroup<Estado | 'todos'>
          scroll
          value={estado}
          onChange={(e) => e && setEstado(e)}
          options={[
            { value: 'activo', label: 'Activos' },
            { value: 'vendido', label: 'Vendidos' },
            { value: 'muerto', label: 'Muertos' },
            { value: 'todos', label: 'Todos' },
          ]}
        />
        <Text variant="caption" muted>
          {items.length} {items.length === 1 ? 'animal' : 'animales'}
        </Text>
      </View>

      <FlatList
        data={items}
        keyExtractor={(a) => a.id}
        contentContainerStyle={{ padding: Spacing.lg, paddingTop: Spacing.xs, gap: Spacing.sm }}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <AnimalRow
            animal={item}
            onPress={() => router.push({ pathname: '/animal/[id]', params: { id: item.id } })}
          />
        )}
        ListEmptyComponent={
          busqueda || categoria || estado !== 'activo' ? (
            <EmptyState icon="search" title="Sin resultados" message="Prueba con otro filtro." />
          ) : (
            <EmptyState
              icon="paw"
              title="Aún no hay animales"
              message="Agrega el primero con el botón +"
              action={
                <Button title="Registrar animal" icon="add" onPress={() => router.push('/animal/nuevo')} />
              }
            />
          )
        }
      />
    </SafeAreaView>
  );
}
