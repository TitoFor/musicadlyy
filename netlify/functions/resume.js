import { jsonResponse, methodNotAllowed, errorResponse, getGameId } from "../../lib/http.js";
import { loadGame } from "../../lib/game-store.js";
import { gameSummary, isGameOver, publicGameState } from "../../lib/game-logic.js";
import { saveGame } from "../../lib/game-store.js";

export default async function handler(request) {
  if (request.method !== "GET") return methodNotAllowed("GET");

  try {
    const gameId = getGameId(request);
    const loaded = await loadGame(gameId);
    if (!loaded) return jsonResponse(404, { error: "No encontramos una partida guardada. Podés iniciar una nueva." });

    // A resume counts as activity and extends the 30-day inactivity window.
    await saveGame(gameId, loaded.state, loaded.record);
    const over = isGameOver(loaded.state);
    const message = over
      ? (loaded.state.win ? "¡Correcto! Adivinaste la canción." : "Sin intentos restantes.")
      : "Partida recuperada.";
    const response = publicGameState(loaded.state, gameId, message);
    response.feedback = over ? gameSummary(loaded.state) : "";
    return jsonResponse(200, response);
  } catch (error) {
    if (!(error instanceof Error)) console.error("No se pudo recuperar la partida:", error);
    return errorResponse(error, "No se pudo recuperar la partida. Intentá nuevamente.");
  }
}
