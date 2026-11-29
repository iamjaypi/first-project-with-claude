// Deterministic daily puzzle: everyone gets the same puzzle on the same date.

import { makeScale } from "./scale.js";

export const LAUNCH = "2026-11-29"; // puzzle #1
export const COUNTRIES_PER_PUZZLE = 6;
const DAY = 86400000;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Local calendar date as YYYY-MM-DD. */
export function todayKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const toUtc = (key) => {
  const [y, m, d] = key.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};

export const numberForDate = (key) => Math.round((toUtc(key) - toUtc(LAUNCH)) / DAY) + 1;

export function dateForNumber(n) {
  return new Date(toUtc(LAUNCH) + (n - 1) * DAY).toISOString().slice(0, 10);
}

/** Mon–Tue easy, Wed–Fri medium, weekend hard. */
function difficultyFor(key) {
  const dow = new Date(toUtc(key)).getUTCDay(); // 0 = Sunday
  if (dow === 1 || dow === 2) return "easy";
  if (dow >= 3 && dow <= 5) return "medium";
  return "hard";
}

const scaleCache = new Map();
export function scaleFor(data, id) {
  if (!scaleCache.has(id)) {
    const ind = data.indicators[id];
    scaleCache.set(id, makeScale(Object.values(ind.values), ind.log));
  }
  return scaleCache.get(id);
}

function indicatorPairs(data) {
  const ids = Object.keys(data.indicators).sort();
  const pairs = [];
  for (let i = 0; i < ids.length; i++)
    for (let j = i + 1; j < ids.length; j++) pairs.push([ids[i], ids[j]]);
  // Fixed seed: the order of pairs never changes, so every pair is used before any repeats.
  return shuffle(pairs, mulberry32(20261129));
}

function poolFor(data, difficulty) {
  const pop = data.indicators.population.values;
  const ranked = Object.keys(pop).sort((a, b) => pop[b] - pop[a]);
  if (difficulty === "easy") return ranked.slice(0, 50);
  if (difficulty === "medium") return ranked.slice(20, 110);
  return ranked.slice(50);
}

export function buildPuzzle(data, key) {
  const n = numberForDate(key);
  const rng = mulberry32(n * 7919 + 17);
  const pairs = indicatorPairs(data);
  let [xId, yId] = pairs[(((n - 1) % pairs.length) + pairs.length) % pairs.length];
  if (rng() < 0.5) [xId, yId] = [yId, xId];

  const difficulty = difficultyFor(key);
  const xs = scaleFor(data, xId);
  const ys = scaleFor(data, yId);
  const xv = data.indicators[xId].values;
  const yv = data.indicators[yId].values;

  const candidates = poolFor(data, difficulty)
    .filter((c) => xv[c] != null && yv[c] != null && data.countries[c])
    .map((c) => ({ code: c, ux: xs.toUnit(xv[c]), uy: ys.toUnit(yv[c]) }))
    .sort((a, b) => a.ux - b.ux);

  // Pick one country per slice of the x range so answers are spread out,
  // and retry until no two answers sit almost on top of each other.
  let best = null;
  for (let attempt = 0; attempt < 60; attempt++) {
    const size = candidates.length / COUNTRIES_PER_PUZZLE;
    const picks = [];
    for (let b = 0; b < COUNTRIES_PER_PUZZLE; b++) {
      const from = Math.floor(b * size);
      const to = Math.max(from + 1, Math.floor((b + 1) * size));
      picks.push(candidates[from + Math.floor(rng() * (to - from))]);
    }
    let minDist = Infinity;
    for (let i = 0; i < picks.length; i++)
      for (let j = i + 1; j < picks.length; j++)
        minDist = Math.min(minDist, Math.hypot(picks[i].ux - picks[j].ux, picks[i].uy - picks[j].uy));
    if (!best || minDist > best.minDist) best = { picks, minDist };
    if (minDist > 0.07) break;
  }

  return {
    number: n,
    date: key,
    difficulty,
    x: xId,
    y: yId,
    countries: shuffle(best.picks.map((p) => p.code), rng),
  };
}

/** Points for one country from the distance between guess and truth (both 0..1). */
export function pointsFor(guess, truth) {
  const d = Math.hypot(guess.ux - truth.ux, guess.uy - truth.uy);
  return Math.round(100 * Math.exp(-((d / 0.2) ** 2)));
}
