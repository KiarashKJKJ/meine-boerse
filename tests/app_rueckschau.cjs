// Dein Trade im Rückblick: Geht er nach „Bin raus“ von selbst auf, stimmen Zahlen, Bild und Monatssumme, und vergisst die App keinen Kauf?
// Ohne Internet (tests/app_umgebung.py). Käufe und Kurse sind ausgedacht.
//
//   node tests/app_rueckschau.cjs [chromium|webkit] [Ordner für Bilder]
const { aufbau, kurs, verstanden } = require("./app_hilfen.cjs");

const [art = "chromium", bilder = ""] = process.argv.slice(2);
let abbruch = () => {};
const glatt = (t) => String(t).replaceAll("\u00a0", " ").replaceAll("−", "-").replace(/\s*\n+\s*/g, " | ").trim();

// Schon verkaufte Käufe, wie sie im Speicher liegen. Der 22. Dezember 2026 ist ein Dienstag.
const um = (zeit, tag = 22, monat = 12) => Date.parse(`2026-${monat}-${tag}T${zeit}:00+01:00`) / 1000;
/** 5-Minuten-Kerzen entlang von [[Zeit, Kurs], …], nur solange gehandelt wird */
function kerzen(weg) {
  const liste = [];
  for (let e = weg[0][0] + 300, vor = weg[0][1]; e <= weg.at(-1)[0]; e += 300) {
    const i = weg.findIndex(([t]) => t >= e), [[t0, k0], [t1, k1]] = [weg[i - 1], weg[i]], k = k0 + ((k1 - k0) * (e - t0)) / (t1 - t0), stunde = new Date(e * 1000 + 3600000).getUTCHours();
    if (stunde >= 10 && stunde < 22) liste.push([e - 300, e, k, Math.min(vor, k), Math.max(vor, k), 5]);
    vor = k;
  }
  return liste;
}
const kauf = (s, n, r, e, h, von, bis, k, weg, mehr = {}) => ({ i: `${s}.${von}`, s, n, r, e, h, ko: Math.round(e * (1 + (r === "SHORT" ? 1 : -1) / h) * 100) / 100, b: 50, w: "$", t: von, x: bis, k, art: "raus", v: weg ? kerzen(weg) : [], ...mehr });
const FRUEHER = [
  kauf("MSFT", "Microsoft", "LONG", 500, 50, um("16:00", 24, 11), um("16:30", 24, 11), 505, null),
  kauf("META", "Meta", "LONG", 640, 40, um("18:10", 21), um("17:05", 23), 652, [[um("17:10", 21), 639], [um("18:10", 21), 640], [um("22:00", 21), 645], [um("10:00", 22), 643], [um("16:00", 22), 636], [um("22:00", 22), 641], [um("10:00", 23), 646], [um("16:20", 23), 655], [um("17:05", 23), 652], [um("19:05", 23), 647]]),
  kauf("TSLA", "Tesla", "LONG", 388.4, 90, um("15:35"), um("16:15"), 384.08, [[um("15:20"), 387], [um("15:35"), 388.4], [um("15:55"), 390.4], [um("16:15"), 384], [um("16:30"), 382]], { art: "ko" }),
  kauf("AVGO", "Broadcom", "SHORT", 350, 60, um("16:00"), um("17:00"), 348.25, [[um("15:40"), 351], [um("16:00"), 350], [um("16:30"), 351.75], [um("17:00"), 348.25], [um("17:30"), 349], [um("18:00"), 356], [um("19:00"), 340]]),
  kauf("ORCL", "Oracle", "LONG", 171.2, 50, um("18:00", 23), um("9:10".padStart(5, "0"), 24), 171, null, { art: "weg" }),
  kauf("NVDA", "Nvidia", "LONG", 140, 75, um("15:40", 24), um("16:10", 24), 140.84, [[um("15:25", 24), 140.3], [um("15:40", 24), 140], [um("16:10", 24), 140.84], [um("16:35", 24), 141.4], [um("18:10", 24), 140.7]]),
];

(async () => {
  const probe = await aufbau(art, bilder);
  const { u, seite, bild, pruefe } = probe;
  abbruch = probe.abbruch;
  const bis = async (tun, sekunden = 8) => { for (const ende = Date.now() + sekunden * 1000; Date.now() < ende; await new Promise((r) => setTimeout(r, 50))) { const x = await tun(); if (x) return x; } return null; };
  const s = await seite("dark", { standalone: true, push: false });
  await s.goto(u.adresse + "#code=" + u.code);
  await s.getByRole("button", { name: /Später|Los geht/ }).click();
  await verstanden(s);
  await s.locator(".trade").first().waitFor();
  const knopf = (name) => s.getByRole("button", { name }), text = async (wo) => ((await s.locator(wo).count()) ? glatt(await s.locator(wo).first().innerText()) : ""), hier = () => s.evaluate(() => location.hash);
  const gehe = async (wohin) => { await s.evaluate((x) => { location.hash = x; }, wohin); await s.waitForTimeout(400); };
  const buch = () => s.evaluate(async () => (await window.Speicher.wert("buch")) || []);
  const formular = s.getByRole("heading", { name: "Dein Schein" }), toast = s.locator("#hinweis");
  /** Nvidia Long von HSBC eintragen, 50 € Einsatz. Danach ist der Kauf so viele Sekunden alt. */
  const eintragen = async (alter = 0) => {
    await gehe("aktie=NVDA");
    await s.getByLabel("ISIN aus Trade Republic", { exact: true }).fill("DE000TEST017");
    await s.getByText("Nvidia Long von HSBC").waitFor();
    await s.getByLabel("Einsatz (€)").fill("50");
    await knopf("Ich bin drin").click();
    await knopf("Bin raus").waitFor();
    if (!alter) return;
    u.befehl(`seit NVDA ${alter}`);
    await bis(async () => (await buch()).some((x) => !x.x && Date.now() / 1000 - x.t > alter - 5));
    await s.waitForTimeout(300);
  };

  // 1. Noch nichts verkauft. Und wer sich nur vertippt hat, bekommt keinen Rückblick
  await gehe("trades");
  pruefe("Ohne verkauften Kauf steht unter „Trades“ nur, was kommt", /Nach dem Verkauf siehst du hier, was er gebracht hat/.test(await text("#inhalt")) && !(await s.locator(".monatskopf").count()), await text("#inhalt"));
  await eintragen();
  await knopf("Bin raus").click();
  await formular.waitFor();
  pruefe("Gleich wieder ausgetragen: Das zählt nicht als Trade, das Formular ist wieder da", (await hier()) === "#aktie=NVDA" && !(await buch()).length && /Unter einer Minute zählt es nicht/.test(await toast.innerText()), `${await hier()} ${await toast.innerText()} ${JSON.stringify(await buch())}`);

  // 2. Ein richtiger Kauf: Der Rückblick geht von selbst auf
  await eintragen(1700);
  const p = (await buch())[0];
  await kurs(s, "NVDA", p.e * 1.008);
  await s.waitForTimeout(500);
  const soll = (k) => 50 * (p.h * (k / p.e - 1) - 0.015) - 2, euro = (x) => `${x < 0 ? "-" : "+"}${Math.round(Math.abs(x))} €`;
  await knopf("Bin raus").click();
  const auf = await bis(async () => (await hier()) === `#trade=${p.i}`);
  pruefe("Nach „Bin raus“ geht der Rückblick von selbst auf", auf && /^Dein Trade im Rückblick \| Nvidia Long \| .+ \| 50 € Einsatz, Hebel \d+$/.test(await text(".abwaegung")), `${await hier()} ${await text(".abwaegung")}`);
  pruefe("Darin steht, was es nach Gebühren ungefähr gebracht hat und wie lange", (await text(".felder.drei")).startsWith(`${euro(soll(p.e * 1.008))} | ungefähr verdient`) && /2[89] Min\. \| gehalten$/.test(await text(".felder.drei")), `${await text(".felder.drei")} · ${euro(soll(p.e * 1.008))}`);
  await bild(s, "rueckblick_eben");
  await s.locator("#kopf").getByText("Zurück").click();
  pruefe("„Zurück“ führt zur Aktie, dort steht wieder das Formular", await formular.waitFor().then(hier, () => "") === "#aktie=NVDA", await hier());

  // 3. Was wirklich zurückkam
  await gehe(`trade=${p.i}`);
  await knopf(/Was kam wirklich zurück/).click();
  const feld = s.getByLabel("Betrag in Euro");
  await feld.fill("viel");
  await knopf("Speichern").click();
  const gemeckert = await text(".rueckschau .fehler");
  await feld.fill("66,40");
  await feld.press("Enter");
  pruefe("Eingetippt, was wirklich zurückkam: Das Ergebnis stimmt auf den Cent, ein Wort nimmt das Feld nicht", /kein Betrag/.test(gemeckert) && (await text(".felder.drei")).startsWith("+15,40 € | dein Ergebnis") && /66,40 € kamen zurück/.test(await text(".rueckschau")), `${gemeckert} · ${await text(".felder.drei")}`);
  await bis(async () => (await buch())[0]?.zu === 66.4); // so schnell wie diese Probe schließt niemand die App: Dann ginge der Betrag verloren
  await s.goto("about:blank");
  await s.goto(u.adresse + "#trades");
  await s.locator(".monatskopf").waitFor();
  const monat = new Date().toLocaleString("de-DE", { month: "long", timeZone: "Europe/Berlin" });
  pruefe("Auch nach einem Neustart: Unter „Trades“ stehen der Monat, seine Summe und der Kauf", await text(".monatskopf") === `${monat} | +15 €` && /Nvidia Long \| .+2[89] Min\. \| \+15,40 €/.test(await text(".kaufliste")) && /1 Kauf, 1 im Plus/.test(await text(".monatskopf + .kaufbalken + p")), `${await text(".monatskopf")} · ${await text(".kaufliste")}`);

  // 4. Von „Behalten oder raus?“ aus, und wer inzwischen woanders ist, wird nicht weggeholt
  await eintragen(4000);
  await kurs(s, "NVDA", p.e * 0.996);
  await gehe("halten=NVDA");
  await s.locator(".halten").getByRole("button", { name: "Bin raus" }).click();
  await bis(async () => (await hier()).startsWith("#trade="));
  const verloren = await text(".felder.drei");
  await s.locator("#kopf").getByText("Zurück").click();
  await s.waitForTimeout(500);
  pruefe("Auch von „Behalten oder raus?“ aus. „Zurück“ überspringt die leere Seite", verloren.startsWith(`${euro(soll(p.e * 0.996))} | ungefähr verloren`) && /1:0[67] Std\. \| gehalten$/.test(verloren) && (await hier()) === "#aktie=NVDA", `${verloren} · ${await hier()}`);
  await eintragen(600);
  await s.evaluate(() => { [...document.querySelectorAll("button")].find((e) => e.offsetHeight && e.textContent === "Bin raus").click(); location.hash = "aktien"; });
  const gerufen = await bis(async () => /Dein Trade im Rückblick/.test(await toast.innerText())), geblieben = await hier();
  await toast.locator("a").click();
  pruefe("Wer schon weitergeblättert hat, bleibt dort. Ein Hinweis führt hin", gerufen && geblieben === "#aktien" && await bis(async () => (await hier()).startsWith("#trade=")), `${geblieben} ${await toast.innerText()}`);
  await knopf("Aus dem Rückblick löschen").click();
  const davor = (await buch()).length;
  await knopf("Wirklich aus dem Rückblick löschen?").click();
  pruefe("Löschen fragt einmal nach, dann ist er weg", davor === 3 && await bis(async () => (await buch()).length === 2) && (await hier()) === "#aktien", `${davor} ${(await buch()).length} ${await hier()}`);

  // 5. Knock-out: Die Seite springt nicht um, der Kauf zählt trotzdem. Und am Wochenende geht kein offener Kauf verloren
  await eintragen(900);
  u.befehl("feierabend");
  await bis(() => s.evaluate(async () => (await window.Speicher.wert("stand")).aus === 1));
  const nachts = (await buch()).filter((x) => !x.x).length;
  u.befehl("stand");
  await s.waitForTimeout(800);
  u.befehl("knockout NVDA");
  const ko = await bis(async () => (await buch()).find((x) => x.art === "ko")), ort = await hier();
  pruefe("Über Nacht bleibt ein offener Kauf offen, und ein Knock-out wird aus der Meldung gelesen", nachts === 1 && ko && ko.k === ko.ko && ort === "#aktie=NVDA", `${nachts} ${JSON.stringify(ko)} ${ort}`);
  await gehe(`trade=${ko?.i}`);
  pruefe("Knock-out im Rückblick: der ganze Einsatz und die Gebühr", /^-51 € \| ungefähr verloren/.test(await text(".felder.drei")) && /1[56] Min\. \| bis zum Knock-out/.test(await text(".felder.drei")) && /ganze Einsatz weg/.test(await text(".befund")), `${await text(".felder.drei")} · ${await text(".befund")}`);

  const meldung = await s.evaluate(async () => (await window.Speicher.alle()).find((m) => /Knock-out-Marke/.test(m.h || ""))?.i);
  await gehe(`m=${meldung}`);
  await s.getByText("Dein Trade im Rückblick").click();
  pruefe("Von der Knock-out-Meldung führt eine Karte zum Rückblick", await bis(async () => (await hier()) === `#trade=${ko?.i}`), `${meldung} ${await hier()}`);

  // 6. Das Bild, mit Käufen aus dem Speicher
  await s.evaluate((l) => window.Speicher.setze("buch", l), FRUEHER);
  await s.goto("about:blank");
  await s.goto(u.adresse + "#trades");
  await s.locator(".monatskopf").waitFor();
  const oben = `${await text(".monatskopf")} · ${await text(".monatskopf + .kaufbalken + p")}`, balken = await s.evaluate(() => [...document.querySelectorAll(".monatskopf + .kaufbalken i")].map((e) => [e.className, Math.round(e.getBoundingClientRect().height)])); // in einem Zug: Mit dem ersten Stand zeichnet die App neu
  // Tesla −51, Broadcom +12,25, Meta +34, Oracle fehlt, Nvidia +19,75
  pruefe("Monatssumme und Balken: jeder Kauf einer, im Minus nach unten", oben === "Dezember | +15 € · 5 Käufe, 3 im Plus. Ungefähr gerechnet und nach Gebühren. Bei einem fehlt noch das Ergebnis." && balken.map((b) => b[0]).join() === "runter,hoch,hoch,hoch" && balken[0][1] > balken[2][1] && balken[2][1] > balken[3][1] && balken[3][1] > balken[1][1], `${oben} ${JSON.stringify(balken)}`);
  await bild(s, "rueckblick_monat");
  await s.locator(".frueher summary").click();
  pruefe("Der Monat davor steht zugeklappt darunter", /^November 2026 \| \+22 €/.test(await text(".frueher")) && await s.locator(".frueher .zeile", { hasText: "Microsoft Long" }).isVisible(), await text(".frueher"));

  /** Schilder und Punkte im Bild: Liegt etwas übereinander oder ragt heraus? */
  const enge = () => s.evaluate(() => {
    const kiste = (e) => e.getBoundingClientRect(), feld = kiste(document.querySelector(".rueckbild")), schilder = [...document.querySelectorAll(".rueckbild > span")].filter((e) => !e.hidden), kreise = [...document.querySelectorAll(".rueckbild svg > circle")], fehler = [];
    const ueber = (a, b, r = 0) => a.left < b.right - r && b.left < a.right - r && a.top < b.bottom - r && b.top < a.bottom - r;
    for (const [i, e] of schilder.entries()) {
      const k = kiste(e);
      if (k.left < feld.left - 1 || k.right > feld.right + 1 || k.top < feld.top - 1 || k.bottom > feld.bottom + 1) fehler.push(`${e.textContent} ragt heraus`);
      for (const f of schilder.slice(i + 1)) if (ueber(k, kiste(f))) fehler.push(`${e.textContent} auf ${f.textContent}`);
      for (const f of kreise) if (ueber(k, kiste(f), 1)) fehler.push(`${e.textContent} auf einem Punkt`);
    }
    return { fehler, schilder: schilder.map((e) => e.textContent.replaceAll("\u00a0", " ")) };
  });
  const zeige = async (x) => { await gehe(`trade=${x.i}`); await s.locator(".rueckbild svg").waitFor(); return { ...await enge(), zahlen: await text(".felder.drei"), satz: await text(".befund") }; };
  const x = Object.fromEntries(FRUEHER.map((k) => [k.s, k])), nvda = await zeige(x.NVDA);
  await bild(s, "rueckblick_nvidia");
  pruefe("Das Bild zeigt Rein, Raus und den besten Moment, die Zahlen passen dazu", nvda.schilder.join() === "Bester Moment 16:35,Raus 16:10,Rein 15:40,±0 €" && nvda.zahlen === "+20 € | ungefähr verdient | +35 € | um 16:35 möglich | 30 Min. | gehalten"
    && nvda.satz === "Um 16:35 Uhr wären es ungefähr +35 € gewesen, 25 Minuten nach deinem Verkauf. | Um 18:10 Uhr waren es dann nur noch ungefähr +16 €.", JSON.stringify(nvda));
  const avgo = await zeige(x.AVGO), tsla = await zeige(x.TSLA), meta = await zeige(x.META);
  pruefe("Short: Fällt die Aktie, geht es im Bild nach oben. Danach wäre der Schein wertlos geworden, ab da zählt nichts mehr", avgo.zahlen === "+12 € | ungefähr verdient | 1:00 Std. | gehalten" && /^Mehr war kaum drin: .+ \| Gut, dass du raus bist: Um 18:00 Uhr wäre der Schein wertlos geworden\.$/.test(avgo.satz), JSON.stringify(avgo));
  pruefe("Knock-out mit Bild: Davor war er im Plus", tsla.schilder.join().startsWith("Bester Moment 15:55,Knock-out 16:15,Rein 15:35") && tsla.zahlen.startsWith("-51 €") && /^Um 15:55 Uhr warst du ungefähr 20 € im Plus\. \| Beim Knock-out/.test(tsla.satz), JSON.stringify(tsla));
  pruefe("Über zwei Nächte: Die Wochentage stehen dabei, jede Nacht ist nur ein schmaler Spalt", meta.schilder.slice(0, 3).join() === "Bester Moment Mi 16:20,Raus Mi 17:05,Rein Mo 18:10" && (await s.locator(".rueckbild .nacht").count()) === 2 && /2 Tage \| gehalten$/.test(meta.zahlen), JSON.stringify(meta));
  pruefe("Kein Schild liegt auf einem anderen oder auf einem Punkt, keins ragt heraus", ![nvda, avgo, tsla, meta].some((e) => e.fehler.length), [nvda, avgo, tsla, meta].flatMap((e) => e.fehler).join());
  await bild(s, "rueckblick_meta");

  // 7. Der Finger im Bild
  await zeige(x.NVDA);
  const flaeche = await s.locator(".rueckbild").boundingBox(), fahre = async (ort) => { await s.mouse.move(flaeche.x + flaeche.width * ort, flaeche.y + flaeche.height / 2); await s.waitForTimeout(60); return text(".rueckschau .karte > p"); };
  await fahre(0.02);
  await s.mouse.down();
  const links = await fahre(0.02), rechts = await fahre(0.99);
  await bild(s, "rueckblick_finger");
  await s.mouse.up();
  pruefe("Unter dem Finger stehen Uhrzeit, Plus oder Minus und der Kurs, danach verschwindet es wieder", /^15:\d\d Uhr: Kurs 140,\d\d \$, noch nicht gekauft$/.test(links) && /^18:\d\d Uhr: \+1\d €, Kurs 140,7\d \$$/.test(rechts) && await bis(async () => /Fahr mit dem Finger/.test(await text(".rueckschau .karte > p"))), `${links} · ${rechts}`);

  // 8. Ohne „Bin raus“ verschwunden: Das Ergebnis fehlt, bis jemand es einträgt
  await gehe(`trade=${x.ORCL.i}`);
  const fehlt = await text(".rueckschau");
  await s.getByLabel("Betrag in Euro").fill("0");
  await knopf("Speichern").click();
  pruefe("Ohne „Bin raus“ fragt die Seite gleich, was zurückkam. Mit 0 € ist alles weg", /ohne dass du „Bin raus“ getippt hast/.test(fehlt) && (await text(".felder.drei")).startsWith("-51,00 € | dein Ergebnis") && /Dezember \| 5 Käufe \| -36 €/.test(await text(".monatszeile")), `${await text(".felder.drei")} ${await text(".monatszeile")}`);
  await gehe("trade=NVDA.1");
  pruefe("Einen gelöschten Kauf erklärt die Seite", /gibt es im Rückblick nicht mehr/.test(await text("#inhalt")), await text("#inhalt"));

  // 9. Schmales Handy, große Schrift
  await s.setViewportSize({ width: 320, height: 700 });
  await s.evaluate(() => { document.documentElement.style.fontSize = `${17 * 1.3}px`; });
  const schmal = [];
  for (const k of [x.NVDA, x.AVGO, x.TSLA, x.META]) schmal.push(...(await zeige(k)).fehler);
  await gehe("trades");
  const breit = await s.evaluate(() => [...document.querySelectorAll(".monatskopf, .kaufliste .zeile, .kaufbalken")].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.className));
  pruefe("Schmales Handy, große Schrift: Alles passt", !schmal.length && !breit.length, `${schmal.join()} ${breit.join()}`);

  await probe.schluss();
})().catch(async (e) => {
  console.error("ABBRUCH", e);
  await abbruch();
  process.exit(2);
});
