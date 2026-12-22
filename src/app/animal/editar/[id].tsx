import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';

import { AnimalForm } from '@/components/animal-form';
import { EmptyState } from '@/components/ui';
import { actualizarAnimal, AreteDuplicadoError, obtenerAnimal, type AnimalInput } from '@/db/animales';
import { agregarFotos, eliminarFoto, fotosDeAnimal, type Foto } from '@/db/fotos';

export default function EditarAnimalScreen() {
  const { id, completar } = useLocalSearchParams<{ id: string; completar?: string }>();
  const db = useSQLiteContext();
  const [initial, setInitial] = useState<AnimalInput | null | undefined>(undefined);
  const [fotos, setFotos] = useState<Foto[]>([]);

  useEffect(() => {
    Promise.all([obtenerAnimal(db, id), fotosDeAnimal(db, id)]).then(([a, f]) => {
      setFotos(f);
      if (!a) return setInitial(null);
      const {
        id: _id,
        created_at,
        updated_at,
        deleted_at,
        madre_arete,
        madre_nombre,
        foto,
        ...input
      } = a;
      setInitial(input);
    });
  }, [db, id]);

  if (initial === undefined) return null;
  if (initial === null) return <EmptyState icon="alert-circle" title="Animal no encontrado" />;

  return (
    <AnimalForm
      initial={initial}
      editingId={id}
      abrirMasDatos={completar === '1'}
      fotosIniciales={fotos}
      submitLabel="Guardar cambios"
      onSubmit={async (data, cambios) => {
        try {
          await actualizarAnimal(db, id, data);
          for (const fotoId of cambios.eliminadas) await eliminarFoto(db, fotoId);
          await agregarFotos(db, id, cambios.nuevas);
          router.back();
          return null;
        } catch (e) {
          if (e instanceof AreteDuplicadoError) return e.message;
          throw e;
        }
      }}
    />
  );
}
