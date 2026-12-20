const MAX_LIVES = 8;
const BOARD_ROWS = 8;

export function createBoard() {
  const empty = () => Array(BOARD_ROWS).fill("_");
  return {
    name: empty(),
    album: empty(),
    trackNo: empty(),
    length: empty(),
    ft: empty(),
    explicit: empty(),
  };
}

function parseReleaseDate(value) {
  if (!value) return Number.MAX_SAFE_INTEGER;
  const text = String(value);
  let normalized = text;
  if (/^\d{4}$/.test(text)) normalized = `${text}-01-01`;
  else if (/^\d{4}-\d{2}$/.test(text)) normalized = `${text}-01`;
  const time = Date.parse(`${normalized}T00:00:00Z`);
  return Number.isNaN(time) ? Number.MAX_SAFE_INTEGER : time;
}

function isPreferredAlbumName(name) {
  if (name == null) return true;
  const lower = name.toLowerCase();
  return !(lower.includes("deluxe") || lower.includes("bonus") || lower.includes("version"));
}

function compareTrackSelection(a, b) {
  const aPreferred = isPreferredAlbumName(a.album.name);
  const bPreferred = isPreferredAlbumName(b.album.name);
  if (aPreferred !== bPreferred) return aPreferred ? -1 : 1;

  const dateComparison = parseReleaseDate(a.album.releaseDate) - parseReleaseDate(b.album.releaseDate);
  if (dateComparison !== 0) return dateComparison;

  const aAlbumName = a.album.name.toLowerCase();
  const bAlbumName = b.album.name.toLowerCase();
  const albumNameComparison = aAlbumName < bAlbumName ? -1 : (aAlbumName > bAlbumName ? 1 : 0);
  if (albumNameComparison !== 0) return albumNameComparison;
  return a.track.trackNumber - b.track.trackNumber;
}

export function createGameState(artist, albums, random = Math.random) {
  const groupedTracks = new Map();

  for (const album of albums) {
    for (const track of album.tracks) {
      const key = track.name.toLowerCase();
      if (!groupedTracks.has(key)) groupedTracks.set(key, []);
      groupedTracks.get(key).push({ track, album });
    }
  }

  const trackLookup = Object.create(null);
  for (const [key, selections] of groupedTracks.entries()) {
    selections.sort(compareTrackSelection);
    if (selections[0]) trackLookup[key] = selections[0];
  }

  const possibleTracks = Object.keys(trackLookup).sort();
  if (possibleTracks.length === 0) return null;

  const chosenKey = possibleTracks[Math.floor(random() * possibleTracks.length)];
  const chosen = trackLookup[chosenKey];

  return {
    artistId: artist.id,
    artistName: artist.name,
    randomAlbum: chosen.album,
    randomTrack: chosen.track,
    board: createBoard(),
    trackLookup,
    possibleTracks,
    guesses: [],
    lives: MAX_LIVES,
    attempts: 0,
    win: false,
  };
}

export function isGameOver(state) {
  return Boolean(state.win || state.lives <= 0);
}

function formatDuration(seconds) {
  const minutes = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${minutes}:${String(secs).padStart(2, "0")}`;
}

export function gameSummary(state) {
  if (state.win) return `Ganaste en ${state.attempts} intentos.`;
  if (state.lives === 0) return `Perdiste. La canción era: ${state.randomTrack.name}.`;
  return `Intentos usados: ${state.attempts}.`;
}

export function processGuess(state, guessInput) {
  if (isGameOver(state)) {
    return { accepted: false, message: "El juego ya ha terminado.", feedback: "" };
  }

  if (typeof guessInput !== "string" || !guessInput.trim()) {
    return { accepted: false, message: "Ingresá un nombre de canción válido.", feedback: "" };
  }

  const guess = guessInput.trim().toLowerCase();
  if (!Object.hasOwn(state.trackLookup, guess)) {
    return { accepted: false, message: "Esta no es una canción válida. Intentá otra vez.", feedback: "" };
  }

  if (state.guesses.includes(guess)) {
    return { accepted: false, message: "Ya intentaste esa canción. Prueba con otra.", feedback: "" };
  }

  state.guesses.push(guess);
  state.lives--;
  state.attempts++;

  const selection = state.trackLookup[guess];
  const guessedTrack = selection.track;
  const guessedAlbum = selection.album;
  const index = state.attempts - 1;
  if (index < 0 || index >= BOARD_ROWS) {
    return { accepted: false, message: "No quedan filas disponibles en el tablero.", feedback: "" };
  }

  state.board.name[index] = guessedTrack.name;

  const guessedReleaseDate = String(guessedAlbum.releaseDate);
  const answerReleaseDate = String(state.randomAlbum.releaseDate);
  const albumComparison = guessedReleaseDate < answerReleaseDate ? -1 : (guessedReleaseDate > answerReleaseDate ? 1 : 0);
  if (albumComparison < 0) state.board.album[index] = `${guessedAlbum.name} ↑`;
  else if (albumComparison > 0) state.board.album[index] = `${guessedAlbum.name} ↓`;
  else state.board.album[index] = `${guessedAlbum.name} ✅`;

  if (guessedTrack.trackNumber < state.randomTrack.trackNumber) {
    state.board.trackNo[index] = `${guessedTrack.trackNumber} ↑`;
  } else if (guessedTrack.trackNumber > state.randomTrack.trackNumber) {
    state.board.trackNo[index] = `${guessedTrack.trackNumber} ↓`;
  } else {
    state.board.trackNo[index] = `${guessedTrack.trackNumber} ✅`;
  }

  if (guessedTrack.duration < state.randomTrack.duration) {
    state.board.length[index] = `${formatDuration(guessedTrack.duration)} ↑`;
  } else if (guessedTrack.duration > state.randomTrack.duration) {
    state.board.length[index] = `${formatDuration(guessedTrack.duration)} ↓`;
  } else {
    state.board.length[index] = `${formatDuration(guessedTrack.duration)} ✅`;
  }

  if (guessedTrack.features && state.randomTrack.features) {
    state.board.ft[index] = "Con colaboraciones ✅";
  } else if (!guessedTrack.features && !state.randomTrack.features) {
    state.board.ft[index] = "Sin colaboraciones ✅";
  } else if (guessedTrack.features) {
    state.board.ft[index] = "Con colaboraciones";
  } else {
    state.board.ft[index] = "Sin colaboraciones";
  }

  if (guessedTrack.explicit && state.randomTrack.explicit) {
    state.board.explicit[index] = "Explícita ✅";
  } else if (!guessedTrack.explicit && !state.randomTrack.explicit) {
    state.board.explicit[index] = "No explícita ✅";
  } else if (guessedTrack.explicit) {
    state.board.explicit[index] = "Explícita";
  } else {
    state.board.explicit[index] = "No explícita";
  }

  if (guessedTrack.name === state.randomTrack.name) state.win = true;

  if (state.win) {
    state.lives = Math.max(state.lives, 0);
    return { accepted: true, message: "¡Correcto! Adivinaste la canción.", feedback: gameSummary(state) };
  }

  if (state.lives === 0) {
    return { accepted: true, message: "Sin intentos restantes.", feedback: gameSummary(state) };
  }

  return {
    accepted: true,
    message: `Sigue intentando. Te quedan ${state.lives} intentos.`,
    feedback: gameSummary(state),
  };
}

export function publicGameState(state, gameId, message = "") {
  const over = isGameOver(state);
  return {
    gameId,
    artistName: state.artistName,
    message,
    board: state.board,
    lives: state.lives,
    attempts: state.attempts,
    win: state.win,
    over,
    possibleTracks: state.possibleTracks,
    answer: over ? state.randomTrack.name : "",
  };
}
