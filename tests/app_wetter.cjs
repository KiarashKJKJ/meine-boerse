// Das Börsen-Wetter in der App: die Karte auf der Startseite, die Seite dazu und ob beides mit den Live-Kursen mitgeht.
// Ohne Internet (tests/app_umgebung.py), Kurse, Termine und Uhrzeit sind ausgedacht: Im Test ist immer ein Wochentag.
//
//   node tests/app_wetter.cjs [chromium|webkit] [Ordner für Bilder]
const { aufbau, kurs, sekundenBis, verstanden, vorstellen } = require("./app_hilfen.cjs");

const [art = "chromium", bilder = ""] = process.argv.slice(2);
let abbruch = () => {};
const KURSE = { NVDA: 141.7, AAPL: 342.9, MSFT: 497.8, AVGO: 349.1, META: 641.1, TSLA: 388.4, ORCL: 171.2, DIS: 104.3 }; // wie in app_umgebung.py
const glatt = (t) => String(t).replaceAll("\u00a0", " ").replaceAll("−", "-").replace(/\s*\n+\s*/g, " | ").trim();
/** So viele Sekunden, bis es in Deutschland an einem Tag von Montag bis Freitag so spät ist. */
function werktagUm(stunde, minute) {
  let vor = sekundenBis(stunde, minute);
  while (["Sa", "So"].includes(new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", weekday: "short" }).format(Date.now() + 1000 * vor))) vor += 86400;
  return vor;
}

(async () => {
  const probe = await aufbau(art, bilder);
  const { u, seite, bild, pruefe } = probe;
  abbruch = probe.abbruch;
  const bis = async (tun, sekunden = 8) => { for (const ende = Date.now() + sekunden * 1000; Date.now() < ende; await new Promise((r) => setTimeout(r, 50))) { const x = await tun(); if (x) return x; } return null; };
  const s = await seite("dark", { standalone: true, push: false }), morgens = werktagUm(9, 5), nachmittags = werktagUm(17, 40);
  u.befehl(`uhr ${morgens}`);
  await s.goto(u.adresse);
  await vorstellen(s, morgens);
  await s.goto("about:blank");
  await s.goto(u.adresse + "#code=" + u.code);
  await s.getByRole("button", { name: /Später|Los geht/ }).click();
  await verstanden(s);
  const karte = s.locator(".wetterkarte"), name = async () => glatt(await karte.getAttribute("aria-label")), zu = (t) => bis(async () => (await name()).startsWith(t) && name());
  await karte.waitFor();

  // 1. Rechenregeln, mit Lagen zum Nachdenken: Welcher Tag ist gemeint, was steht da, was kommt heute noch?
  const regeln = await s.evaluate(async () => {
    const { Wetter } = await import("./wetter.js"), w = (d, u, n) => ({ d, u, a: "w", n }), q = (d, s, n, z) => ({ d, a: "z", s, n, z }), immer = q("2099-01-01", "DIS", "Disney", "");
    const lage = (heute, uhr, zeilen, mehr = {}) => ({ heute, uhr, um: 0, auf: 0, zu: 0, frisch: false, zeilen: [immer, ...zeilen], vix: [], nasdaq: 0, aktien: [], ...mehr });
    const offen = (minuten, v, mehr = {}) => ({ um: 1000 + 60 * minuten, auf: 1000, zu: 1000 + 60 * 390, frisch: true, nasdaq: v, aktien: Array.from({ length: 4 }, (_, i) => ({ v: v * (i ? 1 : -0.2), ueblich: 0.02, weg: [] })), ...mehr });
    const fed = w("2027-02-17", "20:00", "Fed-Zinsentscheid"), frueh = w("2027-02-17", "14:30", "Inflationsdaten (CPI)"), abend = q("2027-02-17", "NVDA", "Nvidia", "nach Börsenschluss");
    const sagt = (l) => { const x = new Wetter(() => l).jetzt(); return `${x.wann}: ${x.wort}. ${x.satz} [${x.tage.map((t) => t.tag.slice(8)).join()}]`; };
    return {
      freitagabend: sagt(lage("2027-02-13", "10:00", [])), sonntag: sagt(lage("2027-02-14", "20:00", [])), morgen: sagt(lage("2027-02-17", "08:00", [fed, abend])), vorbei: sagt(lage("2027-02-17", "14:45", [frueh])),
      nebel: sagt(lage("2027-02-17", "15:35", [], offen(5, 0.01))), sonne: sagt(lage("2027-02-17", "17:00", [frueh, abend], offen(90, 0.014))), noch: sagt(lage("2027-02-17", "17:00", [fed], offen(90, -0.004))),
      danach: sagt(lage("2027-02-17", "20:30", [fed], offen(300, 0.005))), abends: sagt(lage("2027-02-17", "22:30", [fed], offen(420, -0.03))), alle: sagt(lage("2027-02-17", "17:00", [], offen(90, 0.01, { aktien: [{ v: 0.01, ueblich: 0.02, weg: [] }] }))),
      alt: sagt(lage("2027-02-17", "15:31", [], offen(1, 0.01, { frisch: false }))), leer: new Wetter(() => ({ ...lage("2027-02-17", "08:00", []), zeilen: [{ d: "2027-03-26", a: "b", n: "US-Börse geschlossen", z: "Karfreitag" }] })).karte(),
    };
  });
  const soll = {
    freitagabend: "Börsen-Wetter für Montag: Ruhiger Tag. Es steht kein großer Termin an. [15,16,17,18,19]", sonntag: "Börsen-Wetter für morgen: Ruhiger Tag. Es steht kein großer Termin an. [15,16,17,18,19]",
    morgen: "Börsen-Wetter für heute: Kann wild werden. Um 20 Uhr entscheidet die US-Notenbank über die Zinsen. [17,18,19,22,23]", vorbei: "Börsen-Wetter für heute: Kann wild werden. Um 14:30 Uhr kam die neue Inflation aus den USA. [17,18,19,22,23]",
    nebel: "Börsen-Wetter jetzt: Noch unklar. In ein paar Minuten ist klarer, wohin es geht. [17,18,19,22,23]", sonne: "Börsen-Wetter jetzt: Sehr guter Tag. Nasdaq +1,4 %, 3 von 4 Aktien steigen. [17,18,19,22,23]",
    noch: "Börsen-Wetter jetzt: Schlechter Tag. Nasdaq -0,4 %, 3 von 4 Aktien fallen. Um 20 Uhr entscheidet die US-Notenbank über die Zinsen. [17,18,19,22,23]", danach: "Börsen-Wetter jetzt: Guter Tag. Nasdaq +0,5 %, 3 von 4 Aktien steigen. [17,18,19,22,23]",
    abends: "Börsen-Wetter heute: Sehr wilder Tag. Nasdaq -3,0 %, 3 von 4 Aktien sind gefallen. [17,18,19,22,23]", alle: "Börsen-Wetter jetzt: Sehr guter Tag. Nasdaq +1,0 %, alle 1 Aktien steigen. [17,18,19,22,23]",
    alt: "Börsen-Wetter für heute: Ruhiger Tag. Es steht kein großer Termin an. [17,18,19,22,23]", leer: null,
  };
  const anders = Object.keys(soll).filter((k) => (regeln[k] && glatt(regeln[k])) !== soll[k]);
  pruefe("Zwölf Lagen: der richtige Tag, der richtige Satz, und was vorbei ist, steht in der Vergangenheit", !anders.length, anders.map((k) => `${k}: ${regeln[k] && glatt(regeln[k])}`).join(" / "));

  // 2. Morgens auf der Startseite: die Vorhersage aus dem Kalender
  const vorhersage = await s.evaluate(async () => {
    const { LAGEN, vorhersage } = await import("./wetter.js"), k = await Speicher.wert("kalender"), sm = (await Speicher.wert("stand")).sm, tag = (n) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(Date.now() + n * 864e5);
    const tage = [0, 1, 2, 3, 4, 5, 6].map(tag).filter((t) => new Date(t).getUTCDay() % 6).slice(0, 5).map((t) => vorhersage(t, k.k, [sm[3][0], sm[2][0]]));
    return tage.map((t) => [t.art, LAGEN[t.art][2], t.gruende[0].kurz]);
  });
  const streifen = (wo) => s.locator(`${wo} svg.wetter`).evaluateAll((l) => l.map((e) => e.dataset.bild));
  const [heute] = vorhersage, text = await name();
  pruefe("Startseite: Vorhersage für heute aus Kalender und Angst-Barometer", text === glatt(`Börsen-Wetter für heute: ${heute[1]}. ${heute[2]}`), `${text} / ${heute}`);
  pruefe("Darunter die nächsten fünf Handelstage als kleine Bilder", (await streifen(".wetterkarte .wettertage")).join() === vorhersage.map((t) => t[0]).join() && (await karte.locator(".himmel").getAttribute("data-art")) === heute[0],
    `${await streifen(".wetterkarte .wettertage")} / ${vorhersage.map((t) => t[0])}`);
  await karte.evaluate((k) => k.scrollIntoView({ block: "center" }));
  await bild(s, "wetter_startseite");

  // 3. Die Seite dazu
  await karte.click();
  const oben = s.locator(".wetterseite");
  await oben.waitFor();
  const seiteText = async (wo = "#inhalt") => glatt(await s.locator(wo).innerText());
  const zeilen = await s.locator(".wetterliste").evaluateAll((l) => l.map((e) => e.querySelectorAll(".zeile").length)), adresse = () => s.evaluate(() => location.hash);
  pruefe("Seite: dasselbe Wort groß, die Gründe, der Hebel, vier weitere Tage und alle zwölf Bilder", (await adresse()) === "#wetter" && glatt(await oben.locator("h1").innerText()) === heute[1] && zeilen.join() === "4,12"
    && /Warum\?.*Was heißt das für deinen Hebel\?.*Die nächsten Tage.*Das bedeuten die Bilder.*kein Kaufsignal/.test(await seiteText()) && (await s.locator(".wetterliste").nth(1).locator("svg.wetter").evaluateAll((l) => new Set(l.map((e) => e.innerHTML)).size)) === 12,
    `${await adresse()} ${zeilen} ${(await seiteText()).slice(0, 200)}`);
  await bild(s, "wetter_seite");
  const tagZeile = s.locator(".wetterliste a.zeile").first(), ziel = await tagZeile.getAttribute("href");
  await tagZeile.click();
  pruefe("Ein Tag in der Liste führt in den Kalender", (await bis(async () => (await adresse()) === ziel)) && /^#kalender=\d{4}-\d\d-\d\d$/.test(ziel), ziel);
  await s.goBack();
  await oben.waitFor();
  await s.locator("#leiste a").first().click();
  await karte.waitFor();

  // 4. Die Börse macht auf: erst Nebel, dann zählen die Kurse, und zwar live
  await vorstellen(s, nachmittags);
  u.befehl(`uhr ${nachmittags}`);
  u.befehl("boersenstart -120 alle");
  pruefe("Zwei Minuten nach dem Start ist es noch unklar", await zu("Börsen-Wetter jetzt: Noch unklar. In ein paar Minuten"), await name());
  u.befehl("boersenstart -7800 alle");
  await bis(async () => !(await name()).includes("unklar"));
  await karte.evaluate((k) => { window.dieselbe = k; });
  let spaeter = 0;
  /** Alle Aktien laufen um so viel, der Nasdaq um so viel. */
  const alle = async (v, nasdaq) => {
    const symbole = await s.evaluate(() => Speicher.wert("stand").then((x) => x.w.map((w) => w.s)));
    spaeter += 1000;
    for (const [i, x] of symbole.entries()) await kurs(s, x, (KURSE[x] || 200) * (1 + v), spaeter, 1, 100 * v * (1 + (i % 5) / 10));
    await kurs(s, "^IXIC", (23001.5 / (1 - 0.0148)) * (1 + nasdaq), spaeter, 1, 100 * nasdaq); // so stand er gestern, siehe app_umgebung.py
    return symbole.length;
  };
  const n = await alle(0.021, 0.018);
  pruefe("Alles steigt kräftig: Sonne", n === 16 && (await zu(`Börsen-Wetter jetzt: Sehr guter Tag. Nasdaq +1,8 %, alle ${n} Aktien steigen.`)) && (await karte.locator(".himmel svg").getAttribute("data-bild")) === "sonne", await name());
  pruefe("Ganz oben steht derselbe Nasdaq", /Nasdaq \+1,8 %/.test(glatt(await s.locator("#kopf").innerText())), glatt(await s.locator("#kopf").innerText()));
  await karte.evaluate((k) => k.scrollIntoView({ block: "center" }));
  await bild(s, "wetter_sonne");
  await alle(-0.05, -0.041);
  pruefe("Alles stürzt ab: Sturm, ohne dass die Seite neu gezeichnet wird", (await zu(`Börsen-Wetter jetzt: Sehr wilder Tag. Nasdaq -4,1 %, alle ${n} Aktien fallen.`)) && (await karte.evaluate((k) => k === window.dieselbe)), await name());
  await karte.click();
  await oben.waitFor();
  pruefe("Auf der Seite steht, wie wild es ist", /Wie wild ist es bis jetzt\? \| Wilder als an 9\d von 100 Tagen\./.test(await seiteText()) && glatt(await oben.locator("h1").innerText()) === "Sehr wilder Tag", (await seiteText()).slice(0, 260));
  await bild(s, "wetter_sturm");
  await alle(0.001, 0.0012);
  pruefe("Auch die offene Seite geht live mit", await bis(async () => glatt(await oben.locator("h1").innerText()) === "Ruhiger Tag" && /Ruhiger als an \d\d von 100 Tagen/.test(await seiteText())), (await seiteText()).slice(0, 260));

  // 5. Schmales Handy mit großer Schrift
  await s.setViewportSize({ width: 320, height: 700 });
  await s.evaluate(() => { document.documentElement.style.fontSize = `${17 * 1.3}px`; });
  const ragt = (wo) => s.locator(wo).evaluateAll((l) => l.flatMap((k) => { const r = k.getBoundingClientRect(); return [...k.querySelectorAll("*")].filter((e) => { const x = e.getBoundingClientRect(); return x.width && !e.closest("svg") && (x.right > r.right + 1 || x.left < r.left - 1); }).map((e) => e.className || e.tagName); }));
  const aufSeite = await ragt("#inhalt .karte, .wetterseite");
  await s.locator("#leiste a").first().click();
  await karte.waitFor();
  await karte.evaluate((k) => k.scrollIntoView({ block: "center" }));
  await bild(s, "wetter_schmal");
  const aufKarte = await ragt(".wetterkarte");
  pruefe("Schmales Handy, große Schrift: Nichts ragt heraus", !aufSeite.length && !aufKarte.length, `${aufSeite} / ${aufKarte}`);

  await probe.schluss();
})().catch(async (e) => {
  console.error("ABBRUCH", e);
  await abbruch();
  process.exit(2);
});
