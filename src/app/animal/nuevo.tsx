import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { ANIMAL_VACIO, AnimalForm } from '@/components/animal-form';
import { AreteDuplicadoError, crearAnimal } from '@/db/animales';
import { agregarFotos } from '@/db/fotos';

export default function NuevoAnimalScreen() {
  const db = useSQLiteContext();

  return (
    <AnimalForm
      initial={ANIMAL_VACIO}
      submitLabel="Guardar animal"
      onSubmit={async (data, fotos) => {
        try {
          const id = await crearAnimal(db, data);
          await agregarFotos(db, id, fotos.nuevas);
          router.replace({ pathname: '/animal/[id]', params: { id } });
          return null;
        } catch (e) {
          if (e instanceof AreteDuplicadoError) return e.message;
          throw e;
        }
      }}
    />
  );
}
