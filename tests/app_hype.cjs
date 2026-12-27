// Der Hype-Radar in der App: die Karte auf der Startseite, die Seite mit dem Radar, die Zeile bei der Aktie und die Antwort auf „Worüber wird auf Reddit geredet?“.
// Ohne Internet (tests/app_umgebung.py), alle Kommentare sind ausgedacht und wie im echten System gerechnet.
//
//   node tests/app_hype.cjs [chromium|webkit] [Ordner für Bilder]
const { aufbau, verstanden } = require("./app_hilfen.cjs");

const [art = "chromium", bilder = ""] = process.argv.slice(2);
let abbruch = () => {};
const glatt = (t) => String(t).replaceAll("\u00a0", " ").replaceAll("−", "-").replaceAll("\u2011", "-").replace(/\s*\n+\s*/g, " | ").trim();

(async () => {
  const probe = await aufbau(art, bilder);
  const { u, seite, bild, pruefe } = probe;
  abbruch = probe.abbruch;
  const bis = async (tun, sekunden = 8) => { for (const ende = Date.now() + sekunden * 1000; Date.now() < ende; await new Promise((r) => setTimeout(r, 50))) { const x = await tun(); if (x) return x; } return null; };
  const s = await seite("dark", { standalone: true, push: false });
  u.befehl("boersenstart -7200 alle"); // im Test stehen sonst nur acht der sechzehn Aktien im Stand
  u.befehl("hype weg");
  await s.goto(u.adresse + "#code=" + u.code);
  await s.getByRole("button", { name: /Später|Los geht/ }).click();
  await verstanden(s);
  const karte = s.locator("#inhalt .hypekarte"), name = async () => ((await karte.count()) ? glatt(await karte.getAttribute("aria-label")) : ""), zu = (t) => bis(async () => (await name()) === t && t);
  const inhalt = async (wo = "#inhalt") => glatt(await s.locator(wo).innerText()), adresse = () => s.evaluate(() => location.hash), oben = s.locator(".abwaegung.hype"), ueberschrift = async () => glatt(await oben.locator("h1").innerText());
  await s.locator(".stimmungskarte").waitFor();

  // 1. Noch keine Zahlen (oder ein altes System, das nichts davon weiß)
  pruefe("Ohne Zahlen gibt es keine Karte", !(await karte.count()));
  await s.goto(u.adresse + "#hype");
  pruefe("Die Seite sagt dann, wann etwas kommt", await bis(async () => /^Hype-Radar \| Die Zahlen von Reddit kommen, sobald das System läuft\./.test(await inhalt())), await inhalt());

  // 2. Ein ruhiger Tag
  u.befehl("hype ruhig");
  pruefe("Kommen die ersten Zahlen, erscheint der Radar von selbst", await bis(async () => (await oben.count()) && (await ueberschrift()) === "Nichts Auffälliges"), await inhalt());
  await s.locator("#leiste a").first().click();
  pruefe("Ruhiger Tag auf der Startseite", await zu("Hype-Radar: Nichts Auffälliges. Über keine deiner Aktien wird auf Reddit heute viel mehr geredet als sonst. Am meisten geht es um Nvidia."), await name());
  pruefe("Auf dem kleinen Radar ist dann nichts zu sehen", !(await karte.locator(".wappen").count()));

  // 3. Auf einmal reden alle über Palantir
  await karte.evaluate((k) => { window.dieselbe = k; k.scrollIntoView({ block: "center" }); });
  u.befehl("hype PLTR 5.2 TSLA 4.2 DIS neu GME 6");
  pruefe("Startseite: Palantir, und was sonst noch auffällt, ohne dass die Karte neu entsteht", (await zu("Hype-Radar: Palantir. Auf Reddit wird heute 5-mal so viel darüber geredet wie sonst. Auch auffällig: Walt Disney und Tesla.")) && (await karte.evaluate((k) => k === window.dieselbe)), await name());
  pruefe("Der kleine Radar zeigt die drei Zeichen, Palantir groß in der Mitte", (await karte.locator(".wappen").count()) === 3 && (await karte.locator(".heiss .wappen").count()) === 1);
  await bild(s, "hype_startseite");
  await karte.click();
  await oben.waitFor();
  pruefe("Ein Tipp öffnet die Seite", (await adresse()) === "#hype" && (await ueberschrift()) === "Viel Gerede über Palantir" && /5-mal so viel darüber geredet wie sonst\. Auch auffällig: Walt Disney und Tesla\./.test(await inhalt(".abwaegung.hype")), await inhalt(".abwaegung.hype"));

  // 4. Der Radar: Je mehr geredet wird, desto näher an der Mitte
  const radar = () => s.locator(".radar.gross").evaluate((r) => {
    const mitte = r.getBoundingClientRect(), box = (e) => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; }, halb = mitte.width / 2;
    return [...r.querySelectorAll("a")].map((a) => { const [l, o, re, un] = box(a.querySelector(".wappen")); return { ziel: a.getAttribute("href"), sagt: a.getAttribute("aria-label").replaceAll("\u2011", "-"), heiss: a.classList.contains("heiss"), breit: re - l, weit: Math.hypot((l + re) / 2 - mitte.left - halb, (o + un) / 2 - mitte.top - halb) / halb, name: a.querySelector("span")?.textContent || "" }; });
  });
  const punkte = await radar(), punkt = (x) => punkte.find((p) => p.ziel === `#aktie=${x}`), [pltr, tsla, nvda, dis] = ["PLTR", "TSLA", "NVDA", "DIS"].map(punkt);
  pruefe("Palantir steht am nächsten an der Mitte, dann kommt Tesla, der Rest bleibt am Rand", pltr.weit < 0.35 && tsla.weit > pltr.weit + 0.05 && tsla.weit < 0.4 && punkte.filter((p) => !p.heiss).every((p) => p.weit > 0.62) && punkte.filter((p) => p.heiss).length === 3, JSON.stringify(punkte.map((p) => [p.ziel, p.weit.toFixed(2)])));
  pruefe("Auffällige sind größer und tragen ihren Namen, vorgelesen wird, was los ist", pltr.breit > 1.3 * nvda.breit && pltr.name === "Palantir" && !nvda.name && pltr.sagt === "Palantir: 5-mal so viel wie sonst" && dis.sagt === "Walt Disney: sonst kaum ein Thema" && nvda.sagt === "Nvidia: so viel wie sonst", JSON.stringify([pltr, nvda, dis]));
  await bild(s, "hype_seite");

  // 5. Die Liste dazu
  const reihen = await s.locator(".hypereihe").evaluateAll((l) => l.map((e) => ({ wer: e.querySelector("div > b").textContent, was: e.querySelector("small").textContent, wert: Number(e.querySelector(".wert").textContent), balken: parseFloat(e.querySelector("i").style.width), strich: parseFloat(e.querySelector("u")?.style.left) || 0, farbe: getComputedStyle(e.querySelector("i")).backgroundColor })));
  const reihe = (n) => reihen.find((r) => r.wer === n), weit = Math.max(...reihen.flatMap((r) => [r.balken, r.strich]));
  const anzahl = Object.fromEntries((await s.evaluate(() => Speicher.wert("stand"))).hy[3].map(([x, k]) => [x, k]));
  pruefe("Liste: Kommentare als Balken, der weiße Strich steht bei „sonst“", reihen[0].wer === "Palantir" && reihe("Palantir").wert === anzahl.PLTR && reihe("Nvidia").wert === 95 && Math.abs(weit - 100) < 0.2 && Math.abs(reihe("Palantir").balken / reihe("Palantir").strich - 5.2) < 0.2 && Math.abs(reihe("Nvidia").balken / reihe("Nvidia").strich - 1) < 0.2
    && Math.abs(reihe("Tesla").balken / reihe("Nvidia").balken - anzahl.TSLA / 95) < 0.05 && !reihe("Walt Disney").strich, JSON.stringify([anzahl, reihen.slice(0, 5)]));
  pruefe("Jede Aktie hat ihre eigene Farbe, und unter zehn Kommentaren wird nichts verglichen", new Set(reihen.map((r) => r.farbe)).size === reihen.length && reihen.every((r) => r.wert >= 10) && /Kaum ein Thema: .*JPMorgan/.test(await inhalt(".kaum")), `${reihen.map((r) => `${r.wer} ${r.wert}`)} / ${await inhalt(".kaum")}`);
  const text = await inhalt();
  pruefe("Es steht dabei, dass das kein Kaufsignal ist und woher die Zahlen kommen", /Das ist kein Kaufsignal\. Viel Gerede heißt nicht, dass die Aktie steigt/.test(text) && /wallstreetbets“, einem der größten Aktien-Foren auf Reddit: heute bisher \d{3}\. Das ist nicht viel, kleine Unterschiede bedeuten also nichts\./.test(text) && /sonst um diese Zeit wären\./.test(text) && /Nicht in deiner Liste \|.*GameStop GME/.test(text), text.slice(-700));
  const quelle = s.getByRole("link", { name: "Tradestie" });
  pruefe("Die Quelle ist verlinkt", (await quelle.getAttribute("href")) === "https://tradestie.com/" && (await quelle.getAttribute("target")) === "_blank" && /noopener/.test(await quelle.getAttribute("rel")));
  pruefe("Nichts bewegt sich endlos, das würde den Akku leeren", await s.evaluate(() => document.getAnimations().every((a) => a.effect.getTiming().iterations !== Infinity)));

  // 6. Neue Zahlen, während die Seite offen ist
  await s.waitForTimeout(1600);
  await s.evaluate(() => { window.dieseSeite = document.querySelector(".abwaegung.hype"); scrollTo(0, 420); });
  u.befehl("hype PLTR 7.4 AMD 3.6");
  const neu = await bis(async () => /7-mal so viel/.test(await inhalt(".abwaegung.hype")) && (await radar()));
  pruefe("Die offene Seite geht mit und bleibt, wo sie ist", neu && neu.find((p) => p.ziel === "#aktie=PLTR").weit < pltr.weit && neu.find((p) => p.ziel === "#aktie=AMD").heiss && !neu.find((p) => p.ziel === "#aktie=TSLA").heiss
    && (await s.evaluate(() => window.dieseSeite.isConnected && Math.abs(scrollY - 420) < 3)), `${await inhalt(".abwaegung.hype")} ${await s.evaluate(() => scrollY)}`);

  // 7. Vom Radar zur Aktie und zurück
  await s.evaluate(() => scrollTo(0, 0));
  await s.locator(".radar.gross a[href='#aktie=PLTR'] .wappen").click();
  const zeile = s.locator(".hypezeile");
  await zeile.waitFor();
  pruefe("Ein Tipp auf das Zeichen führt zur Aktie, dort steht es auch", (await adresse()) === "#aktie=PLTR" && glatt(await zeile.innerText()) === "Hype-Radar: Auf Reddit wird heute 7-mal so viel darüber geredet wie sonst.", glatt(await zeile.innerText()));
  await zeile.scrollIntoViewIfNeeded();
  await bild(s, "hype_aktie");
  await zeile.click();
  pruefe("Und von dort zurück zum Radar", await bis(async () => (await adresse()) === "#hype" && (await oben.count()) === 1));
  await s.goto(u.adresse + "#aktie=TSLA");
  await s.locator("header.aktie h1").waitFor();
  pruefe("Bei einer Aktie ohne Hype steht nichts davon", !(await zeile.count()));

  // 8. Der letzte Tag, an dem etwas los war, ist drei Tage her
  u.befehl("hype -3 NVDA 4");
  await s.goto(u.adresse + "#hype");
  const vorDrei = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", weekday: "long" }).format(Date.now() - 3 * 864e5);
  pruefe("Ältere Zahlen stehen in der Vergangenheit, mit dem Wochentag", await bis(async () => (await oben.count()) && (await inhalt(".abwaegung.hype")).includes(`Auf Reddit wurde am ${vorDrei} 4-mal so viel darüber geredet wie sonst.`)) && /sonst an einem Tag sind\./.test(await inhalt()), await inhalt());

  // 9. Frag die App
  u.befehl("hype MU 4");
  await s.locator("#leiste a").first().click();
  await zu("Hype-Radar: Micron. Auf Reddit wird heute 4-mal so viel darüber geredet wie sonst.");
  await s.locator(".fragezeile").click();
  await s.getByLabel("Deine Frage").fill("Worüber wird auf Reddit geredet?");
  await s.getByLabel("Deine Frage").press("Enter");
  const antwort = s.locator(".antwort");
  pruefe("Auch „Frag die App“ weiß es, mit derselben Karte", (await bis(async () => (await antwort.getAttribute("data-art")) === "hype")) && /Über Micron wird auf Reddit heute 4-mal so viel geredet wie sonst\./.test(glatt(await antwort.innerText())) && (await antwort.locator(".hypekarte").count()) === 1 && (await karte.count()) === 1, glatt(await antwort.innerText()));
  await bild(s, "hype_frage");
  await s.getByRole("button", { name: "Schließen" }).click();

  // 10. Schmales Handy mit großer Schrift, und zufällige Tage: Auf dem Radar bleibt alles lesbar
  await s.setViewportSize({ width: 320, height: 700 });
  await s.evaluate(() => { document.documentElement.style.fontSize = `${17 * 1.3}px`; });
  u.befehl("hype PLTR 5.2 TSLA 4.2 DIS neu GME 6");
  await zu("Hype-Radar: Palantir. Auf Reddit wird heute 5-mal so viel darüber geredet wie sonst. Auch auffällig: Walt Disney und Tesla.");
  const ragt = (wo) => s.locator(wo).evaluateAll((l) => l.flatMap((k) => { const r = k.getBoundingClientRect(); return [...k.querySelectorAll("*")].filter((e) => { const x = e.getBoundingClientRect(); return x.width && !e.closest("svg, .strahl") && (x.right > r.right + 1 || x.left < r.left - 1); }).map((e) => e.className || e.tagName); }));
  await karte.evaluate((k) => k.scrollIntoView({ block: "center" }));
  const aufKarte = await ragt(".hypekarte");
  await karte.click();
  await oben.waitFor();
  const aufSeite = await ragt("#inhalt .karte, .abwaegung.hype"), seitlich = await s.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  await bild(s, "hype_schmal");
  pruefe("Schmales Handy, große Schrift: Nichts ragt heraus", !aufSeite.length && !aufKarte.length && seitlich <= 0, `${aufSeite} / ${aufKarte} / ${seitlich}`);
  const eng = await s.evaluate(async () => {
    const { Hype } = await import("./hype.js"), namen = Object.fromEntries((await Speicher.wert("stand")).w.map((w) => [w.s, w.n])), alle = Object.keys(namen), platz = document.createElement("div"), schlimm = [];
    let saat = 11;
    const z = () => (saat = (saat * 16807) % 2147483647) / 2147483647, box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }, mitte = (a) => [(a[0] + a[2]) / 2, (a[1] + a[3]) / 2, (a[2] - a[0]) / 2],
      drauf = (a, b, rund) => { const [x, y, r] = mitte(a), [x2, y2, r2] = mitte(b); return rund ? Math.hypot(x - x2, y - y2) < r + r2 : Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 4 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 4; };
    document.getElementById("inhalt").prepend(platz);
    for (let n = 0; n < 60; n++) {
      const aktien = alle.map((s) => [s, z()]).sort((a, b) => a[1] - b[1]).map(([s], i) => [s, 60, i < n % 4 ? Math.round(20 + 60 * z() ** 2) : Math.round(4 + 13 * z()), 0, i < n % 4 ? 1 : 0]);
      platz.replaceChildren(new Hype(() => ({ hy: [1, "2026-12-28", 100, aktien, []], heute: "2026-12-28", name: (x) => namen[x], aktien: alle, uhr: () => "" })).seite()[0]);
      const teile = [...platz.querySelectorAll(".radar a .wappen, .radar a span, .radar small")].map((e) => [e.textContent || e.closest("a").getAttribute("href"), box(e)]);
      teile.forEach(([a, x], i) => teile.slice(i + 1).forEach(([b, y]) => { if (drauf(x, y, a.startsWith("#") && b.startsWith("#"))) schlimm.push(`${n}: ${a} ${b}`); }));
    }
    platz.remove();
    return schlimm;
  });
  pruefe("Sechzig zufällige Tage: Kein Zeichen liegt auf einem anderen oder auf einem Namen", !eng.length, eng.slice(0, 6).join(" · "));

  await probe.schluss();
})().catch(async (e) => {
  console.error("ABBRUCH", e);
  await abbruch();
  process.exit(2);
});
