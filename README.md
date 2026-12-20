# Musicadly — Netlify edition

Migración del backend Java a Netlify Functions, manteniendo el frontend existente.

## Qué incluye

- El frontend original de Musicadly (HTML, CSS y JavaScript), con recuperación de partida después de recargar.
- `POST /api/game`: crea una partida consultando Spotify.
- `POST /api/game/:gameId/guess`: procesa un intento.
- `GET /api/game/:gameId`: recupera una partida guardada.
- Netlify Blobs como almacenamiento persistente del estado de las partidas.
- Expiración lógica de partidas tras 30 días sin actividad.
- Pruebas unitarias de la lógica principal del juego.

## Requisitos

- Node.js 22.13 o superior (Netlify usa Node.js 24 por defecto en sitios nuevos, según su configuración vigente).
- Una cuenta de Netlify.
- Una aplicación en Spotify for Developers con `SPOTIFY_CLIENT_ID` y `SPOTIFY_CLIENT_SECRET`.

## Probar localmente

1. Instalar dependencias:

   ```bash
   npm install
   ```

2. Crear `.env` a partir de `.env.example` y completar las credenciales de Spotify. `.env` está excluido de Git.

3. Ejecutar las pruebas:

   ```bash
   npm test
   ```

4. Iniciar Netlify Dev:

   ```bash
   npm run dev
   ```

Netlify Dev sirve el frontend y enruta `/api/...` a las funciones. Netlify Blobs usa un almacén local de desarrollo separado del almacén de producción.

## Publicar en Netlify

1. Subir este proyecto a un repositorio privado de GitHub.
2. En Netlify, elegir **Add new site → Import an existing project** y conectar ese repositorio.
3. Mantener la configuración detectada por `netlify.toml`:
   - Publish directory: `web`
   - Functions directory: `netlify/functions`
   - Build command: `npm test`
4. En **Site configuration → Environment variables**, crear:
   - `SPOTIFY_CLIENT_ID`
   - `SPOTIFY_CLIENT_SECRET`
5. Dar permisos de lectura/escritura a Netlify Blobs si el panel solicita habilitar el producto. Las funciones obtienen el contexto de Blobs automáticamente en Netlify.
6. Hacer un deploy y probar primero el dominio `*.netlify.app`.

No agregar las credenciales a `netlify.toml`, al código fuente, a GitHub ni al frontend.

## Recuperación de partidas

El navegador guarda solamente el identificador aleatorio de la partida en `localStorage`. El estado real queda en Netlify Blobs, no en el navegador. Al recargar, el frontend consulta `GET /api/game/:gameId` y reconstruye el tablero.

Las partidas se consideran vencidas después de 30 días sin actividad. La expiración se comprueba cuando se intenta recuperar o actualizar la partida; una partida vencida se elimina en ese momento.

El identificador UUID funciona como una credencial de acceso a esa partida: quien lo posea puede continuarla. No compartas enlaces/IDs de partidas privadas.

## Notas técnicas

- Se usa consistencia fuerte en Netlify Blobs para que una lectura inmediatamente posterior a una escritura vea el último estado.
- Netlify Blobs es almacenamiento clave-valor, no una base de datos transaccional. La interfaz evita enviar dos intentos simultáneos desde el mismo navegador, pero no ofrece bloqueo transaccional frente a solicitudes concurrentes desde distintos clientes.
- Spotify retiró `GET /albums` (consulta masiva) en su actualización de febrero de 2026. Por eso el backend consulta `GET /albums/{id}` individualmente, con concurrencia limitada. Los endpoints de álbum individual y álbumes de artista figuran entre los disponibles. Si Spotify cambia los permisos de la aplicación o sus límites, habrá que adaptar esta integración.
- El catálogo de canciones sugeridas se conserva como en la versión Java original. La respuesta no incluye la canción elegida como respuesta mientras la partida está activa.
- No se incluye ningún secreto de Spotify en este repositorio.

## Antes de cambiar el dominio

No desconectar Google Cloud ni modificar Cloudflare hasta probar en `*.netlify.app`:

1. Crear una partida con varios artistas.
2. Probar sugerencias y respuestas correctas/incorrectas.
3. Recargar la página durante una partida y comprobar que se restaura el tablero.
4. Terminar una partida, recargar y comprobar que se conserva el resultado.
5. Reiniciar y comprobar que se puede comenzar otra partida.
6. Revisar los logs de funciones de Netlify si alguna consulta a Spotify falla.
