import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui';
import { Fonts, Spacing, useTheme } from '@/theme';

export type BarDatum = { key: string; value: number; label: string; detail?: string };

/**
 * Gráfica de columnas de una sola serie (sin leyenda: el título dice qué se grafica).
 * Al tocar una columna se muestra su valor arriba (equivalente táctil del tooltip).
 * Por defecto se resalta la última (hoy).
 */
export function BarChart({
  data,
  height = 140,
  formatValue,
}: {
  data: BarDatum[];
  height?: number;
  formatValue: (v: number) => string;
}) {
  const { colors } = useTheme();
  const [sel, setSel] = useState<number | null>(null);
  const selected = sel ?? data.length - 1;
  const max = Math.max(...data.map((d) => d.value), 0);
  const item = data[selected];

  // Etiquetas del eje X: solo primera, central y última, para que no choquen.
  const labelIdx = new Set([0, Math.floor((data.length - 1) / 2), data.length - 1]);

  return (
    <View style={{ gap: Spacing.sm }}>
      {item && (
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: Spacing.sm }}>
          <Text style={{ fontFamily: Fonts.extrabold, fontSize: 22 }}>{formatValue(item.value)}</Text>
          <Text variant="caption" muted>
            {item.detail ?? item.label}
          </Text>
        </View>
      )}

      <View
        style={{
          height,
          flexDirection: 'row',
          alignItems: 'flex-end',
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        }}>
        {data.map((d, i) => {
          const h = max > 0 ? Math.max((d.value / max) * (height - 8), d.value > 0 ? 3 : 0) : 0;
          const active = i === selected;
          return (
            <Pressable
              key={d.key}
              onPress={() => setSel(i)}
              accessibilityLabel={`${d.label}: ${formatValue(d.value)}`}
              style={{ flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 1 }}>
              <View
                style={{
                  width: '100%',
                  maxWidth: 24,
                  height: h,
                  backgroundColor: colors.primary,
                  opacity: active ? 1 : 0.4,
                  borderTopLeftRadius: 4,
                  borderTopRightRadius: 4,
                }}
              />
            </Pressable>
          );
        })}
      </View>

      <View style={{ flexDirection: 'row' }}>
        {data.map((d, i) => (
          <View key={d.key} style={{ flex: 1, alignItems: 'center', overflow: 'visible' }}>
            {labelIdx.has(i) && (
              <Text variant="caption" muted numberOfLines={1} style={{ fontSize: 13, width: 60, textAlign: 'center' }}>
                {d.label}
              </Text>
            )}
          </View>
        ))}
      </View>
    </View>
  );
}
