// Axis scales: map data values to a 0..1 position (linear or log10).

function niceStep(span, target) {
  const raw = span / target;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const f = raw / pow;
  return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * pow;
}

export function makeScale(values, log) {
  const vals = values.filter((v) => Number.isFinite(v) && (!log || v > 0));
  let min = Math.min(...vals);
  let max = Math.max(...vals);

  if (log) {
    // Fit the data with a small margin instead of rounding to whole decades,
    // so an axis never wastes a decade of empty space.
    const span = Math.log10(max) - Math.log10(min);
    const lo = Math.log10(min) - span * 0.04;
    const hi = Math.log10(max) + span * 0.04;
    const decades = hi - lo;
    const ticks = [];
    for (let e = Math.floor(lo); e <= Math.ceil(hi); e++) {
      for (const m of decades <= 3.5 ? [1, 2, 5] : [1]) {
        const v = m * 10 ** e;
        if (Math.log10(v) >= lo && Math.log10(v) <= hi) ticks.push(v);
      }
    }
    return {
      log: true,
      min: 10 ** lo,
      max: 10 ** hi,
      ticks: ticks.sort((a, b) => a - b),
      toUnit: (v) => (Math.log10(v) - lo) / (hi - lo),
      fromUnit: (u) => 10 ** (lo + u * (hi - lo)),
    };
  }

  const step = niceStep(max - min, 6);
  min = Math.floor(min / step) * step;
  max = Math.ceil(max / step) * step;
  if (min < 0 && Math.min(...vals) >= 0) min = 0;
  const ticks = [];
  for (let v = min; v <= max + step / 2; v += step) ticks.push(+v.toFixed(10));
  return {
    log: false,
    min,
    max,
    ticks,
    toUnit: (v) => (v - min) / (max - min),
    fromUnit: (u) => min + u * (max - min),
  };
}

export function formatNumber(v, lang, decimals = 0) {
  const locale = lang === "fr" ? "fr-FR" : "en-US";
  const abs = Math.abs(v);
  if (abs >= 1e9) return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(v / 1e9) + (lang === "fr" ? " Md" : " B");
  if (abs >= 1e6) return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(v / 1e6) + " M";
  if (abs < 1 && abs > 0) decimals = Math.max(decimals, 2);
  return new Intl.NumberFormat(locale, { maximumFractionDigits: decimals }).format(v);
}

export function formatTick(v, lang) {
  const locale = lang === "fr" ? "fr-FR" : "en-US";
  if (v >= 1e9) return `${v / 1e9}${lang === "fr" ? " Md" : "B"}`;
  if (v >= 1e6) return `${v / 1e6}M`;
  if (v >= 1e4) return `${v / 1e3}k`;
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(v);
}
