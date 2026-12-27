// Dein Trade im Rückblick: Nach „Bin raus“ zeigt ein Bild, wann du rein und raus bist, was es gebracht hat und wann der beste Moment war.
// Gemalt ist nicht der Kurs der Aktie, sondern was dein Kauf wert war. Nach oben heißt deshalb immer besser, auch bei Short.
import { el, schiebbar, svg, symbol } from "./ansicht.js";
import { zahl } from "./chart.js";
import { ablesen, auswerten, ergebnis, GEBUEHR } from "./kaufbuch.js";
import { zahlAus } from "./schein.js";
import { wappen } from "./wappen.js";

const berlin = (wie) => { const f = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", ...wie }); return (t) => f.format(t * 1000); };
const uhr = berlin({ hour: "2-digit", minute: "2-digit" }), tag = berlin({ weekday: "short", day: "2-digit", month: "2-digit" }), kurzerTag = berlin({ weekday: "short" }), monatWort = berlin({ month: "long" }), monatJahr = berlin({ month: "long", year: "numeric" });
const anderntags = (a, b) => ablesen(a)[0] !== ablesen(b)[0];
const richtig = (x) => (x.r === "SHORT" ? "Short" : "Long"), betrag = (x) => zahl(x, x % 1 ? 2 : 0);
/** „+16 €“, genau: „+15,40 €“ */
export const geld = (x, genau = false) => `${Math.abs(x) < (genau ? 0.005 : 0.5) ? "±" : x < 0 ? "−" : "+"}${zahl(Math.abs(x), genau ? 2 : 0)}\u00a0€`;
const ton = (x) => (Math.abs(x) < 0.5 ? "" : x < 0 ? "runter" : "hoch");
/** „28 Min.“, „3:12 Std.“, „2 Tage“ */
export function dauer(sekunden) {
  const min = Math.max(1, Math.round(sekunden / 60)), tage = Math.round(min / 1440);
  return min < 60 ? `${min} Min.` : min < 1440 ? `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")} Std.` : tage === 1 ? "1 Tag" : `${tage} Tage`;
}
/** „25 Minuten“, „eine Stunde“, „1:20 Stunden“ */
const lange = (sekunden) => { const min = Math.max(1, Math.round(sekunden / 60)); return min === 1 ? "eine Minute" : min < 60 ? `${min} Minuten` : min === 60 ? "eine Stunde" : `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")} Stunden`; };

/** Was das Bild zeigt, in ein bis drei Sätzen. a: siehe auswerten in kaufbuch.js */
export function befund(x, a) {
  const { best, hier, ende, wertlos } = a, um = (t) => `${anderntags(t, x.x) ? `am ${kurzerTag(t)} ` : ""}um ${uhr(t)} Uhr`, gross = (s) => s[0].toUpperCase() + s.slice(1), spiel = Math.max(1, 0.04 * x.b), saetze = [];
  const nie = "Im Plus war dieser Kauf nie.", damals = best && (best.e > 0.5 ? `${gross(um(best.t))} warst du ungefähr ${geld(best.e).slice(1)} im Plus.` : nie);
  if (x.art === "ko") return [damals, "Beim Knock-out ist der ganze Einsatz weg."].filter(Boolean);
  const danach = best && !a.fast && best.t > x.x + 30, schlechter = ende && !wertlos && ende.e < hier - spiel, bis = wertlos && a.grob ? um(wertlos).replace("um ", "bis ") : um(wertlos || x.x);
  if (a.fast) saetze.push(best.e > 0.5 ? `${a.laeuft ? "Bis jetzt war kaum mehr drin" : "Mehr war kaum drin"}: Du bist fast im besten Moment raus.` : `${nie} Viel besser als bei deinem Verkauf stand er auch nicht.`);
  else if (danach) saetze.push(`${gross(um(best.t))} wären es ungefähr ${geld(best.e)} gewesen, ${lange(best.t - x.x)} nach deinem Verkauf.`);
  else if (damals) saetze.push(damals);
  if (wertlos) saetze.push(danach ? `Aber ${bis} wäre der Schein wertlos geworden.` : `Gut, dass du raus bist: ${gross(bis)} wäre der Schein wertlos geworden.`);
  else if (schlechter) saetze.push(danach ? `${gross(um(ende.t))} waren es dann nur noch ungefähr ${geld(ende.e)}.` : `Gut, dass du raus bist: ${gross(um(ende.t))} wären es nur noch ungefähr ${geld(ende.e)} gewesen.`);
  if (a.laeuft) saetze.push(`Das Bild läuft noch bis ${uhr(a.bis)} Uhr weiter.`);
  return saetze;
}

/** Waagerecht zählt nur die Zeit, in der gehandelt wird: Eine Nacht dazwischen ist bloß ein schmaler Spalt. Rückgabe: [Wege, wo die Spalte sind] */
function achse(reihe) {
  const spalte = [];
  let weg = 0;
  return [reihe.map((p, i) => {
    const pause = i ? p.t - reihe[i - 1].t : 0;
    if (pause > 10800) spalte.push(weg + 450);
    return (weg += pause > 10800 ? 900 : pause);
  }), spalte];
}

let nummer = 0; // damit sich die Ausschnitte zweier Bilder nicht in die Quere kommen

/** Das Bild zu einem Kauf. Es malt sich neu, wenn sich die Breite oder die Schrift ändert. */
class Bild {
  constructor() {
    this.zeile = el("p", { class: "leise", role: "status" });
    this.flaeche = el("div", { class: "rueckbild", role: "img" });
    new ResizeObserver(() => this.malen()).observe(this.flaeche);
    this.finger = schiebbar(this.flaeche, (ort) => this.zeigen(ort), () => Boolean(this.punkte));
    this.flaeche.addEventListener("pointerdown", () => clearTimeout(this.wecker));
    for (const art of ["pointerup", "pointercancel"]) this.flaeche.addEventListener(art, () => { this.wecker = setTimeout(() => this.zeigen(null), art === "pointerup" ? 2500 : 0); });
  }

  zeichnen(x, a) {
    if (this.x === x && (this.finger.zieht || JSON.stringify(a.reihe) === this.gemalt)) return; // unter dem Finger bleibt es stehen
    Object.assign(this, { x, a });
    this.gemalt = JSON.stringify(a.reihe);
    this.flaeche.setAttribute("aria-label", `Verlauf: gekauft um ${uhr(x.t)} Uhr, ${x.art === "ko" ? "Knock-out" : "verkauft"} um ${uhr(x.x)} Uhr mit ungefähr ${geld(a.hier)}${this.zeigtBesten() ? `, bester Moment um ${uhr(a.best.t)} Uhr mit ungefähr ${geld(a.best.e)}` : ""}`);
    this.malen();
    this.zeigen(null);
  }

  /** Einen eigenen Punkt bekommt der beste Moment nur, wenn er nicht (fast) der Verkauf und nicht der Kauf selbst war. */
  zeigtBesten() { return Boolean(this.a.best && !this.a.fast && !this.a.best.art); }

  malen() {
    const { x, a, flaeche } = this, breite = flaeche.clientWidth, hoehe = flaeche.clientHeight;
    if (!a || !breite || !hoehe) return;
    const { reihe } = a, [wege, spalte] = achse(reihe), rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 17, rand = 0.75 * rem, luft = 1.75 * rem;
    const seit = reihe.filter((p) => p.t >= x.t).map((p) => p.e), davor = reihe.filter((p) => p.t < x.t).map((p) => p.e);
    let hoch = Math.max(0, ...seit), tief = Math.min(0, ...seit);
    const mitte = (hoch + tief) / 2, halb = Math.max(hoch - tief, 0.16 * x.b) / 2;
    [hoch, tief] = [mitte + halb, mitte - halb];
    if (davor.length) [hoch, tief] = [Math.max(hoch, Math.min(hoch + 0.6 * halb, Math.max(...davor))), Math.min(tief, Math.max(tief - 0.6 * halb, Math.min(...davor)))]; // der Vorlauf darf das Bild nicht zusammendrücken
    const px = (weg) => rand + (weg / (wege.at(-1) || 1)) * (breite - 2 * rand), py = (e) => luft + ((hoch - e) / (hoch - tief)) * (hoehe - 2 * luft);
    this.punkte = reihe.map((p, i) => ({ ...p, x: px(wege[i]), y: py(p.e) }));
    const { punkte } = this, strecke = (l) => l.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join("");
    const rein = punkte.find((p) => p.art === "rein"), raus = punkte.find((p) => p.art === "raus"), drin = punkte.filter((p) => p.t >= x.t && p.t <= x.x), null_ = py(0), nr = ++nummer;
    const ausschnitt = (name, y, h) => svg("clipPath", { id: `${name}${nr}` }, svg("rect", { x: 0, y, width: breite, height: Math.max(0, h) }));
    const halten = (name, klasse) => svg("g", { "clip-path": `url(#${name}${nr})`, class: klasse }, svg("path", { class: "flaeche", d: `${strecke(drin)}L${raus.x.toFixed(1)} ${null_.toFixed(1)}L${rein.x.toFixed(1)} ${null_.toFixed(1)}Z` }), svg("path", { class: "linie", d: strecke(drin) }));
    const kreis = (p, klasse, r) => svg("circle", { cx: p.x, cy: p.y, r, class: klasse }), best = this.zeigtBesten() ? punkte.find((p) => p.t === a.best.t) : null;
    this.kreuz = svg("g", { class: "kreuz", visibility: "hidden" }, svg("line", { y1: 0, y2: hoehe }), svg("circle", { r: 4.5 }));
    const zeichnung = svg("svg", { viewBox: `0 0 ${breite} ${hoehe}`, width: breite, height: hoehe, "aria-hidden": "true" }, ausschnitt("ueber", -50, null_ + 50), ausschnitt("unter", null_, hoehe - null_ + 50),
      svg("line", { class: "nulllinie", x1: 0, x2: breite, y1: null_, y2: null_ }), ...spalte.map((w) => svg("line", { class: "nacht", x1: px(w), x2: px(w), y1: luft / 2, y2: hoehe - luft / 2 })),
      svg("path", { class: "drumherum", d: strecke(punkte.filter((p) => p.t <= x.t)) + strecke(punkte.filter((p) => p.t >= x.x)) }), halten("ueber", "hoch"), halten("unter", "runter"),
      kreis(rein, "punkt", 6), kreis(raus, x.art === "ko" ? "punkt ko" : "punkt", 6), ...(best ? [kreis(best, "bester", 7)] : []), this.kreuz);
    const zeit = (t) => `${anderntags(x.t, x.x) ? `${kurzerTag(t)} ` : ""}${uhr(t)}`, wort = (text, klasse = "") => el("span", { class: klasse }, text);
    // Was zuerst kommt, sucht sich den besten Platz aus
    const schilder = [best && [best, wort(`Bester Moment ${zeit(best.t)}`, "warm"), "oben"], [raus, wort(`${x.art === "ko" ? "Knock-out" : "Raus"} ${zeit(x.x)}`), raus.y < rein.y ? "oben" : "unten"], [rein, wort(`Rein ${zeit(x.t)}`), raus.y < rein.y ? "unten" : "oben"],
      [{ x: 0, y: null_, rand: true }, wort("±0\u00a0€", "null"), "oben"]].filter(Boolean);
    flaeche.replaceChildren(zeichnung, ...schilder.map(([, e]) => e));
    this.beschriften(schilder, { breite, hoehe, kreise: [rein, raus, best].filter(Boolean) });
  }

  /** Jedes Schild bekommt den Platz, an dem es am wenigsten verdeckt: nicht die Punkte, nicht die anderen Schilder und möglichst wenig von der Linie. */
  beschriften(schilder, { breite, hoehe, kreise }) {
    const belegt = [], linie = this.punkte.flatMap((p, i, l) => { const q = l[i + 1]; return q ? [0, 0.25, 0.5, 0.75].map((f) => [p.x + f * (q.x - p.x), p.y + f * (q.y - p.y)]) : [[p.x, p.y]]; });
    for (const [p, e, lieber] of schilder) {
      const b = e.offsetWidth, h = e.offsetHeight, oben = p.y - h - 9, unten = p.y + 9, mitte = p.y - h / 2;
      const orte = p.rand ? [[breite - b, p.y - h - 1], [breite - b, p.y + 1], [0, p.y - h - 1], [0, p.y + 1]]
        : [[p.x - b / 2, oben], [p.x - 6, oben], [p.x - b + 6, oben], [p.x - b / 2, unten], [p.x - 6, unten], [p.x - b + 6, unten], [p.x + 12, mitte], [p.x - b - 12, mitte], [p.x - b / 2, oben - h], [p.x - b / 2, unten + h]];
      const kosten = ([x, y], i) => {
        const links = p.rand ? x : Math.min(Math.max(x, 0), breite - b), innen = (qx, qy, r) => qx > links - r && qx < links + b + r && qy > y - r && qy < y + h + r;
        const enge = (y < 0 || y + h > hoehe ? 1000 : 0) + belegt.filter((q) => links < q[0] + q[2] + 6 && links + b + 6 > q[0] && y < q[1] + q[3] && y + h > q[1]).length * 800 + kreise.filter((q) => innen(q.x, q.y, 7)).length * 400;
        return [enge + linie.filter(([qx, qy]) => innen(qx, qy, 2)).length * 10 + (!p.rand && ((i < 3 || i === 8) !== (lieber === "oben")) && i !== 6 && i !== 7 ? 6 : 0) + i * 0.5, links, y];
      };
      const [preis, links, y] = orte.map(kosten).sort((q, r) => q[0] - r[0])[0];
      e.hidden = p.rand && preis >= 400; // „±0 €“ ist nicht so wichtig
      if (e.hidden) continue;
      Object.assign(e.style, { left: `${links}px`, top: `${y}px` });
      belegt.push([links, y, b, h]);
    }
  }

  /** ort: 0 links … 1 rechts, null = der Finger ist weg */
  zeigen(ort) {
    const { x, a, punkte } = this;
    if (ort === null || !punkte) {
      this.kreuz?.setAttribute("visibility", "hidden");
      return this.zeile.replaceChildren("Dein Plus oder Minus. Fahr mit dem Finger darüber.");
    }
    const hier = ort * this.flaeche.clientWidth, p = punkte.reduce((m, q) => (Math.abs(q.x - hier) < Math.abs(m.x - hier) ? q : m)), [strich, kreis] = this.kreuz.children;
    for (const name of ["x1", "x2"]) strich.setAttribute(name, p.x);
    kreis.setAttribute("cx", p.x);
    kreis.setAttribute("cy", p.y);
    this.kreuz.setAttribute("visibility", "visible");
    const zeit = `${anderntags(x.t, x.x) ? `${kurzerTag(p.t)} ` : ""}${uhr(p.t)} Uhr: `, weg = (a.wertlos && p.t >= a.wertlos) || (x.art === "ko" && p.t >= x.x);
    return this.zeile.replaceChildren(zeit, ...(p.t < x.t ? [`Kurs ${zahl(p.k)} ${x.w || "$"}, noch nicht gekauft`] : weg ? [el("b", { class: "runter" }, "wertlos")] : [el("b", { class: ton(p.e) }, geld(p.e)), `, Kurs ${zahl(p.k)} ${x.w || "$"}`]));
  }
}

/** Jeder Kauf ein Balken, der älteste links: nach oben im Plus, nach unten im Minus. */
function balken(kaeufe) {
  const werte = kaeufe.map(ergebnis).filter((e) => e !== null).slice(0, 40).reverse(), hoch = Math.max(0, ...werte), spanne = hoch - Math.min(0, ...werte) || 1;
  const e = el("div", { class: "kaufbalken", role: "img", "aria-label": `Jeder Kauf ein Balken, der älteste zuerst: ${werte.map((w) => geld(w)).join(", ")}` }, werte.map((w) => {
    const i = el("i", { class: w < 0 ? "runter" : "hoch" });
    Object.assign(i.style, { top: `${(100 * (hoch - Math.max(w, 0))) / spanne}%`, height: `${(100 * Math.abs(w)) / spanne}%` });
    return el("span", null, i);
  }));
  e.style.setProperty("--null", `${(100 * hoch) / spanne}%`);
  return e;
}

const anzahl = (n) => (n === 1 ? "1 Kauf" : `${n} Käufe`);

export class Rueckschau {
  /** app: { buch, spur(s): was live kam, melde(text), neu(): die Seite neu zeichnen, zurueck() } */
  constructor(app) {
    Object.assign(this, { app, x: null, bild: new Bild(), alle: new Set(), jahr: "" });
    this.oben = el("section", { class: "abwaegung" });
    this.satz = el("div", { class: "befund" });
    this.zahlen = el("div", { class: "felder drei" });
    this.karte = el("div", { class: "karte" }, this.bild.zeile, this.bild.flaeche, this.zahlen, this.satz);
    this.genau = el("div");
    this.summe = el("div");
    this.fuss = el("div");
  }

  /** Die Seite zu einem Kauf. */
  seite(i) {
    this.x = this.app.buch.finde(i);
    if (!this.x?.x) return el("div", { class: "leer" }, el("p", null, "Diesen Kauf gibt es im Rückblick nicht mehr."), el("a", { class: "knopf breit", href: "#trades" }, symbol("trades"), "Zu deinen Trades"));
    this.offen = this.x.art === "weg" && !Number.isFinite(this.x.zu);
    this.sicher = false;
    this.auffrischen();
    this.genauer();
    this.loeschknopf();
    return el("article", { class: "rueckschau" }, this.oben, this.karte, this.genau, this.summe, this.fuss,
      el("p", { class: "leise mitte" }, `Gerechnet aus dem Kurs der Aktie, also ungefähr. Die ${2 * GEBUEHR} € Gebühren sind schon abgezogen. Den besten Moment kennt man immer erst hinterher. Das alles liegt nur auf deinem Handy.`));
  }

  /** Bei neuen Kursen: Zwei Stunden lang läuft das Bild nach dem Verkauf noch weiter. */
  auffrischen() {
    const { x, app } = this;
    if (!x?.x) return;
    const a = (this.a = auswerten(x, app.spur(x.s))), mehrere = anderntags(x.t, x.x), wann = mehrere ? `${tag(x.t)}, ${uhr(x.t)} Uhr bis ${tag(x.x)}, ${uhr(x.x)} Uhr` : `${tag(x.t)}, ${uhr(x.t)} bis ${uhr(x.x)} Uhr`;
    this.oben.replaceChildren(wappen(x.s), el("p", { class: "leise" }, "Dein Trade im Rückblick"), el("h1", null, `${x.n} ${richtig(x)}`), el("p", { class: "satz-dazu" }, wann), el("p", { class: "leise" }, `${betrag(x.b)} € Einsatz, Hebel ${Math.round(x.h)}`));
    const feld = (wert, wort, klasse = "") => el("div", null, el("b", { class: klasse }, wert), el("span", null, wort)), weg = x.art === "weg";
    this.karte.classList.toggle("ohne-bild", weg);
    if (weg) {
      this.zahlen.replaceChildren(...(a.genau ? [feld(geld(a.ergebnis, true), "dein Ergebnis", ton(a.ergebnis))] : []));
      this.zahlen.hidden = !a.genau;
      this.satz.replaceChildren(el("p", null, "Dieser Kauf ist nicht mehr beim System eingetragen, ohne dass du „Bin raus“ getippt hast."));
    } else {
      this.bild.zeichnen(x, a);
      this.zahlen.hidden = false;
      this.zahlen.replaceChildren(feld(geld(a.ergebnis, a.genau), a.genau || !ton(a.ergebnis) ? "dein Ergebnis" : `ungefähr ${a.ergebnis > 0 ? "verdient" : "verloren"}`, ton(a.ergebnis)),
        ...(this.bild.zeigtBesten() ? [feld(geld(a.best.e), a.best.t > x.x ? `um ${uhr(a.best.t)} möglich` : `um ${uhr(a.best.t)} erreicht`)] : []), feld(dauer(a.sekunden), x.art === "ko" ? "bis zum Knock-out" : "gehalten"));
      this.satz.replaceChildren(...befund(x, a).map((s, i) => el("p", i ? { class: "leise" } : null, s)));
    }
    const monat = app.buch.monate().find((m) => m.kaeufe.includes(x));
    this.summe.replaceChildren(el("a", { class: "karte tipp monatszeile", href: "#trades" }, el("div", null, el("b", null, monatWort(x.x)), el("p", null, anzahl(monat.kaeufe.length))), el("b", { class: `ergebnis ${ton(monat.summe)}` }, geld(monat.summe)), symbol("weiter", "symbol leise")));
  }

  /** „Was kam wirklich zurück?“ Damit stimmt das Ergebnis auf den Cent, und beim Kauf ohne „Bin raus“ gibt es überhaupt eins. */
  genauer() {
    const { x, app } = this, da = Number.isFinite(x.zu);
    if (!this.offen) {
      return this.genau.replaceChildren(el("button", { type: "button", class: "karte tipp", onclick: () => { this.offen = true; this.genauer(); this.genau.querySelector("input").focus(); } }, symbol("stift"),
        el("div", null, el("b", null, da ? `${zahl(x.zu)} € kamen zurück` : "Was kam wirklich zurück?"), el("p", null, da ? `Minus ${betrag(x.b)} € Einsatz und ${GEBUEHR} € Gebühr beim Kauf: ${geld(ergebnis(x), true)}. Tippe, um es zu ändern.` : "Trag den Betrag aus Trade Republic ein, dann stimmt es auf den Cent."))));
    }
    const feld = el("input", { type: "text", id: "zurueck", inputmode: "decimal", enterkeyhint: "done", autocomplete: "off", placeholder: da ? zahl(x.zu) : "zum Beispiel 66,40" }), fehler = el("p", { class: "fehler", role: "status" });
    const fertig = () => {
      const wert = zahlAus(feld.value, x.b), leer = !feld.value.trim(); // leer: Es bleibt, wie es war
      if (!leer && (wert === null || wert > 1000 * x.b)) { fehler.textContent = "Das ist kein Betrag. Tippe zum Beispiel 66,40."; return; }
      if (!leer) app.buch.zurueck(x.i, wert);
      this.offen = false;
      feld.blur();
      this.genauer();
      this.auffrischen();
    };
    feld.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); fertig(); } });
    return this.genau.replaceChildren(el("div", { class: "karte" }, el("h2", null, "Was kam wirklich zurück?"), el("p", { class: "leise" }, "In Trade Republic steht es beim Verkauf. Ist der Schein wertlos, tippe 0."),
      el("div", { class: "feld" }, el("label", { for: "zurueck" }, "Betrag in Euro"), feld), fehler, el("button", { type: "button", class: "knopf breit", onclick: fertig }, symbol("haken"), "Speichern")));
  }

  /** Beim ersten Tippen fragt der Knopf nach, beim zweiten löscht er. */
  loeschknopf() {
    const { x, app } = this;
    this.fuss.replaceChildren(el("button", { type: "button", class: "knopf breit leise", onclick: () => {
      if (this.sicher) { app.buch.loeschen(x.i); app.melde("Gelöscht."); return app.zurueck(); }
      this.sicher = true;
      return this.loeschknopf();
    } }, symbol("muell"), this.sicher ? "Wirklich aus dem Rückblick löschen?" : "Aus dem Rückblick löschen"));
  }

  /** Unter der Meldung, dass ein Kauf ausgeknockt wurde: der Weg zum Rückblick. */
  hinweis(m) {
    const x = this.app.buch.zurMeldung(m);
    return x && el("a", { class: "karte tipp", href: `#trade=${x.i}` }, symbol("uhr"), el("div", null, el("b", null, "Dein Trade im Rückblick"), el("p", null, `${x.n} ${richtig(x)}, ${dauer(x.x - x.t)} gehalten`)), symbol("weiter", "symbol leise"));
  }

  /** Auf der Seite „Trades“: der Monat als Balken, darunter jeder Kauf. */
  liste() {
    const [neu, ...frueher] = this.app.buch.monate();
    return neu ? el("section", null, el("h3", { class: "tag" }, "Deine Käufe im Rückblick"), this.monat(neu), frueher.map((m) => el("details", { class: "karte frueher" },
      el("summary", null, el("span", null, monatJahr(m.kaeufe[0].x)), el("b", { class: ton(m.summe) }, geld(m.summe))), this.inhalt(m)))) : null;
  }

  monat(m) {
    return el("div", { class: "karte" }, el("header", { class: "monatskopf" }, el("h2", null, monatWort(m.kaeufe[0].x)), el("b", { class: ton(m.summe) }, geld(m.summe))), this.inhalt(m));
  }

  inhalt(m) {
    const kurz = 5, alle = this.alle.has(m.monat) || m.kaeufe.length <= kurz + 1;
    return [balken(m.kaeufe), el("p", { class: "leise" }, `${anzahl(m.kaeufe.length)}, ${m.plus} im Plus. Ungefähr gerechnet und nach Gebühren.${m.offen ? ` Bei ${m.offen === 1 ? "einem" : m.offen} fehlt noch das Ergebnis.` : ""}`),
      el("div", { class: "kaufliste" }, m.kaeufe.slice(0, alle ? undefined : kurz).map((x) => this.zeile(x))),
      alle ? null : el("button", { type: "button", class: "knopf breit", onclick: () => { this.alle.add(m.monat); this.app.neu(); } }, `Alle ${m.kaeufe.length} zeigen`)];
  }

  zeile(x) {
    const e = ergebnis(x), wann = `${tag(x.t)}, ${uhr(x.t)}`;
    return el("a", { class: "zeile", href: `#trade=${x.i}` }, wappen(x.s), el("div", { class: "wer" }, el("b", null, `${x.n} ${richtig(x)}`), el("small", null, x.art === "ko" ? `${wann}, Knock-out` : x.art === "weg" ? `${wann}, Ergebnis fehlt` : `${wann}, ${dauer(x.x - x.t)}`)),
      el("span", { class: `pille ${e === null ? "null" : ton(e) || "null"}` }, e === null ? "Eintragen" : geld(e, Number.isFinite(x.zu))));
  }
}
