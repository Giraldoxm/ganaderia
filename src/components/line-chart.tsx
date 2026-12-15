import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';

import { Text } from '@/components/ui';
import { parseISODate } from '@/lib/domain';
import { Fonts, Spacing, useTheme } from '@/theme';

export type LinePoint = { key: string; fecha: string; value: number; detail?: string };

/** Redondea hacia un número "limpio" (1, 2, 5 × 10^n) para las marcas del eje. */
function niceStep(range: number, ticks: number) {
  const raw = range / ticks;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
}

/**
 * Línea de una sola serie en el tiempo (eje X proporcional a las fechas).
 * Tocar un punto muestra su valor arriba; por defecto, el último.
 */
export function LineChart({
  data,
  height = 160,
  formatValue,
}: {
  data: LinePoint[];
  height?: number;
  formatValue: (v: number) => string;
}) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const [sel, setSel] = useState<number | null>(null);
  const selected = sel !== null && sel < data.length ? sel : data.length - 1;
  const item = data[selected];

  const padL = 40;
  const padR = 12;
  const padT = 12;
  const padB = 22;
  const plotW = Math.max(0, width - padL - padR);
  const plotH = height - padT - padB;

  const values = data.map((d) => d.value);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const step = niceStep(Math.max(rawMax - rawMin, rawMax * 0.1, 1), 3);
  const yMin = Math.max(0, Math.floor(rawMin / step) * step);
  const yMax = Math.ceil(rawMax / step) * step + (rawMax === rawMin ? step : 0);
  const ticks: number[] = [];
  for (let v = yMin; v <= yMax + 1e-9; v += step) ticks.push(v);

  const times = data.map((d) => parseISODate(d.fecha).getTime());
  const tMin = Math.min(...times);
  const tMax = Math.max(...times);
  const x = (i: number) => padL + (tMax === tMin ? plotW / 2 : ((times[i] - tMin) / (tMax - tMin)) * plotW);
  const y = (v: number) => padT + plotH - ((v - yMin) / (yMax - yMin || 1)) * plotH;

  const path = data.map((d, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join(' ');

  return (
    <View style={{ gap: Spacing.sm }}>
      {item && (
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: Spacing.sm }}>
          <Text style={{ fontFamily: Fonts.extrabold, fontSize: 22 }}>{formatValue(item.value)}</Text>
          <Text variant="caption" muted>
            {item.detail}
          </Text>
        </View>
      )}
      <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && (
          <Svg width={width} height={height}>
            {ticks.map((t) => (
              <Line key={t} x1={padL} x2={width - padR} y1={y(t)} y2={y(t)} stroke={colors.border} strokeWidth={1} />
            ))}
            {ticks.map((t) => (
              <SvgText
                key={`l${t}`}
                x={padL - 6}
                y={y(t) + 4}
                fontSize={11}
                fontFamily={Fonts.medium}
                fill={colors.textMuted}
                textAnchor="end">
                {Math.round(t)}
              </SvgText>
            ))}
            {data.length > 1 && (
              <Path d={path} stroke={colors.primary} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
            )}
            {data.map((d, i) => (
              <Circle
                key={d.key}
                cx={x(i)}
                cy={y(d.value)}
                r={i === selected ? 6 : 4}
                fill={colors.primary}
                stroke={colors.surface}
                strokeWidth={2}
              />
            ))}
            {/* Zonas táctiles más grandes que el punto */}
            {data.map((d, i) => (
              <Circle key={`hit${d.key}`} cx={x(i)} cy={y(d.value)} r={18} fill="transparent" onPress={() => setSel(i)} />
            ))}
            {[0, data.length - 1].filter((v, i, a) => a.indexOf(v) === i).map((i) => (
              <SvgText
                key={`x${i}`}
                x={x(i)}
                y={height - 4}
                fontSize={11}
                fontFamily={Fonts.medium}
                fill={colors.textMuted}
                textAnchor={data.length === 1 ? 'middle' : i === 0 ? 'start' : 'end'}>
                {data[i].fecha.slice(8, 10)}/{data[i].fecha.slice(5, 7)}/{data[i].fecha.slice(2, 4)}
              </SvgText>
            ))}
          </Svg>
        )}
      </View>
    </View>
  );
}
