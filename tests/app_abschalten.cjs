// Der Ausschalter für eine alte Adresse (werkzeuge/abschalten): Das Projekt ist auf GitHub gelöscht, trotzdem läuft die installierte App aus dem Speicher
// des Handys weiter. Liegt der Ausschalter unter der Adresse, löscht sie sich beim nächsten Öffnen selbst. Eine andere App daneben bleibt, wie sie ist.
//
//   node tests/app_abschalten.cjs [chromium|webkit] [Ordner für Bilder]
const { aufbau } = require("./app_hilfen.cjs");

const [art = "chromium", bilder = ""] = process.argv.slice(2);
let abbruch = () => {};

(async () => {
  const probe = await aufbau(art, bilder);
  const { u, seite, bild, pruefe } = probe;
  abbruch = probe.abbruch;
  const bis = async (tun, sekunden = 10) => { for (const ende = Date.now() + sekunden * 1000; Date.now() < ende; await new Promise((r) => setTimeout(r, 100))) { const x = await tun(); if (x) return x; } return null; };
  const geschafft = (l) => l.waitFor().then(() => true, () => false);
  const handy = async () => {
    const s = await seite("dark", { standalone: true, push: false });
    await s.goto(u.adresse + "#code=" + u.code);
    await s.getByRole("button", { name: /Später|Los geht/ }).click();
    await s.locator(".trade").first().waitFor();
    await s.evaluate(async () => { while (!navigator.serviceWorker.controller) await new Promise((r) => setTimeout(r, 50)); });
    return s;
  };
  const oeffnen = async (s) => { await s.goto("about:blank"); await s.goto(u.adresse + "#start"); };
  const vorbei = (s) => s.getByRole("heading", { name: "Diese App gibt es nicht mehr" });
  /** Was auf dem Handy liegt: [Dateien, Speicher, angemeldete Hintergrund-Teile] */
  const lager = (s) => s.evaluate(async () => [(await caches.keys()).sort().join(), (await indexedDB.databases()).map((d) => d.name).sort().join(), (await navigator.serviceWorker.getRegistrations()).length]).catch(() => []);

  const ich = await handy(), tippt = await handy();
  const davor = await lager(ich);
  await ich.evaluate(async () => { // das gehört einer anderen App unter derselben Adresse
    await caches.open("app-/andere/0a1b2c3d");
    await new Promise((fertig) => { const a = indexedDB.open("signale/andere/", 1); a.onsuccess = () => { a.result.close(); fertig(); }; });
  });
  await tippt.evaluate(async () => { await caches.open("app-6a5824e9"); }); // so hießen sie früher

  u.befehl("seite weg");
  const weg = await bis(async () => (await fetch(u.adresse)).status === 404);
  await oeffnen(ich);
  pruefe("Auf GitHub gelöscht: Die installierte App läuft vom Handy weiter", weg && await geschafft(ich.locator(".trade").first()) && /^app-\/\w+$/.test(davor[0]) && davor[1] === "signale/" && davor[2] === 1, davor.join(" · "));

  u.befehl("ausschalter");
  await bis(async () => (await (await fetch(u.adresse + "sw.js")).text()).includes("Ausschalter"));
  await oeffnen(ich);
  pruefe("Mit dem Ausschalter unter der alten Adresse schaltet sie sich beim Öffnen selbst ab", await geschafft(vorbei(ich)), await ich.locator("body").innerText());
  await bild(ich, "abgeschaltet");
  const soll = "app-/andere/0a1b2c3d · signale/andere/ · 0";
  await bis(async () => (await lager(ich)).join(" · ") === soll);
  pruefe("Alles Gespeicherte ist weg, nur die andere App daneben bleibt", (await lager(ich)).join(" · ") === soll, (await lager(ich)).join(" · "));
  await oeffnen(ich);
  pruefe("Dabei bleibt es", await geschafft(vorbei(ich)) && (await lager(ich)).join(" · ") === soll, (await lager(ich)).join(" · "));

  // Ein Handy, auf dem sie gerade offen ist und jemand tippt. Von selbst lädt sich die App dann nicht neu
  await tippt.evaluate(() => { document.body.append(Object.assign(document.createElement("input"), { id: "feld" })); document.getElementById("feld").focus(); });
  await tippt.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); }).catch(() => {}); // sonst erst beim nächsten Öffnen
  pruefe("Auch wenn gerade jemand tippt", await geschafft(vorbei(tippt)) && Boolean(await bis(async () => (await lager(tippt)).join(" · ") === " ·  · 0")), (await lager(tippt)).join(" · "));

  const neu = await seite("dark", { standalone: false, push: false });
  await neu.goto(u.adresse + "#code=" + u.code);
  pruefe("Der alte Link für Freunde führt nur noch zu diesem Satz", await geschafft(vorbei(neu)) && (await neu.locator("body").innerText()).trim().split(/\n+/).length === 2, await neu.locator("body").innerText());
  await probe.schluss();
})().catch(async (e) => { console.error("ABBRUCH: " + e.message); await abbruch(); process.exit(1); });
