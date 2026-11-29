// Entry point: loads data, builds the day's puzzle and wires up the UI.

import { t, pickLang } from "./i18n.js";
import { buildPuzzle, scaleFor, todayKey, numberForDate, dateForNumber, pointsFor, LAUNCH } from "./puzzle.js";
import { Chart } from "./chart.js";
import { formatNumber } from "./scale.js";
import { getResult, saveResult, getStats, savePref } from "./storage.js";

const COLORS = ["#e2583e", "#2b8fd6", "#2a9d6f", "#d08a12", "#8e5bd0", "#d6457f"];
const $ = (id) => document.getElementById(id);

let data;
let lang = pickLang();
let puzzle;
let chart;
let dateKey;

/* ---------- boot ---------- */

async function init() {
  try {
    const res = await fetch("data/atlas.json");
    data = await res.json();
  } catch (e) {
    $("instructions").textContent = t(lang, "loadError");
    return;
  }

  const requested = new URLSearchParams(location.search).get("d");
  dateKey = clampDate(requested || todayKey());

  wireStaticUi();
  applyLang();
  loadPuzzle(dateKey);
}

function clampDate(key) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return todayKey();
  if (key < LAUNCH) return LAUNCH;
  if (key > todayKey()) return todayKey();
  return key;
}

/* ---------- language & theme ---------- */

function applyLang() {
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-i18n]").forEach((n) => { n.textContent = t(lang, n.dataset.i18n); });
  document.querySelectorAll("[data-lang]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));
  $("instructions").textContent = t(lang, "instructions");
  $("keyboard-help").textContent = t(lang, "keyboard");
  $("btn-submit").textContent = t(lang, "submit");
  $("help-body").innerHTML = t(lang, "help");
}

function wireStaticUi() {
  document.querySelectorAll("[data-lang]").forEach((b) => b.addEventListener("click", () => {
    lang = b.dataset.lang;
    savePref("lang", lang);
    applyLang();
    loadPuzzle(dateKey, { keepPlacements: true });
  }));

  $("btn-theme").addEventListener("click", () => {
    const root = document.documentElement;
    const dark = root.dataset.theme
      ? root.dataset.theme === "dark"
      : matchMedia("(prefers-color-scheme: dark)").matches;
    root.dataset.theme = dark ? "light" : "dark";
    savePref("theme", root.dataset.theme);
  });

  $("btn-help").addEventListener("click", () => $("dlg-help").showModal());
  $("btn-stats").addEventListener("click", showStats);
  $("btn-submit").addEventListener("click", submit);
  $("btn-share").addEventListener("click", share);
  $("btn-prev").addEventListener("click", () => go(-1));
  $("btn-next").addEventListener("click", () => go(1));

  try {
    if (!localStorage.getItem("atlas-points:seen-help")) {
      $("dlg-help").showModal();
      savePref("seen-help", "1");
    }
  } catch (e) { /* ignore */ }
}

function go(delta) {
  const key = clampDate(dateForNumber(numberForDate(dateKey) + delta));
  if (key === dateKey) return;
  dateKey = key;
  const url = new URL(location.href);
  if (key === todayKey()) url.searchParams.delete("d");
  else url.searchParams.set("d", key);
  history.replaceState(null, "", url);
  loadPuzzle(key);
}

/* ---------- puzzle ---------- */

const name = (code) => data.countries[code][lang];

function axis(id) {
  const ind = data.indicators[id];
  return { scale: scaleFor(data, id), label: ind.label[lang], unit: ind.unit[lang] };
}

function truthFor(code) {
  const xs = scaleFor(data, puzzle.x);
  const ys = scaleFor(data, puzzle.y);
  return {
    ux: xs.toUnit(data.indicators[puzzle.x].values[code]),
    uy: ys.toUnit(data.indicators[puzzle.y].values[code]),
  };
}

function loadPuzzle(key, { keepPlacements = false } = {}) {
  const previous = keepPlacements && chart ? chart.placements : null;
  puzzle = buildPuzzle(data, key);

  $("puzzle-title").textContent = t(lang, "puzzle", puzzle.number);
  $("puzzle-date").textContent = new Date(`${key}T12:00:00`).toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", {
    day: "numeric", month: "long", year: "numeric",
  });
  const tag = $("puzzle-difficulty");
  tag.dataset.level = puzzle.difficulty;
  tag.textContent = t(lang, puzzle.difficulty);
  $("btn-prev").disabled = puzzle.number <= 1;
  $("btn-next").disabled = key >= todayKey();

  const colors = {};
  const names = {};
  puzzle.countries.forEach((c, i) => { colors[c] = COLORS[i]; names[c] = name(c); });

  chart?.destroy();
  chart = new Chart($("chart"), {
    x: axis(puzzle.x),
    y: axis(puzzle.y),
    lang,
    logLabel: t(lang, "logScale"),
    colors,
    names,
    onChange: refreshTray,
    onRemoveFocus: (code) => document.querySelector(`.chip[data-code="${code}"]`)?.focus(),
  });
  if (previous) for (const [c, p] of previous) chart.placements.set(c, p);

  const saved = getResult(puzzle.number);
  $("results").hidden = true;
  if (saved) {
    for (const [c, p] of Object.entries(saved.guesses)) chart.placements.set(c, p);
    reveal(saved, false);
  } else {
    chart.drawMarkers();
  }
  buildTray();
  refreshTray();
}

/* ---------- tray (countries waiting to be placed) ---------- */

function buildTray() {
  const tray = $("tray");
  tray.innerHTML = "";
  for (const code of puzzle.countries) {
    const chip = document.createElement("button");
    chip.className = "chip";
    chip.dataset.code = code;
    chip.setAttribute("aria-pressed", "false");
    const iso2 = data.countries[code].iso2.toLowerCase();
    chip.innerHTML = `<span class="swatch" style="background:${chart.opts.colors[code]}"></span>
      <img src="https://flagcdn.com/w40/${iso2}.png" alt="" loading="lazy" onerror="this.remove()">
      <span>${name(code)}</span>`;
    attachChipDrag(chip, code);
    chip.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" || chart.locked) return;
      e.preventDefault();
      const p = chart.placements.get(code) ?? { ux: 0.5, uy: 0.5 };
      chart.place(code, p.ux, p.uy, { focus: true });
    });
    tray.appendChild(chip);
  }
}

function attachChipDrag(chip, code) {
  chip.addEventListener("pointerdown", (e) => {
    if (chart.locked || e.button > 0) return;
    const startX = e.clientX;
    const startY = e.clientY;
    let ghost = null;

    const move = (ev) => {
      if (!ghost && Math.hypot(ev.clientX - startX, ev.clientY - startY) > 6) {
        ghost = chip.cloneNode(true);
        ghost.classList.add("drag-ghost");
        ghost.classList.remove("placed");
        document.body.appendChild(ghost);
      }
      if (ghost) {
        ghost.style.left = `${ev.clientX}px`;
        ghost.style.top = `${ev.clientY}px`;
      }
    };
    const up = (ev) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (ghost) {
        ghost.remove();
        const u = chart.clientToUnit(ev.clientX, ev.clientY);
        if (u) chart.place(code, u.ux, u.uy);
      } else if (ev.type === "pointerup") {
        // simple tap: arm this country, next tap on the chart places it
        chart.setArmed(chart.armed === code ? null : code);
        refreshTray();
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  });
}

function refreshTray() {
  document.querySelectorAll(".chip").forEach((chip) => {
    const code = chip.dataset.code;
    chip.classList.toggle("placed", chart.placements.has(code));
    chip.classList.toggle("locked", chart.locked);
    chip.setAttribute("aria-pressed", String(chart.armed === code));
  });
  const left = puzzle.countries.filter((c) => !chart.placements.has(c)).length;
  $("counter").textContent = chart.locked ? "" : t(lang, "remaining", left);
  $("btn-submit").disabled = left > 0 || chart.locked;
  $("btn-submit").hidden = chart.locked;
}

/* ---------- submit & results ---------- */

function submit() {
  if (chart.locked) return;
  const guesses = Object.fromEntries(chart.placements);
  const points = {};
  for (const code of puzzle.countries) points[code] = pointsFor(guesses[code], truthFor(code));
  const score = Math.round(Object.values(points).reduce((a, b) => a + b, 0) / puzzle.countries.length);
  const result = { guesses, points, score, date: puzzle.date };
  saveResult(puzzle.number, result);
  reveal(result, true);
}

function reveal(result, animate) {
  const truths = new Map(puzzle.countries.map((c) => [c, truthFor(c)]));
  const xv = data.indicators[puzzle.x].values;
  const yv = data.indicators[puzzle.y].values;
  const ghosts = Object.keys(data.countries)
    .filter((c) => xv[c] != null && yv[c] != null && !truths.has(c))
    .map((c) => ({ code: c, name: name(c), ...truthFor(c) }));
  chart.showReveal(truths, ghosts, animate);
  refreshTray();

  const ix = data.indicators[puzzle.x];
  const iy = data.indicators[puzzle.y];
  $("score-value").textContent = result.score;
  $("th-x").textContent = ix.label[lang];
  $("th-y").textContent = iy.label[lang];
  $("results-body").innerHTML = puzzle.countries.map((c) => `
    <tr>
      <td><span class="who"><span class="swatch" style="background:${chart.opts.colors[c]}"></span>${name(c)}</span></td>
      <td>${formatNumber(ix.values[c], lang, ix.decimals)}</td>
      <td>${formatNumber(iy.values[c], lang, iy.decimals)}</td>
      <td>${result.points[c]}</td>
    </tr>`).join("");
  $("sources").innerHTML = `${t(lang, "sources")} : ` + [ix, iy]
    .map((i) => `<a href="${i.source}" target="_blank" rel="noopener">${i.label[lang]}</a> (${t(lang, "year", i.year)})`)
    .join(" · ");
  $("results").hidden = false;
  if (animate) setTimeout(() => $("results").scrollIntoView({ behavior: "smooth", block: "nearest" }), 950);
}

function square(p) {
  return p >= 80 ? "🟩" : p >= 50 ? "🟨" : p >= 20 ? "🟧" : "🟥";
}

async function share() {
  const r = getResult(puzzle.number);
  if (!r) return;
  const url = location.origin + location.pathname;
  const text = `Atlas Points ${t(lang, "puzzle", puzzle.number).replace(/^\S+\s/, "")} — ${r.score}/100\n`
    + puzzle.countries.map((c) => square(r.points[c])).join("") + `\n${url}`;
  try {
    if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ text });
    else {
      await navigator.clipboard.writeText(text);
      toast(t(lang, "copied"));
    }
  } catch (e) { /* user cancelled */ }
}

function showStats() {
  const s = getStats();
  $("stats-body").innerHTML = [
    [s.played, t(lang, "played")],
    [s.average, t(lang, "average")],
    [s.best, t(lang, "best")],
  ].map(([v, l]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join("");
  $("dlg-stats").showModal();
}

function toast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { el.hidden = true; }, 2000);
}

init();
