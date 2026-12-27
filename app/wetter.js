// Das Börsen-Wetter: wie wild der Handelstag werden kann und wie er gerade läuft, auf einen Blick.
//   Vorher zählen die Termine im Kalender und das Angst-Barometer VIX. Ob es steigt oder fällt, weiß vorher niemand, deshalb steht es auch nicht da.
//   Sobald gehandelt wird, zählen die echten Kurse: der Nasdaq, wie viele Aktien steigen und ob sie sich mehr bewegen als sonst.
// Die Vorhersage rechnet das System in signal_system/wetter.py genauso, für die Meldungen am Morgen und am Sonntag.
import { el, symbol } from "./ansicht.js";
import { prozent, zahl } from "./chart.js";
import { wappen } from "./wappen.js";
import { wetterbild } from "./wetterbild.js";

/** Alle Lagen: [so heißt sie im Handel, was sie bedeutet, so heißt sie vorher, was sie vorher bedeutet]. Die ohne das Letzte zeigt nur der echte Tag. */
export const LAGEN = {
  sonne: ["Sehr guter Tag", "Fast alle Aktien steigen, und zwar kräftig."],
  heiter: ["Guter Tag", "Die meisten Aktien steigen."],
  ruhig: ["Ruhiger Tag", "Die Kurse bewegen sich wenig.", "Ruhiger Tag", "Die Kurse bewegen sich wahrscheinlich wenig."],
  schnee: ["Winterruhe", "Zwischen den Feiertagen handeln nur wenige.", "Winterruhe", "Zwischen den Feiertagen handeln nur wenige."],
  wind: ["Unruhiger Tag", "Es schwankt mehr als an einem ruhigen Tag.", "Etwas los", "Die Kurse können etwas mehr springen als sonst."],
  regenbogen: ["Erst runter, jetzt hoch", "Nach einem schlechten Start hat es gedreht."],
  umschwung: ["Erst hoch, jetzt runter", "Nach einem guten Start hat es gedreht."],
  regen: ["Schlechter Tag", "Die meisten Aktien fallen."],
  gewitter: ["Wilder Tag", "Die Kurse springen weit, nach oben oder nach unten.", "Kann wild werden", "Die Kurse können weit springen, nach oben oder nach unten."],
  sturm: ["Sehr wilder Tag", "So weit bewegen sich die Kurse nur an ganz wenigen Tagen.", "Kann sehr wild werden", "Es kommt viel zusammen. Die Kurse können sehr weit springen, nach oben oder nach unten."],
  nebel: ["Noch unklar", "Die Börse hat gerade erst aufgemacht."],
  zu: ["Börse zu", "Wochenende oder Feiertag.", "Börse zu", "An dem Tag kannst du nicht handeln."],
};

// ---------------------------------------------------------------- Vorhersage
const TERMINE = [ // Anfang des Namens im Kalender, wie weit die Kurse danach springen können, was passiert, was passiert ist
  [/^Fed-Zinsentscheid/, 3, "entscheidet die US-Notenbank über die Zinsen", "hat die US-Notenbank über die Zinsen entschieden"],
  [/^Arbeitsmarktbericht/, 3, "kommt der Arbeitsmarktbericht aus den USA", "kam der Arbeitsmarktbericht aus den USA"],
  [/^(?:Inflationsdaten|Kerninflation \(CPI\))/, 3, "kommt die neue Inflation aus den USA", "kam die neue Inflation aus den USA"],
  [/^Kerninflation/, 2, "kommt die Inflation, auf die die US-Notenbank am meisten schaut", "kam die Inflation, auf die die US-Notenbank am meisten schaut"],
  [/^Rede des Fed-Chefs/, 2, "spricht der Chef der US-Notenbank", "sprach der Chef der US-Notenbank"],
  [/^Fed-Pressekonferenz/, 2, "erklärt der Chef der US-Notenbank die Entscheidung", "hat der Chef der US-Notenbank die Entscheidung erklärt"],
  [/^Rede von Präsident Trump/, 1, "spricht Präsident Trump", "sprach Präsident Trump"],
  [/^(?:Bruttoinlandsprodukt|Erzeugerpreise|Einzelhandelsumsatz|ISM|Neue Jobs|Offene Stellen|Fed-Protokoll|Fed-Prognosen|EZB-Zinsentscheid)/, 1, "", ""],
];
const GROSS = new Set(["NVDA", "AAPL", "MSFT", "GOOGL", "AMZN", "META", "AVGO", "TSLA"]); // springt eine davon, geht oft der ganze Nasdaq mit
const ZU = { "Börsen geschlossen": "Die Börsen haben zu", "US-Börse geschlossen": "Die US-Börse hat zu", "Trade Republic wohl zu": "Trade Republic hat wahrscheinlich zu" };
const [WILD, SEHR_WILD] = [3, 5]; // Punkte

const plus = (tag, tage) => new Date(Date.parse(tag) + tage * 864e5).toISOString().slice(0, 10), wochenende = (tag) => [0, 6].includes(new Date(tag).getUTCDay());
const und = (namen) => namen.join(", ").replace(/, ([^,]*)$/, " und $1");
const um = (u) => `Um ${u.replace(/^0/, "").replace(/:00$/, "")}\u00a0Uhr`;

/** Wie wird dieser Tag? zeilen: der Kalender (kalender.js) · vix: [Stand, ruhiger als an so vielen von 100 Tagen] · uhr: wie spät es ist, wenn der Tag heute ist
 *  → { art, punkte, gruende }, jeder Grund: { g Gewicht, kurz der Satz, mehr eine Erklärung, dazu bild (Symbol), s (Aktien) und bei einem Termin u (Uhrzeit) } */
export function vorhersage(tag, zeilen, vix = [], uhr = "") {
  const am = (d) => zeilen.filter((t) => t.d === d), da = am(tag), frei = (d) => wochenende(d) || am(d).some((t) => /^(?:US-Börse|Börsen) geschlossen/.test(t.n)), geschlossen = da.find((t) => t.a === "b" && ZU[t.n]);
  if (wochenende(tag)) return { art: "zu", punkte: 0, gruende: [{ g: 0, bild: "mond", kurz: "Am Wochenende wird nicht gehandelt." }] };
  if (geschlossen) return { art: "zu", punkte: 0, gruende: [{ g: 0, bild: "schloss", kurz: `${ZU[geschlossen.n]}: ${geschlossen.z.split(". ")[0].replace(/\.$/, "")}.`, mehr: geschlossen.x || geschlossen.z.split(". ").slice(1).join(". ") }] };
  let davor = plus(tag, -1);
  while (frei(davor)) davor = plus(davor, -1);

  const gruende = da.filter((t) => t.a === "w").map((t) => {
    const [, g = 0, kommt = "", kam = ""] = TERMINE.find(([name]) => name.test(t.n)) || [], vorbei = uhr && t.u && t.u < uhr;
    return { g, bild: "boerse", u: t.u || "", kurz: `${t.u ? um(t.u) : "An dem Tag"} ${(vorbei ? kam : kommt) || `${vorbei ? "kam" : "kommt"} eine Zahl zur US-Wirtschaft: ${t.n}`}.`, mehr: (t.x || "").replace(/ Zur selben Zeit: .*$/, "") };
  }).filter((x) => x.g).sort((a, b) => b.g - a.g || a.u.localeCompare(b.u));
  const termine = gruende[0]?.g || 0, zahlen = (d, wann) => am(d).filter((t) => t.a === "z" && wann(t.z || "")), grosse = (liste) => liste.filter((t) => GROSS.has(t.s)).length;
  const dazu = (g, liste, kurz, mehr) => liste.length && gruende.push({ g, bild: "bilanz", s: liste.map((t) => t.s), kurz: kurz(und(liste.map((t) => t.n))), mehr });
  const gestern = zahlen(davor, (wann) => !/^(?:vor|während)/.test(wann)), frueh = zahlen(tag, (wann) => /^(?:vor|während)/.test(wann)), abends = zahlen(tag, (wann) => !/^(?:vor|während)/.test(wann));
  dazu(gestern.length > 2 && grosse(gestern) ? 3 : grosse(gestern) ? 2 : 1, gestern, (wer) => `Am Abend davor kamen Zahlen von ${wer}.`, "Nach Quartalszahlen springt der Kurs oft schon zum Börsenstart.");
  dazu(1, frueh, (wer) => `Vor Börsenstart kommen Zahlen von ${wer}.`, "Danach springt der Kurs oft weit.");
  dazu(grosse(abends) > 1 ? 2 : 1, abends, (wer) => (abends.every((t) => t.z) ? `Nach Börsenschluss kommen Zahlen von ${wer}.` : `An dem Tag kommen voraussichtlich Zahlen von ${wer}.`), "Bist du dann noch drin, kann dein Schein am nächsten Morgen wertlos sein.");
  const [stand, rang = -1] = vix, unruhe = rang < 0 ? 0 : rang <= 10 ? 2 : rang <= 25 ? 1 : 0;
  if (unruhe) gruende.push({ g: unruhe, bild: "stand", kurz: `Die Börse ist gerade ${unruhe > 1 ? "sehr nervös" : "nervöser als sonst"}.`, mehr: `Das Angst-Barometer VIX steht bei ${zahl(stand, 1)}. So unruhig war es im letzten Jahr nur an ${Math.max(1, rang)} von 100 Tagen.` });
  const punkte = termine + gruende.filter((x) => x.bild !== "boerse").reduce((a, x) => a + x.g, 0), ferien = tag.slice(5) >= "12-24" && tag.slice(5) <= "12-31";
  gruende.sort((a, b) => b.g - a.g);
  if (!punkte) gruende.push(ferien ? { g: 0, bild: "kalender", kurz: "Zwischen den Feiertagen handeln nur wenige.", mehr: "Dann ist es meistens ruhig. Kommt doch eine große Nachricht, springt der Kurs aber schnell, weil kaum jemand dagegenhält." }
    : { g: 0, bild: "haken", kurz: "Es steht kein großer Termin an.", mehr: rang >= 50 ? "Auch das Angst-Barometer VIX ist entspannt." : "" });
  for (const t of da) if (t.a === "b") gruende.push({ g: 0, bild: "uhr", kurz: `${t.n.replace("wohl nur", "hat wahrscheinlich nur").replace(/ Uhr$/, "\u00a0Uhr")}${/^Trade/.test(t.n) ? " offen" : ""}.`, mehr: t.x || "" });
  return { art: punkte >= SEHR_WILD ? "sturm" : punkte >= WILD ? "gewitter" : punkte ? "wind" : ferien ? "schnee" : "ruhig", punkte, gruende };
}

// ---------------------------------------------------------------- Im Handel
const STELLEN = [0, 10, 25, 50, 75, 90, 97]; // an so vielen von 100 Tagen war die Bewegung kleiner als der Wert in grenzen
const GRENZEN = { n: [10, 32, 72, 130, 210, 320], a: [22, 32, 48, 72, 105, 150] }; // solange das System sie noch nicht gezählt hat (tageswetter in statistik.py)
/** Wie viele von 100 Tagen ruhiger waren. */
export function rang(x, grenzen) {
  const g = [0, ...grenzen], i = g.findIndex((grenze) => x < grenze);
  return i < 0 ? 99 : STELLEN[i - 1] + ((STELLEN[i] - STELLEN[i - 1]) * (x - g[i - 1])) / (g[i] - g[i - 1]);
}
const mitte = (liste) => { const s = [...liste].sort((a, b) => a - b), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : 0; };

/** Wie ist es gerade? nasdaq: seine Veränderung heute · aktien: [{ v, ueblich, weg: Veränderung im Lauf des Tages }] · anteil: 0 = gerade geöffnet, 1 = Börsenschluss
 *  → { art, nasdaq, hoch, runter, von, wild: an so vielen von 100 Tagen ist es ruhiger } */
export function gerade({ nasdaq, aktien, anteil, grenzen = GRENZEN }) {
  // Mittags ist noch nicht der ganze Tag gelaufen: Gemessen wird an dem, was bis dahin üblich ist. Ein Teil kommt schon mit dem Sprung zum Start
  const teil = Math.sqrt(0.3 + 0.7 * Math.min(1, Math.max(0, anteil)) ** 0.75), hoch = aktien.filter((x) => x.v >= 0.0005).length, runter = aktien.filter((x) => x.v <= -0.0005).length, steigen = hoch / (hoch + runter || 1);
  const markt = Math.sign(nasdaq) * rang(1e4 * Math.abs(nasdaq) / teil, grenzen.n), wild = rang((100 * mitte(aktien.map((x) => Math.abs(x.v) / x.ueblich))) / teil, grenzen.a);
  const lang = Math.min(...aktien.map((x) => x.weg?.length || 0)), weg = lang > 3 && aktien.length ? Array.from({ length: lang }, (_, i) => aktien.reduce((a, x) => a + x.weg[x.weg.length - lang + i], 0) / aktien.length) : [0];
  const schritt = grenzen.n[2] / 1e4, jetzt = aktien.reduce((a, x) => a + x.v, 0) / (aktien.length || 1), gedreht = Math.min(...weg) <= -0.7 * schritt && jetzt > 0.1 * schritt && nasdaq > 0, gekippt = Math.max(...weg) >= 0.7 * schritt && jetzt < -0.1 * schritt && nasdaq < 0;
  const art = markt <= -96 || (wild >= 97 && markt < 60) ? "sturm" : markt <= -80 || (wild >= 90 && markt < 60) ? "gewitter" : markt >= 60 && steigen >= 0.65 ? "sonne"
    : gedreht ? "regenbogen" : gekippt ? "umschwung" : wild >= 60 && Math.abs(markt) < 40 ? "wind" : markt >= 25 && steigen >= 0.5 ? "heiter" : markt <= -25 && steigen <= 0.5 ? "regen" : wild >= 70 ? "wind" : "ruhig";
  return { art, nasdaq, hoch, runter, von: aktien.length, wild: Math.round(wild) };
}

// ---------------------------------------------------------------- Karte und Seite
const WOCHENTAG = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"], tagwort = (tag) => WOCHENTAG[new Date(tag).getUTCDay()];
const datum = (tag) => `${tag.slice(8)}.${tag.slice(5, 7)}.`;
const HEBEL = {
  ruhig: "Ruhig heißt nicht sicher.", wind: "Ein kleinerer Hebel hält mehr aus.", gewitter: "Nimm lieber einen kleineren Hebel.", sturm: "Ein Schein mit hohem Hebel kann an so einem Tag in Sekunden wertlos sein.",
};
const ABSTAND = "Bei Hebel 100 reicht schon 1\u00a0% in die falsche Richtung, und dein Schein ist wertlos. Bei Hebel 30 sind es ungefähr 3\u00a0%."; // der Knock-out liegt ungefähr 100 / Hebel Prozent weg
const START_NEBEL = 600; // Sekunden nach dem Börsenstart, in denen noch nichts klar ist
const setzen = (e, text) => { if (e.textContent !== text) e.textContent = text; };

export class Wetter {
  /** lage(): { heute: „2026-12-28“, uhr: „14:45“, zeilen: der Kalender, vix: [Stand, Rang], auf, zu: Beginn und Schluss heute (0 = heute wird nicht gehandelt),
   *  um: jetzt, frisch: Gibt es Kurse von heute?, nasdaq, aktien, grenzen: siehe gerade } */
  constructor(lage) {
    Object.assign(this, { lage, art: "", stand: "", wort: el("b"), klein: el("small"), satz: el("p"), himmel: el("div", { class: "himmel", "aria-hidden": "true" }), streifen: el("div", { class: "wettertage", "aria-hidden": "true" }) });
    this.karteElement = el("a", { class: "karte tipp wetterkarte", href: "#wetter" }, this.himmel, el("div", { class: "worte" }, this.klein, this.wort, this.satz), symbol("weiter", "symbol leise"), this.streifen);
    Object.assign(this, { gross: el("div", { class: "himmel", "aria-hidden": "true" }), wann: el("p", { class: "leise" }), titel: el("h1"), dazu: el("p", { class: "satz-dazu" }), unten: el("div") });
    this.oben = el("section", { class: "abwaegung wetterseite" }, this.wann, this.gross, this.titel, this.dazu);
  }

  /** Alles zum Wetter in diesem Moment: der Tag, um den es geht, und die Tage danach. */
  jetzt() {
    const l = this.lage(), { heute, zeilen, vix } = l, heuteDran = !wochenende(heute), live = heuteDran && l.auf > 0 && l.um >= l.auf && l.frisch;
    let tag = heute;
    while (wochenende(tag)) tag = plus(tag, 1);
    const tage = [];
    for (let t = tag; tage.length < 5; t = plus(t, 1)) if (!wochenende(t)) tage.push({ tag: t, ...vorhersage(t, zeilen, vix, t === heute ? l.uhr : "") });
    const [vorher] = tage, wer = tag === heute ? "heute" : tag === plus(heute, 1) ? "morgen" : tagwort(tag);
    if (!live) return { live, tag, tage, art: vorher.art, wort: LAGEN[vorher.art][2], wann: `Börsen-Wetter für ${wer}`, satz: vorher.gruende[0].kurz, gruende: vorher.gruende };
    const offen = l.um < l.zu, nebel = offen && l.um < l.auf + START_NEBEL, g = gerade({ ...l, anteil: (l.um - l.auf) / (l.zu - l.auf) }), art = nebel ? "nebel" : g.art;
    tage[0].art = art;
    const noch = offen ? vorher.gruende.filter((x) => (x.u ? x.u > l.uhr : /^Nach Börsenschluss/.test(x.kurz))) : [], spaeter = noch.find((x) => x.u && x.g > 1); // was heute noch kommt
    const mehr = Math.max(g.hoch, g.runter), wohin = g.runter > g.hoch ? ["fallen", "sind gefallen"] : ["steigen", "sind gestiegen"];
    const zahlen = `Nasdaq ${prozent(g.nasdaq)}, ${mehr === g.von ? "alle " : `${mehr} von `}${g.von} Aktien ${wohin[offen ? 0 : 1]}.`;
    return { live, offen, tag, tage, art, g, noch, wort: LAGEN[art][0], wann: `Börsen-Wetter ${offen ? "jetzt" : "heute"}`, satz: `${nebel ? "In ein paar Minuten ist klarer, wohin es geht." : zahlen}${spaeter ? ` ${spaeter.kurz}` : ""}`, gruende: vorher.gruende };
  }

  /** Ohne Termine wäre „ruhig“ nur geraten. Feiertage kennt der Kalender immer, die zählen dabei nicht. */
  get bereit() { return this.lage().zeilen.some((t) => t.a !== "b"); }

  /** Für die Startseite. null: Ohne Kalender weiß die App noch nichts. */
  karte() {
    if (!this.bereit) return null;
    this.auffrischen();
    return this.karteElement;
  }

  auffrischen() {
    const x = this.jetzt();
    this.karteElement.dataset.art = x.art;
    setzen(this.klein, x.wann);
    setzen(this.wort, x.wort);
    setzen(this.satz, x.satz);
    if (this.himmel.dataset.art !== x.art) { this.himmel.dataset.art = x.art; this.himmel.replaceChildren(wetterbild(x.art, "lebt")); }
    const folge = JSON.stringify(x.tage.map((t) => [t.tag, t.art]));
    if (this.folge !== folge) {
      this.folge = folge;
      this.streifen.replaceChildren(...x.tage.map((t) => el("span", null, el("small", null, tagwort(t.tag).slice(0, 2)), wetterbild(t.art))));
    }
    this.karteElement.setAttribute("aria-label", `${x.wann}: ${x.wort}. ${x.satz}`);
    if (this.oben.isConnected) this._seite(x);
  }

  /** Die ganze Seite. Die Elemente bleiben dieselben: Ist sie gerade offen, bringt derselbe Aufruf sie auf den neuen Stand. null: Es gibt noch keinen Kalender. */
  seite() {
    if (!this.bereit) return null;
    this._seite(this.jetzt());
    return [this.oben, this.unten];
  }

  _seite(x) {
    this.oben.dataset.art = x.art;
    if (this.gross.dataset.art !== x.art) { this.gross.dataset.art = x.art; this.gross.replaceChildren(wetterbild(x.art, "lebt")); }
    setzen(this.wann, `${x.wann}${x.live ? "" : `, ${datum(x.tag)}`}`);
    setzen(this.titel, x.wort);
    setzen(this.dazu, x.live ? x.satz : LAGEN[x.art][3]);
    const wild = x.live && x.art !== "nebel" ? x.g.wild : -1, stand = JSON.stringify([x.live, x.offen, x.art, wild, x.tage, x.noch]);
    if (stand === this.stand) return;
    this.stand = stand;
    this.unten.replaceChildren(...[
      wild >= 0 && this._wild(x), !x.live && this._gruende("Warum?", x.gruende), x.live && x.noch.length > 0 && this._gruende("Heute noch", x.noch), this._hebel(x), ...this._tage(x.tage.slice(1)), ...this._legende(),
      el("p", { class: "leise mitte" }, "Vorher sagt das Wetter nur, wie wild es werden kann. Ob es steigt oder fällt, weiß vorher niemand. Gerechnet wird es aus den Terminen im Kalender, dem Angst-Barometer VIX und den Kursen. Es ist kein Kaufsignal.")].filter(Boolean));
  }

  /** Eine Skala von ruhig bis wild mit dem Tag von heute darauf. */
  _wild({ g, offen }) {
    const punkt = el("i"), n = Math.min(99, Math.max(1, g.wild));
    punkt.style.left = `${n}%`;
    return el("div", { class: "karte" }, el("h2", null, offen ? "Wie wild ist es bis jetzt?" : "Wie wild war es?"), el("p", null, n >= 50 ? `Wilder als an ${n} von 100 Tagen.` : `Ruhiger als an ${100 - n} von 100 Tagen.`),
      el("div", { class: "skala wildheit", role: "img", "aria-label": `${n} von 100` }, punkt), el("div", { class: "enden" }, el("span", null, "ruhig"), el("span", null, "wild")));
  }

  _gruende(titel, gruende) {
    return el("div", { class: "karte" }, el("h2", null, titel), el("div", { class: "gruende" }, gruende.map((x) =>
      el("div", { class: "grund" }, el("span", { class: `merkmal g${x.g}` }, symbol(x.bild)), el("div", null, el("b", null, x.kurz), x.mehr && el("p", null, x.mehr), x.s && el("div", { class: "zeichenreihe" }, x.s.map((s) => wappen(s))))))));
  }

  _hebel({ art, live, gruende }) {
    if (art === "zu") return null;
    const wie = { sturm: "sturm", gewitter: "gewitter", wind: "wind", umschwung: "wind", nebel: "wind" }[art] || "ruhig", termin = !live && gruende.find((x) => x.u && x.g > 1);
    return el("div", { class: "karte rat" }, el("h2", null, "Was heißt das für deinen Hebel?"), el("p", null, `${HEBEL[wie]} ${ABSTAND}`),
      termin && el("p", null, `Oder du wartest: Kurz nach ${termin.u.replace(/^0/, "").replace(/:00$/, "")}\u00a0Uhr sieht man, wohin es geht.`));
  }

  _tage(tage) {
    return [el("h3", { class: "tag" }, "Die nächsten Tage"), el("div", { class: "karte liste wetterliste" }, tage.map((t) => el("a", { class: "zeile", href: `#kalender=${t.tag}` }, wetterbild(t.art),
      el("div", { class: "wer" }, el("b", null, `${tagwort(t.tag)}, ${datum(t.tag)}`), el("small", null, el("span", null, LAGEN[t.art][2]), `. ${t.gruende[0].kurz}`)), symbol("weiter", "symbol leise"))))];
  }

  _legende() {
    return [el("h3", { class: "tag" }, "Das bedeuten die Bilder"), el("div", { class: "karte liste wetterliste" }, Object.entries(LAGEN).map(([art, [wort, was]]) =>
      el("div", { class: "zeile" }, wetterbild(art), el("div", { class: "wer" }, el("b", null, wort), el("small", null, was))))), el("p", { class: "leise mitte" }, "Gut und schlecht meint die Kurse. Für Short ist es umgekehrt.")];
  }
}
