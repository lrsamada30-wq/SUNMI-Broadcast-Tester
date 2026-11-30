# Visitantes Android — SUNMI T2 Mini

## Qué hace
La APK abre `https://visitantes.xutil.cu/` en un WebView y añade un botón de escaneo QR que abre la cámara Android nativa (CameraX + ML Kit).

## Backend
Se conserva el backend PHP publicado y la API consumida por el frontend (`/backend/api`). No se copian ni reemplazan PHP, base de datos, credenciales o lógica de servidor.

## QR compatible
Formato confirmado:
```
N: ALEXANDRO LUIS
A: Perez Ment
CI:88042828346
```
El `app.js` original de `web-source/` implementa `processScannedData()` y reconoce `N:`, `A:` y `CI:`. La APK devuelve el texto íntegro, incluidos los saltos de línea, al input `#visitorId`; su evento `input` activa `handleCIInput()` y el procesamiento existente rellena el nombre y CI y consulta lista de control/visitante.

## Contenido
- `app/`: proyecto Android Java.
- `.github/workflows/android-apk.yml`: CI de GitHub Actions.
- `web-source/`: copia del frontend entregado por el usuario para referencia. La APK carga el frontend publicado en el servidor, no esta copia local.

## Compilar localmente
Requiere JDK 17, Gradle 8.7 y Android SDK Platform 35:
```
gradle --no-daemon clean assembleDebug
```
APK: `app/build/outputs/apk/debug/app-debug.apk`.

## GitHub Actions
Sube el contenido de esta carpeta a la raíz de tu repositorio (incluyendo `.github/`). El workflow compila automáticamente en push a `main`/`master`, pull request y ejecución manual. En GitHub abre Actions → Build Visitantes APK → última ejecución → Artifacts → `visitantes-sunmi-debug-apk`.

La APK resultante es debug-signed. Para distribuirla formalmente habrá que configurar firma release mediante secretos de GitHub.

## Compatibilidad / pruebas pendientes
- `minSdk 23`; Android 7.1.1/API 25 cumple.
- `targetSdk 28` en esta primera versión.
- Requiere permiso de cámara y acceso de red al dominio.
- Se cancela la carga ante errores TLS; no se omite la validación del certificado.
- Debe compilarse en Actions e instalarse en una SUNMI real para validar cámara, certificado HTTPS, login y flujo completo.

## Archivos del backend no incluidos
El ZIP original solo contenía frontend (PHTML, CSS y JavaScript). Por tanto, esta entrega no contiene PHP ni base de datos y mantiene el backend ya desplegado.
