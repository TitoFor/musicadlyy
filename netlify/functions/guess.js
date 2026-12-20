import { jsonResponse, readJson, methodNotAllowed, errorResponse, HttpError, getGameId } from "../../lib/http.js";
import { loadGame, saveGame } from "../../lib/game-store.js";
import { isGameOver, processGuess } from "../../lib/game-logic.js";

export default async function handler(request) {
  if (request.method !== "POST") return methodNotAllowed("POST");

  try {
    const gameId = getGameId(request);
    const loaded = await loadGame(gameId);
    if (!loaded) return jsonResponse(404, { error: "Juego no encontrado o vencido. Iniciá una nueva partida." });

    const body = await readJson(request);
    const result = processGuess(loaded.state, body.guess);
    if (!result.accepted) {
      return jsonResponse(400, { error: result.message });
    }

    await saveGame(gameId, loaded.state, loaded.record);
    const over = isGameOver(loaded.state);
    return jsonResponse(200, {
      message: result.message,
      feedback: result.feedback,
      lives: loaded.state.lives,
      attempts: loaded.state.attempts,
      win: loaded.state.win,
      over,
      answer: over ? loaded.state.randomTrack.name : "",
      board: loaded.state.board,
    });
  } catch (error) {
    if (!(error instanceof HttpError)) console.error("No se pudo procesar el intento:", error);
    return errorResponse(error, "No se pudo procesar el intento. Intentá nuevamente.");
  }
}
