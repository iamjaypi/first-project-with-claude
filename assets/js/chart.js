// SVG scatter chart with draggable country markers.

import { formatTick } from "./scale.js";

const NS = "http://www.w3.org/2000/svg";
const M = { top: 46, right: 24, bottom: 62, left: 56 };

function el(name, attrs = {}, parent) {
  const node = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (parent) parent.appendChild(node);
  return node;
}

const clamp01 = (v) => Math.min(1, Math.max(0, v));

export class Chart {
  /**
   * @param {HTMLElement} container
   * @param {object} opts { x, y: { scale, label, unit }, lang, logLabel, colors, names, onChange }
   */
  constructor(container, opts) {
    this.container = container;
    this.opts = opts;
    this.placements = new Map(); // code -> { ux, uy }
    this.armed = null;           // code waiting for a click on the plot
    this.locked = false;
    this.reveal = null;          // { truths: Map, ghosts: [] }
    this.render();
    this._onResize = () => {
      clearTimeout(this._rt);
      this._rt = setTimeout(() => this.render(), 120);
    };
    window.addEventListener("resize", this._onResize);
  }

  destroy() {
    window.removeEventListener("resize", this._onResize);
    this.container.innerHTML = "";
  }

  /* ---------- geometry ---------- */

  get plotW() { return this.W - M.left - M.right; }
  get plotH() { return this.H - M.top - M.bottom; }
  px(ux) { return M.left + ux * this.plotW; }
  py(uy) { return M.top + (1 - uy) * this.plotH; }

  /** Client (screen) coordinates to unit coordinates, or null if outside the plot. */
  clientToUnit(clientX, clientY, clampInside = false) {
    const pt = this.svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const p = pt.matrixTransform(this.svg.getScreenCTM().inverse());
    const ux = (p.x - M.left) / this.plotW;
    const uy = 1 - (p.y - M.top) / this.plotH;
    if (clampInside) return { ux: clamp01(ux), uy: clamp01(uy) };
    if (ux < -0.02 || ux > 1.02 || uy < -0.02 || uy > 1.02) return null;
    return { ux: clamp01(ux), uy: clamp01(uy) };
  }

  /* ---------- drawing ---------- */

  render() {
    const width = Math.max(300, this.container.clientWidth || 800);
    this.W = width;
    this.H = Math.round(Math.min(560, Math.max(340, width * 0.62)));
    this.container.innerHTML = "";

    const svg = el("svg", {
      viewBox: `0 0 ${this.W} ${this.H}`,
      role: "img",
      "aria-label": `${this.opts.y.label} / ${this.opts.x.label}`,
    });
    this.svg = svg;
    this.container.appendChild(svg);

    const { x, y } = this.opts;

    el("rect", { class: "plot-bg drop-target", x: M.left, y: M.top, width: this.plotW, height: this.plotH, rx: 6 }, svg);

    // grid + ticks
    const grid = el("g", { class: "grid" }, svg);
    const ticks = el("g", { class: "tick" }, svg);
    const compactX = this.W < 520;
    x.scale.ticks.forEach((v, i) => {
      const X = this.px(x.scale.toUnit(v));
      el("line", { x1: X, x2: X, y1: M.top, y2: M.top + this.plotH }, grid);
      // On narrow screens, skip in-between log ticks (2, 5) to avoid overlaps.
      if (compactX && x.scale.log && !Number.isInteger(Math.log10(v))) return;
      if (compactX && !x.scale.log && x.scale.ticks.length > 6 && i % 2) return;
      el("text", { x: X, y: M.top + this.plotH + 18, "text-anchor": "middle" }, ticks).textContent = formatTick(v, this.opts.lang);
    });
    y.scale.ticks.forEach((v) => {
      const Y = this.py(y.scale.toUnit(v));
      el("line", { x1: M.left, x2: M.left + this.plotW, y1: Y, y2: Y }, grid);
      el("text", { x: M.left - 8, y: Y + 4, "text-anchor": "end" }, ticks).textContent = formatTick(v, this.opts.lang);
    });
    el("rect", { class: "plot-frame", x: M.left, y: M.top, width: this.plotW, height: this.plotH, rx: 6 }, svg);

    // axis titles
    const yt = el("text", { class: "axis-title", x: M.left - 40, y: 22 }, svg);
    yt.textContent = `↑ ${y.label} `;
    el("tspan", { class: "axis-unit" }, yt).textContent = `(${y.unit}${y.scale.log ? ` · ${this.opts.logLabel}` : ""})`;

    const xt = el("text", { class: "axis-title", x: M.left + this.plotW, y: this.H - 12, "text-anchor": "end" }, svg);
    xt.textContent = `${x.label} `;
    el("tspan", { class: "axis-unit" }, xt).textContent = `(${x.unit}${x.scale.log ? ` · ${this.opts.logLabel}` : ""}) →`;

    this.ghostLayer = el("g", {}, svg);
    this.lineLayer = el("g", {}, svg);
    this.markerLayer = el("g", {}, svg);

    svg.addEventListener("click", (e) => {
      if (this.locked || !this.armed) return;
      const u = this.clientToUnit(e.clientX, e.clientY);
      if (!u) return;
      const code = this.armed;
      this.armed = null;
      this.place(code, u.ux, u.uy, { focus: true });
    });

    this.drawMarkers();
    if (this.reveal) this.drawReveal(false);
  }

  setArmed(code) {
    this.armed = code;
    this.container.classList.toggle("is-selecting", !!code);
  }

  place(code, ux, uy, { focus = false } = {}) {
    this.placements.set(code, { ux: clamp01(ux), uy: clamp01(uy) });
    this.setArmed(null);
    this.drawMarkers();
    this.opts.onChange?.();
    if (focus) this.markerLayer.querySelector(`[data-code="${code}"]`)?.focus();
  }

  remove(code) {
    this.placements.delete(code);
    this.drawMarkers();
    this.opts.onChange?.();
  }

  makeMarker(code, ux, uy, { interactive, faded = false } = {}) {
    const g = el("g", { class: "marker", "data-code": code });
    const X = this.px(ux);
    const Y = this.py(uy);
    g.setAttribute("transform", `translate(${X} ${Y})`);
    el("circle", { class: "halo", r: 16 }, g);
    el("circle", {
      r: 8,
      fill: this.opts.colors[code],
      stroke: "var(--surface)",
      "stroke-width": 2.5,
      class: faded ? "guess-dot" : "",
    }, g);
    if (!faded) {
      const right = X > M.left + this.plotW - 110;
      el("text", { x: right ? -13 : 13, y: 4, "text-anchor": right ? "end" : "start" }, g)
        .textContent = this.opts.names[code];
    }
    if (interactive) this.makeDraggable(g, code);
    else g.classList.add("locked");
    return g;
  }

  drawMarkers() {
    this.markerLayer.innerHTML = "";
    if (this.reveal) return;
    for (const [code, p] of this.placements) {
      this.markerLayer.appendChild(this.makeMarker(code, p.ux, p.uy, { interactive: !this.locked }));
    }
  }

  makeDraggable(g, code) {
    g.setAttribute("tabindex", "0");
    g.setAttribute("role", "button");
    g.setAttribute("aria-label", this.opts.names[code]);

    g.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      g.setPointerCapture(e.pointerId);
      g.classList.add("dragging");
      this.markerLayer.appendChild(g); // bring to front
      const move = (ev) => {
        const u = this.clientToUnit(ev.clientX, ev.clientY, true);
        this.placements.set(code, u);
        g.setAttribute("transform", `translate(${this.px(u.ux)} ${this.py(u.uy)})`);
      };
      const up = () => {
        g.removeEventListener("pointermove", move);
        g.removeEventListener("pointerup", up);
        g.removeEventListener("pointercancel", up);
        this.drawMarkers();
        this.opts.onChange?.();
      };
      g.addEventListener("pointermove", move);
      g.addEventListener("pointerup", up);
      g.addEventListener("pointercancel", up);
    });
    g.addEventListener("click", (e) => e.stopPropagation());

    g.addEventListener("keydown", (e) => {
      const p = this.placements.get(code);
      if (!p) return;
      const step = e.shiftKey ? 0.05 : 0.01;
      const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
      if (moves[e.key]) {
        e.preventDefault();
        this.place(code, p.ux + moves[e.key][0], p.uy + moves[e.key][1], { focus: true });
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        this.remove(code);
        this.opts.onRemoveFocus?.(code);
      }
    });
  }

  /** If a label would run into a neighbour on its right, put it on the left of its dot. */
  avoidLabelOverlap(points) {
    points.sort((a, b) => a.X - b.X);
    for (let i = 0; i < points.length; i++) {
      const label = points[i].m.querySelector("text");
      if (!label || label.getAttribute("text-anchor") === "end") continue;
      const width = label.getComputedTextLength?.() || 100;
      const clash = points.some((q, j) => j !== i && q.X >= points[i].X
        && q.X - points[i].X < width + 24 && Math.abs(q.Y - points[i].Y) < 16);
      if (clash && points[i].X - M.left > width + 16) {
        label.setAttribute("x", -13);
        label.setAttribute("text-anchor", "end");
      }
    }
  }

  /* ---------- reveal ---------- */

  /**
   * @param {Map<string,{ux,uy}>} truths
   * @param {{code,ux,uy,name}[]} ghosts other countries shown faintly
   */
  showReveal(truths, ghosts, animate = true) {
    this.locked = true;
    this.reveal = { truths, ghosts };
    this.drawMarkers();
    this.drawReveal(animate);
  }

  drawReveal(animate) {
    const { truths, ghosts } = this.reveal;
    this.ghostLayer.innerHTML = "";
    this.lineLayer.innerHTML = "";
    this.markerLayer.innerHTML = "";

    for (const g of ghosts) {
      const c = el("circle", { class: "ghost-dot", cx: this.px(g.ux), cy: this.py(g.uy), r: 3.5 }, this.ghostLayer);
      el("title", {}, c).textContent = g.name;
    }

    const items = [];
    for (const [code, truth] of truths) {
      const guess = this.placements.get(code) ?? truth;
      const line = el("line", {
        class: "error-line",
        stroke: this.opts.colors[code],
        x1: this.px(guess.ux), y1: this.py(guess.uy),
        x2: this.px(guess.ux), y2: this.py(guess.uy),
      }, this.lineLayer);
      this.markerLayer.appendChild(this.makeMarker(code, guess.ux, guess.uy, { interactive: false, faded: true }));
      const m = this.makeMarker(code, guess.ux, guess.uy, { interactive: false });
      this.markerLayer.appendChild(m);
      items.push({ guess, truth, line, m });
    }
    this.avoidLabelOverlap(items.map(({ truth, m }) => ({ X: this.px(truth.ux), Y: this.py(truth.uy), m })));

    const setT = (t) => {
      for (const { guess, truth, line, m } of items) {
        const ux = guess.ux + (truth.ux - guess.ux) * t;
        const uy = guess.uy + (truth.uy - guess.uy) * t;
        m.setAttribute("transform", `translate(${this.px(ux)} ${this.py(uy)})`);
        line.setAttribute("x2", this.px(ux));
        line.setAttribute("y2", this.py(uy));
      }
    };

    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!animate || reduced) return setT(1);
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / 900);
      setT(1 - (1 - t) ** 3);
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}
