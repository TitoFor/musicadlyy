let cachedAccessToken = null;
let tokenExpiresAt = 0;
const TOKEN_SAFETY_MARGIN_SECONDS = 120;
const MARKET = "AR";

function requiredCredentials() {
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("Faltan SPOTIFY_CLIENT_ID o SPOTIFY_CLIENT_SECRET en las variables de entorno.");
  }
  return { clientId, clientSecret };
}

async function authenticate(force = false) {
  const now = Math.floor(Date.now() / 1000);
  if (!force && cachedAccessToken && now < tokenExpiresAt - TOKEN_SAFETY_MARGIN_SECONDS) {
    return cachedAccessToken;
  }

  const { clientId, clientSecret } = requiredCredentials();
  const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const response = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      authorization: `Basic ${credentials}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(12_000),
  });

  if (!response.ok) {
    // Do not include the response body: it is unnecessary for the client and
    // could contain diagnostic information that should remain in server logs.
    throw new Error(`Spotify rechazó la autenticación (HTTP ${response.status}).`);
  }

  const data = await response.json();
  cachedAccessToken = data.access_token;
  tokenExpiresAt = now + Number(data.expires_in || 3600);
  return cachedAccessToken;
}

async function spotifyGet(path, retryAfterUnauthorized = true) {
  const token = await authenticate();
  const response = await fetch(`https://api.spotify.com/v1/${path}`, {
    headers: {
      authorization: `Bearer ${token}`,
      accept: "application/json",
    },
    signal: AbortSignal.timeout(12_000),
  });

  if (response.status === 401 && retryAfterUnauthorized) {
    await authenticate(true);
    return spotifyGet(path, false);
  }

  if (response.status === 429) {
    const retryAfter = response.headers.get("retry-after");
    throw new Error(`Spotify limitó temporalmente las consultas (HTTP 429${retryAfter ? `; Retry-After: ${retryAfter}s` : ""}).`);
  }

  if (!response.ok) {
    throw new Error(`Error consultando Spotify (HTTP ${response.status}) en ${path}.`);
  }

  return response.json();
}

async function mapWithConcurrency(items, concurrency, mapper) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function worker() {
    while (true) {
      const index = nextIndex++;
      if (index >= items.length) return;
      results[index] = await mapper(items[index], index);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()));
  return results;
}

export async function loadArtistAlbums(artistName) {
  const searchParams = new URLSearchParams({ q: artistName, type: "artist", limit: "1" });
  const search = await spotifyGet(`search?${searchParams.toString()}`);
  const artist = search?.artists?.items?.[0];

  if (!artist) {
    return { artist: null, albums: [] };
  }

  const albumParams = new URLSearchParams({
    include_groups: "album,compilation",
    market: MARKET,
    limit: "50",
  });
  const albumList = await spotifyGet(`artists/${encodeURIComponent(artist.id)}/albums?${albumParams.toString()}`);
  const albumItems = albumList?.items || [];

  // Spotify's February 2026 API update removed GET /albums (bulk lookup).
  // Fetch the still-supported GET /albums/{id} endpoint individually, with
  // bounded concurrency to avoid serial latency and excessive parallel calls.
  const albums = await mapWithConcurrency(albumItems, 6, async (albumItem) => {
    const albumData = await spotifyGet(`albums/${encodeURIComponent(albumItem.id)}`);
    const tracks = (albumData?.tracks?.items || []).map((trackItem) => ({
      name: trackItem.name,
      trackNumber: Number(trackItem.track_number),
      duration: Number(trackItem.duration_ms) / 1000,
      features: (trackItem.artists || []).length > 1,
      explicit: Boolean(trackItem.explicit),
    }));

    return {
      name: albumData.name,
      releaseDate: albumData.release_date || "",
      tracks,
    };
  });

  return {
    artist: { id: artist.id, name: artist.name },
    albums: albums.filter((album) => album && album.tracks.length > 0),
  };
}
