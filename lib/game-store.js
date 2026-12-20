import { getStore } from "@netlify/blobs";

const STORE_NAME = "musicadly-games";
const GAME_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days since last activity

function store() {
  // Strong consistency is important: a guess must see the latest saved board.
  return getStore({ name: STORE_NAME, consistency: "strong" });
}

function serializeState(state) {
  return {
    ...state,
    guesses: Array.from(state.guesses || []),
  };
}

function deserializeState(state) {
  if (!state || typeof state !== "object") return null;
  return {
    ...state,
    guesses: Array.isArray(state.guesses) ? state.guesses : [],
  };
}

export async function saveGame(gameId, state, previousRecord = null) {
  const now = Date.now();
  const record = {
    version: 1,
    createdAt: previousRecord?.createdAt || now,
    updatedAt: now,
    expiresAt: now + GAME_TTL_MS,
    state: serializeState(state),
  };
  await store().setJSON(`game:${gameId}`, record);
  return record;
}

export async function loadGame(gameId) {
  const blobStore = store();
  const record = await blobStore.get(`game:${gameId}`, {
    type: "json",
    consistency: "strong",
  });

  if (!record || !record.state) return null;
  if (Number(record.expiresAt || 0) < Date.now()) {
    await blobStore.delete(`game:${gameId}`);
    return null;
  }

  return {
    record,
    state: deserializeState(record.state),
  };
}
