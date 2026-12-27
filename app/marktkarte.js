// Die Markt-Karte: jede Aktie eine Kachel. Grün steigt, rot fällt, und je weiter eine Aktie heute läuft, desto größer ist ihre Kachel.
// Zahl und Farbe gehen mit jedem Kurs mit. Umgeräumt wird höchstens alle fünf Sekunden, nur wenn sich wirklich etwas verschoben hat, und nie unter dem Finger.
import { el } from "./ansicht.js";
import { prozent } from "./chart.js";
import { wappen } from "./wappen.js";

const SOCKEL = 1.15, DECKEL = 9; // Prozent: So groß ist auch die Kachel einer Aktie, die stillsteht. Mehr als DECKEL macht sie nicht größer, sonst bliebe für die anderen kein Platz
const HOCH = [24, 118, 93], MITTE = [34, 43, 47], TIEF = [168, 58, 68], PAUSE = 5000, HOEHE = 0.97; // HOEHE: Verhältnis zur Breite, siehe .marktkarte in stil.css

const gross = (v) => SOCKEL + Math.min(DECKEL, Math.abs(100 * v));
const farbe = (v) => { const a = Math.abs(v) < 0.0005 ? 0 : Math.min(1, 0.24 + Math.abs(100 * v) / 3.4), ziel = v > 0 ? HOCH : TIEF; return `rgb(${MITTE.map((m, i) => Math.round(m + (ziel[i] - m) * a)).join(" ")})`; };

/** Eine Fläche so auf die Werte verteilen, dass jede Kachel möglichst quadratisch bleibt. Der größte Wert steht vorn. → [[links, oben, breit, hoch] …] */
export function aufteilen(werte, breite, hoehe) {
  const summe = werte.reduce((a, b) => a + b, 0) || 1, f = werte.map((w) => (w / summe) * breite * hoehe), raus = [];
  const dick = (reihe, k) => reihe.reduce((a, b) => a + b, 0) / k, schief = (reihe, k) => { const d = dick(reihe, k) ** 2; return Math.max(...reihe.map((a) => Math.max(a / d, d / a))); };
  let x = 0, y = 0, b = breite, h = hoehe, i = 0;
  while (i < f.length) {
    const quer = b >= h, k = quer ? h : b, reihe = [f[i++]];
    while (i < f.length && schief([...reihe, f[i]], k) <= schief(reihe, k)) reihe.push(f[i++]);
    const d = dick(reihe, k);
    let o = 0;
    for (const a of reihe) {
      raus.push(quer ? [x, y + o, d, a / d] : [x + o, y, a / d, d]);
      o += a / d;
    }
    if (quer) { x += d; b -= d; } else { y += d; h -= d; }
  }
  return raus;
}

export class Marktkarte {
  /** lage(): { aktien: [{ s, n }], kurs(s) → { v } oder null, war: „am Donnerstag“, wenn gerade nicht gehandelt wird, still: Es liegt gerade ein Finger auf dem Bildschirm } */
  constructor(lage) {
    Object.assign(this, { lage, kacheln: new Map(), gelegt: new Map(), geordnet: 0, bestellt: false, zahl: el("span", { class: "leise" }), feld: el("div", { class: "marktkarte" }), fuss: el("p", { class: "leise" }) });
    this.element = el("section", { class: "karte", "aria-label": "Markt-Karte" }, el("header", null, el("h2", null, "Markt-Karte"), this.zahl), this.feld, this.fuss);
  }

  /** Für die Seite „Aktien“. null: Es gibt noch keine Kurse. */
  karte() {
    this.geordnet = 0;
    this._zeichnen();
    return this.kacheln.size ? this.element : null;
  }

  /** Bei jedem neuen Kurs. Kommen mehrere auf einmal, wird nur einmal gezeichnet. */
  auffrischen() {
    if (this.bestellt) return;
    this.bestellt = true;
    queueMicrotask(() => { this.bestellt = false; this._zeichnen(); });
  }

  _zeichnen() {
    const { aktien, kurs, war, still } = this.lage(), da = aktien.map(({ s, n }) => ({ s, n, v: kurs(s)?.v })).filter((x) => Number.isFinite(x.v));
    const setzen = (e, text) => { if (e.textContent !== text) e.textContent = text; }, hoch = da.filter((x) => x.v >= 0.0005).length, runter = da.filter((x) => x.v <= -0.0005).length;
    for (const [s, k] of this.kacheln) if (!da.some((x) => x.s === s)) { k.e.remove(); this.kacheln.delete(s); this.gelegt.delete(s); this.geordnet = 0; }
    for (const { s, n, v } of da) {
      if (!this.kacheln.has(s)) {
        const wert = el("b"), innen = el("div", null, wappen(s), el("span", null, n), wert), e = el("a", { href: `#aktie=${s}` }, innen);
        this.kacheln.set(s, { e, wert, innen });
        this.feld.append(e);
        this.geordnet = 0;
      }
      const k = this.kacheln.get(s), text = prozent(v);
      setzen(k.wert, text);
      k.innen.style.backgroundColor = farbe(v);
      k.e.setAttribute("aria-label", `${n} ${text}`);
    }
    const wort = (zahl, einer, viele, frueher) => zahl > 0 && `${zahl} ${war ? frueher : zahl === 1 ? einer : viele}`;
    setzen(this.zahl, [wort(hoch, "steigt", "steigen", "gestiegen"), wort(runter, "fällt", "fallen", "gefallen")].filter(Boolean).join(", ") || "Alles steht still");
    setzen(this.fuss, war ? `So lief es ${war}. Je weiter eine Aktie gelaufen ist, desto größer ist ihre Kachel.` : "Live: Je weiter eine Aktie heute läuft, desto größer ist ihre Kachel. Grün steigt, rot fällt.");
    const verschoben = da.some((x) => { const alt = this.gelegt.get(x.s) || 0; return Math.abs(gross(x.v) - alt) > 0.05 + 0.12 * alt; });
    if (!this.geordnet || (!still && verschoben && Date.now() - this.geordnet > PAUSE)) this._ordnen(da);
  }

  _ordnen(da) {
    const zuerst = !this.geordnet;
    this.geordnet = Date.now();
    const liste = [...da].sort((a, b) => gross(b.v) - gross(a.v) || a.s.localeCompare(b.s)), felder = aufteilen(liste.map((x) => gross(x.v)), 1, HOEHE);
    liste.forEach(({ s, v }, i) => {
      const [x, y, b, h] = felder[i], { style } = this.kacheln.get(s).e;
      this.gelegt.set(s, gross(v));
      Object.assign(style, { left: `${100 * x}%`, top: `${(100 * y) / HOEHE}%`, width: `${100 * b}%`, height: `${(100 * h) / HOEHE}%` });
    });
    if (zuerst) this.feld.append(...liste.map(({ s }) => this.kacheln.get(s).e)); // Vorleseprogramme lesen die stärkste zuerst. Später nicht mehr: Wer umgehängt wird, gleitet nicht, sondern springt
  }
}
