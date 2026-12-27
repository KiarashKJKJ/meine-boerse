// Hype-Radar: Über welche Aktien wird auf Reddit viel mehr geredet als sonst? Gezählt hat das System (signal_system/hype.py), hier steht, was es heißt.
// Auf dem Radar hat jede Aktie ihre feste Richtung. Je näher ihr Zeichen an der Mitte ist, desto mehr wird über sie geredet als sonst.
import { el, svg, symbol } from "./ansicht.js";
import { zahl } from "./chart.js";
import { WAPPEN, wappen } from "./wappen.js";

const VIEL = 10, MITTE = 0.27, HEISS = 6; // Kommentare für einen Vergleich · so nah kommt ein Zeichen an die Mitte (Rand = 1), und zwar ab dem Sechsfachen
const RINGE = [[1, "wie sonst"], [2, "2-mal"], [4, "4-mal"]], RUND = 0.8; // RUND: So weit draußen liegt der Ring „wie sonst“, dahinter ist noch Platz für halbe Zeichen
/** Die bekanntesten, die nicht in der eigenen Liste stehen. Von den anderen gibt es nur das Kürzel. */
const FREMD = { SPY: "S&P 500", QQQ: "Nasdaq 100", GME: "GameStop", AMC: "AMC Kinos", INTC: "Intel", SMCI: "Super Micro", ARM: "Arm", TSM: "TSMC", ASML: "ASML", QCOM: "Qualcomm", CRM: "Salesforce", ADBE: "Adobe", HOOD: "Robinhood", COIN: "Coinbase",
  MSTR: "Strategy", RDDT: "Reddit", SNAP: "Snap", UBER: "Uber", BABA: "Alibaba", PYPL: "PayPal", SHOP: "Shopify", SOFI: "SoFi", BA: "Boeing", F: "Ford", RIVN: "Rivian", NKE: "Nike", WMT: "Walmart", COST: "Costco", UNH: "UnitedHealth", DJT: "Trump Media", RKLB: "Rocket Lab", CRWV: "CoreWeave",
  IONQ: "IonQ", RGTI: "Rigetti", QBTS: "D\u2011Wave", ASTS: "AST SpaceMobile", LUNR: "Intuitive Machines", OKLO: "Oklo", SMR: "NuScale", NBIS: "Nebius", CRCL: "Circle", APP: "AppLovin", HIMS: "Hims & Hers", OPEN: "Opendoor", CVNA: "Carvana", RBLX: "Roblox", LCID: "Lucid", NIO: "Nio", GM: "General Motors",
  SNDK: "SanDisk", WDC: "Western Digital", MRVL: "Marvell", DELL: "Dell", IBM: "IBM", CRWD: "CrowdStrike", SNOW: "Snowflake", SPOT: "Spotify", ROKU: "Roku", PINS: "Pinterest", ABNB: "Airbnb", DKNG: "DraftKings", LULU: "Lululemon", CMG: "Chipotle", SBUX: "Starbucks", TGT: "Target", FDX: "FedEx",
  NVO: "Novo Nordisk", PFE: "Pfizer", MRNA: "Moderna", BAC: "Bank of America", GS: "Goldman Sachs", XOM: "Exxon", LMT: "Lockheed Martin", IWM: "Russell 2000", GLD: "Gold", SLV: "Silber" };
const eintrag = ([s, k, mal, ton, hype]) => ({ s, k, mal: mal / 10, ton, hype: Boolean(hype) });

/** Was das System schickt: [Zeit, Tag, Kommentare, [[Aktie, Kommentare, wievielmal × 10, Ton, Hype?] …], fremde Aktien]. Alles andere heißt: noch nichts da. */
export function lesen(hy) {
  if (!Array.isArray(hy) || !/^\d{4}-\d\d-\d\d$/.test(hy[1]) || !Array.isArray(hy[3])) return null;
  const [zeit, tag, summe, aktien, andere] = hy;
  return { zeit, tag, summe, aktien: aktien.map(eintrag), andere: (andere || []).map(eintrag) };
}

const TAGE = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
/** „heute“, „gestern“ oder „am Donnerstag“. Beides wie „2026-12-28“ */
export function wann(tag, heute) {
  const her = Math.round((Date.parse(heute) - Date.parse(tag)) / 864e5);
  return her <= 0 ? "heute" : her === 1 ? "gestern" : `am ${TAGE[new Date(tag).getUTCDay()]}`;
}

const mal = (x) => (x < 2.3 ? "doppelt" : `${x < 2.75 ? "2,5" : Math.round(x)}\u2011mal`); // dieser Strich bricht nie um
/** Nichts Auffälliges: „so viel wie sonst“, mit Wort „so viel geredet wie sonst“ */
const normal = (x, wort = "") => (x.mal >= 1.8 ? `mehr ${wort}als sonst` : x.mal >= 1.35 ? `etwas mehr ${wort}als sonst` : x.mal > 0.7 ? `so viel ${wort}wie sonst` : `weniger ${wort}als sonst`);
/** „Auf Reddit wird heute 5-mal so viel darüber geredet wie sonst.“ */
export function gerede(x, wo) {
  const heute = wo === "heute";
  if (!x.mal) return `Auf Reddit ${heute ? "reden heute viele darüber" : `haben ${wo} viele darüber geredet`}. Sonst ist das dort kaum ein Thema.`;
  return `Auf Reddit ${heute ? "wird" : "wurde"} ${wo} ${mal(x.mal)} so viel darüber geredet wie sonst.`;
}

/** Dasselbe mit dem Namen: „Über Palantir wird auf Reddit heute 5-mal so viel geredet wie sonst.“ x fehlt: Sie steht nicht unter den fünfzig häufigsten. */
export function ueber(x, name, wo) {
  const heute = wo === "heute";
  if (x?.hype && !x.mal) return heute ? `Über ${name} reden heute viele auf Reddit. Sonst ist das dort kaum ein Thema.` : `Über ${name} haben ${wo} viele auf Reddit geredet. Sonst ist das dort kaum ein Thema.`;
  const wie = !x || (!x.hype && (x.k < VIEL || !x.mal)) ? "kaum geredet" : x.hype ? `${mal(x.mal)} so viel geredet wie sonst` : normal(x, "geredet ");
  return `Über ${name} ${heute ? "wird" : "wurde"} auf Reddit ${wo} ${wie}.`;
}

/** Eine Zeile in der Liste: Ist es mehr als sonst? */
export function vergleich(x) {
  if (x.hype) return x.mal ? `${mal(x.mal)} so viel wie sonst` : "sonst kaum ein Thema";
  if (x.k < VIEL) return "kaum ein Thema";
  return x.mal ? normal(x) : "sonst kaum ein Thema";
}
export const laune = (ton) => (ton > 0 ? "Stimmung eher gut" : ton < 0 ? "Stimmung eher schlecht" : "");
const reihe = (namen) => (namen.length < 2 ? namen.join("") : `${namen.slice(0, -1).join(", ")} und ${namen.at(-1)}`);

/** Überschrift und Sätze zum Radar. name(s) → „Palantir“ */
export function lage(d, name, heute) {
  const wo = wann(d.tag, heute), heiss = d.aktien.filter((x) => x.hype), noch = wo === "heute";
  if (heiss.length) {
    const rest = heiss.slice(1).map((x) => name(x.s));
    return { wo, heiss, kopf: name(heiss[0].s), satz: gerede(heiss[0], wo), dazu: rest.length ? `Auch auffällig: ${reihe(rest)}.` : "" };
  }
  const oben = d.aktien.find((x) => x.k >= VIEL);
  return { wo, heiss, kopf: "Nichts Auffälliges", satz: `Über keine deiner Aktien ${noch ? "wird" : "wurde"} auf Reddit ${wo} viel mehr geredet als sonst.`, dazu: oben ? `Am meisten ${noch ? "geht" : "ging"} es um ${name(oben.s)}.` : "" };
}

/** Wie weit draußen ein Zeichen steht: 1 = wie sonst, in der Mitte sechsmal so viel und mehr */
export function abstand(x) {
  const viel = x.hype ? x.mal || HEISS * 0.75 : Math.min(x.mal || 1, 1.5);
  return Math.max(MITTE, 1 - (1 - MITTE) * (Math.log(Math.max(1, viel)) / Math.log(HEISS)));
}

/** Ein Wort als drei kleine Kreise nebeneinander: [x, y, Halbmesser]. y: so weit liegt es unter dem Punkt, zu dem es gehört */
const alsKreise = (wort, y = 0) => [-1, 0, 1].map((i) => [i * Math.max(0, 0.027 * wort.length - 0.05), y, 0.075]);
/** Der Platz, den ein Zeichen braucht: es selbst und bei einem auffälligen der Name darunter. Alles in Teilen des Rings „wie sonst“, passend zu den Größen in stil.css */
const platz = (hype, name) => (hype ? [[0, 0, 0.2], ...(name ? alsKreise(name, 0.25) : [])] : [[0, 0, 0.135]]);
const SCHILDER = RINGE.map(([x, wort]) => ({ wort, ort: [0, -abstand({ hype: true, mal: x })], kreise: alsKreise(wort) }));

/** Wohin mit den Zeichen? Jede Aktie hat ihre Richtung. Wo es eng wird, rücken sie zur Seite. Reicht das nicht, gehen die ruhigen ein Stück nach außen.
 *  Die auffälligen bleiben so nah an der Mitte, wie es stimmt. Nur wenn sehr viele zugleich auffallen, machen auch sie Platz.
 *  punkte: [{ s, ruhig, weit, kreise: siehe platz }] → { orte: Map s → [x, y], 1 = am Ring „wie sonst“ · passt: Nichts liegt übereinander } */
export function verteilen(punkte, reihenfolge, gesperrt = SCHILDER) {
  const liste = punkte.map((p) => ({ ...p, winkel: ((reihenfolge.indexOf(p.s) + 1) * 137.508 * Math.PI) / 180 })), ort = (p) => p.ort || [p.weit * Math.sin(p.winkel), -p.weit * Math.cos(p.winkel)];
  let eng = true;
  for (let runde = 0; runde < 200 && eng; runde++) {
    eng = false;
    for (const [i, a] of liste.entries()) {
      for (const b of [...liste.slice(i + 1), ...gesperrt]) {
        const [ax, ay] = ort(a), [bx, by] = ort(b), zuNah = Math.max(...a.kreise.flatMap(([x, y, r]) => b.kreise.map(([x2, y2, r2]) => r + r2 - Math.hypot(ax + x - bx - x2, ay + y - by - y2))));
        if (zuNah <= 0) continue;
        eng = true;
        const dreh = (ax * by - ay * bx || 0.001) > 0 ? -1 : 1, stueck = Math.min(0.12, zuNah / 2 + 0.004);
        a.winkel += (dreh * stueck) / a.weit;
        if (!b.ort) b.winkel -= (dreh * stueck) / b.weit;
        if (runde > 40) for (const p of [a, b]) if (p.ruhig) p.weit = Math.min(1.1, p.weit + 0.01);
      }
    }
  }
  return { orte: new Map(liste.map((p) => [p.s, ort(p)])), passt: !eng };
}
/** Alle Zeichen auf dem Radar → { orte, namen: bei diesen Aktien steht der Name dabei }. Passen nicht alle Namen hin, bleiben die der auffälligsten.
 *  Wie die anderen heißen, steht in der Liste darunter. */
export function plaetze(aktien, name, reihenfolge) {
  const heiss = aktien.filter((x) => x.hype).map((x) => x.s);
  for (let n = Math.min(3, heiss.length); ; n--) {
    const namen = heiss.slice(0, n), { orte, passt } = verteilen(aktien.map((x) => ({ s: x.s, ruhig: !x.hype || !n, weit: abstand(x), kreise: platz(x.hype, namen.includes(x.s) && name(x.s)) })), reihenfolge);
    if (passt || n < 1) return { orte, namen };
  }
}

/** Der Bildschirm: Ringe und ein Strahl, der sich dreht. */
const schirm = (klasse, ...darauf) => el("div", { class: `radar ${klasse}` }, el("div", { class: "strahl", "aria-hidden": "true" }),
  svg("svg", { viewBox: "0 0 200 200", "aria-hidden": "true" }, ...RINGE.map(([x]) => svg("circle", { cx: 100, cy: 100, r: (100 * RUND * abstand({ hype: true, mal: x })).toFixed(1) })), svg("path", { d: "M100 4V196M4 100H196" })), ...darauf);
const hin = (e, [x, y], rund = RUND) => { Object.assign(e.style, { left: `${(50 + 50 * rund * x).toFixed(2)}%`, top: `${(50 + 50 * rund * y).toFixed(2)}%` }); return e; };

export class Hype {
  /** jetzt(): { hy: was im Stand steht, heute: „2026-12-28“, name(s), aktien: alle Kürzel in fester Reihenfolge, uhr(t) → „16:45“ oder „Do, 22:00“ } */
  constructor(jetzt) {
    Object.assign(this, { jetzt, zeilen: new Map(), klein: el("div", { class: "radar-klein" }), kopf: el("b"), satz: el("p"), schirm: el("div"), titel: el("h1"), dazu: el("p", { class: "satz-dazu" }), unten: el("div"), fuss: el("p", { class: "leise hypequelle" }) });
    this.karteElement = el("a", { class: "karte tipp hypekarte", href: "#hype" }, this.klein, el("div", null, el("small", null, "Hype-Radar"), this.kopf, this.satz), symbol("weiter", "symbol leise"));
    this.oben = el("section", { class: "abwaegung hype" }, el("p", { class: "leise" }, "Hype-Radar"), this.schirm, this.titel, this.dazu);
  }

  /** Für „Frag die App“: { d: die Zahlen, l: die Lage } oder null */
  da() {
    const { hy, name, heute } = this.jetzt(), d = lesen(hy);
    return d && { d, l: lage(d, name, heute) };
  }

  /** Für die Startseite. null: Es gibt noch keine Zahlen. */
  karte() {
    const da = this.da();
    if (!da) return null;
    const { l } = da, stand = JSON.stringify([l.kopf, l.satz, l.dazu, l.heiss.map((x) => x.s)]);
    if (stand !== this.kleinStand) {
      this.kleinStand = stand;
      this.kopf.textContent = l.kopf;
      this.satz.textContent = [l.satz, l.dazu].filter(Boolean).join(" ");
      const orte = [[0.02, -0.02], [-0.62, 0.42], [0.6, 0.5]];
      this.klein.replaceChildren(schirm("klein", ...l.heiss.slice(0, 3).map((x, i) => hin(el("span", { class: i ? "" : "heiss" }, wappen(x.s)), orte[i], 1))));
      this.karteElement.setAttribute("aria-label", `Hype-Radar: ${l.kopf}. ${this.satz.textContent}`);
    }
    return this.karteElement;
  }

  /** Eine Zeile für die Seite einer Aktie, null: nichts Auffälliges. */
  zeile(s) {
    const da = this.da(), x = da?.l.heiss.find((y) => y.s === s), text = x && gerede(x, da.l.wo);
    if (!x) return null;
    if (this.zeilen.get(s)?.text !== text) this.zeilen.set(s, { text, e: el("a", { class: "karte tipp hypezeile", href: "#hype" }, symbol("feuer"), el("p", null, el("b", null, "Hype-Radar: "), text), symbol("weiter", "symbol leise")) });
    return this.zeilen.get(s).e; // dieselbe wie eben: Ein Tipp geht sonst verloren, wenn genau dann neue Kurse kommen
  }

  /** Die ganze Seite, null: Es gibt noch keine Zahlen. Ist sie gerade offen, bringt derselbe Aufruf sie auf den neuen Stand. */
  seite() {
    const da = this.da();
    if (!da) return null;
    const { d, l } = da, { name, aktien, uhr } = this.jetzt(), stand = JSON.stringify([d, l.wo]);
    if (stand !== this.stand) {
      this.stand = stand;
      this.titel.textContent = l.heiss.length ? `Viel Gerede über ${l.kopf}` : l.kopf;
      this.dazu.textContent = [l.satz, l.dazu].filter(Boolean).join(" ");
      this.schirm.replaceChildren(this._radar(d, name, aktien));
      this.unten.replaceChildren(this._rat(l, name), this._liste(d, l, name, aktien), ...(d.andere.length ? [this._fremde(d, l)] : []));
      this.fuss.replaceChildren(`Gezählt werden Kommentare in „wallstreetbets“, einem der größten Aktien-Foren auf Reddit: ${l.wo}${l.wo === "heute" ? " bisher" : ""} ${zahl(d.summe, 0)}. Das ist nicht viel, kleine Unterschiede bedeuten also nichts. „Sonst“ heißt: an den letzten zehn Handelstagen. Ob die Stimmung gut oder schlecht ist, schätzt ein Computer, und Ironie versteht er nicht. Quelle: `,
        el("a", { href: "https://tradestie.com/", target: "_blank", rel: "noopener noreferrer" }, "Tradestie"), `. Stand: ${uhr(d.zeit)}\u00a0Uhr.`);
    }
    return [this.oben, this.unten, this.fuss];
  }

  _radar(d, name, aktien) {
    const da = d.aktien.filter((x) => WAPPEN[x.s] || aktien.includes(x.s)), { orte, namen } = plaetze(da, name, aktien);
    return schirm("gross", ...SCHILDER.map(({ wort, ort }) => hin(el("small", { class: "radarwort", "aria-hidden": "true" }, wort), ort)),
      ...da.map((x) => hin(el("a", { href: `#aktie=${x.s}`, class: x.hype ? "heiss" : "", "aria-label": `${name(x.s)}: ${vergleich(x)}` }, wappen(x.s), namen.includes(x.s) && el("span", null, name(x.s))), orte.get(x.s))));
  }

  _rat(l, name) {
    const wer = l.heiss.length && name(l.heiss[0].s);
    return el("div", { class: "karte rat" }, el("h2", null, "Was heißt das für dich?"), (wer ? [
      `Viele Leute schauen gerade auf ${wer}. Dann kann der Kurs schneller springen als sonst, nach oben und nach unten.`,
      "Das ist kein Kaufsignal. Viel Gerede heißt nicht, dass die Aktie steigt, und oft reden alle erst, wenn sie schon gesprungen ist.",
    ] : ["Gerade nichts. Sobald über eine deiner Aktien auf einmal viel mehr geredet wird als sonst, rückt ihr Zeichen auf dem Radar zur Mitte.", "Auch dann ist es kein Kaufsignal, nur ein Hinweis, dass gerade viele hinschauen."]).map((x) => el("p", null, x)));
  }

  _liste(d, l, name, aktien) {
    const sonst = (x) => (x.mal ? x.k / x.mal : 0), genug = d.aktien.filter((x) => x.k >= VIEL), weit = Math.max(1, ...genug.map((x) => Math.max(x.k, sonst(x)))), kaum = aktien.filter((s) => !genug.some((x) => x.s === s));
    return el("div", { class: "karte hypeliste" }, el("header", null, el("h2", null, "Deine Aktien auf Reddit"), el("span", { class: "leise" }, "Kommentare ", l.wo)),
      genug.map((x) => {
        const balken = el("i"), strich = el("u");
        balken.style.width = `${((100 * x.k) / weit).toFixed(1)}%`;
        balken.style.background = WAPPEN[x.s]?.farbe || "";
        strich.style.left = `${((100 * sonst(x)) / weit).toFixed(1)}%`;
        return el("a", { class: `hypereihe ${x.hype ? "heiss" : ""}`, href: `#aktie=${x.s}` }, wappen(x.s),
          el("div", null, el("b", null, name(x.s), x.hype && symbol("feuer", "symbol warm")), el("small", null, [vergleich(x), laune(x.ton)].filter(Boolean).join(", "))),
          el("b", { class: "wert" }, zahl(x.k, 0)), el("div", { class: "hypebalken", "aria-hidden": "true" }, balken, sonst(x) > 0 && strich));
      }),
      kaum.length > 0 && el("p", { class: "kaum" }, el("b", null, genug.length ? "Kaum ein Thema: " : `Weniger als ${VIEL} Kommentare: `), `${reihe(kaum.map(name))}.`),
      genug.length > 0 && el("p", { class: "leise" }, `Der weiße Strich zeigt, wie viele Kommentare es sonst ${l.wo === "heute" ? "um diese Zeit wären" : "an einem Tag sind"}.`));
  }

  _fremde(d, l) {
    return el("div", { class: "karte" }, el("h2", null, "Nicht in deiner Liste"), el("p", null, `Auch darüber ${l.wo === "heute" ? "wird" : "wurde"} ${l.wo} auffällig viel geredet:`),
      el("div", { class: "hypefremd" }, d.andere.map((x) => el("p", null, el("b", null, FREMD[x.s] || x.s, FREMD[x.s] && el("span", { class: "leise" }, ` ${x.s}`)), el("small", null, vergleich(x))))));
  }
}
