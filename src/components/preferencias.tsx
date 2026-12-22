import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { Card, Chip, Text } from '@/components/ui';
import { getConfig, setConfig } from '@/db/respaldo';
import { ESCALA_GRANDE, EscalaContext, Spacing } from '@/theme';

/** Preferencias de este celular (no van en la copia de seguridad). */
const CONFIG_LETRA_GRANDE = 'letra_grande';

const PreferenciasContext = createContext<{ letraGrande: boolean; setLetraGrande: (v: boolean) => void }>({
  letraGrande: false,
  setLetraGrande: () => {},
});

export const usePreferencias = () => useContext(PreferenciasContext);

export function PreferenciasProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [letraGrande, setLetraGrandeState] = useState<boolean | null>(null);

  useEffect(() => {
    getConfig(db, CONFIG_LETRA_GRANDE).then((v) => setLetraGrandeState(v === '1'));
  }, [db]);

  const setLetraGrande = (v: boolean) => {
    setLetraGrandeState(v);
    setConfig(db, CONFIG_LETRA_GRANDE, v ? '1' : '0');
  };

  // Esperar la preferencia para no mostrar la app con un tamaño y luego cambiarlo.
  if (letraGrande === null) return null;

  return (
    <PreferenciasContext.Provider value={{ letraGrande, setLetraGrande }}>
      <EscalaContext.Provider value={letraGrande ? ESCALA_GRANDE : 1}>{children}</EscalaContext.Provider>
    </PreferenciasContext.Provider>
  );
}

/** Ajuste "Tamaño de letra" (en Más). */
export function AjusteLetra() {
  const { letraGrande, setLetraGrande } = usePreferencias();
  return (
    <Card style={{ gap: Spacing.md }}>
      <Text variant="heading">Tamaño de letra</Text>
      <Text muted>Si te cuesta leer, usa la letra grande. Se aplica en toda la app.</Text>
      <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Chip label="Normal" icon="text" selected={!letraGrande} onPress={() => setLetraGrande(false)} />
        </View>
        <View style={{ flex: 1 }}>
          <Chip label="Grande" icon="text" selected={letraGrande} onPress={() => setLetraGrande(true)} />
        </View>
      </View>
    </Card>
  );
}
