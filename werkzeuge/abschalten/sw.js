// Ausschalter für eine App-Adresse, die es nicht mehr geben soll. Die Seite zu löschen reicht nicht: Wer die App installiert hat, öffnet sie weiter,
// denn ihre Dateien und das zuletzt Geladene liegen auf dem Handy. Liegt aber dieser Ordner unter der alten Adresse, holt sich jedes Handy beim
// nächsten Öffnen diese Datei statt der bisherigen. Sie löscht die gespeicherte App und meldet sich ab. Übrig bleibt die Seite daneben (index.html).
const HIER = new URL(registration.scope).pathname;
// Unter derselben Adresse kann eine andere App liegen, deren Dateien bleiben. Früher stand der Pfad noch nicht im Namen
const unser = (name) => /^app-\w+$/.test(name) || (name.startsWith("app-" + HIER) && !name.slice(4 + HIER.length).includes("/"));

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (e) => e.waitUntil((async () => {
  await clients.claim(); // offene Fenster merken das und laden sich neu
  const fenster = await clients.matchAll({ type: "window" });
  await registration.unregister();
  for (const f of fenster) f.navigate?.(HIER).catch(() => {}); // falls gerade getippt wird, tun sie das nicht von selbst. Nicht darauf warten: Das Laden wartet auf uns
  for (const name of await caches.keys()) if (unser(name)) await caches.delete(name);
})()));
