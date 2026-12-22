// Resuelve los alias "@/..." a src/ y reemplaza módulos nativos de Expo por versiones de Node.
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const shims = { 'expo-crypto': 'crypto-shim.mjs', 'react-native': 'rn-shim.mjs' };

export async function resolve(spec, ctx, next) {
  if (shims[spec]) return { url: pathToFileURL(path.join(raiz, 'tests/setup', shims[spec])).href, shortCircuit: true };
  if (spec.startsWith('@/')) {
    for (const ext of ['.ts', '.tsx']) {
      try {
        return await next(pathToFileURL(path.join(raiz, 'src', spec.slice(2) + ext)).href, ctx);
      } catch {}
    }
  }
  return next(spec, ctx);
}
