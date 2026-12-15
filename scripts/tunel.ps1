# Inicia Expo en modo túnel y reintenta si falla al arrancar.
#
# Por qué: cada vez que arranca, el túnel de Expo crea una dirección nueva (…on.expo.app) y
# la consulta de inmediato; a veces el DNS todavía no la conoce y falla con
# "getaddrinfo ENOTFOUND". Reintentar unos segundos después lo resuelve.
#
# Uso:  npm run tunel        (o: npm run tunel -- -c   para limpiar la caché)

$intentosMax = 5
for ($i = 1; $i -le $intentosMax; $i++) {
    Write-Host "Iniciando túnel (intento $i de $intentosMax)..." -ForegroundColor Cyan
    $inicio = Get-Date
    npx expo start --tunnel @args
    $duracion = ((Get-Date) - $inicio).TotalSeconds

    # Si corrió más de 90 s, el túnel funcionó y el usuario lo cerró (Ctrl+C): no reintentar.
    if ($duracion -gt 90) { break }

    if ($i -lt $intentosMax) {
        Write-Host "El túnel falló al arrancar. Reintentando en 5 segundos..." -ForegroundColor Yellow
        Start-Sleep -Seconds 5
    } else {
        Write-Host "No se pudo iniciar el túnel. Revisa la conexión a internet o usa: npx expo start (misma red Wi-Fi)." -ForegroundColor Red
    }
}
