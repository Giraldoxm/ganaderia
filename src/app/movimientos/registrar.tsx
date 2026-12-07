import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimalMultiPicker } from '@/components/animal-multi-picker';
import { AnimalPicker } from '@/components/animal-picker';
import { FechaRapida } from '@/components/fecha-rapida';
import { MasDatos } from '@/components/mas-datos';
import { Button, Card, ChipGroup, Field, Input, Text } from '@/components/ui';
import { AreteDuplicadoError, listarAnimales, type Animal } from '@/db/animales';
import {
  contrapartesConocidas,
  potrerosConocidos,
  registrarCompra,
  registrarMuerte,
  registrarTraslado,
  registrarVenta,
} from '@/db/movimientos';
import { CATEGORIAS, categoriaLabel, parseNumero, today, type Categoria, type Sexo } from '@/lib/domain';
import {
  CAUSAS_MUERTE,
  formatPesos,
  parsePesos,
  precioAnimal,
  TIPOS_MOVIMIENTO,
  type ModoPrecio,
  type TipoMovimiento,
} from '@/lib/movimientos';
import { formatKg } from '@/lib/pesajes';
import { Fonts, Radius, Spacing, TouchMin, useTheme } from '@/theme';

export default function RegistrarMovimientoScreen() {
  const params = useLocalSearchParams<{
    tipo?: TipoMovimiento;
    animalId?: string;
    /** Traslado: varios animales separados por coma. */
    animalIds?: string;
    /** Traslado: potrero de destino. */
    destino?: string;
  }>();
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const [tipo, setTipo] = useState<TipoMovimiento>(params.tipo ?? 'venta');
  const [fecha, setFecha] = useState(today());
  const [notas, setNotas] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Sugerencias
  const [potreros, setPotreros] = useState<string[]>([]);
  const [compradores, setCompradores] = useState<string[]>([]);
  const [vendedores, setVendedores] = useState<string[]>([]);
  const [activos, setActivos] = useState<Animal[]>([]);

  // Venta / traslado
  const [ids, setIds] = useState<string[]>(
    params.animalIds ? params.animalIds.split(',').filter(Boolean) : params.animalId ? [params.animalId] : []
  );
  const [pesos, setPesos] = useState<Record<string, string>>({});
  const [modo, setModo] = useState<ModoPrecio>('kilo');
  const [valor, setValor] = useState('');
  const [contraparte, setContraparte] = useState('');
  const [destino, setDestino] = useState(params.destino ?? '');

  // Muerte
  const [muertoId, setMuertoId] = useState<string | null>(params.animalId ?? null);
  const [causa, setCausa] = useState<string | null>(null);

  // Compra
  const [loteCompra, setLoteCompra] = useState<string | undefined>(undefined);
  const [comprados, setComprados] = useState(0);
  const [arete, setArete] = useState('');
  const [sexo, setSexo] = useState<Sexo>('M');
  const [categoria, setCategoria] = useState<Categoria>('novillo');
  const [raza, setRaza] = useState('');
  const [potreroCompra, setPotreroCompra] = useState('');
  const [pesoCompra, setPesoCompra] = useState('');

  useEffect(() => {
    potrerosConocidos(db).then(setPotreros);
    contrapartesConocidas(db, 'venta').then(setCompradores);
    contrapartesConocidas(db, 'compra').then(setVendedores);
    listarAnimales(db, { estado: 'activo' }).then(setActivos);
  }, [db]);

  const limpiarError = () => setError(null);
  const valorNum = parsePesos(valor);
  const seleccionados = activos.filter((a) => ids.includes(a.id));

  // Totales de la venta
  const itemsVenta = seleccionados.map((a) => {
    const p = parseNumero(pesos[a.id] ?? '');
    const peso = p !== null && !Number.isNaN(p) && p > 0 ? p : null;
    return { animal: a, peso, precio: precioAnimal(modo, valorNum !== null && !Number.isNaN(valorNum) ? valorNum : null, peso) };
  });
  const totalVenta = itemsVenta.reduce((s, i) => s + (i.precio ?? 0), 0);
  const kgVenta = itemsVenta.reduce((s, i) => s + (i.peso ?? 0), 0);

  const pesoCompraNum = parseNumero(pesoCompra);
  const precioCompra = precioAnimal(
    modo,
    valorNum !== null && !Number.isNaN(valorNum) ? valorNum : null,
    pesoCompraNum !== null && !Number.isNaN(pesoCompraNum) ? pesoCompraNum : null
  );

  const validarValor = () => {
    if (valorNum !== null && Number.isNaN(valorNum)) {
      setError('Revisa el valor');
      return false;
    }
    return true;
  };

  const guardar = async (otroMas = false) => {
    setError(null);
    try {
      setSaving(true);
      if (tipo === 'venta') {
        if (ids.length === 0) return setError('Selecciona los animales vendidos');
        if (!validarValor()) return;
        if (itemsVenta.some((i) => pesos[i.animal.id]?.trim() && i.peso === null)) return setError('Revisa los pesos');
        if (modo === 'kilo' && valorNum !== null && itemsVenta.some((i) => i.peso === null)) {
          return setError('Para vender por kilo, escribe el peso de cada animal');
        }
        await registrarVenta(db, {
          fecha,
          contraparte,
          notas,
          items: itemsVenta.map((i) => ({ animal_id: i.animal.id, peso_kg: i.peso, precio: i.precio })),
        });
        router.back();
      } else if (tipo === 'muerte') {
        if (!muertoId) return setError('Selecciona el animal');
        await registrarMuerte(db, { animal_id: muertoId, fecha, causa, notas });
        router.back();
      } else if (tipo === 'traslado') {
        if (ids.length === 0) return setError('Selecciona los animales');
        if (!destino.trim()) return setError('Escribe o elige el potrero de destino');
        await registrarTraslado(db, { fecha, animal_ids: ids, destino, notas });
        router.back();
      } else {
        if (!arete.trim()) return setError('Escribe el arete del animal comprado');
        if (!validarValor()) return;
        if (pesoCompraNum !== null && (Number.isNaN(pesoCompraNum) || pesoCompraNum <= 0)) {
          return setError('Revisa el peso');
        }
        if (modo === 'kilo' && valorNum !== null && !pesoCompraNum) {
          return setError('Para comprar por kilo, escribe el peso');
        }
        const { lote } = await registrarCompra(db, {
          lote_id: loteCompra,
          fecha,
          contraparte,
          precio: precioCompra,
          peso_kg: pesoCompraNum,
          notas,
          animal: {
            arete,
            nombre: null,
            sexo,
            categoria,
            raza: raza || null,
            fecha_nacimiento: null,
            madre_id: null,
            padre: null,
            potrero: potreroCompra || null,
            origen: 'comprado',
            estado: 'activo',
            notas: null,
          },
        });
        if (otroMas) {
          // Misma compra: conservar fecha, vendedor, precio, categoría y potrero.
          setLoteCompra(lote);
          setComprados((n) => n + 1);
          setArete('');
          setPesoCompra('');
          Alert.alert('Animal registrado', 'Escribe los datos del siguiente animal de esta compra.');
        } else {
          router.back();
        }
      }
    } catch (e) {
      if (e instanceof AreteDuplicadoError) setError(e.message);
      else throw e;
    } finally {
      setSaving(false);
    }
  };

  const precioFields = (
    <>
      <Field label="Forma de pago">
        <ChipGroup<ModoPrecio>
          value={modo}
          onChange={(m) => m && setModo(m)}
          options={[
            { value: 'kilo', label: 'Por kilo' },
            { value: 'cabeza', label: 'Por animal' },
          ]}
        />
      </Field>
      <Field label={modo === 'kilo' ? 'Precio por kilo' : 'Precio por animal'} hint="Opcional">
        <Input
          value={valor}
          onChangeText={(t) => {
            setValor(t);
            limpiarError();
          }}
          keyboardType="number-pad"
          placeholder={modo === 'kilo' ? 'Ej: 9.500' : 'Ej: 2.800.000'}
        />
      </Field>
    </>
  );

  const resumenOpcional =
    tipo === 'venta'
      ? `${contraparte ? `Comprador: ${contraparte}` : 'Comprador'} · notas`
      : tipo === 'compra'
        ? 'Raza, peso, precio, vendedor, notas'
        : 'Notas';

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.xl, paddingBottom: 170 }}
        keyboardShouldPersistTaps="handled">
        <Field label="Tipo de movimiento">
          <ChipGroup<TipoMovimiento>
            value={tipo}
            onChange={(t) => {
              if (!t) return;
              setTipo(t);
              limpiarError();
              setModo(t === 'compra' ? 'cabeza' : 'kilo');
            }}
            options={TIPOS_MOVIMIENTO.map((t) => ({ value: t.value, label: t.label, icon: t.icon }))}
          />
        </Field>

        <Field label="Fecha">
          <FechaRapida value={fecha} onChange={setFecha} />
        </Field>

        {/* ---------- VENTA ---------- */}
        {tipo === 'venta' && (
          <>
            <Field label="Animales vendidos" required>
              <AnimalMultiPicker
                value={ids}
                onChange={(v) => {
                  setIds(v);
                  limpiarError();
                }}
              />
            </Field>
            {precioFields}
            {seleccionados.length > 0 && (
              <Field label="Peso de cada animal (kg)" hint={modo === 'kilo' ? 'Necesario para calcular el valor.' : 'Opcional.'}>
                <View style={{ gap: Spacing.sm }}>
                  {itemsVenta.map(({ animal, precio }) => (
                    <View
                      key={animal.id}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: Spacing.md,
                        padding: Spacing.md,
                        borderRadius: Radius.md,
                        borderWidth: 1,
                        borderColor: colors.border,
                        backgroundColor: colors.surface,
                      }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontFamily: Fonts.extrabold, fontSize: 18 }}>{animal.arete}</Text>
                        <Text variant="caption" muted>
                          {precio !== null ? formatPesos(precio) : animal.nombre ?? categoriaLabel(animal.categoria)}
                        </Text>
                      </View>
                      <TextInput
                        value={pesos[animal.id] ?? ''}
                        onChangeText={(t) => {
                          setPesos((s) => ({ ...s, [animal.id]: t }));
                          limpiarError();
                        }}
                        keyboardType="decimal-pad"
                        placeholder="—"
                        placeholderTextColor={colors.textMuted}
                        selectTextOnFocus
                        style={{
                          width: 90,
                          height: TouchMin,
                          borderRadius: Radius.md,
                          borderWidth: 1.5,
                          borderColor: colors.border,
                          backgroundColor: colors.background,
                          color: colors.text,
                          fontFamily: Fonts.bold,
                          fontSize: 20,
                          textAlign: 'center',
                        }}
                      />
                      <Text muted>kg</Text>
                    </View>
                  ))}
                </View>
              </Field>
            )}
          </>
        )}

        {/* ---------- COMPRA ---------- */}
        {tipo === 'compra' && (
          <>
            {comprados > 0 && (
              <Card style={{ backgroundColor: colors.primarySoft, borderColor: colors.primarySoft }}>
                <Text variant="label">
                  {comprados} {comprados === 1 ? 'animal registrado' : 'animales registrados'} en esta compra
                </Text>
              </Card>
            )}
            <Field label="Arete" required>
              <Input
                value={arete}
                onChangeText={(t) => {
                  setArete(t);
                  limpiarError();
                }}
                placeholder="Ej: 310"
                autoCapitalize="characters"
                style={{ fontSize: 22 }}
              />
            </Field>
            <Field label="¿Qué animal es?">
              <ChipGroup<Categoria>
                value={categoria}
                onChange={(c) => {
                  if (!c) return;
                  setCategoria(c);
                  setSexo(CATEGORIAS.find((x) => x.value === c)!.sexo);
                }}
                options={CATEGORIAS.map((c) => ({
                  value: c.value,
                  label: c.label,
                  icon: c.sexo === 'H' ? 'female' : 'male',
                  color: c.sexo === 'H' ? colors.female : colors.male,
                }))}
              />
            </Field>
            <Field label="Potrero donde llega">
              {potreros.length > 0 && (
                <ChipGroup<string>
                  value={potreros.includes(potreroCompra) ? potreroCompra : null}
                  onChange={(p) => setPotreroCompra(p ?? '')}
                  allowNone
                  options={potreros.map((p) => ({ value: p, label: p }))}
                />
              )}
              <Input value={potreroCompra} onChangeText={setPotreroCompra} placeholder="Potrero" autoCapitalize="words" />
            </Field>
          </>
        )}

        {/* ---------- MUERTE ---------- */}
        {tipo === 'muerte' && (
          <>
            <Field label="Animal" required>
              <AnimalPicker
                value={muertoId}
                onChange={(id) => {
                  setMuertoId(id);
                  limpiarError();
                }}
                soloActivos
                placeholder="Seleccionar animal"
              />
            </Field>
            <Field label="Causa">
              <ChipGroup<string>
                value={causa}
                onChange={setCausa}
                allowNone
                options={CAUSAS_MUERTE.map((c) => ({ value: c, label: c }))}
              />
            </Field>
          </>
        )}

        {/* ---------- TRASLADO ---------- */}
        {tipo === 'traslado' && (
          <>
            <Field label="Animales" required>
              <AnimalMultiPicker
                value={ids}
                onChange={(v) => {
                  setIds(v);
                  limpiarError();
                }}
              />
            </Field>
            <Field label="Potrero de destino" required>
              {potreros.length > 0 && (
                <ChipGroup<string>
                  value={potreros.includes(destino) ? destino : null}
                  onChange={(p) => {
                    setDestino(p ?? '');
                    limpiarError();
                  }}
                  allowNone
                  options={potreros.map((p) => ({ value: p, label: p }))}
                />
              )}
              <Input
                value={destino}
                onChangeText={(t) => {
                  setDestino(t);
                  limpiarError();
                }}
                placeholder="Nombre del potrero"
                autoCapitalize="words"
              />
            </Field>
          </>
        )}

        <MasDatos abierto={!!error && /peso/i.test(error) && tipo === 'compra'} resumen={resumenOpcional}>
          {tipo === 'venta' && (
            <>
              <Field label="Comprador">
                {compradores.length > 0 && (
                  <ChipGroup<string>
                    value={compradores.includes(contraparte) ? contraparte : null}
                    onChange={(c) => setContraparte(c ?? '')}
                    allowNone
                    options={compradores.map((c) => ({ value: c, label: c }))}
                  />
                )}
                <Input value={contraparte} onChangeText={setContraparte} placeholder="Nombre o empresa" autoCapitalize="words" />
              </Field>
            </>
          )}
          {tipo === 'compra' && (
            <>
              <Field label="Raza">
                <Input value={raza} onChangeText={setRaza} placeholder="Ej: Brahman" autoCapitalize="words" />
              </Field>
              <Field label="Peso (kg)">
                <Input value={pesoCompra} onChangeText={setPesoCompra} keyboardType="decimal-pad" placeholder="Ej: 240" />
              </Field>
              {precioFields}
              {precioCompra !== null && (
                <Text variant="label">Valor de este animal: {formatPesos(precioCompra)}</Text>
              )}
              <Field label="Vendedor">
                {vendedores.length > 0 && (
                  <ChipGroup<string>
                    value={vendedores.includes(contraparte) ? contraparte : null}
                    onChange={(c) => setContraparte(c ?? '')}
                    allowNone
                    options={vendedores.map((c) => ({ value: c, label: c }))}
                  />
                )}
                <Input value={contraparte} onChangeText={setContraparte} placeholder="Nombre o finca" autoCapitalize="words" />
              </Field>
            </>
          )}
          <Field label="Notas">
            <Input value={notas} onChangeText={setNotas} placeholder="Observaciones" multiline />
          </Field>
        </MasDatos>
      </ScrollView>

      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          padding: Spacing.lg,
          paddingBottom: Spacing.lg + insets.bottom,
          gap: Spacing.sm,
          backgroundColor: colors.background,
          borderTopWidth: 1,
          borderTopColor: colors.border,
        }}>
        {tipo === 'venta' && seleccionados.length > 0 && (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text muted>
              {seleccionados.length} {seleccionados.length === 1 ? 'animal' : 'animales'}
              {kgVenta > 0 ? ` · ${formatKg(kgVenta)}` : ''}
            </Text>
            {totalVenta > 0 && <Text variant="heading">{formatPesos(totalVenta)}</Text>}
          </View>
        )}
        {error && (
          <Text variant="label" color={colors.danger} style={{ textAlign: 'center' }}>
            {error}
          </Text>
        )}
        {tipo === 'compra' ? (
          <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
            <Button title="+ Otro" kind="secondary" onPress={() => guardar(true)} disabled={saving} />
            <Button title="Guardar" icon="checkmark" onPress={() => guardar(false)} loading={saving} style={{ flex: 1 }} />
          </View>
        ) : (
          <Button
            title={tipo === 'muerte' ? 'Registrar muerte' : 'Guardar'}
            icon="checkmark"
            kind={tipo === 'muerte' ? 'danger' : 'primary'}
            onPress={() => guardar(false)}
            loading={saving}
          />
        )}
      </View>
    </KeyboardAvoidingView>
  );
}
