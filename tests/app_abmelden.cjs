// „Alle anderen abmelden“: Ein Handy denkt sich einen neuen Code aus. Sobald er auf GitHub steht und die App damit neu gebaut ist, wechselt es von
// selbst. Alle anderen sind draußen, bis ihnen jemand den neuen Link schickt. Ohne Internet (tests/app_umgebung.py, Befehl „code …“).
//
//   node tests/app_abmelden.cjs [chromium|webkit] [Ordner für Bilder]
const { aufbau, vorstellen } = require("./app_hilfen.cjs");

const [art = "chromium", bilder = ""] = process.argv.slice(2);
let abbruch = () => {};
const glatt = (t) => t.replaceAll("\u00a0", " ").replace(/\s+/g, " ").trim();

(async () => {
  const probe = await aufbau(art, bilder);
  const { u, seite, bild, pruefe } = probe, mitPush = art === "chromium"; // WebKit hat im Test keine Mitteilungen
  abbruch = probe.abbruch;
  const bis = async (tun, sekunden = 8) => { for (const ende = Date.now() + sekunden * 1000; Date.now() < ende; await new Promise((r) => setTimeout(r, 50))) { const x = await tun(); if (x) return x; } return null; };
  const ruhig = (tun) => tun().catch(() => null); // die Seite lädt sich gerade selbst neu
  const handy = async (code) => {
    const s = await seite("dark", { standalone: true, push: mitPush, mensch: true, bleibt: true });
    await s.addInitScript(() => {
      window.schonErlaubt = true; // erlaubt ist erlaubt: Danach braucht die Anmeldung kein Antippen mehr
      if (navigator.clipboard) navigator.clipboard.writeText = async (t) => { window.kopiert = t; };
      new MutationObserver(() => { if (document.querySelector("#inhalt :is(.trade, .meldung)")) window.gesehen = true; }).observe(document, { childList: true, subtree: true });
    });
    await s.goto(u.adresse + "#code=" + code);
    await rein(s);
    return s;
  };
  const rein = async (s) => { await s.getByRole("button", { name: mitPush ? "Mitteilungen erlauben" : /Später|Los geht/ }).click(); await s.locator(".trade").first().waitFor(); };
  const geheZu = (s, ort) => s.evaluate((o) => { location.hash = o; }, ort);
  const oeffnen = async (s, ort = "start") => { await s.goto("about:blank"); await s.goto(u.adresse + "#" + ort); };
  const spaeter = {}; // Handy → so weit geht seine Uhr vor
  /** Nach einer Weile wieder in die App geschaut */
  const wiederDa = async (s, sekunden) => { spaeter[s.nr ??= Math.random()] = sekunden + (spaeter[s.nr] || 0); await vorstellen(s, spaeter[s.nr]); await ruhig(() => s.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); })); };
  const wert = (s, name) => ruhig(() => s.evaluate((n) => Speicher.wert(n), name)), kennung = async (s) => String(await wert(s, "kennung")).slice(0, 6);
  const text = (l) => l.innerText().then(glatt), karte = (s, wort) => s.locator("#inhalt .privat", { has: s.getByRole("heading", { name: wort, exact: true }) });
  const konfig = async () => (await fetch(u.adresse + "konfig.json")).json();
  /** Jemand trägt auf GitHub einen Code ein, und die App wird damit neu gebaut */
  const aufGitHub = async (code) => { const { pruefwert } = await konfig(); u.befehl("code " + code); await bis(async () => (await konfig()).pruefwert !== pruefwert, 15); return konfig(); };
  const angemeldet = async () => JSON.parse(await u.lage()).handys;

  // 1. Zwei Handys lesen mit, auf dem eigenen ist ein Kauf eingetragen
  const ich = await handy(u.code), freund = await handy(u.code);
  await geheZu(ich, "start");
  await ich.locator(".meldung", { hasText: "Broadcom" }).first().click();
  await ich.getByRole("button", { name: "Bin drin" }).click();
  await bis(async () => (await wert(ich, "stand"))?.dr?.length === 1);
  const vorher = await kennung(ich);
  await geheZu(ich, "mehr");
  const wer = karte(ich, "Wer liest mit?"), zwei = await bis(async () => /^2 Handys/.test(await text(wer.locator(".mitleser")).catch(() => "")));
  await wer.getByRole("link", { name: "Alle anderen abmelden" }).click();
  const seite1 = ich.locator("#inhalt");
  await ich.getByRole("heading", { name: "Alle anderen abmelden" }).waitFor();
  pruefe("Unter „Wer liest mit?“ geht es zu „Alle anderen abmelden“", zwei && /Dein Handy kennt ihn schon und bleibt drin\. Alle anderen fliegen raus/.test(await text(seite1)) && (await ich.locator(".schritte li").count()) === 3
    && !/wartet auf den neuen Code/.test(await text(seite1)), await text(seite1));
  await bild(ich, "abmelden");

  // 2. Ein neuer Code, immer derselbe, bis er gilt
  await ich.getByRole("button", { name: "Neuen Code kopieren" }).click();
  const nochmal = ich.getByRole("button", { name: "Noch einmal kopieren" });
  await nochmal.waitFor();
  const neu = await bis(() => wert(ich, "neuerCode")), kopiert = await ich.evaluate(() => window.kopiert);
  await ich.evaluate(() => { window.kopiert = ""; });
  await nochmal.click();
  pruefe("Das Handy denkt sich einen Code aus, kopiert ihn und bleibt dabei", /^signale(-[a-hjkmnp-z02-9]{4}){5}$/.test(neu) && kopiert === neu && (await bis(() => ich.evaluate(() => window.kopiert))) === neu && (await wert(ich, "neuerCode")) === neu, `${neu} ${kopiert}`);
  pruefe("Es steht da, dass es wartet", /Dein Handy wartet auf den neuen Code/.test(await text(seite1)));
  await bild(ich, "wartet");
  const [ziele, codes] = await ich.evaluate(async () => {
    const { codeSeite, neuerCode } = await import("./privat.js");
    return [[["wer.github.io", "/was/"], ["wer.github.io", "/"], ["localhost", "/was/"]].map(([hostname, pathname]) => codeSeite({ hostname, pathname })), Array.from({ length: 200 }, neuerCode)];
  });
  pruefe("„GitHub öffnen“ führt direkt zu den Geheimnissen des Projekts", ziele[0] === "https://github.com/wer/was/settings/secrets/actions" && ziele[1] === "https://github.com/" && ziele[2] === ziele[1]
    && (await ich.getByRole("link", { name: "GitHub öffnen" }).getAttribute("href")) === ziele[1], ziele.join(" "));
  pruefe("Kein Code kommt zweimal", new Set(codes).size === 200 && new Set(codes.join("").replaceAll("signale", "")).size === 33); // 32 Zeichen und der Strich
  await oeffnen(ich, "abmelden");
  pruefe("Auch nach dem Schließen wartet das Handy noch auf denselben", await ich.getByText("Dein Handy wartet auf den neuen Code").waitFor().then(() => true, () => false) && (await wert(ich, "neuerCode")) === neu);
  await wiederDa(ich, 20);
  await ich.waitForTimeout(500);
  pruefe("Solange der alte gilt, ändert sich nichts", (await ich.locator(".schritte li").count()) === 3 && (await angemeldet()).length === (mitPush ? 2 : 0));

  // 3. Er steht auf GitHub: Das eigene Handy wechselt von selbst
  const k = await aufGitHub(neu);
  await wiederDa(ich, 20);
  const fertig = karte(ich, "Alle anderen sind abgemeldet");
  pruefe("Gilt der neue Code, wechselt das eigene Handy von selbst", await fertig.waitFor().then(() => true, () => false) && (await bis(async () => (await wert(ich, "schluessel"))?.pruefwert === k.pruefwert)) && !(await wert(ich, "neuerCode")), glatt(await ich.locator("body").innerText()));
  await bild(ich, "geschafft");
  if (mitPush) {
    const gleich = await bis(() => ruhig(() => ich.evaluate(async (soll) => { const abo = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); return abo && btoa(String.fromCharCode(...new Uint8Array(abo.options.applicationServerKey))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") === soll; }, k.vapid)));
    const da = await bis(async () => (await angemeldet()).join() === (await kennung(ich)) && (await kennung(ich)) !== vorher), ab = u.pushes.length;
    pruefe("Es meldet sich ohne Antippen neu für Mitteilungen an, mit dem neuen Schlüssel", gleich && da, `${gleich} ${await angemeldet()} ${await kennung(ich)} statt ${vorher}`);
    u.befehl("neu");
    await u.naechsterPush(ab);
    await ich.waitForTimeout(700);
    pruefe("Mitteilungen bekommt nur noch dieses Handy", u.pushes.length === ab + 1, `${u.pushes.length - ab} statt 1`);
  }
  await fertig.getByRole("button", { name: "Alles klar" }).click();
  await ich.locator(".trade").first().waitFor();
  pruefe("„Alles klar“ führt zur Startseite", (await ich.evaluate(() => location.hash)) === "#start" && (await fertig.count()) === 0);
  pruefe("Der eigene Kauf ist noch da", /Selbst gekauft/.test(await text(ich.locator("#inhalt"))) && await bis(async () => (await wert(ich, "stand")).dr?.[0]?.an === (await kennung(ich))), JSON.stringify((await wert(ich, "stand")).dr?.map((x) => x.an)));
  spaeter[ich.nr] = 0; // die Uhr geht wieder richtig, auch in der Erinnerung
  await vorstellen(ich, 0);
  await ich.evaluate(() => Speicher.setze("seit", Math.floor(Date.now() / 1000) - 5));
  await oeffnen(ich, "mehr");
  await wer.waitFor();
  pruefe("Wer liest mit? Nur noch das eigene", await bis(async () => (await text(wer.locator(".mitleser")).catch(() => "")) === "1 Handy, nur deins"), await text(wer));

  // 4. Alle anderen sind draußen
  await wiederDa(freund, 700);
  const draussen = freund.getByRole("heading", { name: "Neuer Code" });
  pruefe("Das andere Handy ist draußen und erfährt, warum", await draussen.waitFor().then(() => true, () => false) && /Der Code dieser App wurde geändert\. Wer weiter mitlesen darf, bekommt einen neuen Link geschickt/.test(await text(freund.locator("#inhalt")))
    && (await freund.locator("#inhalt :is(.trade, .meldung)").count()) === 0, await text(freund.locator("#inhalt")));
  await bild(freund, "draussen");
  await oeffnen(freund);
  await draussen.waitFor();
  await freund.waitForTimeout(1000);
  pruefe("Auch beim nächsten Öffnen blitzt nichts mehr auf", !(await freund.evaluate(() => window.gesehen)) && (await draussen.count()) === 1);
  await freund.goto("about:blank");
  await freund.goto(u.adresse + "#code=" + u.code);
  pruefe("Der alte Link bringt niemanden wieder rein", await freund.locator("#hinweis", { hasText: "Der Code in diesem Link gilt nicht mehr" }).waitFor().then(() => true, () => false) && !(await freund.evaluate(() => window.gesehen)));

  // 5. Mit dem neuen Link geht es wieder
  await vorstellen(freund, 0);
  const einladen = ich.getByRole("button", { name: "Link zur App teilen" });
  await ich.evaluate(() => { window.kopiert = ""; navigator.share = undefined; });
  await einladen.click();
  const link = await bis(() => ich.evaluate(() => window.kopiert));
  await freund.evaluate((t) => { navigator.clipboard.readText = async () => t; }, link || "");
  await freund.getByRole("button", { name: "Kopierten Code einfügen" }).click();
  await freund.getByRole("heading", { name: "Passt!" }).waitFor();
  await rein(freund);
  const beide = await bis(async () => (await wert(ich, "stand"))?.hz?.[0] === 2);
  await geheZu(ich, "start");
  const faelltAuf = await karte(ich, "Ein neues Handy liest mit").waitFor({ timeout: 5000 }).then(() => true, () => false);
  pruefe("Mit dem neuen Link kommt jemand wieder rein, und das fällt auf", link === `${u.adresse}#code=${neu}` && beide && faelltAuf, `${link} ${faelltAuf} ${JSON.stringify((await wert(ich, "stand"))?.hz)}`);

  // 6. Falsch eingefügt: Dann ist auch das eigene Handy draußen und sagt, was hilft
  await geheZu(ich, "abmelden");
  await ich.getByRole("button", { name: "Neuen Code kopieren" }).click();
  const richtig = await bis(() => wert(ich, "neuerCode"));
  await aufGitHub("irgendwas-anderes-aus-der-zwischenablage");
  await wiederDa(ich, 20);
  const falsch = karte(ich, "Auf GitHub steht ein anderer Code");
  await falsch.waitFor();
  await ich.evaluate(() => { window.kopiert = ""; });
  await falsch.getByRole("button", { name: "Noch einmal kopieren" }).click();
  pruefe("Steht dort ein falscher Code, sagt das eigene Handy, was hilft", richtig !== neu && (await bis(() => ich.evaluate(() => window.kopiert))) === richtig && (await falsch.getByRole("link", { name: "GitHub öffnen" }).count()) === 1);
  await bild(ich, "falscher_code");
  await aufGitHub(richtig);
  await wiederDa(ich, 20);
  pruefe("Steht dann der richtige da, ist es von selbst wieder drin", await fertig.waitFor().then(() => true, () => false) && await fertig.getByRole("button", { name: "Alles klar" }).click().then(() => ich.locator(".trade").first().waitFor()).then(() => true, () => false));

  // 7. Ein schmales Handy mit großer Schrift
  await ich.setViewportSize({ width: 320, height: 700 });
  await ich.evaluate(() => { document.documentElement.style.fontSize = "23.8px"; location.hash = "abmelden"; });
  await ich.getByRole("button", { name: "Neuen Code kopieren" }).waitFor();
  const zuBreit = await ich.evaluate(() => [...document.querySelectorAll("#inhalt *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < 0); }).map((e) => `${e.tagName}.${e.className}`).slice(0, 4).join(", "));
  pruefe("Auf einem schmalen Handy mit großer Schrift passt alles", zuBreit === "", zuBreit);
  await bild(ich, "schmal");
  await probe.schluss();
})().catch(async (e) => {
  console.error("ABBRUCH", e);
  await abbruch();
  process.exit(2);
});
