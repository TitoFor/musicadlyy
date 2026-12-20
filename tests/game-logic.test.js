import test from "node:test";
import assert from "node:assert/strict";
import {
  createGameState,
  processGuess,
  isGameOver,
  publicGameState,
  gameSummary,
} from "../lib/game-logic.js";

function sampleAlbums() {
  return [
    {
      name: "Album 2020",
      releaseDate: "2020-01-01",
      tracks: [
        { name: "Zeta", trackNumber: 2, duration: 200, features: true, explicit: false },
        { name: "Alpha", trackNumber: 1, duration: 180, features: false, explicit: false },
      ],
    },
    {
      name: "Album 2018 Deluxe",
      releaseDate: "2018-01-01",
      tracks: [
        { name: "Alpha", trackNumber: 3, duration: 181, features: true, explicit: true },
      ],
    },
    {
      name: "Album 2018",
      releaseDate: "2018-01-01",
      tracks: [
        { name: "Alpha", trackNumber: 4, duration: 182, features: false, explicit: false },
      ],
    },
  ];
}

function makeState(random = () => 0) {
  return createGameState({ id: "artist-id", name: "Test Artist" }, sampleAlbums(), random);
}

test("creates a game with sorted unique track suggestions and eight lives", () => {
  const state = makeState();
  assert.deepEqual(state.possibleTracks, ["alpha", "zeta"]);
  assert.equal(state.lives, 8);
  assert.equal(state.attempts, 0);
  assert.equal(state.artistName, "Test Artist");
  assert.equal(state.randomTrack.name, "Alpha");
  // Duplicate tracks prefer the earliest non-deluxe album, as in the Java version.
  assert.equal(state.trackLookup.alpha.album.name, "Album 2018");
});

test("rejects invalid guesses without changing the game", () => {
  const state = makeState();
  const result = processGuess(state, "not a song");
  assert.equal(result.accepted, false);
  assert.equal(state.lives, 8);
  assert.equal(state.attempts, 0);
  assert.equal(state.guesses.length, 0);
});

test("valid wrong guess updates the board and consumes one life", () => {
  const state = makeState();
  const result = processGuess(state, "Zeta");
  assert.equal(result.accepted, true);
  assert.equal(state.lives, 7);
  assert.equal(state.attempts, 1);
  assert.equal(state.board.name[0], "Zeta");
  assert.match(state.board.trackNo[0], /2/);
  assert.equal(isGameOver(state), false);
});

test("correct guess ends the game and reports a win", () => {
  const state = makeState();
  const result = processGuess(state, "Alpha");
  assert.equal(result.accepted, true);
  assert.equal(state.win, true);
  assert.equal(isGameOver(state), true);
  assert.equal(result.message, "¡Correcto! Adivinaste la canción.");
  assert.match(gameSummary(state), /Ganaste en 1 intentos/);
});

test("public response does not reveal the answer before the game ends", () => {
  const state = makeState();
  const response = publicGameState(state, "00000000-0000-4000-8000-000000000000", "ok");
  assert.equal(response.answer, "");
  assert.equal(response.gameId, "00000000-0000-4000-8000-000000000000");
  assert.deepEqual(response.possibleTracks, ["alpha", "zeta"]);
});
