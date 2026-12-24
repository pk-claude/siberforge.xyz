// chart.mjs -- the letter's charts as SVG, and the same SVG as PNG for email.
//
//   mini(spec, pal)    small chart in a card: one series, its high and low, one named line
//   big(spec, pal)     one to three panels on one time axis
//   png(svg, width)    2x PNG, drawn with the Inter files the share card uses
//
// House rules (docs/chart-style.md): one y axis per panel, on the right; straight
// 2px lines; hairline grid; every reference line named; text never in a series color.
import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { ROOT } from '../lib/fred-local.mjs';
import { plain } from './data.mjs';

// Email is always light. The web page passes CSS variables, so it follows the theme.
export const LIGHT = { text: '#131a22', muted: '#56616e', line: '#dde2e8', panel: '#ffffff', ref: '#7b8794', bar: '#b9c2cd', band: '#eceff3', c: ['#2563a8', '#cf4a2a', '#148a72'] };
export const THEME = { text: 'var(--text)', muted: 'var(--muted)', line: 'var(--line)', panel: 'var(--panel)', ref: 'var(--c-ref)', bar: 'var(--bar)', band: 'var(--band)', c: ['var(--c1)', 'var(--c2)', 'var(--c3)'] };

const ms = iso => Date.parse(iso + 'T00:00:00Z');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const esc = s => plain(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n1 = v => Number(v.toFixed(1));
const wide = (s, size) => String(s).length * size * 0.56;           // close enough for Inter
const monthYear = (iso, freq) => `${freq === 'Q' ? 'Q' + Math.ceil(Number(iso.slice(5, 7)) / 3) : MON[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
const text = (x, y, s, { size = 11, fill, anchor = 'start', weight = 400, halo } = {}) =>
  `<text x="${n1(x)}" y="${n1(y)}" style="font-size:${size}px;font-weight:${weight};fill:${fill}${halo ? `;stroke:${halo};stroke-width:3px;stroke-linejoin:round;paint-order:stroke` : ''}" text-anchor="${anchor}">${esc(s)}</text>`;
const rule = (x1, x2, y, c, dash = '') => `<line x1="${n1(x1)}" x2="${n1(x2)}" y1="${n1(y)}" y2="${n1(y)}" style="stroke:${c};stroke-width:1"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
// At most ~260 points, always keeping the last, the highest and the lowest.
const thin = a => {
  const k = Math.ceil(a.length / 260); if (k < 2) return a;
  const v = a.map(o => o.value), hi = v.indexOf(Math.max(...v)), lo = v.indexOf(Math.min(...v));
  return a.filter((o, i) => (a.length - 1 - i) % k === 0 || i === hi || i === lo);
};
const open = (w, h, label) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(label)}" style="font-family:Inter,sans-serif;font-variant-numeric:tabular-nums">`;
// Column with a rounded data end, square at the baseline.
const column = (x, w, y0, y1, fill) => {
  const up = y1 < y0, r = Math.min(3, w / 2, Math.abs(y0 - y1)), s = up ? 1 : -1;
  return `<path d="M${n1(x)} ${n1(y0)}V${n1(y1 + s * r)}Q${n1(x)} ${n1(y1)} ${n1(x + r)} ${n1(y1)}H${n1(x + w - r)}Q${n1(x + w)} ${n1(y1)} ${n1(x + w)} ${n1(y1 + s * r)}V${n1(y0)}Z" style="fill:${fill}"/>`;
};

// spec: { series, from, freq, bars, ref: {v, label}, f, label, ends: [first, last], w, h }
export function mini({ series, from, freq, bars, ref, f, label, ends, w = 264, h = 112 }, pal = LIGHT) {
  const a = thin(series.filter(o => o.date >= from)), v = a.map(o => o.value), T = 17, B = h - 18;
  let lo = Math.min(...v, ref ? ref.v : Infinity), hi = Math.max(...v, ref ? ref.v : -Infinity);
  if (bars && lo > 0 && ref == null) lo = 0;                         // a column always starts at zero
  const pad = (hi - lo) * 0.06 || 1; if (!(bars && lo === 0)) lo -= pad; hi += pad;
  const slot = w / a.length, t0 = ms(a[0].date), t1 = ms(a[a.length - 1].date);
  const X = i => bars ? slot * (i + 0.5) : 5 + (ms(a[i].date) - t0) / (t1 - t0) * (w - 10), Y = q => (bars ? B : B - 13) - (q - lo) / (hi - lo) * ((bars ? B : B - 13) - T);
  const out = [open(w, h, label)], end = a.length - 1;
  const zero = lo < 0 && hi > 0 ? Y(0) : B;
  out.push(rule(0, w, B, pal.line));
  if (ref) out.push(rule(0, w, Y(ref.v), pal.ref, '4 3'));
  if (bars) {
    const bw = Math.min(24, slot - 2);
    a.forEach((o, i) => out.push(column(X(i) - bw / 2, bw, Y(Math.max(lo, 0)), Y(o.value), i === end ? pal.c[0] : pal.bar)));
    if (zero !== B) out.push(rule(0, w, zero, pal.ref));
  } else out.push(`<path d="M${a.map((o, i) => `${n1(X(i))} ${n1(Y(o.value))}`).join('L')}" style="fill:none;stroke:${pal.c[0]};stroke-width:2;stroke-linejoin:round;stroke-linecap:round"/>`);
  // The high and the low of the period, unless that is the latest reading.
  const boxes = [], put = (i, above) => {
    const s = f(a[i].value), W = wide(s, 10.5), x = Math.min(w - W / 2 - 1, Math.max(W / 2 + 1, X(i))), y = above ? Y(a[i].value) - 6 : Y(a[i].value) + 13;
    if (i === end || y > B - 1 || y < 9 || (ref && Math.abs(y - 4 - Y(ref.v)) < 8) || boxes.some(b => Math.abs(b.x - x) < (b.W + W) / 2 + 4 && Math.abs(b.y - y) < 12)) return;
    boxes.push({ x, y, W }); if (!bars) out.push(`<circle cx="${n1(X(i))}" cy="${n1(Y(a[i].value))}" r="2.2" style="fill:${pal.c[0]}"/>`);
    out.push(text(x, y, s, { size: 10.5, fill: pal.muted, anchor: 'middle' }));
  };
  if (ref) { const W = wide(ref.label, 10.5), y = Y(ref.v); boxes.push({ x: w - W / 2, y: y + 12 < B ? y + 12 : y - 5, W }); }
  put(v.indexOf(Math.max(...v)), true); if (!bars) put(v.indexOf(Math.min(...v)), false);
  if (ref) out.push(text(w - 1, boxes[0].y, ref.label, { size: 10.5, fill: pal.muted, anchor: 'end' }));
  if (!bars) out.push(`<circle cx="${n1(X(end))}" cy="${n1(Y(v[end]))}" r="4" style="fill:${pal.c[0]}"/>`);
  out.push(text(0, h - 4, ends ? ends[0] : monthYear(a[0].date, freq), { size: 10.5, fill: pal.muted }), text(w, h - 4, ends ? ends[1] : monthYear(a[end].date, freq), { size: 10.5, fill: pal.muted, anchor: 'end' }));
  return out.join('') + '</svg>';
}

let drawn = 0;
const niceStep = raw => { const p = 10 ** Math.floor(Math.log10(raw)), q = raw / p; return (q <= 1.2 ? 1 : q <= 2.2 ? 2 : q <= 2.8 ? 2.5 : q <= 5.5 ? 5 : 10) * p; };

// spec: { from, to, w, label, rec: [[iso, iso]], panels: [{ title, series: [{ name, data, c, bars, dash }], f, axis, step, h, refs: [{v, label}], min, max, notes: [{ date, text, above, series }] }] }
export function big({ from, to, w = 592, label, rec = [], panels }, pal = LIGHT) {
  const R = 52, all = panels.flatMap(p => p.series.flatMap(s => s.data.filter(o => o.date >= from).map(o => ms(o.date))));
  const t0 = ms(from), t1 = to ? ms(to) : Math.max(...all), PW = w - R, X = t => (t - t0) / (t1 - t0) * PW;
  const out = [], clip = [], id = 'plot' + ++drawn; let y = 0;        // two charts can share a web page
  panels.forEach((p, k) => {
    const H = p.h || (panels.length > 1 ? 150 : 250), named = p.series.length > 1, T = y + (p.title ? 20 : 4) + (named ? 20 : 0) + 6, B = T + H;
    const ss = p.series.map((s, i) => ({ ...s, col: pal[s.c] || pal.c[(s.c || i + 1) - 1], data: thin(s.data.filter(o => o.date >= from && (!to || o.date <= to))) }));
    const v = ss.flatMap(s => s.data.map(o => o.value)).concat((p.refs || []).map(r => r.v)), hasBars = ss.some(s => s.bars);
    let lo = p.min ?? Math.min(...v, hasBars ? 0 : Infinity), hi = p.max ?? Math.max(...v, hasBars ? 0 : -Infinity);
    const st = p.step || niceStep((hi - lo) / (H > 200 ? 5 : 3)); lo = p.min ?? Math.floor(lo / st + 0.02) * st; hi = p.max ?? Math.ceil(hi / st - 0.02) * st;
    const Y = q => B - (q - lo) / (hi - lo) * H;
    if (p.title) out.push(text(0, y + 12, p.title, { size: 13, weight: 600, fill: pal.text }));
    if (named) { let x = 0; const ly = y + (p.title ? 32 : 14); ss.forEach(s => { out.push(`<line x1="${x}" x2="${x + 14}" y1="${ly - 4}" y2="${ly - 4}" style="stroke:${s.col};stroke-width:${s.bars ? 8 : 2.5}"${s.dash ? ' stroke-dasharray="4 3"' : ''}/>`, text(x + 20, ly, s.name, { size: 12, fill: pal.muted })); x += 38 + wide(s.name, 12); }); }
    clip.push(`<clipPath id="${id}-${k}"><rect x="0" y="${n1(T - 1)}" width="${PW + 6}" height="${H + 2}"/></clipPath>`);
    rec.forEach(([a, b]) => { const x1 = Math.max(0, X(ms(a))), x2 = Math.min(PW, X(ms(b))); if (x2 > x1) out.push(`<rect x="${n1(x1)}" y="${n1(T)}" width="${n1(x2 - x1)}" height="${H}" style="fill:${pal.band}"/>`); });
    for (let q = lo; q <= hi + st / 100; q += st) out.push(rule(0, PW, Y(q), Math.abs(q) < st / 100 && lo < 0 ? pal.ref : pal.line), text(PW + 8, Y(q) + 4, (p.axis || p.f)(Math.abs(q) < st / 1000 ? 0 : q), { size: 11, fill: pal.muted }));
    (p.refs || []).forEach(r => out.push(rule(0, PW, Y(r.v), pal.ref, '5 4'), text(r.left ? 4 : PW - 4, Y(r.v) - 5, r.label, { size: 11, fill: pal.muted, anchor: r.left ? 'start' : 'end', halo: pal.panel })));
    out.push(`<g clip-path="url(#${id}-${k})">`);
    ss.forEach(s => {
      if (!s.data.length) return;
      if (s.bars) { const bw = Math.min(24, Math.max(2, PW / s.data.length - 2)); s.data.forEach(o => out.push(column(Math.min(PW - bw, Math.max(0, X(ms(o.date)) - bw / 2)), bw, Y(Math.max(lo, 0)), Y(o.value), s.col))); }
      else out.push(`<path d="M${s.data.map(o => `${n1(X(ms(o.date)))} ${n1(Y(o.value))}`).join('L')}" style="fill:none;stroke:${s.col};stroke-width:2;stroke-linejoin:round;stroke-linecap:round"${s.dash ? ' stroke-dasharray="5 4"' : ''}/>`);
    });
    out.push('</g>');
    ss.filter(s => !s.bars && s.data.length).forEach(s => { const e = s.data[s.data.length - 1]; out.push(`<circle cx="${n1(X(ms(e.date)))}" cy="${n1(Y(e.value))}" r="4" style="fill:${s.col}"/>`); });
    (p.notes || []).forEach(nt => {
      const s = ss[nt.series || 0], o = s.data.filter(q => q.date <= nt.date).pop(); if (!o) throw new Error(`chart note "${nt.text}" has no data point`);
      const x = X(ms(o.date)), yy = Y(o.value), lines = nt.text.split('\n'), W = Math.max(...lines.map(l => wide(l, 11.5))), anchor = x - W / 2 < 0 ? 'start' : x + W / 2 > PW ? 'end' : 'middle', dy = nt.dy || 16;
      const ty = nt.above === false ? yy + dy + 10 : yy - dy - (lines.length - 1) * 14;
      out.push(`<line x1="${n1(x)}" x2="${n1(x)}" y1="${n1(yy + (nt.above === false ? 5 : -5))}" y2="${n1(nt.above === false ? yy + dy - 1 : yy - dy + 4)}" style="stroke:${pal.muted};stroke-width:1"/>`, `<circle cx="${n1(x)}" cy="${n1(yy)}" r="3.5" style="fill:${s.col}"/>`);
      lines.forEach((l, i) => out.push(text(anchor === 'start' ? Math.max(0, x - 4) : anchor === 'end' ? Math.min(PW, x + 4) : x, ty + i * 14, l, { size: 11.5, weight: i ? 400 : 600, fill: i ? pal.muted : pal.text, anchor, halo: pal.panel })));
    });
    if (k === panels.length - 1) {
      const y0 = Number(from.slice(0, 4)), yN = new Date(t1).getUTCFullYear(), span = (t1 - t0) / 31557600000, by = [1, 2, 5, 10].find(q => span / q <= 9) || 10;
      if (span > 2.2) for (let q = y0; q <= yN; q++) { const x = X(Date.UTC(q, 0, 1)); if (q % by === 0 && x >= 0 && x <= PW - 14) out.push(text(x, B + 17, q, { size: 11, fill: pal.muted, anchor: x < 14 ? 'start' : 'middle' })); }
      else for (let t = new Date(t0); t.getTime() <= t1; t.setUTCMonth(t.getUTCMonth() + 3, 1)) { const x = X(t.getTime()); if (x >= 0 && x < PW - 14) out.push(text(x, B + 17, `${MON[t.getUTCMonth()]} ${String(t.getUTCFullYear()).slice(2)}`, { size: 11, fill: pal.muted, anchor: x < 14 ? 'start' : 'middle' })); }
    }
    y = B + (k === panels.length - 1 ? 24 : 18);
  });
  return open(w, y, label) + `<defs>${clip.join('')}</defs>` + out.join('') + '</svg>';
}

const FONT_DIR = path.join(ROOT, 'scripts', 'assets', 'fonts');
const fontFiles = fs.readdirSync(FONT_DIR).filter(x => x.endsWith('.ttf')).map(x => path.join(FONT_DIR, x));
export const png = (svg, width, background = '#ffffff') => new Resvg(svg, { background, font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Inter' }, fitTo: { mode: 'width', value: width * 2 } }).render().asPng();
