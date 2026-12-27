// Jede Aktie ein Unikat: Überall steht das richtige Logo (hier ausgedachte, siehe probelogos in app_umgebung.py), und ohne Logos das gezeichnete Zeichen. Und die Markt-Karte: Stimmen Größe, Farbe und Zahlen, geht sie live mit, bleibt sie unter dem Finger ruhig?
// Ohne Internet (tests/app_umgebung.py), Kurse und Zeiten sind ausgedacht.
//
//   node tests/app_zeichen.cjs [chromium|webkit] [Ordner für Bilder]
const { aufbau, kurse, verstanden } = require("./app_hilfen.cjs");

const [art = "chromium", bilder = ""] = process.argv.slice(2);
let abbruch = () => {};
const KURSE = { NVDA: 141.7, AAPL: 342.9, MSFT: 497.8, AVGO: 349.1, META: 641.1, TSLA: 388.4, ORCL: 171.2, DIS: 104.3 }; // wie in app_umgebung.py, alle anderen 200
const glatt = (t) => String(t).replaceAll("\u00a0", " ").replaceAll("−", "-").replace(/\s*\n+\s*/g, " | ").trim();

(async () => {
  const probe = await aufbau(art, bilder);
  const { u, seite, bild, pruefe } = probe;
  abbruch = probe.abbruch;
  const bis = async (tun, sekunden = 8) => { for (const ende = Date.now() + sekunden * 1000; Date.now() < ende; await new Promise((r) => setTimeout(r, 50))) { const x = await tun(); if (x) return x; } return null; };
  const s = await seite("dark", { standalone: true, push: false }), geholt = [];
  s.on("request", (r) => { if (/\/logos-/.test(r.url())) geholt.push(r.url()); });
  u.befehl("logos fehlen");
  await s.goto(u.adresse + "#code=" + u.code);
  await s.getByRole("button", { name: /Später|Los geht/ }).click();
  await verstanden(s);
  await s.locator(".trade").first().waitFor();
  /** Welche Zeichen stecken in diesem Element? Nur solche, die es im Vorrat wirklich gibt. */
  const zeichen = (wo) => s.locator(wo).evaluateAll((l) => l.map((e) => [...e.querySelectorAll(".wappen use")].map((x) => (document.querySelector(x.getAttribute("href")) ? x.getAttribute("href").slice(8) : "FEHLT")).join()));
  const gehe = async (wohin) => { await s.evaluate((x) => { location.hash = x; }, wohin); await s.waitForTimeout(400); };
  const text = async (wo) => glatt(await s.locator(wo).first().innerText());

  // 0. Die Logos kommen verschlüsselt. Bis sie da sind, stehen die gezeichneten Zeichen da
  /** Was gerade zu sehen ist: Breite des Bildes (Kästchen der Logos: 46) und Farbe des Schimmers bei Nvidia im Fokus, und was gespeichert ist */
  const logos = () => s.evaluate(async () => { const e = document.querySelector(".fokus .eigen"), l = await Speicher.wert("logos");
    return { breit: Math.round(10 * e.querySelector(".wappen use").getBBox().width) / 10, farbe: getComputedStyle(e).getPropertyValue("--eigen").trim(), soll: l?.bilder.NVDA.farbe, da: Object.keys(l?.bilder || {}).length, fassung: l?.fassung }; });
  const oeffnen = () => s.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); }); // wie beim Zurückkommen in die App
  await bis(() => geholt.length);
  await s.waitForTimeout(300);
  const ohne = await logos();
  pruefe("Sind die Logos noch nicht da, stehen die gezeichneten Zeichen da", geholt.length > 0 && ohne.da === 0 && ohne.breit === 43 && ohne.farbe === "#a6e83a", JSON.stringify([geholt.length, ohne]));
  u.befehl("logos fremd");
  await s.waitForTimeout(1500);
  const vorFremd = geholt.length;
  await oeffnen();
  await bis(() => geholt.length > vorFremd);
  await s.waitForTimeout(700);
  const fremd = await logos();
  pruefe("Logos, die mit einem anderen Code verschlüsselt sind, kann die App nicht lesen", geholt.length > vorFremd && fremd.da === 0 && fremd.breit === 43, JSON.stringify(fremd));
  await s.evaluate(() => { window.bleibt = 1; });
  u.befehl("logos da");
  await s.waitForTimeout(1500);
  await oeffnen();
  await bis(async () => (await logos()).breit === 46);
  const mit = await logos();
  pruefe("Sobald die Logos da sind, wechseln Bild und Schimmer, ohne Neustart", mit.da === 16 && mit.breit === 46 && mit.farbe === mit.soll && mit.farbe !== ohne.farbe && await s.evaluate(() => window.bleibt === 1), JSON.stringify(mit));
  u.befehl("logos fehlen");
  await s.waitForTimeout(1500);
  const vorNeustart = geholt.length;
  await s.reload();
  await s.locator(".fokus .eigen").first().waitFor();
  const gleich = await logos();
  await s.waitForTimeout(1200);
  pruefe("Nach einem Neustart stehen sie sofort da und werden nicht noch einmal geholt", gleich.breit === 46 && gleich.farbe === mit.farbe && geholt.length === vorNeustart, JSON.stringify([gleich, geholt.length - vorNeustart]));

  // 1. Zeichen auf allen Seiten
  const karten = await s.locator(".meldung").evaluateAll((l) => l.map((e) => [e.querySelector("h2, h3, b")?.textContent, e.querySelector(".wappen use")?.getAttribute("href").slice(8) || ""]));
  pruefe("Startseite: Trade, Fokus und Meldungen tragen das Zeichen ihrer Aktie", (await zeichen(".trade")).join() === "AVGO" && (await zeichen(".fokus")).join() === "NVDA" && karten.some(([wort, x]) => /Broadcom/.test(wort) && x === "AVGO"), JSON.stringify([await zeichen(".trade"), await zeichen(".fokus"), karten]));
  u.befehl("boersenstart -7800 alle");
  await bis(() => s.evaluate(() => Speicher.wert("stand").then((x) => x.w.length === 16)));
  await gehe("aktien");
  const reihen = await s.locator("#inhalt a.zu[href^='#aktie=']").evaluateAll((l) => l.map((e) => [e.getAttribute("href").slice(7), e.querySelector(".wappen use")?.getAttribute("href").slice(8)]));
  pruefe("Aktien-Liste: 16 Aktien, 16 verschiedene Zeichen, jedes bei seiner Aktie", reihen.length === 16 && reihen.every(([a, b]) => a === b) && new Set(reihen.map((r) => r[1])).size === 16, JSON.stringify(reihen));
  const form = await s.evaluate(async () => { const { WAPPEN, wappen } = await import("./wappen.js"), fremd = wappen("^XYZ"); document.body.append(fremd); const mass = fremd.getBoundingClientRect().width; fremd.remove();
    return { fremd: fremd.textContent, use: fremd.querySelectorAll("use").length, mass, leer: wappen(""), vorrat: document.querySelectorAll(".wappenvorrat symbol").length, alle: Object.keys(WAPPEN).length, namen: Object.values(WAPPEN).map((w) => w.was) }; });
  pruefe("Eine unbekannte Aktie bekommt ihren Buchstaben, und jedes Zeichen liegt nur einmal in der Seite", form.fremd === "X" && form.use === 0 && form.mass > 0 && form.leer === null && form.vorrat === form.alle && form.alle === 16, JSON.stringify(form));
  await gehe("aktie=NVDA");
  const kopf = await s.locator("#inhalt .eigen").first().evaluate((e) => [getComputedStyle(e).getPropertyValue("--eigen").trim(), e.querySelector(".wappen use")?.getAttribute("href")]);
  pruefe("Aktien-Seite: großes Logo, und dahinter leuchtet die Farbe der Aktie", kopf[0] === mit.farbe && kopf[1] === "#wappen-NVDA", JSON.stringify(kopf));
  await bild(s, "zeichen_aktie");

  // 2. Markt-Karte
  await gehe("aktien");
  const karte = s.locator("section[aria-label='Markt-Karte']");
  await karte.waitFor();
  /** Alle Kacheln: Aktie, Prozent, Farbe, Fläche in Prozent des Feldes und wo sie liegt */
  const kacheln = () => karte.locator(".marktkarte").evaluate((f) => { const g = f.getBoundingClientRect(); return [...f.children].map((e) => { const r = e.getBoundingClientRect(), b = e.querySelector("b");
    return { s: e.getAttribute("href").slice(7), wort: e.getAttribute("aria-label").replaceAll("\u00a0", " ").replace("−", "-"), v: parseFloat(b.textContent.replace("−", "-").replace("±", "").replace(",", ".")), farbe: getComputedStyle(e.firstElementChild).backgroundColor.match(/\d+/g).map(Number),
      anteil: (100 * r.width * r.height) / (g.width * g.height), ort: [e.style.left, e.style.top, e.style.width, e.style.height].join(), zeichen: e.querySelector(".wappen use").getAttribute("href").slice(8) }; }); });
  let spaeter = 0;
  const setze = async (liste) => { spaeter += 1000; await kurse(s, Object.entries(liste).map(([x, v]) => [x, (KURSE[x] || 200) * (1 + v), spaeter, 1, 100 * v])); await s.waitForTimeout(500); };
  const anfang = await kacheln(), summe = anfang.reduce((a, k) => a + k.anteil, 0);
  pruefe("Markt-Karte: 16 Kacheln füllen das Feld, jede mit dem Zeichen ihrer Aktie", anfang.length === 16 && summe > 99 && summe < 101 && anfang.every((k) => k.zeichen === k.s), `${anfang.length} ${summe.toFixed(1)}`);
  const stand = await s.evaluate(() => Speicher.wert("stand").then((x) => Object.fromEntries(x.w.map((w) => [w.s, w.v]))));
  /** Den Kurs so setzen, dass die Aktie heute um v gelaufen ist: Die App rechnet vom Stand des Systems aus weiter. */
  const heute = (liste) => setze(Object.fromEntries(Object.entries(liste).map(([x, v]) => [x, (1 + v) / (1 + stand[x]) - 1])));
  const bewegt = { NVDA: -0.062, MU: 0.031, AAPL: 0.0001, ...Object.fromEntries(["AMZN", "GOOGL", "NFLX", "AMD", "PLTR", "LLY", "JPM"].map((x) => [x, 0.004])) };
  await bis(async () => { await heute(bewegt); return (await kacheln()).find((x) => x.s === "NVDA").anteil > 15; }, 14); // umgeräumt wird erst mit einem Kurs nach der Pause (PAUSE in marktkarte.js)
  await s.waitForTimeout(1300); // bis alle an ihrem Platz sind
  const nachher = await kacheln(), kachel = (x, liste = nachher) => liste?.find((k) => k.s === x);
  const nv = kachel("NVDA"), mu = kachel("MU"), aa = kachel("AAPL");
  pruefe("Nvidia fällt um 6,2 %: die größte Kachel, und sie ist rot. Micron steigt und ist grün, Apple steht still und bleibt grau", nv && nachher.every((k) => k === nv || k.anteil < nv.anteil) && nv.wort === "Nvidia -6,2 %" && nv.farbe[0] > nv.farbe[1] + 80
    && mu.farbe[1] > mu.farbe[0] + 40 && Math.max(...aa.farbe) - Math.min(...aa.farbe) < 20 && nachher.every((k) => k === aa || k.anteil >= aa.anteil - 0.01), JSON.stringify([nv, mu, aa]));
  const zaehler = await karte.locator("header .leise").innerText(), hoch = nachher.filter((k) => k.v > 0).length, runter = nachher.filter((k) => k.v < 0).length;
  pruefe("Darüber steht, wie viele steigen und fallen", glatt(zaehler) === `${hoch} steigen, ${runter} fallen`, `${zaehler} / ${hoch} ${runter}`);
  await bild(s, "zeichen_marktkarte");

  // Zahl und Farbe gehen sofort mit, umgeräumt wird erst nach der Pause, und nie unter dem Finger
  const vorher = await kacheln();
  await heute({ NVDA: 0.002, MU: -0.071 });
  const sofort = await kacheln();
  pruefe("Neue Kurse stehen sofort da, umgeräumt wird noch nicht", kachel("MU", sofort).v === -7.1 && kachel("NVDA", sofort).v === 0.2 && sofort.map((k) => k.ort).join("|") === vorher.map((k) => k.ort).join("|"), JSON.stringify([kachel("MU", sofort), kachel("NVDA", sofort)]));
  const feld = await karte.locator(".marktkarte").boundingBox();
  await s.mouse.move(feld.x + feld.width / 2, feld.y + feld.height / 2);
  await s.mouse.down();
  const halten = setInterval(() => s.evaluate(() => document.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))).catch(() => {}), 300);
  await s.waitForTimeout(5200);
  await heute({ TSLA: 0.012 });
  const gehalten = await kacheln();
  clearInterval(halten);
  await s.mouse.move(5, 5);
  await s.mouse.up();
  await s.waitForTimeout(1500);
  await heute({ TSLA: 0.013 });
  const danach = await bis(async () => { const k = await kacheln(); return kachel("MU", k).anteil > 15 && k; });
  pruefe("Solange ein Finger darauf liegt, bleibt jede Kachel, wo sie ist. Danach wird umgeräumt", gehalten.map((k) => k.ort).join("|") === vorher.map((k) => k.ort).join("|") && danach && danach.every((k) => k.s === "MU" || k.anteil < kachel("MU", danach).anteil), JSON.stringify([kachel("MU", gehalten), danach && kachel("MU", danach)]));
  await karte.locator("a[href='#aktie=MU']").click();
  pruefe("Ein Tipp auf die Kachel öffnet die Aktie", await bis(async () => (await s.evaluate(() => location.hash)) === "#aktie=MU" && /Micron/.test(await text("#inhalt"))), await s.evaluate(() => location.hash));

  // 3. Am Wochenende: Es steht dabei, von wann die Kurse sind
  await gehe("aktien");
  u.befehl("wochenende");
  pruefe("Wird nicht gehandelt, steht dabei, von welchem Tag die Kurse sind", await bis(async () => /So lief es (?:heute|gestern|am \w+tag|am Mittwoch|zuletzt)\./.test(glatt(await karte.innerText()))), glatt(await karte.innerText()).slice(-160));
  await bild(s, "zeichen_wochenende");

  // 4. Schmales Handy mit großer Schrift
  await s.setViewportSize({ width: 320, height: 700 });
  await s.evaluate(() => { document.documentElement.style.fontSize = `${17 * 1.3}px`; });
  await gehe("start");
  await gehe("aktien");
  await karte.waitFor();
  const ragt = await karte.locator(".marktkarte a").evaluateAll((l) => l.flatMap((k) => { const r = k.getBoundingClientRect(); return [...k.querySelectorAll("svg, span, b")].filter((e) => { const x = e.getBoundingClientRect(); return x.width && x.height && (x.right > r.right + 1 || x.left < r.left - 1 || x.bottom > r.bottom + 1 || x.top < r.top - 1); }).map((e) => `${k.getAttribute("href")} ${e.tagName}`); }));
  pruefe("Schmales Handy, große Schrift: In jeder Kachel passt alles hinein", !ragt.length, ragt.join());
  await bild(s, "zeichen_schmal");

  await probe.schluss();
})().catch(async (e) => {
  console.error("ABBRUCH", e);
  await abbruch();
  process.exit(2);
});
