// Per-browser storage of results. Every access is guarded: storage can be
// unavailable (private mode, blocked cookies) and the game must still work.

const KEY = "atlas-points:results:v1";

function readAll() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch (e) {
    return {};
  }
}

export function getResult(number) {
  return readAll()[number] ?? null;
}

export function saveResult(number, result) {
  try {
    const all = readAll();
    all[number] = result;
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch (e) { /* storage unavailable */ }
}

export function getStats() {
  const scores = Object.values(readAll()).map((r) => r.score);
  return {
    played: scores.length,
    average: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0,
    best: scores.length ? Math.max(...scores) : 0,
  };
}

export function savePref(name, value) {
  try { localStorage.setItem(`atlas-points:${name}`, value); } catch (e) { /* ignore */ }
}
