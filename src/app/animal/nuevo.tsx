import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { ANIMAL_VACIO, AnimalForm } from '@/components/animal-form';
import { Button, Text } from '@/components/ui';
import { AreteDuplicadoError, crearAnimal, type AnimalInput } from '@/db/animales';
import { agregarFotos } from '@/db/fotos';
import { CATEGORIAS, categoriaLabel, type Categoria } from '@/lib/domain';
import { recordado, recordar } from '@/lib/recordar';
import { Spacing, useTheme } from '@/theme';

/** Lo que se recuerda para el siguiente animal: casi siempre se registran varios del mismo tipo y potrero. */
async function inicialRecordado(db: Parameters<typeof recordado>[0]): Promise<AnimalInput> {
  const [categoria, potrero, raza] = await Promise.all([
    recordado(db, 'animal_categoria'),
    recordado(db, 'animal_potrero'),
    recordado(db, 'animal_raza'),
  ]);
  const cat = CATEGORIAS.find((c) => c.value === categoria);
  return {
    ...ANIMAL_VACIO,
    ...(cat ? { categoria: cat.value as Categoria, sexo: cat.sexo } : {}),
    potrero: potrero ?? null,
    raza: raza ?? null,
  };
}

export default function NuevoAnimalScreen() {
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const [inicial, setInicial] = useState<AnimalInput | null>(null);
  const [guardado, setGuardado] = useState<{ id: string; arete: string; categoria: string } | null>(null);
  const [vuelta, setVuelta] = useState(0); // cambia para empezar un formulario limpio

  useEffect(() => {
    inicialRecordado(db).then(setInicial);
  }, [db, vuelta]);

  if (guardado) {
    return (
      <View style={{ flex: 1, padding: Spacing.xl, justifyContent: 'center', gap: Spacing.lg }}>
        <View style={{ alignItems: 'center', gap: Spacing.sm }}>
          <Ionicons name="checkmark-circle" size={80} color={colors.success} />
          <Text variant="title" style={{ textAlign: 'center' }}>
            Guardado
          </Text>
          <Text style={{ textAlign: 'center' }}>
            {categoriaLabel(guardado.categoria)} · arete {guardado.arete}
          </Text>
        </View>
        <Button
          title="Registrar otro animal"
          icon="add"
          onPress={() => {
            setGuardado(null);
            setInicial(null);
            setVuelta((v) => v + 1);
          }}
        />
        <Button
          kind="secondary"
          title="Ver la ficha"
          icon="document-text"
          onPress={() => router.replace({ pathname: '/animal/[id]', params: { id: guardado.id } })}
        />
        <Button kind="ghost" title="Terminar" onPress={() => router.back()} />
      </View>
    );
  }

  if (!inicial) return null;

  return (
    <AnimalForm
      key={vuelta}
      initial={inicial}
      submitLabel="Guardar animal"
      onSubmit={async (data, fotos) => {
        try {
          const id = await crearAnimal(db, data);
          await agregarFotos(db, id, fotos.nuevas);
          await Promise.all([
            recordar(db, 'animal_categoria', data.categoria),
            recordar(db, 'animal_potrero', data.potrero?.trim()),
            recordar(db, 'animal_raza', data.raza?.trim()),
          ]);
          setGuardado({ id, arete: data.arete.trim(), categoria: data.categoria });
          return null;
        } catch (e) {
          if (e instanceof AreteDuplicadoError) return e.message;
          throw e;
        }
      }}
    />
  );
}
