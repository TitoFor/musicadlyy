import { randomUUID } from "node:crypto";
import { jsonResponse, readJson, methodNotAllowed, errorResponse, HttpError } from "../../lib/http.js";
import { loadArtistAlbums } from "../../lib/spotify.js";
import { createGameState, publicGameState } from "../../lib/game-logic.js";
import { saveGame } from "../../lib/game-store.js";

export default async function handler(request) {
  if (request.method !== "POST") return methodNotAllowed("POST");

  try {
    const body = await readJson(request);
    const artistName = typeof body.artist === "string" ? body.artist.trim() : "";
    if (!artistName) throw new HttpError(400, "El campo 'artist' es requerido.");
    if (artistName.length > 120) throw new HttpError(400, "El nombre del artista es demasiado largo.");

    const { artist, albums } = await loadArtistAlbums(artistName);
    if (!artist) {
      return jsonResponse(404, { error: "No se encontró ese artista en Spotify." });
    }
    if (!albums.length) {
      return jsonResponse(404, { error: "No se encontraron álbumes para este artista." });
    }

    const state = createGameState(artist, albums);
    if (!state) {
      return jsonResponse(404, { error: "No se encontraron canciones para este artista." });
    }

    const gameId = randomUUID();
    await saveGame(gameId, state);
    return jsonResponse(200, publicGameState(state, gameId, "Juego iniciado. ¡Comienza a adivinar!"));
  } catch (error) {
    if (!(error instanceof HttpError)) {
      console.error("No se pudo iniciar la partida:", error);
      if (String(error?.message || "").includes("429")) {
        return jsonResponse(503, { error: "Spotify está recibiendo demasiadas consultas. Esperá un momento e intentá nuevamente." });
      }
      if (String(error?.message || "").includes("Faltan SPOTIFY_CLIENT_ID")) {
        return jsonResponse(503, { error: "La integración con Spotify todavía no está configurada en el hosting." });
      }
    }
    return errorResponse(error, "No se pudo iniciar el juego. Revisá la configuración de Spotify e intentá nuevamente.");
  }
}
