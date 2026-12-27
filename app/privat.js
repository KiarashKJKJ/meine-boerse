// Die App ist nur für einen kleinen Freundeskreis: der Hinweis dazu, und wie viele Handys mitlesen. Den Link kann jeder weitergeben, der ihn hat.
// Verhindern lässt sich das nicht, aber es fällt auf: Kommt ein Handy dazu, erfahren es alle anderen (Gegenstück: _mitzaehlen in app_kanal.py).
// Sind es zu viele, hilft „Alle anderen abmelden“ (unten).
import { el, symbol } from "./ansicht.js";

const SAETZE = [
  ["schloss", "", "Diese App ist ein kostenloses Hobby für ein paar Freunde. Bitte gib den Link nicht weiter."],
  ["roboter", "", "Die Signale rechnet ein Programm aus. Das ist keine Anlageberatung, und es liegt oft falsch."],
  ["warnung", "warm", "Ob du kaufst, entscheidest nur du. Mit Knock-outs kannst du den ganzen Einsatz verlieren. Für unter 18-Jährige sind sie nichts."],
];
const saetze = () => SAETZE.map(([bild, ton, satz]) => el("p", { class: "mit-symbol" }, symbol(bild, `symbol ${ton}`), el("span", null, satz)));

/** Auf der Startseite, bis jemand „Verstanden“ tippt */
export const bitteLesen = (verstanden) => el("section", { class: "karte privat" }, el("h2", null, "Bitte kurz lesen"), saetze(),
  el("button", { type: "button", class: "knopf breit", onclick: verstanden }, symbol("haken"), "Verstanden"));

/** Unter „Mehr“ steht dasselbe immer */
export const gutZuWissen = () => el("section", { class: "karte privat" }, el("h2", null, "Privat und keine Anlageberatung"), saetze());

/** Was das System schickt: [Zahl der Handys, seit wann es das neueste gibt]. Ein älteres System schickt das nicht. */
const lesen = (hz) => (Array.isArray(hz) && hz[0] > 0 ? { zahl: hz[0], neuestes: hz[1] || 0 } : null);
const handys = (n) => (n === 1 ? "1 Handy" : `${n} Handys`);
/** „heute um 14:05 Uhr“, „gestern um 09:12 Uhr“, „am Montag, 21.12. um 18:30 Uhr“ */
const wann = (t, umWann) => umWann(t).replace(/^um/, "heute um") + " Uhr";

/** Auf der Startseite: Seit dem letzten „Alles klar“ kam ein Handy dazu. Das eigene zählt nicht, und auch keins, das schon vorher da war. */
export function neuesHandy(hz, schonGesehen, umWann, allesKlar) {
  const da = lesen(hz);
  if (!da || da.neuestes <= schonGesehen) return null;
  return el("section", { class: "karte privat" }, el("h2", null, symbol("handy"), "Ein neues Handy liest mit"),
    el("p", null, `Die App wurde ${wann(da.neuestes, umWann)} darauf eingerichtet. Jetzt lesen ${handys(da.zahl)} mit.`),
    el("p", { class: "leise" }, "Gehört es keinem von euch? Dann hat wohl jemand den Link weitergegeben. Was dann hilft, steht unter „Mehr“."),
    el("button", { type: "button", class: "knopf breit", onclick: () => allesKlar(da.neuestes) }, symbol("haken"), "Alles klar"));
}

const REIHE = 12; // so viele kleine Handys passen nebeneinander
/** Unter „Mehr“: „Wer liest mit?“ */
export function werLiestMit(hz, umWann) {
  const da = lesen(hz);
  return el("section", { class: "karte privat" }, el("h2", null, "Wer liest mit?"),
    da ? el("p", { class: "mitleser" }, el("b", null, String(da.zahl)), el("span", null, da.zahl === 1 ? "Handy, nur deins" : "Handys, deins mitgezählt"))
      : el("p", null, "Die Zahl steht hier, sobald das System das nächste Mal läuft."),
    da && da.zahl > 1 && da.zahl <= REIHE && el("div", { class: "handyreihe", "aria-hidden": "true" }, Array.from({ length: da.zahl }, (_, i) => symbol("handy", `symbol ${da.neuestes && i === da.zahl - 1 ? "hoch" : ""}`))),
    da && da.zahl > 1 && da.neuestes > 0 && el("p", null, `Das neueste kam ${wann(da.neuestes, umWann)} dazu.`),
    el("p", { class: "leise" }, "Kommt eins dazu, erfahrt ihr es alle. Gezählt wird, wer Mitteilungen bekommt oder die App in den letzten 7 Tagen offen hatte. Wer nur die ntfy-App benutzt, zählt nicht mit. Namen kennt das System nicht."),
    el("details", null, el("summary", null, "Es sind mehr, als wir sind"),
      el("p", null, "Hat jemand die App neu eingerichtet oder auch am Computer geöffnet, zählt er ein paar Tage doppelt. Sonst hat wohl jemand den Link weitergegeben."),
      el("p", null, "Ein einzelnes Handy lässt sich nicht aussperren. Du kannst aber alle anderen auf einmal abmelden. Wieder rein kommt dann nur, wer von dir den neuen Link bekommt.")),
    el("a", { class: "knopf breit", href: "#abmelden" }, symbol("raus"), "Alle anderen abmelden"));
}

// ---------------------------------------------------------------- Alle anderen abmelden
// Alles in der App hängt an einem Code. Einen neuen denkt sich dieses Handy selbst aus. Du trägst ihn auf GitHub ein, die App wird damit neu
// gebaut (werkzeuge/app_online.sh), und dann wechselt dieses Handy von allein (codeGeaendert in app.js). Alle anderen kennen ihn nicht.
const ZEICHEN = "abcdefghjkmnpqrstuvwxyz023456789"; // 32 Stück, ohne i, l, o und 1: Die verwechselt man leicht
export const neuerCode = () => "signale-" + Array.from(crypto.getRandomValues(new Uint8Array(20)), (x) => ZEICHEN[x % 32]).join("").replace(/.{4}(?=.)/g, "$&-");

/** Wo der Code auf GitHub steht. Das sagt die Adresse der App: <name>.github.io/<projekt>/ */
export function codeSeite({ hostname, pathname }) {
  const name = /^([\w-]+)\.github\.io$/.exec(hostname)?.[1], projekt = pathname.split("/")[1];
  return name && projekt ? `https://github.com/${name}/${projekt}/settings/secrets/actions` : "https://github.com/";
}

const eintragen = (kopieren, seite, schon) => [
  el("button", { type: "button", class: "knopf breit", onclick: kopieren }, symbol(schon ? "haken" : "kopie"), schon ? "Noch einmal kopieren" : "Neuen Code kopieren"),
  el("a", { class: "knopf breit", href: seite, target: "_blank", rel: "noopener noreferrer" }, symbol("link"), "GitHub öffnen")];

/** Die Seite dazu. wartet: Dieses Handy hat sich schon einen Code ausgedacht */
export function alleAbmelden({ wartet, kopieren, seite }) {
  const [code, github] = eintragen(kopieren, seite, wartet);
  const schritt = (bild, wort, text, knopf) => el("li", null, el("span", { class: "zeichen" }, symbol(bild)), el("div", null, el("b", null, wort), el("p", null, text), knopf));
  return el("div", null, el("h1", { class: "seite" }, "Alle anderen abmelden"),
    el("p", null, "Die App bekommt einen neuen Code. Dein Handy kennt ihn schon und bleibt drin. Alle anderen fliegen raus und bekommen nichts mehr, auch nicht in der ntfy-App."),
    el("ol", { class: "schritte" },
      schritt("kopie", "1. Neuen Code kopieren", "Dein Handy denkt sich einen aus, den niemand erraten kann.", code),
      schritt("stift", "2. Auf GitHub eintragen", "Melde dich dort an, falls nötig. Tippe neben NTFY_THEMA auf den Stift, füg den Code in das große Feld ein und tippe auf „Update secret“. Fehlt das Feld, tippe vorher auf „enter a new value“.", github),
      schritt("uhr", "3. Warten", "Den Rest macht die App allein. Am Wochenende dauert das etwa eine Stunde, an Börsentagen bis zu fünf Stunden. Dann wechselt dein Handy von selbst.",
        wartet && el("p", { class: "warten", role: "status" }, el("span", { class: "dreher" }), "Dein Handy wartet auf den neuen Code."))),
    el("p", { class: "leise" }, "Das kann nur, wem das GitHub-Projekt gehört. Bei allen anderen passiert hier nichts. Soll danach jemand wieder mitlesen, bekommt er von dir den neuen Link."));
}

/** Der neue Code gilt, und dieses Handy kennt ihn: oben auf der Startseite, bis jemand „Alles klar“ tippt */
export const geschafft = (teilen, allesKlar) => el("section", { class: "karte privat" }, el("h2", null, symbol("gut", "symbol hoch"), "Alle anderen sind abgemeldet"),
  el("p", null, "Die App hat jetzt den neuen Code, und nur dein Handy kennt ihn."),
  el("p", { class: "leise" }, "Soll jemand weiter mitlesen? Dann schick ihm den neuen Link. Er kopiert ihn und tippt in seiner App auf „Kopierten Code einfügen“."),
  el("div", { class: "knoepfe" }, el("button", { type: "button", class: "knopf", onclick: teilen }, symbol("teilen"), "Link schicken"), el("button", { type: "button", class: "knopf", onclick: allesKlar }, symbol("haken"), "Alles klar")));

/** Auf GitHub steht ein neuer Code, aber nicht der von diesem Handy: Dann ist es selbst draußen, bis der richtige dort steht */
export const falscherCode = (kopieren, seite) => el("section", { class: "karte privat" }, el("h2", null, symbol("warnung", "symbol warm"), "Auf GitHub steht ein anderer Code"),
  el("p", null, "Er ist nicht der, den sich dein Handy ausgedacht hat. Kopier ihn noch einmal und trag ihn dort neu ein."), eintragen(kopieren, seite, true));
