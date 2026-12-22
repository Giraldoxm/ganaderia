import { useState } from 'react';
import { View } from 'react-native';

import { DateField } from '@/components/date-field';
import { Chip } from '@/components/ui';
import { addDays, today } from '@/lib/domain';
import { Spacing } from '@/theme';

/** Fecha con un toque: Hoy / Ayer, y "Otro día" abre el calendario. Valor YYYY-MM-DD. */
export function FechaRapida({
  value,
  onChange,
  maximumDate,
}: {
  value: string;
  onChange: (v: string) => void;
  maximumDate?: Date;
}) {
  const hoy = today();
  const ayer = addDays(hoy, -1);
  const [otro, setOtro] = useState(value !== hoy && value !== ayer);
  const esOtro = otro || (value !== hoy && value !== ayer);

  return (
    <View style={{ gap: Spacing.sm }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm }}>
        <Chip
          label="Hoy"
          selected={!esOtro && value === hoy}
          onPress={() => {
            setOtro(false);
            onChange(hoy);
          }}
        />
        <Chip
          label="Ayer"
          selected={!esOtro && value === ayer}
          onPress={() => {
            setOtro(false);
            onChange(ayer);
          }}
        />
        <Chip label="Otro día" icon="calendar-outline" selected={esOtro} onPress={() => setOtro(true)} />
      </View>
      {esOtro && (
        <DateField value={value} onChange={(v) => v && onChange(v)} clearable={false} maximumDate={maximumDate} />
      )}
    </View>
  );
}
