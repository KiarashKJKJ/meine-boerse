// Jede Aktie ist ein Unikat: das Logo ihrer Firma in einem eigenen Kästchen, dazu eine eigene Farbe. Die Logos gehören den Firmen. Darum stehen sie
// nicht hier: Die App holt sie sich verschlüsselt (werkzeuge/logos.py, logosHolen in app.js) und setzt sie mit echteLogos ein. Bis dahin, und falls
// das nicht klappt, stehen diese selbst gezeichneten Zeichen da.
import { svg } from "./ansicht.js";

const W = "#fff", stern = (x, y, r) => `M${x} ${y - r}c${r * 0.12} ${r * 0.62} ${r * 0.36} ${r * 0.86} ${r} ${r}c${-r * 0.64} ${r * 0.14} ${-r * 0.88} ${r * 0.38} ${-r} ${r}c${-r * 0.12} ${-r * 0.62} ${-r * 0.36} ${-r * 0.86} ${-r} ${-r}c${r * 0.64} ${-r * 0.14} ${r * 0.88} ${-r * 0.38} ${r} ${-r}Z`;
const kasten = (x, y, width, height, rx, fill, dazu) => ["rect", { x, y, width, height, rx, fill, ...dazu }];
const flaeche = (d, fill, dazu) => ["path", { d, fill, ...dazu }];
const linie = (d, stroke, breite, dazu) => ["path", { d, fill: "none", stroke, "stroke-width": breite, "stroke-linecap": "round", "stroke-linejoin": "round", ...dazu }];
const kreis = (cx, cy, r, fill, dazu) => ["circle", { cx, cy, r, fill, ...dazu }];

/** Je Aktie: was zu sehen ist, die Farbe für Licht und Balken, der Verlauf (A oben, B unten) und die Teile auf 48 × 48. „A“ steht für den Verlauf. */
export const WAPPEN = {
  NVDA: { was: "KI-Chip", farbe: "#a6e83a", verlauf: ["#c3f757", "#63ad12"], teile: [
    ...[14.2, 22.2, 30.2].flatMap((x) => [kasten(x, 2.5, 3.6, 43, 1.8, "#6d9c22"), kasten(2.5, x, 43, 3.6, 1.8, "#6d9c22")]),
    kasten(7, 7, 34, 34, 9, "A"), kasten(12.2, 12.2, 23.6, 23.6, 5.5, "#14290a"), flaeche(stern(24, 24, 9.6), "#d3ff74")] },
  AAPL: { was: "Apfel", farbe: "#fff0d2", verlauf: ["#fffdf4", "#ffe3b0"], teile: [
    flaeche("M24 13.2c-2.6-2-6-2.8-9.2-1.8C8.4 13.4 5 19.6 5.8 26.6c.8 8 6.2 17 12.6 17 2.2 0 3.6-.9 5.6-.9s3.4.9 5.6.9c6.4 0 11.8-9 12.6-17 .8-7-2.6-13.2-9-15.2-3.2-1-6.6-.2-9.2 1.8Z", "#e8434b"),
    flaeche("M24 17.3c-2.4-1.9-5.2-2.5-7.8-1.7-4.7 1.5-7.1 5.9-6.5 11 .7 6.4 4.8 13.1 9.2 13.1 1.8 0 3-.8 5.1-.8s3.3.8 5.1.8c4.4 0 8.5-6.7 9.2-13.1.6-5.1-1.8-9.5-6.5-11-2.6-.8-5.4-.2-7.8 1.7Z", "A"),
    linie("M24 13.8c0-3.2-.5-5.6-1.9-7.8", "#8a5a34", 2.8), flaeche("M24.3 9.9C25 5.2 29.2 2.3 35 2.7c-.3 5-4.7 8.2-10.7 7.2Z", "#6fd052"),
    ...[-1, 1].map((x) => flaeche("M0-4.2C2-1.8 2.2 0 2.2 1.1a2.2 2.2 0 0 1-4.4 0C-2.2 0-2-1.8 0-4.2Z", "#5b3420", { transform: `translate(${24 + 3.8 * x} 27.8) rotate(${-14 * x})` }))] },
  MSFT: { was: "Programmfenster", farbe: "#45bbff", verlauf: ["#7fd6ff", "#1480dd"], teile: [
    kasten(3.5, 6.5, 41, 35, 7.5, "A"), flaeche("M11 6.5h26a7.5 7.5 0 0 1 7.5 7.5v2.8h-41V14A7.5 7.5 0 0 1 11 6.5Z", "#0a4b8f", { opacity: 0.62 }),
    kreis(10.5, 11.8, 1.7, W), kreis(16, 11.8, 1.7, W), kreis(21.5, 11.8, 1.7, W), linie("m12.5 23 5.5 5-5.5 5M23.5 34H33", W, 3.4)] },
  GOOGL: { was: "Lupe", farbe: "#ffdf4f", verlauf: ["#ffef8a", "#f5b800"], teile: [
    linie("m32 32 9.3 9.3", "#c98a00", 8.4), kreis(20.5, 20.5, 13.8, "rgb(255 246 190 / .2)", { stroke: "A", "stroke-width": 6.6 }), linie("M12.9 19.4c.4-3.4 2.7-6 5.9-6.7", W, 2.7)] },
  AMZN: { was: "Paket", farbe: "#ffab40", verlauf: ["#ffb54d", "#f58a12"], teile: [
    flaeche("M24 3.8 43 13.6 24 23.6 5 13.6Z", "#ffd79a"), flaeche("M5 13.6 24 23.6v20.8L6.8 35.4A3.4 3.4 0 0 1 5 32.4Z", "A"), flaeche("M43 13.6 24 23.6v20.8l17.2-9a3.4 3.4 0 0 0 1.8-3Z", "#cc6a08"),
    flaeche("M18.8 6.5 37.8 16.4v7.8l-5.4 2.8v-7.8L13.4 9.3Z", "#fff4e0")] },
  META: { was: "Sprechblase", farbe: "#5b8dff", verlauf: ["#8fbcff", "#2354ee"], teile: [
    flaeche("M16.5 5.5h15a13 13 0 0 1 13 13v4.5a13 13 0 0 1-13 13H23l-8.7 7a1.6 1.6 0 0 1-2.6-1.3v-6.6A13 13 0 0 1 3.5 23v-4.5a13 13 0 0 1 13-13Z", "A"),
    flaeche("M24 31c-1.3-1-9.6-6.2-9.6-12.3a5.5 5.5 0 0 1 9.6-3.6 5.5 5.5 0 0 1 9.6 3.6C33.6 24.8 25.3 30 24 31Z", W)] },
  AVGO: { was: "Funk-Chip", farbe: "#e06bff", verlauf: ["#ef9bff", "#9a22d6"], teile: [
    flaeche("M16.9 6h14.2L42 16.9v14.2L31.1 42H16.9L6 31.1V16.9Z", "A", { stroke: "A", "stroke-width": 4.4, "stroke-linejoin": "round" }),
    linie("M12.8 20.8a15.9 15.9 0 0 1 22.4 0M18 27a8.5 8.5 0 0 1 12 0", W, 3.7), kreis(24, 33.6, 2.9, W)] },
  TSLA: { was: "Elektroauto", farbe: "#a9c8df", verlauf: ["#dcebf6", "#6f91ae"], teile: [
    kasten(6, 34, 8.5, 9.5, 3, "#46545f"), kasten(33.5, 34, 8.5, 9.5, 3, "#46545f"),
    flaeche("M14.6 6.5h18.8a4.4 4.4 0 0 1 4.1 2.8l3.8 10.2a7.4 7.4 0 0 1 3.7 6.4v9.6a3.5 3.5 0 0 1-3.5 3.5h-35A3.5 3.5 0 0 1 3 35.5v-9.6a7.4 7.4 0 0 1 3.7-6.4l3.8-10.2a4.4 4.4 0 0 1 4.1-2.8Z", "A"),
    flaeche("M15.9 10.3h16.2c.8 0 1.5.5 1.8 1.2l2.6 7a1.1 1.1 0 0 1-1 1.5h-23a1.1 1.1 0 0 1-1-1.5l2.6-7c.3-.7 1-1.2 1.8-1.2Z", "#14222d"),
    kreis(10.8, 28, 2.9, W), kreis(37.2, 28, 2.9, W), flaeche("m26.3 22.3-6.6 8.3h4.1l-1.9 6 6.8-8.7h-4.1Z", "#ffe14d", { stroke: "#ffe14d", "stroke-width": 1, "stroke-linejoin": "round" })] },
  ORCL: { was: "Datenbank", farbe: "#c96a55", verlauf: ["#e98b72", "#96402d"], teile: [
    flaeche("M5.5 12v24.5c0 4.3 8.3 7.7 18.5 7.7s18.5-3.4 18.5-7.7V12Z", "A"), ["ellipse", { cx: 24, cy: 12, rx: 18.5, ry: 7.9, fill: "#ffc9b9" }],
    flaeche(["M5.5 19.6c0 4.3 8.3 7.7 18.5 7.7s18.5-3.4 18.5-7.7", "M5.5 28c0 4.3 8.3 7.7 18.5 7.7s18.5-3.4 18.5-7.7"].map((d) => `${d}v2.5c0 4.3-8.3 7.7-18.5 7.7s-18.5-3.4-18.5-7.7Z`).join(""), "#ffe1d8")] },
  NFLX: { was: "Popcorn", farbe: "#ff4552", verlauf: ["#ff5a66", "#d3101f"], teile: [
    ...[[12.3, 14.8, 5.8], [35.7, 14.8, 5.8], [19, 10.2, 6.6], [29, 10.2, 6.6]].map(([x, y, r]) => kreis(x, y, r, "#ffe6a6")), kreis(24, 15.5, 7, "#fff3cf"),
    flaeche("M8.5 18.5h31L36 41.5a3.4 3.4 0 0 1-3.4 2.9H15.4a3.4 3.4 0 0 1-3.4-2.9Z", W), flaeche("M8.5 18.5h6.6l2.7 25.9h-2.4a3.4 3.4 0 0 1-3.4-2.9ZM20.9 18.5h6.2l-.8 25.9h-4.6ZM32.9 18.5h6.6L36 41.5a3.4 3.4 0 0 1-3.4 2.9h-2.4Z", "A")] },
  AMD: { was: "Spiele-Controller", farbe: "#ff7f3a", verlauf: ["#434c54", "#191e22"], teile: [
    flaeche("M15 11.5h18a11 11 0 0 1 10.6 8.2l2 9.8c1 5-1.6 9-5.4 9-2.6 0-4.4-1.4-6-3.6l-2-2.7a3 3 0 0 0-2.4-1.2H18.2a3 3 0 0 0-2.4 1.2l-2 2.7c-1.6 2.2-3.4 3.6-6 3.6-3.8 0-6.4-4-5.4-9l2-9.8A11 11 0 0 1 15 11.5Z", "A", { stroke: "#ff8a45", "stroke-width": 2.6, "stroke-linejoin": "round" }),
    linie("M14.8 17v8.4M10.6 21.2H19", "#ffe3d2", 3.3), ...[[33.2, 17.3], [33.2, 25.1], [29.3, 21.2], [37.1, 21.2]].map(([x, y]) => kreis(x, y, 2.2, "#ff8a45"))] },
  PLTR: { was: "Kristallkugel", farbe: "#b592ff", verlauf: ["#d9c5ff", "#5a2bc9"], teile: [
    flaeche("M13.5 33h21l4.4 8.6a2 2 0 0 1-1.8 2.9H10.9a2 2 0 0 1-1.8-2.9Z", "#e3b04b"), kreis(24, 20, 16.8, "A"), flaeche(stern(25, 21, 8.2), W), linie("M12.6 18.3c.6-3.9 2.9-6.9 6.3-8.3", W, 2.5, { opacity: 0.85 })] },
  MU: { was: "Speicher", farbe: "#38dff0", verlauf: ["#7df3ff", "#0c93b3"], teile: [["g", { transform: "rotate(-24 24 24)" },
    flaeche("M4 11.5h40a2.5 2.5 0 0 1 2.5 2.5v4.3a3.3 3.3 0 0 0 0 6.6v8.6a2.5 2.5 0 0 1-2.5 2.5H28.6v-2.6a2.2 2.2 0 0 0-4.4 0V36H4a2.5 2.5 0 0 1-2.5-2.5v-8.6a3.3 3.3 0 0 0 0-6.6V14A2.5 2.5 0 0 1 4 11.5Z", "A"),
    ...[7.5, 19.7, 31.9].map((x) => kasten(x, 15.5, 8.6, 10.5, 2, "#05303b")), ...[6.5, 11, 15.5, 32, 36.5, 41].map((x) => kasten(x - 1.2, 30, 2.6, 6, 0.8, "#ffe08a"))]] },
  LLY: { was: "Kapsel", farbe: "#ff97cb", verlauf: ["#ffa9d6", "#ee4d9d"], teile: [["g", { transform: "rotate(-45 24 24)" },
    flaeche("M12.2 13.8H24v20.4H12.2a10.2 10.2 0 0 1 0-20.4Z", "A"), flaeche("M24 13.8h11.8a10.2 10.2 0 0 1 0 20.4H24Z", "#fdf6fa"), linie("M12.5 18.7h7M28.5 18.7h7", W, 2.7, { opacity: 0.8 }), kasten(22.9, 13.8, 2.2, 20.4, 0, "#d23d86")]] },
  JPM: { was: "Bank", farbe: "#d9b58c", verlauf: ["#f6dfc0", "#b38453"], teile: [
    flaeche("M24 5.5 42.5 15.8v2.7h-37v-2.7Z", "A", { stroke: "A", "stroke-width": 3, "stroke-linejoin": "round" }), ...[8.3, 17.2, 26.1, 35].map((x) => kasten(x - 0.6, 21.3, 5.9, 15.5, 1.3, "A")),
    kasten(4, 38, 40, 6, 2, "A"), kreis(24, 13.2, 2.7, "#6b4a28")] },
  DIS: { was: "Märchenschloss", farbe: "#6f63ff", verlauf: ["#a29bff", "#3d31cc"], teile: [
    kasten(5.2, 21, 10.2, 23, 1.8, "A"), kasten(32.6, 21, 10.2, 23, 1.8, "A"), kasten(12, 26, 24, 18, 1, "A"), kasten(18.3, 14.5, 11.4, 16, 1.2, "A"),
    ...["M10.3 9.5 16.3 20.5h-12Z", "M37.7 9.5l6 11h-12Z", "M24 3l6.7 11.5H17.3Z"].map((d) => flaeche(d, "#ffd166", { stroke: "#ffd166", "stroke-width": 1.8, "stroke-linejoin": "round" })),
    flaeche("M19.5 44.2V38a4.5 4.5 0 0 1 9 0v6.2Z", "#2a2392"), ...[[10.3, 27.5], [37.7, 27.5], [24, 21.5]].map(([x, y]) => kasten(x - 1.5, y - 2, 3, 5, 1.5, "#ffe9a8"))] },
};

const teil = (id, [name, attribute, ...kinder]) => svg(name, Object.fromEntries(Object.entries(attribute).map(([k, v]) => [k, v === "A" ? `url(#${id})` : v])), ...kinder.map((k) => teil(id, k)));

/** Alle Bilder stehen einmal unsichtbar in der Seite, jedes Zeichen verweist nur darauf. */
let vorrat = null;
const malen = () => Object.entries(WAPPEN).flatMap(([s, { verlauf: [a, b], verlaeufe = [], teile }]) => [
  svg("linearGradient", { id: `verlauf-${s}`, x1: 0, y1: 0, x2: 0.35, y2: 1 }, svg("stop", { offset: 0, "stop-color": a }), svg("stop", { offset: 1, "stop-color": b })),
  ...verlaeufe.map((v) => teil("", v)), svg("symbol", { id: `wappen-${s}`, viewBox: "0 0 48 48" }, ...teile.map((t) => teil(`verlauf-${s}`, t)))]);
function anlegen() {
  vorrat = svg("svg", { class: "wappenvorrat", "aria-hidden": "true" }, ...malen());
  document.body.prepend(vorrat);
}

/** Die echten Logos einsetzen: je Aktie Farbe, Verlauf und Teile wie oben. Was schon auf der Seite steht, zeigt sie sofort, denn es verweist nur auf den Vorrat. */
export function echteLogos(bilder) {
  for (const [s, bild] of Object.entries(bilder || {})) if (WAPPEN[s] && bild.teile) Object.assign(WAPPEN[s], bild);
  vorrat?.replaceChildren(...malen());
}

/** Das Zeichen einer Aktie, ohne Kürzel keins. Ist eine neu dazugekommen und noch nicht gezeichnet, steht da ein Kreis mit ihrem ersten Buchstaben. */
export function wappen(s, klasse = "") {
  if (!s) return null;
  if (!vorrat?.isConnected) anlegen();
  const bild = WAPPEN[s] ? [svg("use", { href: `#wappen-${s}` })] : [svg("circle", { cx: 24, cy: 24, r: 20, class: "neutral" }), svg("text", { x: 24, y: 31.5 }, s.replace(/^\W+/, "").slice(0, 1))];
  return svg("svg", { class: `wappen ${klasse}`.trim(), viewBox: "0 0 48 48", "aria-hidden": "true" }, ...bild);
}

/** Gibt einem Kasten den Schimmer in der Farbe der Aktie (Klasse „eigen“ in stil.css). Rot und Grün für den Kurs bleiben davon unberührt. */
export function eigen(e, s) {
  if (WAPPEN[s]) {
    e.classList.add("eigen");
    e.style.setProperty("--eigen", WAPPEN[s].farbe);
  }
  return e;
}
