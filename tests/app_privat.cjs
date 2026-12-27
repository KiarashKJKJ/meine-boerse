// Nur für einen kleinen Freundeskreis: der Hinweis beim ersten Öffnen, wie viele Handys mitlesen, und Bescheid für alle, wenn eins dazukommt.
// Ohne Internet (tests/app_umgebung.py). Ein Handy mit „mensch“ zählt mit, die anderen gelten als Probe und zählen nie.
//
//   node tests/app_privat.cjs [chromium|webkit] [Ordner für Bilder]
const { aufbau } = require("./app_hilfen.cjs");

const [art = "chromium", bilder = ""] = process.argv.slice(2);
let abbruch = () => {};
const glatt = (t) => t.replaceAll("\u00a0", " ").replace(/\s+/g, " ").trim();

(async () => {
  const probe = await aufbau(art, bilder);
  const { u, seite, bild, pruefe } = probe;
  abbruch = probe.abbruch;
  const bis = async (tun, sekunden = 8) => { for (const ende = Date.now() + sekunden * 1000; Date.now() < ende; await new Promise((r) => setTimeout(r, 50))) { const x = await tun(); if (x) return x; } return null; };
  const handy = async (wahl) => {
    const s = await seite("dark", { standalone: true, push: false, mensch: true, ...wahl });
    await s.goto(u.adresse + "#code=" + u.code);
    return s;
  };
  const rein = async (s) => { await s.getByRole("button", { name: /Später|Los geht/ }).click(); await s.locator(".trade").first().waitFor(); return s; };
  const geheZu = (s, ort) => s.evaluate((o) => { location.hash = o; }, ort);
  const neuOeffnen = async (s, ort = "start") => { await s.goto("about:blank"); await s.goto(u.adresse + "#" + ort); await s.locator(ort === "start" ? ".trade" : ".einladen").first().waitFor(); };
  const karte = (s, ueberschrift) => s.locator("#inhalt .privat", { has: s.getByRole("heading", { name: ueberschrift, exact: true }) });
  const text = (l) => l.innerText().then(glatt);
  const anzahl = (s) => s.evaluate(async () => (await Speicher.wert("stand"))?.hz?.[0]);
  const meldungen = (s) => s.evaluate(async () => (await Speicher.alle()).filter((m) => /neues Handy/.test(m.h || "")).length);

  // 1. Beim ersten Öffnen: privat, keine Anlageberatung, eigenes Risiko
  const ohne = await seite("dark", { standalone: true, push: false });
  await ohne.goto(u.adresse);
  pruefe("Wer keinen Code hat, liest, dass die App privat ist", /private App für einen kleinen Freundeskreis\. Ohne Code zeigt sie nichts/.test(glatt(await ohne.locator(".einrichten").innerText())));
  pruefe("Auch die Vorschau zum Link sagt das", (await ohne.locator('meta[name="description"]').getAttribute("content")) === "Private App für einen kleinen Freundeskreis. Keine Anlageberatung.");
  await ohne.context().close();
  const ich = await rein(await handy()), hinweis = karte(ich, "Bitte kurz lesen");
  const satz = await text(hinweis);
  pruefe("Beim ersten Öffnen steht oben: privat, keine Anlageberatung, eigenes Risiko", /kostenloses Hobby.*Link nicht weiter\. .*keine Anlageberatung.*oft falsch\. .*entscheidest nur du\. .*ganzen Einsatz verlieren\. .*18-Jährige/.test(satz)
    && await ich.locator("#inhalt .karte").first().evaluate((e) => /^Bitte kurz lesen/.test(e.innerText)), satz);
  await bild(ich, "bitte_kurz_lesen");
  await hinweis.getByRole("button", { name: "Verstanden" }).click();
  await hinweis.waitFor({ state: "detached" });
  await neuOeffnen(ich);
  pruefe("Nach „Verstanden“ kommt er nicht wieder", (await hinweis.count()) === 0);
  await geheZu(ich, "mehr");
  pruefe("Unter „Mehr“ steht er immer", /keine Anlageberatung.*oft falsch/.test(await text(karte(ich, "Privat und keine Anlageberatung"))));
  const wer = karte(ich, "Wer liest mit?"), zahl = (s) => karte(s, "Wer liest mit?").locator(".mitleser").innerText().then(glatt, () => "");
  pruefe("Wer liest mit? Bis jetzt niemand sonst", await bis(async () => (await zahl(ich)) === "1 Handy, nur deins"), await text(wer));

  // 2. Jemand richtet die App auf einem weiteren Handy ein
  await geheZu(ich, "start");
  const freund = await handy({ push: art === "chromium" });
  if (art === "chromium") { // gleich mit Mitteilungen: Das Handy bekommt dabei eine neue Kennung
    await freund.getByRole("button", { name: "Mitteilungen erlauben" }).click();
    await freund.locator(".trade").first().waitFor();
  } else await rein(freund);
  const neu = karte(ich, "Ein neues Handy liest mit");
  const da = await neu.waitFor({ timeout: 9000 }).then(() => text(neu), () => "");
  pruefe("Kommt ein Handy dazu, steht das oben auf der Startseite", /Die App wurde (?:heute|gestern) um \d\d:\d\d Uhr darauf eingerichtet\. Jetzt lesen 2 Handys mit\. Gehört es keinem von euch\? Dann hat wohl jemand den Link weitergegeben\./.test(da), da);
  pruefe("Es steht auch in der Liste", await bis(async () => (await meldungen(ich)) === 1), String(await meldungen(ich)));
  await bild(ich, "neues_handy");
  await neuOeffnen(freund);
  await bis(async () => (await anzahl(freund)) === 2);
  pruefe("Das neue Handy selbst sieht davon nichts", (await anzahl(freund)) === 2 && (await karte(freund, "Ein neues Handy liest mit").count()) === 0 && (await meldungen(freund)) === 0, `${await anzahl(freund)} Handys, ${await meldungen(freund)} Meldungen`);
  await geheZu(ich, "mehr");
  pruefe("Wer liest mit? Jetzt zwei, und wann das neueste kam", /^2 Handys, deins mitgezählt$/.test(await zahl(ich)) && /Das neueste kam (?:heute|gestern) um \d\d:\d\d Uhr dazu/.test(await text(wer)) && (await wer.locator(".handyreihe .symbol").count()) === 2, await text(wer));
  await wer.locator("summary").click();
  pruefe("Dort steht auch, was hilft, wenn es zu viele sind", /Ein einzelnes Handy lässt sich nicht aussperren\. Du kannst aber alle anderen auf einmal abmelden/.test(await text(wer)) && (await wer.getByRole("link", { name: "Alle anderen abmelden" }).count()) === 1);
  await wer.evaluate((e) => e.scrollIntoView({ block: "center" }));
  await bild(ich, "wer_liest_mit");
  await geheZu(ich, "start");
  await neu.getByRole("button", { name: "Alles klar" }).click();
  await neu.waitFor({ state: "detached" });
  await neuOeffnen(ich);
  await ich.waitForTimeout(600);
  pruefe("Nach „Alles klar“ ist der Hinweis weg und bleibt es", (await neu.count()) === 0 && (await anzahl(ich)) === 2);

  // 3. Was nicht als neues Handy gilt
  const probeHandy = await rein(await handy({ mensch: false }));
  await bis(async () => (await probeHandy.evaluate(async () => (await Speicher.wert("stand"))?.hz?.[0])) === 2, 5);
  pruefe("Eine Probe zählt nicht mit", (await anzahl(probeHandy)) === 2 && (await neu.count()) === 0, String(await anzahl(probeHandy)));
  await probeHandy.context().close();
  const alt = await seite("dark", { standalone: true, push: false, mensch: true }); // ein Handy mit der App von vorher: Es weiß nicht, seit wann es sie hat
  await alt.goto(u.adresse);
  await alt.evaluate(async (code) => {
    const { schluesselAusCode } = await import("./krypto.js");
    await Speicher.setze("schluessel", await schluesselAusCode(code));
    await Speicher.setze("begruesst", true);
  }, u.code);
  await neuOeffnen(alt);
  await bis(async () => (await anzahl(alt)) === 3);
  await bis(async () => (await anzahl(ich)) === 3);
  pruefe("Wer sie schon länger hat, zählt mit, gilt aber nicht als neu", (await anzahl(ich)) === 3 && (await neu.count()) === 0 && (await meldungen(ich)) === 1, `${await anzahl(ich)} Handys, ${await meldungen(ich)} Meldungen`);

  // 4. Abgemeldet: Dann liest es nicht mehr mit
  freund.on("dialog", (d) => d.accept());
  await geheZu(freund, "mehr");
  await freund.getByRole("button", { name: "Von diesem Gerät abmelden" }).click();
  await freund.getByRole("heading", { name: "Willkommen!" }).waitFor();
  await neuOeffnen(ich, "mehr");
  pruefe("Meldet sich ein Handy ab, zählt es nicht mehr mit", await bis(async () => (await anzahl(ich)) === 2), String(await anzahl(ich)));

  // 5. Ein System, das die Zahl noch nicht schickt, und ein schmales Handy mit großer Schrift
  await ich.evaluate(async () => { const { hz, ...stand } = await Speicher.wert("stand"); await Speicher.setze("stand", { ...stand, t: stand.t + 3600 }); return hz; });
  await neuOeffnen(ich, "mehr");
  pruefe("Kennt das System die Zahl noch nicht, steht das da", /Die Zahl steht hier, sobald das System das nächste Mal läuft/.test(await text(wer)), await text(wer));
  await ich.setViewportSize({ width: 320, height: 700 });
  await ich.evaluate(async () => { document.documentElement.style.fontSize = "23.8px"; await Speicher.setze("privat", {}); });
  const zuBreit = () => ich.evaluate(() => [...document.querySelectorAll("#inhalt :is(.privat, .einladen), #inhalt :is(.privat, .einladen) *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < 0); }).map((e) => e.className || e.tagName).join(", "));
  pruefe("Auf einem schmalen Handy mit großer Schrift passt alles", (await zuBreit()) === "", await zuBreit());
  await probe.schluss();
})().catch(async (e) => {
  console.error("ABBRUCH", e);
  await abbruch();
  process.exit(2);
});
