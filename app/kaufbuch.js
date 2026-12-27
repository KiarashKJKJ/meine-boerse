// Das Kaufbuch: Die App merkt sich jeden eigenen Kauf, auch wenn er längst verkauft ist. Daraus werden der Rückblick und die Summe im Monat
// (rueckschau.js). Es liegt nur auf diesem Handy. Das System kennt bloß, was gerade offen ist.
import { entpacke } from "./chart.js";
import { SPREAD } from "./rechner.js";

const ZINS = 0.07;        // im Jahr, auf den geliehenen Teil: Das kostet ein Knock-out über Nacht (live.finanzierung_pa in config.yaml)
export const GEBUEHR = 1; // € je Auftrag bei Trade Republic (gebuehr_pro_order_eur)
const DANACH = 7200;      // Sekunden: So lange nach dem Verkauf schaut die App noch, ob es besser gegangen wäre
const VERTIPPT = 60;      // Sekunden: Wer den Kauf so schnell wieder austrägt, hatte sich nur vertippt …
const ANDERSHERUM = 300;  // … oder ihn so schnell andersherum einträgt
const KURZ = 2700;        // Sekunden: Bis dahin lohnen sich 1-Minuten-Kerzen
const WOCHE = 8 * 86400;  // Sekunden: Viel weiter reicht kein Chart zurück
const HOECHSTENS = 400, MIT_KURSEN = 150; // so viele Käufe behält sie, bei so vielen davon auch die Kurse für das Bild
const FELDER = ["s", "n", "r", "e", "ko", "h", "b", "w", "t"]; // wie im Stand (_trade_daten in signal_system/sofort.py)
const KNOCKOUT = /Knock-out-Marke .+ erreicht/; // so heißt die Meldung dazu (_drin_alarm in signal_system/bedienung.py)

const kalender = (zone) => new Intl.DateTimeFormat("de-DE", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
const BERLIN = kalender("Europe/Berlin"), NEWYORK = kalender("America/New_York");
/** Sekunden seit 1970 → [„2026-12-28“, Minuten seit Mitternacht], in Deutschland oder in New York */
export function ablesen(t, zone = BERLIN) {
  const x = Object.fromEntries(zone.formatToParts(t * 1000).map((p) => [p.type, p.value]));
  return [`${x.year}-${x.month}-${x.day}`, 60 * x.hour + Number(x.minute)];
}
const tageDazwischen = (a, b) => Math.max(0, Date.parse(ablesen(b)[0]) - Date.parse(ablesen(a)[0])) / 864e5;
/** Für den Knock-out zählt bei US-Aktien meist nur die Zeit, in der die US-Börse offen hat. */
const boerseOffen = (t) => { const [, minute] = ablesen(t, NEWYORK); return minute >= 570 && minute < 960; };
/** Nur dann lässt sich ein Schein bei Trade Republic meist verkaufen. */
const verkaeuflich = (t) => { const [, minute] = ablesen(t - 1); return minute >= 480 && minute < 1320; };

const vz = (x) => (x.r === "SHORT" ? -1 : 1);
/** Unter diesem Namen steht ein Kauf im Buch. */
export const kennung = (p) => `${p.s}.${p.t}`;
/** Was der Schein ungefähr gebracht hätte, wenn die Aktie zur Zeit t bei kurs stand: 0,4 = 40 % im Plus. Wie Papierdepot.rendite im System. */
export const wert = (x, kurs, t) => Math.max(-1, x.h * vz(x) * (kurs / x.e - 1) - SPREAD - (Math.max(0, x.h - 1) * ZINS * tageDazwischen(x.t, t)) / 365);
/** … in Euro, und die Gebühren sind schon weg. Wertlos geworden: Verkaufen kostet dann nichts mehr. */
const uebrig = (x, r) => x.b * r - GEBUEHR * (r <= -1 ? 1 : 2);
const schaetzung = (x) => uebrig(x, x.art === "ko" ? -1 : wert(x, x.k, x.x));
/** Was der Kauf gebracht hat: genau, wenn eingetragen ist, was zurückkam (zu), sonst geschätzt. null = Das weiß die App nicht. */
export const ergebnis = (x) => (Number.isFinite(x.zu) ? x.zu - x.b - GEBUEHR : x.art === "weg" ? null : schaetzung(x));

/** Von wann bis wann das Bild geht: ein Stück vor dem Kauf bis zwei Stunden nach dem Verkauf, höchstens bis Trade Republic um 22 Uhr schließt. */
export function fenster(x) {
  const vorlauf = Math.min(3600, Math.max(900, 0.3 * (x.x - x.t))), abend = x.x + 60 * (1320 - ablesen(x.x)[1]);
  return [x.t - vorlauf, x.art === "ko" ? x.x + 900 : Math.max(x.x + 600, Math.min(x.x + DANACH, abend))];
}

/** Kerzen: [Anfang, Ende, Schluss, Tief, Hoch, Minuten]. Die letzte in einem Chart lief noch, sie endet früher. */
const ueberlappt = (a, b) => a[0] < b[1] && b[0] < a[1];
const besser = (a, b) => a[5] < b[5] || (a[5] === b[5] && a[1] > b[1]);
/** Die Kerzen aus einem Chart (c, von stand) dazulegen, soweit sie ins Bild gehören. Feinere gehen vor. Rückgabe: Ist etwas dazugekommen? */
function dazulegen(x, c, stand) {
  const [von, bis] = fenster(x), rund = (k) => Math.round(k * 1000) / 1000, lang = 60 * c.m;
  if (c.m > 60 || (c.m === 1 && x.x - x.t > KURZ)) return false;
  const neu = entpacke(c).map((k) => [k.zeit / 1000, Math.min(k.zeit / 1000 + lang, stand), rund(k.zu), rund(k.tief), rund(k.hoch), c.m])
    .filter(([a, e]) => e > a && e > von && e <= (c.m === 1 ? Math.min(bis, x.x + 1800) : bis) + 300 && verkaeuflich(e));
  const bleibt = x.v.filter((a) => !neu.some((b) => ueberlappt(a, b) && besser(b, a))), dazu = neu.filter((b) => !bleibt.some((a) => ueberlappt(a, b)));
  if (dazu.length) x.v = [...bleibt, ...dazu].sort((a, b) => a[0] - b[0]);
  return dazu.length > 0;
}
/** Fehlen am Ende noch Kurse, die ins Bild gehören? */
const lueckenhaft = (x) => { const [, ende = 0, , , , minuten = 0] = x.v.at(-1) || []; return ende < fenster(x)[1] - Math.max(300, 60 * minuten); };

/** Der Verlauf fürs Bild: [{ t, k, tief, hoch, e }, …]. e: was dann in Euro übrig geblieben wäre · spur: [[ms, Kurs], …], was seit der letzten
 *  Kerze live kam. Kauf und Verkauf sind eigene Punkte. Passt ein Kurs nicht zur Linie, etwa weil er später eingetragen wurde, liegt der Punkt
 *  trotzdem auf ihr, sonst hätte sie dort eine Zacke. */
export function verlauf(x, spur = []) {
  const [von, bis] = fenster(x), kerzen = x.v.map(([a, t, k, tief, hoch]) => ({ a, t, k, tief, hoch })), letzte = kerzen.at(-1)?.t ?? von;
  for (const [ms, k] of spur) if (ms / 1000 > letzte && ms / 1000 <= bis) kerzen.push({ a: ms / 1000, t: ms / 1000, k, tief: k, hoch: k });
  const kurse = kerzen.map((p) => p.k), hoehe = Math.max(...kurse) - Math.min(...kurse);
  const punkt = (t, k, art) => {
    const nach = kerzen.findIndex((p) => p.t >= t), [p, q] = nach > 0 ? [kerzen[nach - 1], kerzen[nach]] : [];
    const dort = q && q.t - p.t <= 3600 ? p.k + ((q.k - p.k) * (t - p.t)) / (q.t - p.t || 1) : k, hier = Math.abs(k - dort) <= Math.max(0.2 * hoehe, 0.0006 * k) ? k : dort;
    return { a: t, t, k: hier, tief: hier, hoch: hier, art };
  };
  const eigene = [punkt(x.t, x.e, "rein"), punkt(x.x, x.k, "raus")];
  const reihe = [...kerzen.filter((p) => eigene.every((y) => Math.abs(y.t - p.t) > 50)), ...eigene].sort((a, b) => a.t - b.t || (a.art === "rein" ? -1 : 1));
  return reihe.map((p) => ({ ...p, e: uebrig(x, wert(x, p.k, p.t)) }));
}

/** Alles, was die Seite zu einem Kauf zeigt. best: der beste Moment zwischen Kauf und Ende · wertlos: Dann wäre der Schein nach dem Verkauf
 *  ausgeknockt worden, ab da zählt nichts mehr (grob: Das weiß die App nur auf eine Viertelstunde oder Stunde genau) · ende: was am Ende des Bildes übrig gewesen wäre · fast: Der Verkauf war fast der beste Moment */
export function auswerten(x, spur = [], jetzt = Date.now() / 1000) {
  const reihe = verlauf(x, spur), [, bis] = fenster(x), hier = schaetzung(x), wieder = (p) => p.t >= x.x && p.art !== "raus";
  const durch = x.art === "raus" && x.ko ? reihe.find((p) => wieder(p) && p.a >= x.x - 60 && boerseOffen(p.t - 1) && vz(x) * ((vz(x) > 0 ? p.tief : p.hoch) - x.ko) <= 0) : null;
  if (durch) for (const p of reihe) if (p.t >= durch.t) p.e = uebrig(x, -1);
  const gehalten = reihe.filter((p) => p.t >= x.t && (x.art !== "ko" || p.t < x.x)), best = gehalten.reduce((a, p) => (!a || p.e > a.e ? p : a), null);
  if (x.art === "ko") for (const p of reihe) if (p.t >= x.x) p.e = uebrig(x, -1);
  const letzter = reihe.at(-1), ende = x.art === "raus" && letzter.t > x.x + 600 ? letzter : null;
  return { reihe, ergebnis: ergebnis(x), hier, genau: Number.isFinite(x.zu), best, grob: durch && durch.t - durch.a > 400, fast: x.art === "raus" && Boolean(best) && best.e - hier <= Math.max(1, 0.04 * x.b), wertlos: durch?.t || 0, ende, bis,
    laeuft: x.art === "raus" && jetzt < bis && !durch, sekunden: x.x - x.t };
}

export class Kaufbuch {
  /** merken(liste): auf dem Handy speichern */
  constructor(merken) {
    this.liste = [];
    this.gelesen = new Set(); // Charts, die schon drin sind
    this.merken = () => {
      this.liste = this.liste.slice(-HOECHSTENS);
      for (const x of this.liste.slice(0, -MIT_KURSEN)) x.v = [];
      merken(this.liste);
    };
  }

  finde(i) { return this.liste.find((x) => x.i === i) || null; }
  /** Was schon wieder verkauft ist, das Neueste zuerst. */
  get verkauft() { return this.liste.filter((x) => x.x).sort((a, b) => b.x - a.x); }

  /** Ein offener Kauf, so wie er im Stand steht. Rückgabe: [Eintrag, hat sich etwas geändert?] */
  eintragen(p) {
    const da = this.finde(kennung(p)), x = da || { i: kennung(p), x: 0, k: 0, art: "", v: [] }, neu = FELDER.filter((f) => x[f] !== p[f]);
    if (!da) this.liste.push(x);
    for (const f of neu) x[f] = p[f];
    return [x, neu.length > 0];
  }

  /** „Bin raus“ getippt, die Aktie steht gerade bei kurs. Es gilt erst, wenn der Kauf im nächsten Stand fehlt. Rückgabe: Kommt dann ein Rückblick? */
  getippt(p, kurs, jetzt) {
    const [x] = this.eintragen(p);
    x.tipp = [Math.round(jetzt), kurs, jetzt - p.t < VERTIPPT];
    this.merken();
    return !x.tipp[2];
  }

  /** Der Tipp ging gar nicht hinaus. */
  dochNicht(p) {
    delete this.finde(kennung(p))?.tipp;
    this.merken();
  }

  /** Ein frischer Stand vom System. kaeufe: was jetzt offen ist · vorher: was es im Stand davor war (mit dem letzten Kurs) · t: von wann er ist */
  stand(kaeufe, vorher, t) {
    const da = new Set(kaeufe.map(kennung));
    let anders = false;
    for (const p of kaeufe) {
      const [x, neu] = this.eintragen(p);
      anders = neu || anders;
      if (x.x) { // Das System hat vom Verkauf doch nichts mitbekommen
        Object.assign(x, { x: 0, k: 0, art: "" });
        delete x.tipp;
        anders = true;
      }
    }
    for (const x of this.liste.filter((y) => !y.x && !da.has(y.i))) {
      const neu = kaeufe.find((p) => p.s === x.s), k = vorher.find((p) => kennung(p) === x.i)?.k || x.e;
      anders = true;
      if (x.tipp ? x.tipp[2] : neu && neu.t - x.t < ANDERSHERUM) this.liste.splice(this.liste.indexOf(x), 1);
      else if (x.tipp) Object.assign(x, { x: Math.max(x.t + 1, x.tipp[0]), k: x.tipp[1], art: "raus" });
      else if (neu) Object.assign(x, { x: neu.t, k, art: "raus" });
      else Object.assign(x, { x: Math.max(x.t + 1, Math.round(t)), k, art: x.ko && vz(x) * (k - x.ko) <= 0 ? "ko" : "weg" });
      if (x.art === "ko") x.k = x.ko;
    }
    if (anders) this.merken();
  }

  /** Zu welchem Kauf gehört die Meldung, dass er ausgeknockt wurde? */
  zurMeldung(m) { return m.a === "alarm" && KNOCKOUT.test(m.h) ? this.liste.find((x) => x.art === "ko" && x.s === m.s && Math.abs(x.x - m.t) < 120) : null; }

  /** Neue Meldungen: Steht darin, dass ein Kauf ausgeknockt wurde? Und zu welchem Rückblick fehlen noch Kurse, die in einem Chart dazu stecken? */
  nachlesen(meldungen) {
    let anders = false;
    for (const x of this.liste) {
      if (!x.x) continue;
      const m = x.art === "weg" && meldungen.find((y) => y.s === x.s && y.a === "alarm" && y.t >= x.t && y.t <= x.x + 60 && KNOCKOUT.test(y.h));
      if (m) { Object.assign(x, { art: "ko", x: Math.max(x.t + 1, m.t), k: x.ko }); anders = true; }
      if (!lueckenhaft(x) && !x.v.some((k) => k[5] > 5)) continue; // alles da, und fein genug
      for (const y of meldungen.filter((z) => z.s === x.s && z.c && z.t > x.t && z.t < x.x + WOCHE && !this.gelesen.has(`${x.i} ${z.i}`)).sort((a, b) => a.t - b.t)) {
        this.gelesen.add(`${x.i} ${y.i}`);
        for (const c of [y.c, ...(y.cc || [])]) anders = dazulegen(x, c, y.t) || anders;
      }
    }
    if (anders) this.merken();
    return anders;
  }

  /** Lohnt es sich, das System dafür noch einmal nach Kursen zu fragen? */
  fehlt(x, jetzt = Date.now() / 1000) { return lueckenhaft(x) && jetzt - x.x < WOCHE; }

  /** Die 1-Minuten-Kerzen kommen nicht als Meldung. */
  minuten(m) {
    const neu = this.liste.filter((x) => x.x && x.s === m.s && m.t > x.t && dazulegen(x, m.c, m.t));
    if (neu.length) this.merken();
    return neu.length > 0;
  }

  /** So viel Geld kam beim Verkauf wirklich zurück. */
  zurueck(i, betrag) {
    this.finde(i).zu = betrag;
    this.merken();
  }

  loeschen(i) {
    this.liste = this.liste.filter((x) => x.i !== i);
    this.merken();
  }

  /** Je Monat, der neueste zuerst: { monat: „2026-12“, kaeufe (der neueste zuerst), summe, plus: wie viele im Plus, offen: bei wie vielen das Ergebnis fehlt } */
  monate() {
    const alle = new Map();
    for (const x of this.verkauft) {
      const monat = ablesen(x.x)[0].slice(0, 7), e = ergebnis(x), da = alle.get(monat) || { monat, kaeufe: [], summe: 0, plus: 0, offen: 0 };
      alle.set(monat, { ...da, kaeufe: [...da.kaeufe, x], summe: da.summe + (e ?? 0), plus: da.plus + (e > 0 ? 1 : 0), offen: da.offen + (e === null ? 1 : 0) });
    }
    return [...alle.values()];
  }
}
