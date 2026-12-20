export function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

export async function readJson(request) {
  const contentType = request.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new HttpError(415, "La solicitud debe usar Content-Type application/json.");
  }

  const text = await request.text();
  if (text.length > 16_384) {
    throw new HttpError(413, "La solicitud es demasiado grande.");
  }

  try {
    return JSON.parse(text || "{}");
  } catch {
    throw new HttpError(400, "El cuerpo de la solicitud no contiene JSON válido.");
  }
}

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

export function methodNotAllowed(allowed) {
  return jsonResponse(405, { error: `Método no permitido. Utilizá: ${allowed}.` });
}

export function getGameId(request) {
  const url = new URL(request.url);

  // Primero intenta obtener el ID desde los query parameters.
  const queryId = url.searchParams.get("gameId");

  // También admite el ID dentro de la ruta original de Netlify.
  const pathMatch = url.pathname.match(
    /^\/api\/game\/([0-9a-f-]{36})(?:\/guess)?\/?$/i
  );

  const id = queryId || pathMatch?.[1];

  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
    throw new HttpError(400, "Identificador de partida inválido.");
  }

  return id;
}

export function errorResponse(error, fallbackMessage) {
  if (error instanceof HttpError) {
    return jsonResponse(error.status, { error: error.message });
  }

  // Detailed errors stay in the function logs. Never return Spotify payloads,
  // environment variables, or credential-related details to the browser.
  console.error(fallbackMessage, error);
  return jsonResponse(500, { error: fallbackMessage });
}
