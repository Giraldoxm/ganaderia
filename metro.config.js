// Configuración de Metro: lo necesario para que expo-sqlite funcione en el navegador (versión web).
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// La base de datos del navegador es un archivo .wasm.
config.resolver.assetExts.push('wasm');

// SharedArrayBuffer (que usa expo-sqlite en web) exige estos encabezados.
config.server.enhanceMiddleware = (middleware) => {
  return (req, res, next) => {
    res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    middleware(req, res, next);
  };
};

module.exports = config;
