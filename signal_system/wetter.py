"""Die Vorhersage für das Börsen-Wetter: wie wild ein Handelstag werden kann, für die Meldungen am Morgen und am Sonntag.

Die App rechnet genauso (app/wetter.js, dort steht auch, was jede Lage bedeutet). Es zählen nur die Termine im Kalender und das Angst-Barometer VIX.
Ob es steigt oder fällt, weiß vorher niemand, deshalb steht es auch nicht da.
"""
from __future__ import annotations

import re
from datetime import date, timedelta

from .kalender import WOCHENTAG_KURZ
from .report import und

LAGEN = {"ruhig": ("🌤", "Ruhiger Tag"), "schnee": ("❄️", "Winterruhe"), "wind": ("💨", "Etwas los"), "gewitter": ("⛈", "Kann wild werden"),
         "sturm": ("🌪", "Kann sehr wild werden"), "zu": ("🌙", "Börse zu")}
TERMINE = [  # Anfang des Namens im Kalender, wie weit die Kurse danach springen können, was passiert
    (r"Fed-Zinsentscheid", 3, "entscheidet die US-Notenbank über die Zinsen"),
    (r"Arbeitsmarktbericht", 3, "kommt der Arbeitsmarktbericht aus den USA"),
    (r"Inflationsdaten|Kerninflation \(CPI\)", 3, "kommt die neue Inflation aus den USA"),
    (r"Kerninflation", 2, "kommt die Inflation, auf die die US-Notenbank am meisten schaut"),
    (r"Rede des Fed-Chefs", 2, "spricht der Chef der US-Notenbank"),
    (r"Fed-Pressekonferenz", 2, "erklärt der Chef der US-Notenbank die Entscheidung"),
    (r"Rede von Präsident Trump", 1, "spricht Präsident Trump"),
    (r"Bruttoinlandsprodukt|Erzeugerpreise|Einzelhandelsumsatz|ISM|Neue Jobs|Offene Stellen|Fed-Protokoll|Fed-Prognosen|EZB-Zinsentscheid", 1, ""),
]
GROSS = {"NVDA", "AAPL", "MSFT", "GOOGL", "AMZN", "META", "AVGO", "TSLA"}  # springt eine davon, geht oft der ganze Nasdaq mit
ZU = {"Börsen geschlossen": "Die Börsen haben zu", "US-Börse geschlossen": "Die US-Börse hat zu", "Trade Republic wohl zu": "Trade Republic hat wahrscheinlich zu"}
WILD, SEHR_WILD = 3, 5  # Punkte


def vorhersage(tag: date, zeilen: list[dict], vix: tuple[float, int] | None = None) -> tuple[str, int, list[str]]:
    """Wie wird dieser Tag? zeilen: wie im Kalender der App (app_kalender.kalender_daten), auch die vom Abend davor · vix: (Stand, ruhiger als an so
    vielen von 100 Tagen). Rückgabe: Lage, Punkte und die Gründe als Sätze, der wichtigste zuerst."""
    def am(d: date) -> list[dict]:
        return [z for z in zeilen if z["d"] == d.isoformat()]

    if tag.weekday() >= 5:
        return "zu", 0, ["Am Wochenende wird nicht gehandelt."]
    if geschlossen := next((z for z in am(tag) if z["a"] == "b" and z["n"] in ZU), None):
        return "zu", 0, [f"{ZU[geschlossen['n']]}: {geschlossen['z'].split('. ')[0].removesuffix('.')}."]
    davor = tag - timedelta(days=1)
    while davor.weekday() >= 5 or any(z["n"].startswith(("US-Börse geschlossen", "Börsen geschlossen")) for z in am(davor)):
        davor -= timedelta(days=1)

    gruende: list[tuple[int, str]] = []
    for z in sorted((z for z in am(tag) if z["a"] == "w"), key=lambda z: z.get("u", "")):
        g, was = next(((g, was) for name, g, was in TERMINE if re.match(name, z["n"])), (0, ""))
        if g:
            gruende.append((g, f"{f'Um {uhrzeit(z['u'])}' if z.get('u') else 'An dem Tag'} {was or 'kommt eine Zahl zur US-Wirtschaft: ' + z['n']}."))
    gruende.sort(key=lambda x: -x[0])
    punkte = gruende[0][0] if gruende else 0  # kommt eins nach dem anderen, zählt das Größte

    def zahlen(d: date, vor: bool) -> list[dict]:
        return [z for z in am(d) if z["a"] == "z" and z.get("z", "").startswith(("vor", "während")) == vor]

    def grosse(liste: list[dict]) -> int:
        return sum(z["s"] in GROSS for z in liste)

    gestern, frueh, abends = zahlen(davor, False), zahlen(tag, True), zahlen(tag, False)
    dazu = [(3 if len(gestern) > 2 and grosse(gestern) else 2 if grosse(gestern) else 1, gestern, "Am Abend davor kamen Zahlen von {}."),
            (1, frueh, "Vor Börsenstart kommen Zahlen von {}."),
            (2 if grosse(abends) > 1 else 1, abends, "Nach Börsenschluss kommen Zahlen von {}." if all(z.get("z") for z in abends) else "An dem Tag kommen voraussichtlich Zahlen von {}.")]
    weitere = [(g, satz.format(und([z["n"] for z in liste]))) for g, liste, satz in dazu if liste]
    if vix and 0 <= vix[1] <= 25:
        weitere.append((2, "Die Börse ist gerade sehr nervös.") if vix[1] <= 10 else (1, "Die Börse ist gerade nervöser als sonst."))
    punkte += sum(g for g, _ in weitere)
    saetze = [satz for _, satz in sorted(gruende + weitere, key=lambda x: -x[0])]
    ferien = "12-24" <= f"{tag:%m-%d}" <= "12-31"
    if not punkte:
        saetze = ["Zwischen den Feiertagen handeln nur wenige." if ferien else "Es steht kein großer Termin an."]
    return "sturm" if punkte >= SEHR_WILD else "gewitter" if punkte >= WILD else "wind" if punkte else "schnee" if ferien else "ruhig", punkte, saetze


def uhrzeit(u: str) -> str:
    """„14:30“ → „14:30 Uhr“, „20:00“ → „20 Uhr“, „09:00“ → „9 Uhr“"""
    return u.removeprefix("0").removesuffix(":00") + " Uhr"


def vix_aus(stimmung: dict | None) -> tuple[float, int] | None:
    """Der VIX aus der Stimmungs-Anzeige (stimmung.py)."""
    raenge, werte = (stimmung or {}).get("raenge", {}), (stimmung or {}).get("werte", {})
    return (werte["vix"], raenge["vix"]) if "vix" in raenge and "vix" in werte else None


def zeile(tag: date, zeilen: list[dict], vix: tuple[float, int] | None = None) -> str:
    """Für die Meldung am Morgen: „⛈ Börsen-Wetter: Kann wild werden. Um 14:30 Uhr kommt die neue Inflation aus den USA.“"""
    art, _, gruende = vorhersage(tag, zeilen, vix)
    return f"{LAGEN[art][0]} Börsen-Wetter: {LAGEN[art][1]}. {gruende[0]}"


def woche(montag: date, zeilen: list[dict], vix: tuple[float, int] | None = None) -> str:
    """Für die Meldung am Sonntag: „Börsen-Wetter: Mo 🌤 · Di 🌤 · Mi ⛈ · Do 💨 · Fr 🌤“"""
    tage = [montag + timedelta(days=i) for i in range(5)]
    return "Börsen-Wetter: " + " · ".join(f"{WOCHENTAG_KURZ[t.weekday()]} {LAGEN[vorhersage(t, zeilen, vix)[0]][0]}" for t in tage)
