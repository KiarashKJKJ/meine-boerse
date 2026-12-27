"""Börsen-Wetter: Die Meldungen am Morgen und am Sonntag sagen dasselbe wie die App (ausgedachte Termine und Kurse)"""
from __future__ import annotations

import random
from datetime import date, datetime, timedelta

import numpy as np
import pandas as pd
import pytest
from test_app_seite import js, node

from signal_system import app_kalender, kalender, statistik, wetter
from signal_system.config import lade_config
from signal_system.kalender import BERLIN, Kalender

CFG = lade_config()
NAMEN = {a["symbol"]: a["name"] for a in CFG["watchlist"]}
MITTWOCH = "2027-02-17"  # ein ganz gewöhnlicher Handelstag


def w(tag: str, uhr: str, name: str) -> dict:
    return {"d": tag, "u": uhr, "a": "w", "n": name, "x": "Erklärung"}


def q(tag: str, symbol: str, wann: str = "nach Börsenschluss") -> dict:
    return {"d": tag, "a": "z", "s": symbol, "n": NAMEN[symbol], "z": wann}


def b(tag: str, name: str, grund: str) -> dict:
    return {"d": tag, "a": "b", "n": name, "z": grund}


def wie(tag: str, *zeilen: dict, vix=None) -> tuple[str, int, list[str]]:
    return wetter.vorhersage(date.fromisoformat(tag), list(zeilen), vix)


# ---------------------------------------------------------------- Die Regeln
def test_ohne_termin_ist_es_ruhig():
    assert wie(MITTWOCH) == ("ruhig", 0, ["Es steht kein großer Termin an."])
    assert wie("2026-12-29") == ("schnee", 0, ["Zwischen den Feiertagen handeln nur wenige."])
    assert wie("2027-01-04")[0] == "ruhig" and wie("2026-12-23")[0] == "ruhig"


def test_geschlossen_ist_geschlossen():
    fed = w("2027-02-15", "20:00", "Fed-Zinsentscheid")  # auch mit Termin: Gehandelt wird nicht
    assert wie("2027-02-15", b("2027-02-15", "US-Börse geschlossen", "Presidents' Day"), fed) == ("zu", 0, ["Die US-Börse hat zu: Presidents' Day."])
    assert wie("2026-12-31", b("2026-12-31", "Trade Republic wohl zu", "Silvester. Die US-Börse hat bis 22 Uhr offen.")) == ("zu", 0, ["Trade Republic hat wahrscheinlich zu: Silvester."])
    assert wie("2027-02-20") == ("zu", 0, ["Am Wochenende wird nicht gehandelt."])


@pytest.mark.parametrize("zeilen, art, erster", [
    ([w(MITTWOCH, "14:30", "Inflationsdaten (CPI)")], "gewitter", "Um 14:30 Uhr kommt die neue Inflation aus den USA."),
    ([w(MITTWOCH, "14:30", "Arbeitsmarktbericht")], "gewitter", "Um 14:30 Uhr kommt der Arbeitsmarktbericht aus den USA."),
    ([w(MITTWOCH, "20:00", "Fed-Zinsentscheid")], "gewitter", "Um 20 Uhr entscheidet die US-Notenbank über die Zinsen."),
    ([w(MITTWOCH, "14:30", "Kerninflation (PCE)")], "wind", "Um 14:30 Uhr kommt die Inflation, auf die die US-Notenbank am meisten schaut."),
    ([w(MITTWOCH, "09:00", "Einzelhandelsumsatz")], "wind", "Um 9 Uhr kommt eine Zahl zur US-Wirtschaft: Einzelhandelsumsatz."),
    ([w(MITTWOCH, "16:00", "Irgendwas Kleines")], "ruhig", "Es steht kein großer Termin an."),
    ([q(MITTWOCH, "DIS")], "wind", f"Nach Börsenschluss kommen Zahlen von {NAMEN['DIS']}."),
    ([q(MITTWOCH, "DIS", "vor Börsenöffnung")], "wind", f"Vor Börsenstart kommen Zahlen von {NAMEN['DIS']}."),
    ([q(MITTWOCH, "DIS", "")], "wind", f"An dem Tag kommen voraussichtlich Zahlen von {NAMEN['DIS']}."),
    ([q("2027-02-16", "NVDA")], "wind", "Am Abend davor kamen Zahlen von Nvidia."),
    ([q("2027-02-16", "NVDA"), w(MITTWOCH, "14:30", "Erzeugerpreise (PPI)")], "gewitter", "Am Abend davor kamen Zahlen von Nvidia."),
    ([w(MITTWOCH, "20:00", "Fed-Zinsentscheid"), w(MITTWOCH, "20:30", "Fed-Pressekonferenz"), q(MITTWOCH, "META"), q(MITTWOCH, "MSFT")], "sturm",
     "Um 20 Uhr entscheidet die US-Notenbank über die Zinsen."),
])
def test_je_groesser_der_termin_desto_wilder(zeilen, art, erster):
    ergebnis = wie(MITTWOCH, *zeilen)
    assert (ergebnis[0], ergebnis[2][0]) == (art, erster)


def test_eins_nach_dem_anderen_zaehlt_nur_das_groesste():
    """Zinsentscheid und Pressekonferenz sind ein Ereignis: Daraus wird kein Sturm."""
    assert wie(MITTWOCH, w(MITTWOCH, "20:00", "Fed-Zinsentscheid"), w(MITTWOCH, "20:30", "Fed-Pressekonferenz"), w(MITTWOCH, "14:30", "Neue Jobs (ADP)"))[:2] == ("gewitter", 3)


def test_die_zahlen_vom_freitag_zaehlen_am_montag():
    freitag = q("2027-02-12", "NVDA")
    assert wie("2027-02-15", freitag)[2] == ["Am Abend davor kamen Zahlen von Nvidia."]
    feiertag = b("2027-02-15", "US-Börse geschlossen", "Presidents' Day")  # Montag zu: Dann springt es erst am Dienstag
    assert wie("2027-02-16", freitag, feiertag)[2] == ["Am Abend davor kamen Zahlen von Nvidia."] and wie("2027-02-16", freitag)[2] == ["Es steht kein großer Termin an."]


def test_ist_die_boerse_nervoes_wird_es_windig():
    assert wie(MITTWOCH, vix=(15.0, 60))[0] == "ruhig" and wie(MITTWOCH, vix=(21.0, 20)) == ("wind", 1, ["Die Börse ist gerade nervöser als sonst."])
    assert wie(MITTWOCH, vix=(34.0, 4)) == ("wind", 2, ["Die Börse ist gerade sehr nervös."]) and wie(MITTWOCH, vix=(12.0, -1))[0] == "ruhig"
    assert wetter.vix_aus({"raenge": {"vix": 60}, "werte": {"vix": 15.0}}) == (15.0, 60) and wetter.vix_aus({"raenge": {}, "werte": {}}) is None and wetter.vix_aus(None) is None


# ---------------------------------------------------------------- Dasselbe wie in der App
@node
def test_die_app_sagt_dasselbe():
    """400 ausgedachte Wochen: gleiche Lage, gleiche Punkte, gleiche Sätze."""
    zufall = random.Random(27)
    namen = ["Fed-Zinsentscheid", "Fed-Pressekonferenz", "Fed-Protokoll", "Arbeitsmarktbericht", "Inflationsdaten (CPI)", "Kerninflation (CPI)", "Kerninflation (PCE)", "Rede des Fed-Chefs (Vorname)",
             "Rede von Präsident Trump", "Bruttoinlandsprodukt (BIP)", "Erzeugerpreise (PPI)", "Einzelhandelsumsatz", "ISM Industrie", "Neue Jobs (ADP)", "Offene Stellen (JOLTS)",
             "EZB-Zinsentscheid", "Erstanträge auf Arbeitslosenhilfe", "Verkäufe bestehender Häuser"]
    frei = [("US-Börse geschlossen", "Feiertag in den USA. Trade Republic hat offen."), ("Börsen geschlossen", "Neujahr. In den USA und wahrscheinlich auch bei Trade Republic."),
            ("Trade Republic wohl zu", "Silvester"), ("Trade Republic wohl nur bis 14 Uhr", "Letzter Handelstag des Jahres."), ("US-Börse nur bis 19 Uhr", "Halber Handelstag.")]
    faelle = []
    for _ in range(400):
        tag = date(2026, 12, 1) + timedelta(days=zufall.randrange(120))
        zeilen = [w(str(tag + timedelta(days=zufall.randint(-4, 2))), zufall.choice(["", "08:00", "14:30", "16:00", "20:00", "20:30"]), zufall.choice(namen)) for _ in range(zufall.randint(0, 4))]
        zeilen += [q(str(tag + timedelta(days=zufall.randint(-4, 2))), zufall.choice(list(NAMEN)), zufall.choice(["", "nach Börsenschluss", "vor Börsenöffnung", "während des Handels"]))
                   for _ in range(zufall.choice([0, 0, 1, 2, 5]))]
        zeilen += [b(str(tag + timedelta(days=zufall.randint(-3, 1))), *zufall.choice(frei)) for _ in range(zufall.choice([0, 0, 0, 1]))]
        faelle.append([str(tag), zeilen, zufall.choice([None, [zufall.uniform(11, 40), zufall.randint(0, 99)]])])
    app = js("""
        import { vorhersage } from "./wetter.js";
        gib(d.faelle.map(([tag, zeilen, vix]) => { const x = vorhersage(tag, zeilen, vix || []); return [x.art, x.punkte, x.gruende.map((g) => g.kurz.replaceAll("\\u00a0", " "))]; }));
    """, faelle=faelle)
    arten = set()
    for (tag, zeilen, vix), (art, punkte, saetze) in zip(faelle, app):
        meins = wie(tag, *zeilen, vix=vix and tuple(vix))
        assert (art, punkte, saetze[:len(meins[2])]) == meins, (tag, zeilen, vix)  # die App hängt noch an, wenn der Tag früher endet
        arten.add(art)
    assert arten == set(wetter.LAGEN)


@node
def test_jede_vorhersage_hat_in_der_app_bild_und_namen():
    app = js("""
        import { LAGEN } from "./wetter.js"; import { LAGEN as BILDER } from "./wetterbild.js";
        gib({ namen: Object.fromEntries(Object.entries(LAGEN).map(([art, x]) => [art, x[2] || ""])), bilder: BILDER });
    """)
    assert {art: name for art, name in app["namen"].items() if name} == {art: name for art, (_, name) in wetter.LAGEN.items()} and sorted(app["bilder"]) == sorted(app["namen"])


# ---------------------------------------------------------------- Im Handel (nur die App)
def lauf(nasdaq: float, mitte: float, streu: float, start: float = 0.0, n: int = 16) -> dict:
    """Ein Tag bis jetzt: Die Aktien liegen um mitte herum, der Weg dahin begann bei start."""
    werte = [mitte + streu * ((i * 7) % n - (n - 1) / 2) / ((n - 1) / 2) for i in range(n)]
    return {"nasdaq": nasdaq, "aktien": [{"v": v, "ueblich": 0.021, "weg": [start + (v - start) * k / 19 for k in range(20)]} for v in werte]}


@node
def test_im_handel_zaehlen_die_kurse():
    faelle = {"sonne": lauf(.017, .018, .016), "heiter": lauf(.006, .005, .014), "ruhig": lauf(.001, .001, .006), "regen": lauf(-.006, -.006, .014), "gewitter": lauf(-.019, -.019, .014),
              "sturm": lauf(-.041, -.045, .02), "regenbogen": lauf(.004, .004, .012, start=-.012), "umschwung": lauf(-.004, -.004, .012, start=.012), "wind": lauf(.001, .001, .025)}
    app = js("""
        import { gerade } from "./wetter.js";
        gib(Object.fromEntries(Object.entries(d.faelle).map(([name, x]) => [name, gerade({ ...x, anteil: 0.6 })])));
    """, faelle=faelle)
    assert {name: x["art"] for name, x in app.items()} == {name: name for name in faelle}
    assert (app["sturm"]["runter"], app["sturm"]["hoch"], app["sonne"]["von"]) == (16, 0, 16) and app["ruhig"]["wild"] < 30 < app["regen"]["wild"] + 30 and app["sturm"]["wild"] >= 97


@node
def test_zieht_nur_der_nasdaq_reicht_das_nicht():
    """Sonne gibt es erst, wenn auch deine Aktien mitziehen, und Regen nur, wenn sie auch fallen."""
    arten = js("""import { gerade } from "./wetter.js"; gib(d.tage.map((x) => { const g = gerade({ ...x, anteil: 0.6 }); return [g.art, g.hoch]; }));""",
               tage=[lauf(.017, .002, .016), lauf(.017, .006, .016), lauf(-.007, .004, .008), lauf(-.007, -.004, .008)])
    assert arten == [["heiter", 9], ["sonne", 11], ["ruhig", 11], ["regen", 4]]


@node
def test_mittags_wird_an_mittag_gemessen():
    """Dieselbe Bewegung ist kurz nach dem Start wilder als am Abend."""
    wild = js("""
        import { gerade } from "./wetter.js";
        gib([0.05, 0.25, 0.5, 1].map((anteil) => gerade({ ...d.x, anteil }).wild));
    """, x=lauf(.004, .004, .02))
    assert wild == sorted(wild, reverse=True) and wild[0] > wild[-1] + 10


@node
def test_ohne_kurse_bleibt_es_heil():
    leer = js("""import { gerade, rang } from "./wetter.js"; gib([gerade({ nasdaq: 0, aktien: [], anteil: 0.5 }), rang(0, [1, 2, 3, 4, 5, 6]), rang(6, [1, 2, 3, 4, 5, 6]), rang(3, [1, 2, 3, 3, 5, 6])]);""")
    assert leer[0]["art"] == "ruhig" and leer[0]["von"] == 0 and leer[1:3] == [0, 99] and leer[3] == 75


@node
def test_die_gezaehlten_stufen_passen_zur_app():
    """Das System zählt, wie weit es an ruhigen und an wilden Tagen geht. Misst die App dieselben Tage damit, sind von 100 Tagen etwa 10 wilder als 90 von 100."""
    rng, tage = np.random.default_rng(5), pd.bdate_range("2025-11-20", periods=280)
    unruhe, markt = np.exp(rng.normal(0, .5, len(tage))), rng.normal(0, .009, len(tage))
    wege = {"QQQ": markt * unruhe, "SPY": .7 * markt * unruhe, **{s: (1.2 * markt + rng.normal(0, .015, len(tage))) * unruhe for s in NAMEN}}
    kurse = {s: pd.DataFrame({"close": 100 * np.cumprod(1 + v)}, index=tage) for s, v in wege.items()}
    heute = tage[-1].date() + timedelta(days=1)
    stufen, ueblich = statistik.tageswetter(kurse, CFG, heute), statistik.zusammenhang(kurse, CFG, heute)
    assert all(liste == sorted(liste) and len(liste) == len(statistik.RUHIGER) for liste in stufen.values()) and set(stufen) == {"n", "a"}
    app = js("""
        import { gerade } from "./wetter.js";
        gib(d.tage.map(([nasdaq, werte]) => gerade({ nasdaq, aktien: werte.map(([v, s]) => ({ v, ueblich: s / 100 })), anteil: 1, grenzen: d.stufen }).wild));
    """, stufen=stufen, tage=[[wege["QQQ"][i], [[wege[s][i], ueblich[s]["s"]] for s in NAMEN]] for i in range(30, 280)])
    for r in statistik.RUHIGER:  # die App rundet auf ganze Tage, deshalb zwei Seiten
        assert sum(x < r for x in app) / 2.5 - 1 <= r <= sum(x <= r for x in app) / 2.5 + 1, r
    assert statistik.tageswetter({s: k.iloc[:40] for s, k in kurse.items()}, CFG, heute) is None and statistik.tageswetter({"NVDA": kurse["NVDA"]}, CFG, heute) is None


# ---------------------------------------------------------------- In den Meldungen
def test_zeile_am_morgen_und_woche_am_sonntag():
    zeilen = [w("2027-02-17", "14:30", "Inflationsdaten (CPI)"), q("2027-02-18", "DIS")]
    assert wetter.zeile(date(2027, 2, 17), zeilen) == "⛈ Börsen-Wetter: Kann wild werden. Um 14:30 Uhr kommt die neue Inflation aus den USA."
    assert wetter.woche(date(2027, 2, 15), zeilen) == "Börsen-Wetter: Mo 🌤 · Di 🌤 · Mi ⛈ · Do 💨 · Fr 💨"  # am Freitag springt sie nach den Zahlen


def test_mit_den_echten_terminen_von_2027():
    """Der Kalender nennt die Termine genauso, wie das Wetter sie kennt: Die drei großen bringen immer Gewitter oder Sturm."""
    jetzt = datetime(2027, 1, 4, 8, 0, tzinfo=BERLIN)
    zeilen = app_kalender.kalender_daten(Kalender([], "x", kalender._amtlich(date(2027, 1, 4), date(2027, 4, 10), [])), CFG, jetzt)["k"]
    grosse = {z["d"]: z["n"] for z in zeilen if z["a"] == "w" and z["n"].startswith(("Arbeitsmarktbericht", "Inflationsdaten", "Fed-Zinsentscheid"))}
    lagen = {tag: wie(tag, *zeilen)[0] for tag in grosse}
    assert len(grosse) == 9 and set(lagen.values()) == {"gewitter"}, lagen
    assert wie("2027-01-28", *zeilen)[:2] == ("wind", 2)
