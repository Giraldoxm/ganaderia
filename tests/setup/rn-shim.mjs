// Lo mínimo de react-native que usa la capa de datos.
export const Platform = { OS: 'android', select: (o) => o.android ?? o.native ?? o.default };
