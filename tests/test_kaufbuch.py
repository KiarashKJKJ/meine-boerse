"""Das Kaufbuch der App: Merkt es sich jeden eigenen Kauf richtig, rechnet es wie das System, und stimmen der beste Moment und die Monate?"""
from __future__ import annotations

import random
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pandas as pd
import pytest
from test_app_seite import js, node

from signal_system.config import lade_config
from signal_system.nachricht import Chart
from signal_system.papierdepot import Papierdepot, PapierTrade

BERLIN = ZoneInfo("Europe/Berlin")


def um(zeit: str, tag: int = 22) -> int:
    """„15:42“ am 22. Dezember 2026 (ein Dienstag) in Sekunden seit 1970"""
    return int(datetime.fromisoformat(f"2026-12-{tag:02d}T{zeit}:00").replace(tzinfo=BERLIN).timestamp())


def kauf(s="NVDA", r="LONG", t=0, e=100.0, h=50, k=None, **mehr) -> dict:
    """So steht ein eigener Kauf im Stand."""
    return {"s": s, "n": {"NVDA": "Nvidia", "META": "Meta"}.get(s, s), "r": r, "e": e, "ko": round(e * (1 + (1 if r == "SHORT" else -1) / h), 4), "h": h, "b": 50, "w": "$",
            "t": t or um("15:42"), "k": k or e, **mehr}


def kerzen(von: int, kurse: list[float], minuten: int = 5) -> dict:
    """Ein Chart, wie er an einer Meldung hängt, vom System gepackt."""
    zeiten = pd.date_range(datetime.fromtimestamp(von, BERLIN), periods=len(kurse), freq=f"{minuten}min")
    return Chart(pd.DataFrame({**{f: kurse for f in ("open", "high", "low", "close")}, "volume": 1}, index=zeiten), "NVDA", "Nvidia", minuten=minuten).kompakt(len(kurse))


BUCH = """
    import { Kaufbuch, auswerten, ergebnis, fenster, wert, kennung } from "./kaufbuch.js";
    let gespeichert = 0;
    const buch = new Kaufbuch(() => { gespeichert += 1; });
"""


def verkauft(kaufen: dict, um_: int, kurs: float, **mehr) -> dict:
    """So steht ein verkaufter Kauf im Buch."""
    return {**{f: kaufen[f] for f in ("s", "n", "r", "e", "ko", "h", "b", "w", "t")}, "i": f"{kaufen['s']}.{kaufen['t']}", "x": um_, "k": kurs, "art": "raus", "v": [], **mehr}


@node
def test_rechnet_wie_das_system():
    cfg, zufall = lade_config(), random.Random(3)
    fragen, soll = [], []
    for _ in range(200):
        start = datetime(2026, 12, 21, 8, tzinfo=BERLIN) + timedelta(minutes=zufall.randrange(6000))
        ende, r, e, h = start + timedelta(minutes=zufall.randrange(6000)), zufall.choice(["LONG", "SHORT"]), zufall.uniform(20, 900), zufall.choice([30, 75, 150])
        kurs = e * (1 + zufall.uniform(-0.03, 0.03))
        t = PapierTrade(id="x", symbol="X", name="X", richtung=r, region="US", waehrung="$", einstieg=e, zeit=start.isoformat(), hebel=h, ko=None, stop=1, stop_start=1, ziel=1, einsatz=50, haltetage=0)
        fragen.append([{"r": r, "e": e, "h": h, "t": start.timestamp()}, kurs, ende.timestamp()])
        soll.append(Papierdepot.rendite(t, kurs, ende, cfg))
    ist = js(BUCH + "gib(d.fragen.map((f) => wert(...f)));", fragen=fragen)
    assert ist == pytest.approx(soll, abs=1e-9)
    assert min(soll) == -1.0 < 0 < max(soll)
    assert js('import { GEBUEHR } from "./kaufbuch.js"; gib(GEBUEHR);') == next(x["gebuehr_pro_order_eur"] for x in cfg.values() if isinstance(x, dict) and "gebuehr_pro_order_eur" in x)


@node
def test_vom_kauf_bis_zum_verkauf():
    offen, spaeter = kauf(t=um("15:42")), um("16:10")
    e = js(BUCH + """
        const x = () => JSON.parse(JSON.stringify(buch.liste)), schritte = [];
        buch.stand([d.p], [], d.p.t + 2); schritte.push(x(), gespeichert);
        buch.stand([{ ...d.p, k: 101 }], [d.p], d.p.t + 300); schritte.push(gespeichert);          // nur ein neuer Kurs: nichts zu merken
        buch.stand([{ ...d.p, b: 80 }], [d.p], d.p.t + 400); schritte.push(buch.liste.map((y) => y.b)); // Einsatz verbessert
        const kommt = buch.getippt(d.p, 100.6, d.raus); schritte.push(kommt, buch.verkauft.length);  // gilt erst, wenn das System es notiert hat
        buch.stand([{ ...d.p, b: 80 }], [d.p], d.raus + 1); schritte.push(buch.verkauft.length);
        buch.stand([], [{ ...d.p, k: 100.5 }], d.raus + 4); schritte.push(x());
        buch.stand([], [], d.raus + 60); schritte.push(buch.liste.length);
        gib(schritte);""", p=offen, raus=spaeter)
    assert e[0][0]["i"] == f"NVDA.{offen['t']}" and e[0][0]["x"] == 0 and e[1] == e[2] == 1
    assert e[3] == [80] and e[4] is True and e[5] == e[6] == 0
    assert [(x["art"], x["x"], x["k"], x["b"]) for x in e[7]] == [("raus", spaeter, 100.6, 80)] and e[8] == 1


@node
@pytest.mark.parametrize("fall, soll", [
    ({"tipp": 40}, []),                                                      # gleich wieder ausgetragen: vertippt
    ({"tipp": 90}, [["raus", 90, 100.4]]),
    ({"danach": {"r": "SHORT", "nach": 200}}, [["", 0, 0]]),                  # andersherum gemeint: nur der neue zählt
    ({"danach": {"r": "SHORT", "nach": 900}}, [["raus", 900, 100.4], ["", 0, 0]]),
    ({}, [["weg", 1800, 100.4]]),                                            # verschwunden, ohne dass jemand getippt hat
    ({"kurs": 97.9}, [["ko", 1800, 98.0]]),                                  # … und der Kurs stand schon unter dem Knock-out
    ({"wieder": True}, [["", 0, 0]]),                                        # das System kennt ihn doch noch
])
def test_wie_ein_kauf_endet(fall, soll):
    p = kauf(t=um("16:00"), k=100.4)
    neu = kauf(t=p["t"] + fall["danach"]["nach"], r="SHORT") if "danach" in fall else None
    e = js(BUCH + """
        buch.stand([d.p], [], d.p.t + 1);
        if (d.tipp) buch.getippt(d.p, 100.4, d.p.t + d.tipp);
        buch.stand(d.neu ? [d.neu] : [], [{ ...d.p, k: d.kurs || d.p.k }], d.neu ? d.neu.t + 1 : d.p.t + 1800);
        if (d.wieder) buch.stand([d.p], [], d.p.t + 1900);
        gib(buch.liste.map((x) => [x.art, x.x && x.x - d.p.t, x.k]));""", p=p, neu=neu, **{k: v for k, v in fall.items() if k != "danach"})
    assert e == soll


@node
def test_knockout_aus_der_meldung():
    """Ohne „Bin raus“ weiß die App erst nichts. Die Meldung des Systems verrät, dass es ein Knock-out war."""
    p, t = kauf(t=um("16:00")), um("16:31")
    meldung = {"i": "m1", "s": "NVDA", "a": "alarm", "t": t, "h": "💥 Nvidia Long: Knock-out-Marke 98,00 $ erreicht"}
    e = js(BUCH + """
        const probe = (m) => { buch.liste = []; buch.stand([d.p], [], d.p.t); buch.stand([], [d.p], d.t + 3); buch.nachlesen([m]); const [x] = buch.liste; return [x.art, x.x, x.k, ergebnis(x)]; };
        gib([probe(d.m), probe({ ...d.m, s: "META" }), probe({ ...d.m, t: d.p.t - 60 }), probe({ ...d.m, h: "⚠️ Nvidia Long: nur noch 0,3 % bis zum Knock-out" })]);""", p=p, t=t, m=meldung)
    assert e[0] == ["ko", t, 98.0, -51]  # 50 € Einsatz und 1 € für den Kauf, verkaufen muss man nichts mehr
    assert all(x[0] == "weg" and x[3] is None for x in e[1:])


@node
def test_fenster_und_kerzen():
    """Das Bild geht ein Stück vor dem Kauf los und endet zwei Stunden danach, spätestens um 22 Uhr. Feinere Kerzen gehen vor."""
    lang, kurz, abends = verkauft(kauf(t=um("12:00")), um("16:00"), 101), verkauft(kauf(t=um("15:42")), um("16:10"), 101), verkauft(kauf(t=um("21:00")), um("21:30"), 101)
    knockout = {**kurz, "art": "ko"}
    e = js(BUCH + "gib(d.x.map(fenster));", x=[lang, kurz, abends, knockout])
    assert e == [[um("11:00"), um("18:00")], [um("15:27"), um("18:10")], [um("20:45"), um("22:00")], [um("15:27"), um("16:25")]]

    fuenf, viertel, eine = kerzen(um("15:00"), [100 + i / 10 for i in range(20)]), kerzen(um("14:00"), [90] * 24, 15), kerzen(um("15:50"), [100.55 + i / 100 for i in range(30)], 1)
    m = lambda i, t, c, cc=(): {"i": i, "s": "NVDA", "t": t, "h": "Kurs", "a": "aktie", "c": c, "cc": list(cc)}
    e = js(BUCH + """
        buch.liste = [d.x];
        const zeit = (l) => l.map(([a, b, k, , , m]) => [a, b, k, m]), vorher = buch.fehlt(d.x, d.x.x + 60);
        buch.nachlesen([d.erst]); const grob = zeit(d.x.v);
        buch.nachlesen([d.dann]); const fein = zeit(d.x.v);
        buch.minuten({ s: "NVDA", t: d.erst.t, c: d.eine }); const ganz = zeit(d.x.v), anzahl = d.x.v.length;
        buch.nachlesen([d.erst]); buch.nachlesen([{ ...d.erst, s: "META" }]);
        gib({ vorher, grob, fein, ganz, gleich: d.x.v.length === anzahl, fehlt: buch.fehlt(d.x, d.x.x + 60), alt: buch.fehlt({ ...d.x, v: [] }, d.x.x + 9 * 86400) });""",
           x=kurz, erst=m("a", um("20:00"), viertel), dann=m("b", um("16:37"), fuenf), eine=eine)
    assert e["vorher"] is True and e["alt"] is False
    assert [x[3] for x in e["grob"]] == [15] * len(e["grob"]) and e["grob"][0][0] == um("15:15") and e["grob"][-1][1] == um("18:15")
    fein = [x for x in e["fein"] if x[3] == 5]
    assert fein[0][:3] == [um("15:25"), um("15:30"), 100.5] and fein[-1][:2] == [um("16:35"), um("16:37")], "die letzte Kerze lief noch"
    assert all(a[1] <= b[0] for a, b in zip(e["fein"], e["fein"][1:])), "nichts doppelt"
    assert [x[0] for x in e["ganz"] if x[3] == 1] == [um("15:50") + 60 * i for i in range(30)], "bei einem kurzen Kauf zählt jede Minute"
    assert e["gleich"] is True and e["fehlt"] is False
    zu_lang = js(BUCH + "buch.liste = [d.x]; buch.minuten({ s: 'NVDA', t: d.t, c: d.eine }); gib(d.x.v.length);", x=lang, t=um("20:00"), eine=eine)
    assert zu_lang == 0, "bei vier Stunden wären es zu viele Punkte"


@node
def test_nachts_gibt_es_keine_kurse():
    """Vor 8 und nach 22 Uhr lässt sich der Schein nicht verkaufen: Ein Hoch in der Nacht war nie „der beste Moment“."""
    x = verkauft(kauf(t=um("21:00")), um("10:00", 23), 100.05)
    c = kerzen(um("20:00"), [100 + (5 if 8 <= i < 48 else 0) for i in range(60)], 15)  # 22 bis 8 Uhr ist hier alles viel höher
    e = js(BUCH + "buch.liste = [d.x]; buch.nachlesen([d.m]); gib({ zeiten: d.x.v.map((k) => k[1]), best: auswerten(d.x).best.k });", x=x, m={"i": "a", "s": "NVDA", "t": um("20:00", 23), "h": "x", "c": c})
    assert max(t for t in e["zeiten"] if t < um("23:00")) == um("22:00") and min(t for t in e["zeiten"] if t > um("23:00")) == um("08:15", 23)
    assert e["best"] == 100.05


def bild(kurse: dict[str, float], minuten: int = 5) -> list:
    """Kerzen fürs Buch aus {„15:45“: Schlusskurs}. Dazwischen geht es gerade weiter."""
    punkte = [(um(z), k) for z, k in kurse.items()]
    liste, vor = [], punkte[0][1]
    for t in range(punkte[0][0] + 60 * minuten, punkte[-1][0] + 1, 60 * minuten):
        (t0, k0), (t1, k1) = next((a, b) for a, b in zip(punkte, punkte[1:]) if a[0] < t <= b[0])
        k = k0 + (k1 - k0) * (t - t0) / (t1 - t0)
        liste.append([t - 60 * minuten, t, k, min(vor, k), max(vor, k), minuten])
        vor = k
    return liste


@node
@pytest.mark.parametrize("r", ["LONG", "SHORT"])
def test_bester_moment(r):
    """100 → 101 (Verkauf) → 101,6 → 100,2: Der beste Moment kam nach dem Verkauf. Bei Short genau gespiegelt."""
    spiegel = (lambda k: k) if r == "LONG" else (lambda k: 200 - k)
    kurse = {"15:30": 99.8, "15:45": 100, "16:15": 101, "16:45": 101.6, "18:15": 100.2}
    x = verkauft(kauf(t=um("15:45"), r=r, h=50), um("16:15"), spiegel(101), v=bild({z: spiegel(k) for z, k in kurse.items()}))
    e = js(BUCH + "gib(auswerten(d.x, [], d.jetzt));", x=x, jetzt=um("20:00"))
    assert e["best"]["t"] == um("16:45") and e["best"]["e"] == pytest.approx(50 * (50 * 0.016 - 0.015) - 2, abs=0.02)
    assert e["ergebnis"] == e["hier"] == pytest.approx(50 * (50 * 0.01 - 0.015) - 2, abs=0.02) and e["genau"] is False
    assert e["fast"] is False and e["wertlos"] == 0 and e["laeuft"] is False and e["sekunden"] == 1800
    assert e["ende"]["t"] == um("18:15") and e["ende"]["e"] == pytest.approx(50 * (50 * 0.002 - 0.015) - 2, abs=0.02)
    assert [p["art"] for p in e["reihe"] if p.get("art")] == ["rein", "raus"] and [p["t"] for p in e["reihe"]] == sorted(p["t"] for p in e["reihe"])
    laeuft = js(BUCH + "gib(auswerten({ ...d.x, v: d.x.v.filter((k) => k[1] <= d.jetzt) }, [], d.jetzt));", x=x, jetzt=um("16:30"))
    assert laeuft["laeuft"] is True and laeuft["best"]["t"] == um("16:30")


@node
def test_nach_dem_verkauf_wertlos():
    """Ab dem Knock-out zählt nichts mehr, auch wenn der Kurs danach wieder steigt. Außerhalb der US-Handelszeit zählt er nicht."""
    kurse = {"15:30": 100, "15:45": 100, "16:15": 101, "16:45": 97.5, "17:30": 104, "18:15": 104}
    x = verkauft(kauf(t=um("15:45")), um("16:15"), 101, v=bild(kurse))
    e = js(BUCH + "gib(auswerten(d.x, [], d.jetzt));", x=x, jetzt=um("16:50"))
    assert um("16:35") <= e["wertlos"] <= um("16:45") and e["fast"] is True and e["best"]["t"] == um("16:15") and e["laeuft"] is False and e["grob"] is False
    assert all(p["e"] == -51 for p in e["reihe"] if p["t"] >= e["wertlos"]) and any(p["t"] >= e["wertlos"] for p in e["reihe"])
    frueh = {"10:30": 100, "10:45": 100, "11:15": 101, "11:45": 97.5, "12:30": 104, "13:15": 104}
    e = js(BUCH + "gib(auswerten(d.x, [], d.jetzt));", x=verkauft(kauf(t=um("10:45")), um("11:15"), 101, v=bild(frueh)), jetzt=um("20:00"))
    assert e["wertlos"] == 0 and e["best"]["t"] == um("12:30")


@node
def test_punkte_liegen_auf_der_linie():
    """Wer den Kauf erst später einträgt, hat einen anderen Kurs als der Chart zu dieser Zeit: Im Bild gibt das keine Zacke. Kleine Unterschiede bleiben."""
    kurse = {"15:30": 100, "16:00": 100, "17:00": 102, "18:15": 102}
    e = js(BUCH + "const k = (x) => auswerten(x).reihe.filter((p) => p.art).map((p) => Math.round(p.k * 100) / 100); gib(d.x.map(k));",
           x=[verkauft(kauf(t=um("15:45"), e=e), um("16:30"), k, v=bild(kurse)) for e, k in ((100, 101), (100.3, 101.2), (95, 108))])
    assert e == [[100, 101], [100.3, 101.2], [100, 101]]
    allein = js(BUCH + "gib(auswerten(d.x, d.spur).reihe.map((p) => p.k));", x=verkauft(kauf(t=um("15:45")), um("16:30"), 103), spur=[[um("16:28") * 1000, 103]])
    assert allein == [100, 103, 103], "vor dem ersten bekannten Kurs gilt, was beim Kauf eingetragen wurde"
    leer = js(BUCH + "gib(auswerten(d.x, d.spur).reihe.map((p) => p.t));", x=verkauft(kauf(t=um("15:45")), um("16:30"), 101), spur=[[um("15:00") * 1000, 99], [um("16:00") * 1000, 100.5], [um("16:40") * 1000, 101.5], [um("20:00") * 1000, 90]])
    assert leer == [um("15:45"), um("16:00"), um("16:30"), um("16:40")], "ohne Chart zählt, was live kam"


@node
def test_monate_und_grenzen():
    def x(tag, monat, kurs, **mehr):
        t = int(datetime(2026 if monat > 6 else 2027, monat, tag, 16, tzinfo=BERLIN).timestamp())
        return verkauft(kauf(t=t), t + 1800, kurs, **mehr)
    liste = [x(5, 11, 101), x(1, 12, 99), x(2, 12, 101), x(3, 12, 100, art="ko"), x(4, 12, 100, art="weg"), x(7, 12, 100, art="weg", zu=70), x(8, 12, 100, zu=55.4), x(4, 1, 100)]
    e = js(BUCH + "buch.liste = d.l; gib({ m: buch.monate().map((m) => ({ ...m, kaeufe: m.kaeufe.map((k) => k.x) })), je: d.l.map(ergebnis) });", l=liste)
    assert e["je"] == pytest.approx([22.25, -27.75, 22.25, -51, None, 19, 4.4, -2.75], abs=0.01)
    assert [(m["monat"], len(m["kaeufe"]), m["plus"], m["offen"]) for m in e["m"]] == [("2027-01", 1, 0, 0), ("2026-12", 6, 3, 1), ("2026-11", 1, 1, 0)]
    assert [m["summe"] for m in e["m"]] == pytest.approx([-2.75, -33.1, 22.25], abs=0.01) and e["m"][1]["kaeufe"] == sorted(e["m"][1]["kaeufe"], reverse=True)
    viele = js(BUCH + """
        buch.liste = Array.from({ length: 500 }, (_, i) => ({ ...d.x, i: `NVDA.${i}`, v: [[1, 2, 3, 4, 5, 5]] })); buch.merken();
        gib([buch.liste.length, buch.liste[0].i, buch.liste.filter((x) => x.v.length).length, buch.liste.at(-1).v.length]);""", x=liste[0])
    assert viele == [400, "NVDA.100", 150, 1], "der Speicher auf dem Handy läuft nicht voll"
