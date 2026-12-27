// Die Bilder zum Börsen-Wetter, alles selbst gezeichnet. Was welche Lage heißt, steht in wetter.js, wie sie sich bewegen, in stil.css (.wetter.lebt).
import { svg } from "./ansicht.js";

const FARBEN = { sonne: ["#ffe890", "#ffab2d"], wolke: ["#ffffff", "#b9cad6"], dunkel: ["#a3b3c4", "#51617a"], schwarz: ["#7d86a6", "#373d5c"], blitz: ["#fff3a3", "#ffc21f"],
  tropfen: ["#a5dcff", "#3f9dff"], wind: ["#e9fbff", "#7fd0e0"], mond: ["#fffbe3", "#ffd98a"], trichter: ["#c3b4e8", "#5b5490"], nebel: ["#dfe9ee", "#8fa3af"] };
const WOLKE = "M27 70a15 15 0 0 1-2.2-29.8A21.5 21.5 0 0 1 65.6 35 17.6 17.6 0 0 1 70.5 70z";
const strahlen = (x, y, von, bis) => Array.from({ length: 8 }, (_, i) => { const w = (i * Math.PI) / 4; return `M${(x + von * Math.cos(w)).toFixed(1)} ${(y + von * Math.sin(w)).toFixed(1)}L${(x + bis * Math.cos(w)).toFixed(1)} ${(y + bis * Math.sin(w)).toFixed(1)}`; }).join("");
const flocke = (x, y, r) => [0, 60, 120].map((g) => { const w = (g * Math.PI) / 180, dx = r * Math.cos(w), dy = r * Math.sin(w); return `M${(x - dx).toFixed(1)} ${(y - dy).toFixed(1)}L${(x + dx).toFixed(1)} ${(y + dy).toFixed(1)}`; }).join("");
const voll = (farbe, mehr) => ({ fill: `url(#wetter-${farbe})`, ...mehr }), linie = (farbe, breite, mehr) => ({ fill: "none", stroke: farbe.startsWith("#") ? farbe : `url(#wetter-${farbe})`, "stroke-width": breite, "stroke-linecap": "round", "stroke-linejoin": "round", ...mehr });

const sonne = (x, y, r) => [["path", linie("#ffc24a", r / 4.6, { class: "dreht", d: strahlen(x, y, r * 1.42, r * 1.8) })], ["circle", voll("sonne", { cx: x, cy: y, r })]];
/** wo: verschoben und verkleinert. Das steht außen herum, weil die Bewegung (stil.css) es sonst überschreibt. */
const wolke = (farbe, wo, mehr) => ["g", { transform: wo }, ["path", voll(farbe, { class: "treibt", d: WOLKE, ...mehr })]];
const tropfen = (stellen) => ["g", { class: "faellt" }, ...stellen.map(([x, y]) => ["path", linie("#5db4ff", 4.2, { d: `M${x} ${y}l-3.4 9` })])];
const blitz = (d) => ["path", voll("blitz", { class: "blitzt", d, stroke: "#ffe27a", "stroke-width": 1.4, "stroke-linejoin": "round" })];
const boegen = [["#ff6b6b", 38], ["#ffa94d", 33.4], ["#ffe066", 28.8], ["#63e6be", 24.2], ["#74c0fc", 19.6]];

/** Je Lage, was gezeichnet wird, das Hinterste zuerst. */
const BILDER = {
  sonne: sonne(48, 48, 21),
  heiter: [...sonne(43, 39, 18), wolke("wolke", "translate(33 33) scale(.68)")],
  ruhig: [wolke("dunkel", "translate(36 3) scale(.6)", { class: "treibt zurueck", opacity: 0.7 }), wolke("wolke", "translate(-2 5) scale(.94)")],
  wind: [wolke("wolke", "translate(8 -9) scale(.86)"), ["g", { class: "weht" }, ["path", linie("wind", 4.4, { d: "M12 68h46a7.4 7.4 0 1 1-6.6 10.8" })], ["path", linie("wind", 4.4, { d: "M24 79h15a6 6 0 1 1-5.2 9" })], ["path", linie("wind", 4.4, { d: "M66 68h17" })]]],
  regen: [wolke("dunkel", "translate(0 -8)"), tropfen([[31, 71], [46, 74], [61, 71]])],
  gewitter: [wolke("schwarz", "translate(0 -9)"), tropfen([[28, 70], [69, 70]]), blitz("M51 48 37.5 69.5h9.8L43 88l17.5-25h-10L57 48z")],
  sturm: [["g", { class: "schwankt" }, ["path", linie("trichter", 7.4, { d: "M18 20h60" })], ["path", linie("trichter", 7.4, { d: "M26 33h48" })], ["path", linie("trichter", 7.2, { d: "M35 46h34" })], ["path", linie("trichter", 7, { d: "M42 59h20" })], ["path", linie("trichter", 6.4, { d: "M44 71h11" })], ["path", linie("trichter", 5.6, { d: "M44 82h3" })]],
    ["path", linie("#ffd25a", 3.6, { class: "blitzt", d: "M79 45l-6 11h8l-6 11" })], ["path", linie("#8b84c4", 3.6, { d: "M20 52h6M25 65h4M66 80h5" })]],
  regenbogen: [...boegen.map(([ton, r]) => ["path", linie(ton, 4.8, { d: `M${48 - r} 66a${r} ${r} 0 0 1 ${2 * r} 0` })]), wolke("wolke", "translate(-7 39) scale(.55)"), wolke("wolke", "translate(49 39) scale(.55)", { class: "treibt zurueck" })],
  umschwung: [...sonne(33, 31, 14), wolke("dunkel", "translate(6 -1)"), tropfen([[40, 79], [55, 81], [70, 79]])],
  nebel: [wolke("dunkel", "translate(0 -13)", { opacity: 0.75 }), ["g", { class: "weht" }, ["path", linie("nebel", 5, { d: "M20 64h56" })], ["path", linie("nebel", 5, { d: "M12 75h40M63 75h19" })], ["path", linie("nebel", 5, { d: "M26 86h42" })]]],
  schnee: [wolke("wolke", "translate(0 -10)"), ["g", { class: "faellt langsam" }, ...[[29, 74, 5.6], [48, 82, 5.6], [67, 74, 5.6]].map(([x, y, r]) => ["path", linie("#bfe6ff", 2.7, { d: flocke(x, y, r) })])]],
  zu: [["path", voll("mond", { d: "M59 16.5A33 33 0 1 0 80.6 62 27 27 0 0 1 59 16.5z" })], ["g", { class: "funkelt" }, ...[[73, 27, 4.8], [84, 42, 3], [66, 43, 2.4]].map(([x, y, r]) => ["path", { fill: "#fff0c2", d: `M${x} ${y - r}q${r * 0.18} ${r * 0.82} ${r} ${r}q${-r * 0.82} ${r * 0.18} ${-r} ${r}q${-r * 0.18} ${-r * 0.82} ${-r} ${-r}q${r * 0.82} ${-r * 0.18} ${r} ${-r}z` }])]],
};
const bauen = ([name, werte, ...darin]) => svg(name, werte, ...darin.map(bauen));

let vorrat = null;
/** art: eine Lage aus wetter.js. klasse: „lebt“ = mit Bewegung */
export function wetterbild(art, klasse = "") {
  if (!vorrat?.isConnected) { // die Farbverläufe gibt es nur einmal in der Seite
    vorrat = svg("svg", { class: "wappenvorrat", "aria-hidden": "true" }, svg("defs", {}, ...Object.entries(FARBEN).map(([name, [oben, unten]]) =>
      svg("linearGradient", { id: `wetter-${name}`, gradientUnits: "userSpaceOnUse", x1: 0, y1: 18, x2: 0, y2: 84 }, svg("stop", { offset: 0, "stop-color": oben }), svg("stop", { offset: 1, "stop-color": unten })))));
    document.body.prepend(vorrat);
  }
  return svg("svg", { class: `wetter ${klasse}`, "data-bild": art, viewBox: "0 0 96 96", "aria-hidden": "true" }, ...(BILDER[art] || BILDER.nebel).map(bauen));
}
export const LAGEN = Object.keys(BILDER);
