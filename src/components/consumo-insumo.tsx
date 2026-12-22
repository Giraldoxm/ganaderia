import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { ChipGroup, Field, Input, Text } from '@/components/ui';
import { insumosPara, type InsumoResumen } from '@/db/insumos';
import { parseNumero } from '@/lib/domain';
import { formatCantidad, type CategoriaInsumo } from '@/lib/insumos';
import { useTheme } from '@/theme';

export type ConsumoElegido = { insumo: InsumoResumen; cantidad: string } | null;

/** Cantidad válida del consumo, o null si no hay (o no es válida). */
export function cantidadConsumo(c: ConsumoElegido) {
  if (!c) return null;
  const n = parseNumero(c.cantidad);
  return n !== null && !Number.isNaN(n) && n > 0 ? n : null;
}

/**
 * "Descontar del inventario": elige el insumo usado y cuánto. Si `nombreSugerido` coincide con un insumo,
 * lo selecciona solo (por ejemplo, el producto escrito en Sanidad o la pajilla en Reproducción).
 * No se muestra si no hay insumos de esas categorías.
 */
export function ConsumoInsumo({
  categorias,
  value,
  onChange,
  nombreSugerido,
  cantidadPara,
  fija,
  hint,
}: {
  categorias: CategoriaInsumo[];
  value: ConsumoElegido;
  onChange: (c: ConsumoElegido) => void;
  nombreSugerido?: string;
  /** Cantidad propuesta al elegir un insumo (p. ej. 1 dosis por animal). */
  cantidadPara?: (insumo: InsumoResumen) => number | undefined;
  /** Cantidad fija (p. ej. 1 pajilla): no se muestra el campo de cantidad. */
  fija?: boolean;
  hint?: string;
}) {
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const [insumos, setInsumos] = useState<InsumoResumen[]>([]);
  const clave = categorias.join(',');

  useEffect(() => {
    insumosPara(db, clave.split(',') as CategoriaInsumo[]).then(setInsumos);
  }, [db, clave]);

  function sugerida(i: InsumoResumen) {
    const n = cantidadPara?.(i);
    return n ? String(n) : '';
  }

  // Selección automática por nombre
  useEffect(() => {
    const n = nombreSugerido?.trim().toLowerCase();
    if (!n || value) return;
    const match = insumos.find((i) => i.nombre.toLowerCase() === n);
    if (match) onChange({ insumo: match, cantidad: sugerida(match) });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuando cambia el nombre o la lista
  }, [nombreSugerido, insumos]);

  if (insumos.length === 0) return null;

  const cantidad = cantidadConsumo(value);
  const queda = value && cantidad !== null ? value.insumo.stock - cantidad : null;

  return (
    <Field label="Descontar del inventario" hint={value ? undefined : (hint ?? 'Opcional. Elige el insumo que se gastó.')}>
      <ChipGroup<string>
        scroll
        allowNone
        value={value?.insumo.id ?? null}
        onChange={(id) => {
          const ins = insumos.find((i) => i.id === id);
          onChange(ins ? { insumo: ins, cantidad: sugerida(ins) || value?.cantidad || '' } : null);
        }}
        options={insumos.map((i) => ({ value: i.id, label: `${i.nombre} (${i.stock.toLocaleString('es-CO')})` }))}
      />
      {value && (
        <View style={{ gap: 6 }}>
          {!fija && (
            <Input
              value={value.cantidad}
              onChangeText={(t) => onChange({ ...value, cantidad: t })}
              keyboardType="decimal-pad"
              placeholder={`Cantidad usada (${value.insumo.unidad})`}
            />
          )}
          {queda !== null && (
            <Text variant="caption" color={queda < 0 ? colors.danger : colors.textMuted}>
              {fija ? `Se descuenta ${formatCantidad(cantidad!, value.insumo.unidad)}. ` : ''}
              {queda < 0
                ? `No alcanza: hay ${formatCantidad(value.insumo.stock, value.insumo.unidad)}. Registra la compra en Insumos.`
                : `Quedarán ${formatCantidad(queda, value.insumo.unidad)}.`}
            </Text>
          )}
        </View>
      )}
    </Field>
  );
}
