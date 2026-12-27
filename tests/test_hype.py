"""Hype-Radar: worüber auf Reddit viel mehr geredet wird als sonst (hype.py)."""
import math
from datetime import date, datetime, timedelta

import pytest
import requests
from test_app_seite import js, node

from signal_system import hype
from signal_system.config import lade_config
from signal_system.kalender import BERLIN

NAMEN = {"NVDA": "Nvidia", "PLTR": "Palantir", "TSLA": "Tesla", "GOOGL": "Alphabet", "ORCL": "Oracle"}
AKTIEN = set(NAMEN)
MONTAG = datetime(2026, 12, 28, 18, 0, tzinfo=BERLIN)
UEBLICH = {"SPY": [1120, 0.0], "NVDA": [60, 0.1], "TSLA": [40, 0.0], "PLTR": [10, 0.1], "GME": [10, 0.0], "GOOGL": [10, -0.02]}


def tage(heute: dict, bis: date = date(2026, 12, 28), davor: dict = UEBLICH, n: int = 14) -> dict:
    """Vierzehn Kalendertage davor (also zehn Werktage) mit den üblichen Zahlen, dazu heute."""
    return {**{(bis - timedelta(days=i)).isoformat(): dict(davor) for i in range(n, 0, -1)}, bis.isoformat(): heute}


def je(d: dict, wo: str = "aktien") -> dict:
    return {x["s"]: x for x in d[wo]}


# ---------------------------------------------------------------- Lesen
def test_antwort_lesen():
    w = hype.lesen([{"no_of_comments": 98, "sentiment": "Bearish", "sentiment_score": -0.011, "ticker": "NVDA"},
                    {"no_of_comments": 30, "sentiment_score": 0.2, "ticker": "GOOGL"}, {"no_of_comments": 10, "sentiment_score": -0.2, "ticker": "GOOG"},
                    {"no_of_comments": "7", "sentiment_score": None, "ticker": "$pltr"}, {"no_of_comments": 5, "sentiment_score": 0, "ticker": "BRK.B"},
                    {"no_of_comments": 0, "ticker": "AMD"}, {"no_of_comments": 4, "ticker": "<b>x</b>"}, {"no_of_comments": 4, "ticker": ""}])
    assert w == {"NVDA": [98, -0.011], "GOOGL": [40, 0.1], "PLTR": [7, 0.0], "BRK.B": [5, 0.0]}
    assert hype.lesen([]) == {}
    assert hype.lesen({"data": [{"no_of_comments": 3, "ticker": "AMD"}]}) == {"AMD": [3, 0.0]}


@pytest.mark.parametrize("kaputt", ["zu viele Anfragen", {"error": "x"}, None, 7])
def test_etwas_anderes_als_eine_liste_ist_ein_fehler(kaputt):
    with pytest.raises(ValueError):
        hype.lesen(kaputt)


# ---------------------------------------------------------------- Rechnen
def test_sechsmal_so_viel_wie_sonst():
    d = hype.rechnen(tage({**UEBLICH, "PLTR": [62, 0.3]}), "2026-12-28", AKTIEN)
    p = je(d)["PLTR"]
    assert p["hype"] and p["mal"] == 6.2 and p["ton"] == 1 and p["k"] == 62
    assert [x["s"] for x in d["aktien"]][:3] == ["PLTR", "NVDA", "TSLA"]  # erst was auffällt, dann worüber am meisten geredet wird
    assert not any(x["hype"] for x in d["aktien"][1:]) and d["andere"] == [] and d["summe"] == 1302


def test_die_heisseste_steht_oben():
    """Eine Aktie, über die sonst kaum jemand redet, hat keinen Vergleich. Sie zählt wie 4,5-mal so viel, so steht sie auch auf dem Radar."""
    d = hype.rechnen(tage({**UEBLICH, "ORCL": [45, 0], "PLTR": [62, 0.3], "TSLA": [130, 0]}), "2026-12-28", AKTIEN)
    assert [(x["s"], x["hype"]) for x in d["aktien"]][:4] == [("PLTR", True), ("ORCL", True), ("TSLA", True), ("NVDA", False)] and je(d)["ORCL"]["mal"] == 0


def test_halber_tag_ist_kein_abfall():
    """Mittags ist erst ein Teil der Kommentare da. Wie viel „sonst“ um diese Zeit wäre, zeigen die übrigen Aktien."""
    halb = {s: [k // 2, t] for s, (k, t) in UEBLICH.items()}
    d = hype.rechnen(tage({**halb, "TSLA": [70, 0]}), "2026-12-28", AKTIEN)
    assert je(d)["NVDA"]["mal"] == 0.9 and je(d)["TSLA"]["mal"] == 3.5 and [x["s"] for x in d["aktien"] if x["hype"]] == ["TSLA"]
    dreifach = hype.rechnen(tage({s: [3 * k, t] for s, (k, t) in UEBLICH.items()}), "2026-12-28", AKTIEN)
    assert {x["mal"] for x in dreifach["aktien"]} == {3.0} and not any(x["hype"] for x in dreifach["aktien"])  # über alles wird mehr geredet: kein Hype


def test_mehrere_auf_einmal():
    """Das macht keine davon kleiner, und über Nvidia wird deshalb nicht „weniger geredet als sonst“."""
    d = hype.rechnen(tage({**UEBLICH, "PLTR": [80, 0], "GME": [100, 0], "ORCL": [60, 0]}), "2026-12-28", AKTIEN)
    assert [x["s"] for x in d["aktien"] if x["hype"]] == ["PLTR", "ORCL"] and je(d)["PLTR"]["mal"] == 8 and je(d, "andere")["GME"]["mal"] == 10 and je(d)["NVDA"]["mal"] == 1


def test_sonst_kaum_ein_thema_bekommt_keine_geratene_zahl():
    d = hype.rechnen(tage({**UEBLICH, "ORCL": [45, -0.2]}), "2026-12-28", AKTIEN)
    assert je(d)["ORCL"] == {"s": "ORCL", "k": 45, "mal": 0, "ton": -1, "hype": True}
    assert hype.wie_viel(0) == "sonst kaum ein Thema"


def test_was_im_protokoll_steht():
    d = hype.rechnen(tage({**UEBLICH, "PLTR": [62, 0], "ORCL": [45, -0.2]}), "2026-12-28", AKTIEN)
    assert hype.auffaellig(d) == "PLTR 62 (6.2x), ORCL 45 (sonst kaum)"
    assert hype.auffaellig(hype.rechnen(tage(UEBLICH), "2026-12-28", AKTIEN)) == ""


def test_kleine_zahlen_sind_kein_hype():
    d = hype.rechnen(tage({**UEBLICH, "ORCL": [9, 0.2], "PLTR": [18, 0.0]}), "2026-12-28", AKTIEN)
    assert not je(d)["ORCL"]["hype"]  # neun Kommentare sind nichts
    assert not je(d)["PLTR"]["hype"]  # noch nicht einmal doppelt so viele
    selten = {**UEBLICH, "PLTR": [6, 0.1]}
    faellt_auf = lambda k: je(hype.rechnen(tage({**selten, "PLTR": [k, 0.0]}, davor=selten), "2026-12-28", AKTIEN))["PLTR"]["hype"]
    assert not faellt_auf(17) and faellt_auf(18)  # 17 statt 6 ist fast dreimal so viel, kann aber noch Zufall sein


def test_ab_wann_etwas_auffaellt():
    """Je mehr sonst, desto genauer lässt es sich sagen. Mindestens zweieinhalbmal so viel ist es immer."""
    ab = {e: next(k for k in range(1000) if hype.faellt_auf(k, e)) for e in (0.5, 5, 20, 100)}
    assert ab == {0.5: 10, 5: 16, 20: 53, 100: 253}


# Die echten Zahlen vom 14. bis 24. Dezember 2026, gezählt von tradestie.com: Kommentare insgesamt und zu sechs der eigenen Aktien
ECHT = {"2026-12-14": (396, 128, 20, 22, 4, 9, 62), "2026-12-15": (364, 123, 23, 6, 5, 9, 17), "2026-12-16": (399, 143, 22, 39, 27, 4, 0),
        "2026-12-17": (463, 115, 6, 172, 24, 0, 0), "2026-12-18": (377, 69, 15, 97, 1, 13, 3), "2026-12-21": (288, 52, 25, 15, 1, 4, 0),
        "2026-12-22": (270, 80, 11, 16, 8, 3, 0), "2026-12-23": (233, 59, 12, 15, 5, 6, 1), "2026-12-24": (352, 54, 16, 23, 4, 7, 0)}
SECHS = ("NVDA", "GOOGL", "MU", "AMD", "TSLA", "ORCL")


def echt(tag: str) -> dict:
    summe, *k = ECHT[tag]
    return {"SPY": [summe - sum(k), 0.0], **{s: [x, 0.0] for s, x in zip(SECHS, k) if x}}


def test_mit_den_echten_zahlen_vom_dezember():
    """In der Weihnachtswoche war nichts. Alphabet kam am 21. etwas öfter vor als sonst und Nvidia viel seltener: Das ist noch kein Hype."""
    alles = {t: echt(t) for t in ECHT}
    for t in ("2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24"):
        d = hype.rechnen(alles, t, set(SECHS))
        assert not [x for x in d["aktien"] if x["hype"]] and all(x["mal"] < 2.2 for x in d["aktien"] if x["k"] >= hype.VIEL), (t, d)

    def am(t):  # jeder dieser Tage noch einmal, verglichen mit allen anderen
        return hype.rechnen({**{x: alles[x] for x in alles if x != t}, "2026-12-28": alles[t]}, "2026-12-28", set(SECHS))
    heiss = {t[-2:]: {x["s"]: round(x["mal"]) for x in am(t)["aktien"] if x["hype"]} for t in ECHT}
    assert heiss == {"14": {"ORCL": 0}, "15": {"ORCL": 0}, "16": {"AMD": 6}, "17": {"MU": 9, "AMD": 5}, "18": {"MU": 5}, "21": {}, "22": {}, "23": {}, "24": {}}


def test_auch_die_groesste_kann_auffallen():
    """Über Nvidia reden sie immer am meisten. Wie viel es sonst wäre, zeigen dann die anderen."""
    d = hype.rechnen(tage({**UEBLICH, "NVDA": [210, 0.3]}), "2026-12-28", AKTIEN)
    assert je(d)["NVDA"]["hype"] and je(d)["NVDA"]["mal"] == 3.5 and not any(x["hype"] for x in d["aktien"][1:])


def test_fremde_aktien_nur_wenn_sie_auffallen_und_hoechstens_drei():
    heute = {**UEBLICH, "GME": [80, 0.4], "AMC": [70, 0.0], "BB": [60, 0.0], "SMCI": [50, 0.0], "HOOD": [12, 0.0]}
    d = hype.rechnen(tage(heute), "2026-12-28", AKTIEN)
    assert len(d["andere"]) == 3 and all(x["hype"] for x in d["andere"]) and "SPY" not in je(d, "andere") and not AKTIEN & set(je(d, "andere"))


def test_zu_wenig_zum_vergleichen():
    def geht(kommentare, tag=date(2026, 12, 28), laeuft=False):  # sonst sind es 1250 am Tag
        return hype.rechnen(tage({"SPY": [kommentare - 30, 0], "NVDA": [30, 0]}, tag), tag.isoformat(), AKTIEN, laeuft) is not None
    assert not geht(312, laeuft=True) and geht(313, laeuft=True)  # heute: ab einem Viertel, vorher hat der Tag gerade erst angefangen
    assert not geht(624) and geht(625)                            # vorbei: Unter der Hälfte war es ein Feiertag
    samstag = date(2026, 12, 26)
    assert not geht(624, samstag, laeuft=True) and geht(625, samstag, laeuft=True)
    assert hype.rechnen(tage({**UEBLICH}, n=4), "2026-12-28", AKTIEN) is None    # zwei Werktage davor sind zu wenig
    assert hype.rechnen({}, "2026-12-28", AKTIEN) is None


def test_wochenenden_und_feiertage_zaehlen_nicht_als_sonst():
    """Samstags reden sie über anderes. Und ein leerer Feiertag ist kein Tag, an dem niemand über Nvidia redet."""
    t = tage({**UEBLICH, "PLTR": [62, 0.3]})
    for tag in t:
        if date.fromisoformat(tag).weekday() >= 5:
            t[tag] = {"PLTR": [500, 0.0]}
    t["2026-12-25"] = {}
    assert je(hype.rechnen(t, "2026-12-28", AKTIEN))["PLTR"]["mal"] == 6.2
    werktags = [tag for tag in sorted(t)[:-1] if date.fromisoformat(tag).weekday() < 5]
    for i, tag in enumerate(werktags):
        t[tag] = {**UEBLICH, "PLTR": [6 + i, 0.0]}
    assert hype.rechnen(t, "2026-12-28", AKTIEN) == hype.rechnen({tag: t[tag] for tag in (*werktags, "2026-12-28")}, "2026-12-28", AKTIEN)


# ---------------------------------------------------------------- Laden und merken
class Dienst:
    """Tradestie zum Ausprobieren: merkt sich, wonach gefragt wurde."""

    def __init__(self, werte=None):
        self.werte, self.gefragt, self.kaputt = werte or {}, [], None

    def __call__(self, tag: date) -> dict:
        self.gefragt.append(tag.isoformat())
        if self.kaputt and self.kaputt(tag):
            antwort = requests.Response()
            antwort.status_code = 429
            raise requests.HTTPError("https://geheim.example/?x=1", response=antwort)
        return dict(self.werte.get(tag.isoformat(), {**UEBLICH, "SPY": [1100 + tag.day, 0.0]} if tag.weekday() < 5 else {}))


@pytest.fixture
def laden(tmp_path, monkeypatch):
    monkeypatch.setattr(hype, "ordner", lambda name: tmp_path)
    cfg, log, dienst = lade_config(), [], Dienst()

    def los(jetzt=MONTAG):
        dienst.gefragt.clear()
        return hype.lade(cfg, jetzt, log.append, dienst, pause=0)
    los.dienst, los.log = dienst, log
    return los


def test_beim_ersten_mal_zehn_tage_dazu_dann_nur_noch_heute(laden):
    laden.dienst.werte["2026-12-28"] = {**UEBLICH, "PLTR": [62, 0.3]}
    d = laden()
    assert laden.dienst.gefragt == ["2026-12-28", "2026-12-25", "2026-12-24", "2026-12-23", "2026-12-22", "2026-12-21", "2026-12-18", "2026-12-17", "2026-12-16", "2026-12-15", "2026-12-14"]
    assert d["tag"] == "2026-12-28" and je(d)["PLTR"]["hype"] and d["zeit"] == MONTAG.isoformat() and hype.gespeichert() == d
    laden(MONTAG + timedelta(minutes=15))
    assert laden.dienst.gefragt == ["2026-12-28"]
    laden(MONTAG + timedelta(days=1))  # der Montag war beim letzten Nachsehen noch nicht zu Ende: einmal noch
    assert laden.dienst.gefragt == ["2026-12-29", "2026-12-28"]
    laden(MONTAG + timedelta(days=1, minutes=15))
    assert laden.dienst.gefragt == ["2026-12-29"]


def test_fuer_einen_leeren_feiertag_zaehlt_ein_tag_davor(laden):
    laden.dienst.werte["2026-12-25"] = {}
    laden()
    laden(MONTAG + timedelta(minutes=15))
    assert laden.dienst.gefragt == ["2026-12-28", "2026-12-11"]
    laden(MONTAG + timedelta(minutes=30))
    assert laden.dienst.gefragt == ["2026-12-28"]


def test_am_wochenende_gilt_der_letzte_tag_an_dem_etwas_los_war(laden):
    laden.dienst.werte |= {"2026-12-25": {}, "2026-12-24": {**UEBLICH, "TSLA": [200, -0.4]}}
    sonntag = datetime(2026, 12, 27, 10, 0, tzinfo=BERLIN)
    d = laden(sonntag)
    assert d["tag"] == "2026-12-24" and je(d)["TSLA"]["hype"]
    assert hype.zeile(d, NAMEN, sonntag, {}) == ["🗣 Hype auf Reddit am Donnerstag: Tesla (5-mal so viel wie sonst). Nur Stimmung, kein Kaufsignal. Quelle: tradestie.com"]


def test_heute_gilt_ab_einem_viertel_der_ueblichen_kommentare(laden):
    laden.dienst.werte["2026-12-28"] = {"SPY": [290, 0.0], "NVDA": [15, 0.0]}  # sonst sind es an einem ganzen Tag gut 1200
    assert laden()["tag"] == "2026-12-25"
    laden.dienst.werte["2026-12-28"] = {"SPY": [290, 0.0], "NVDA": [15, 0.0], "PLTR": [30, 0.3]}
    d = laden(MONTAG + timedelta(minutes=15))
    assert d["tag"] == "2026-12-28" and je(d)["PLTR"]["hype"] and not je(d)["NVDA"]["hype"]


def test_ausfall_behaelt_das_letzte_ergebnis_und_verraet_keine_adresse(laden):
    d = laden()
    laden.dienst.kaputt = lambda tag: True
    assert laden(MONTAG + timedelta(minutes=15)) == d == hype.gespeichert()
    assert laden.dienst.gefragt == ["2026-12-28"]  # nicht weiter nachbohren
    assert laden.log[-1] == "Hype: HTTP 429 beim 28.12." and "http" not in " ".join(laden.log)


def test_ausfall_mittendrin_macht_beim_naechsten_mal_weiter(laden):
    laden.dienst.kaputt = lambda tag: tag < date(2026, 12, 23)
    assert laden() is None  # drei Tage zum Vergleich sind zu wenig
    assert laden.dienst.gefragt[-1] == "2026-12-22"
    laden.dienst.kaputt = None
    assert laden(MONTAG + timedelta(hours=2))["tag"] == "2026-12-28"
    assert "2026-12-25" not in laden.dienst.gefragt and "2026-12-22" in laden.dienst.gefragt


def test_wenn_fuer_jeden_tag_dasselbe_kommt(laden):
    laden.dienst.werte = {(date(2026, 12, 28) - timedelta(days=i)).isoformat(): dict(UEBLICH) for i in range(30)}
    assert laden() is None and len(laden.dienst.gefragt) == 2 and "dasselbe wie für heute" in laden.log[-1]


def test_abfrage(monkeypatch):
    gefragt = []

    def get(adresse, params, headers, timeout):
        gefragt.append((adresse, params))
        r = requests.Response()
        r.status_code, r._content = (404, b"") if len(gefragt) == 1 else (200, b'[{"no_of_comments": 3, "ticker": "AMD", "sentiment_score": 0.1}]')
        return r
    monkeypatch.setattr(requests, "get", get)
    assert hype._hole(date(2026, 12, 28)) == {"AMD": [3, 0.1]}  # unter der ersten Adresse nichts, unter der zweiten schon
    assert [a for a, _ in gefragt] == list(hype.ADRESSEN) and gefragt[0][1] == {"date": "2026-12-28"}


# ---------------------------------------------------------------- Zeigen
def test_fuer_die_app_kurz_und_nicht_zu_alt():
    d = {**hype.rechnen(tage({**UEBLICH, "PLTR": [62, 0.3], "GME": [90, -0.3]}), "2026-12-28", AKTIEN), "zeit": MONTAG.isoformat()}
    zeit, tag, summe, aktien, andere = hype.fuer_app(d, MONTAG)
    assert (zeit, tag, summe) == (int(MONTAG.timestamp()), "2026-12-28", 1382)
    assert aktien[0][:2] == ["PLTR", 62] and aktien[0][3:] == [1, 1] and aktien[0][2] == 62 and andere[0][0] == "GME"
    assert hype.fuer_app(d, MONTAG + timedelta(days=5)) is None and hype.fuer_app(None, MONTAG) is None and hype.fuer_app({}, MONTAG) is None


@pytest.mark.parametrize("mal, wort", [(2.0, "doppelt so viel wie sonst"), (2.2, "doppelt so viel wie sonst"), (2.5, "2,5-mal so viel wie sonst"),
                                       (2.8, "3-mal so viel wie sonst"), (4.9, "5-mal so viel wie sonst"), (12.4, "12-mal so viel wie sonst")])
def test_wie_viel(mal, wort):
    assert hype.wie_viel(mal) == wort


def test_zeile_im_marktupdate_jede_aktie_nur_einmal_am_tag():
    d = {**hype.rechnen(tage({**UEBLICH, "PLTR": [62, 0.3], "GME": [90, 0.3]}), "2026-12-28", AKTIEN), "zeit": MONTAG.isoformat()}
    merk = {}
    assert hype.zeile(d, NAMEN, MONTAG, merk) == ["🗣 Hype auf Reddit: Palantir (6-mal so viel wie sonst). Nur Stimmung, kein Kaufsignal. Quelle: tradestie.com"]
    assert hype.zeile(d, NAMEN, MONTAG, merk) == []  # schon gesagt
    dazu = {**hype.rechnen(tage({**UEBLICH, "PLTR": [62, 0.3], "TSLA": [190, 0.3]}), "2026-12-28", AKTIEN), "zeit": MONTAG.isoformat()}
    assert "Tesla" in hype.zeile(dazu, NAMEN, MONTAG, merk)[0] and "Palantir" not in " ".join(hype.zeile(dazu, NAMEN, MONTAG, dict(merk)))
    morgen = {**d, "tag": "2026-12-29", "zeit": (MONTAG + timedelta(days=1)).isoformat()}
    assert "Palantir" in hype.zeile(morgen, NAMEN, MONTAG + timedelta(days=1), merk)[0]  # neuer Tag
    frueh = datetime(2026, 12, 29, 7, 45, tzinfo=BERLIN)  # heute ist noch nichts los: Es gilt der Montag
    assert hype.zeile({**d, "zeit": frueh.isoformat()}, NAMEN, frueh, {})[0].startswith("🗣 Hype auf Reddit gestern: Palantir")
    assert hype.zeile(None, NAMEN, MONTAG, {}) == [] and hype.zeile({**d, "aktien": []}, NAMEN, MONTAG, {}) == []


# ---------------------------------------------------------------- In der App (app/hype.js)
APP = """import { gerede, lage, lesen, plaetze, ueber, vergleich, wann } from "./hype.js";
const NAMEN = { NVDA: "Nvidia", PLTR: "Palantir", TSLA: "Tesla", MU: "Micron" }, name = (s) => NAMEN[s] || s;
"""


@node
def test_app_liest_was_das_system_schickt():
    d = {**hype.rechnen(tage({**UEBLICH, "PLTR": [62, 0.3], "GME": [90, -0.3]}), "2026-12-28", AKTIEN), "zeit": MONTAG.isoformat()}
    a, *nichts = js(APP + "gib([d.hy, ...d.nichts].map(lesen));", hy=hype.fuer_app(d, MONTAG), nichts=[None, [], 7, "x", [1, "heute", 3, []], [1, "2026-12-28", 3, None]])
    assert a["aktien"][0] == {"s": "PLTR", "k": 62, "mal": 6.2, "ton": 1, "hype": True} and a["andere"][0]["s"] == "GME" and (a["tag"], a["summe"]) == ("2026-12-28", 1382)
    assert nichts == [None] * 6  # ein altes System schickt nichts, dann bleibt die Karte weg


@node
def test_app_welcher_tag_gemeint_ist():
    fragen = {"2026-12-28": "heute", "2026-12-27": "gestern", "2026-12-24": "am Donnerstag", "2026-12-25": "am Freitag", "2026-12-29": "heute"}  # der letzte: Uhr am Handy geht nach
    assert js(APP + 'gib(d.tage.map((t) => wann(t, "2026-12-28")));', tage=list(fragen)) == list(fragen.values())


@node
def test_app_und_system_sagen_dasselbe():
    faktoren = [2.0, 2.2, 2.3, 2.5, 2.7, 2.8, 4.9, 5.4, 12.4]
    app = js(APP + "gib(d.mal.map((mal) => vergleich({ hype: true, mal, k: 60 })));", mal=faktoren)
    assert [x.replace("\u2011", "-") for x in app] == [hype.wie_viel(m) for m in faktoren]


@node
def test_app_saetze():
    s = js(APP + """const x = (k, mal, hype) => ({ s: "PLTR", k, mal, hype }), faelle = [x(60, 5.2, true), x(45, 0, true), x(30, 1.4, false), x(30, 1, false), x(30, 0.5, false), x(4, 3, false), x(30, 0, false), x(13, 2.6, false)];
        gib([faelle.map(vergleich), faelle.slice(0, 2).map((y) => gerede(y, "heute")), faelle.slice(0, 2).map((y) => gerede(y, "gestern")), [...faelle, undefined].map((y) => ueber(y, "Palantir", "heute")), faelle.slice(0, 2).map((y) => ueber(y, "Palantir", "am Donnerstag"))]);""")
    assert "5-mal" not in str(s)  # sonst stünde „5-“ am Ende der Zeile und „mal“ in der nächsten
    s = [[x.replace("\u2011", "-") for x in liste] for liste in s]
    assert s[0] == ["5-mal so viel wie sonst", "sonst kaum ein Thema", "etwas mehr als sonst", "so viel wie sonst", "weniger als sonst", "kaum ein Thema", "sonst kaum ein Thema", "mehr als sonst"]
    assert s[1] == ["Auf Reddit wird heute 5-mal so viel darüber geredet wie sonst.", "Auf Reddit reden heute viele darüber. Sonst ist das dort kaum ein Thema."]
    assert s[2] == ["Auf Reddit wurde gestern 5-mal so viel darüber geredet wie sonst.", "Auf Reddit haben gestern viele darüber geredet. Sonst ist das dort kaum ein Thema."]
    kaum = "Über Palantir wird auf Reddit heute kaum geredet."
    assert s[3] == ["Über Palantir wird auf Reddit heute 5-mal so viel geredet wie sonst.", "Über Palantir reden heute viele auf Reddit. Sonst ist das dort kaum ein Thema.", "Über Palantir wird auf Reddit heute etwas mehr geredet als sonst.",
                    "Über Palantir wird auf Reddit heute so viel geredet wie sonst.", "Über Palantir wird auf Reddit heute weniger geredet als sonst.", kaum, kaum, "Über Palantir wird auf Reddit heute mehr geredet als sonst.", kaum]
    assert s[4] == ["Über Palantir wurde auf Reddit am Donnerstag 5-mal so viel geredet wie sonst.", "Über Palantir haben am Donnerstag viele auf Reddit geredet. Sonst ist das dort kaum ein Thema."]


@node
def test_app_ueberschrift():
    lagen = js(APP + """const am = (tag, ...aktien) => ({ tag, aktien: aktien.map(([s, k, mal, hype]) => ({ s, k, mal, hype })) }), kurz = ({ wo, kopf, satz, dazu }) => [wo, kopf, satz, dazu];
        gib([am("2026-12-28", ["PLTR", 60, 5.2, true], ["TSLA", 90, 2.1, true], ["MU", 40, 0, true], ["NVDA", 80, 1, false]), am("2026-12-24", ["NVDA", 80, 1, false]), am("2026-12-28", ["NVDA", 4, 1, false])].map((x) => kurz(lage(x, name, "2026-12-28"))));""")
    assert lagen == [["heute", "Palantir", "Auf Reddit wird heute 5\u2011mal so viel darüber geredet wie sonst.", "Auch auffällig: Tesla und Micron."],
                     ["am Donnerstag", "Nichts Auffälliges", "Über keine deiner Aktien wurde auf Reddit am Donnerstag viel mehr geredet als sonst.", "Am meisten ging es um Nvidia."],
                     ["heute", "Nichts Auffälliges", "Über keine deiner Aktien wird auf Reddit heute viel mehr geredet als sonst.", ""]]


@node
def test_auf_dem_radar_liegt_nichts_uebereinander():
    """Zufällige Tage mit bis zu sechs auffälligen Aktien: Die Zeichen haben Platz, und je heißer, desto näher an der Mitte."""
    import random
    zufall, alle = random.Random(3), [a["symbol"] for a in lade_config()["watchlist"]]
    faelle = []
    for n in range(120):
        aktien = zufall.sample(alle, zufall.randint(6, 16))
        faelle.append([{"s": s, "k": 60, "hype": i < n % 7, "mal": (0 if zufall.random() < .15 else 2 + 9 * zufall.random() ** 2) if i < n % 7 else zufall.choice([0, .5, 1, 1.4])} for i, s in enumerate(aktien)])
    orte = js(APP + "gib(d.faelle.map((f) => { const { orte, namen } = plaetze(f, () => \"Palantir\", d.alle); return [[...orte.values()], namen]; }));", faelle=faelle, alle=alle)
    ohne = 0
    for f, (o, namen) in zip(faelle, orte):
        heiss, weit = [x["s"] for x in f if x["hype"]], [math.hypot(*p) for p in o]
        assert namen == heiss[:len(namen)]
        ohne += len(heiss) in (1, 2, 3) and len(namen) < len(heiss)
        for i, (x, a) in enumerate(zip(f, o)):
            for y, b in zip(f[:i], o):
                assert math.dist(a, b) >= (.2 if x["hype"] else .135) + (.2 if y["hype"] else .135) - 1e-6, (f, x, y)
            if x["hype"] and namen:  # so nah an der Mitte, wie es stimmt: 2-mal 0,72, 4-mal 0,44, ab 6-mal 0,27
                assert weit[i] == pytest.approx(max(.27, 1 - .73 * math.log(x["mal"] or 4.5) / math.log(6)), abs=1e-6)
            elif not x["hype"]:
                assert .8 <= weit[i] <= 1.1
    assert ohne <= 8  # bis zu drei Namen passen fast immer hin, selbst so lange wie „Palantir“


# ---------------------------------------------------------------- Im laufenden System
def test_alle_viertelstunde_und_nach_einem_ausfall_erst_nach_zwei_stunden(monkeypatch):
    from types import SimpleNamespace

    from signal_system.sofort import Sofort
    gefragt, klappt = [], [True]

    def lade(cfg, jetzt, log):
        gefragt.append(f"{jetzt:%H:%M}")
        return {"zeit": jetzt.isoformat(timespec="seconds"), "nr": len(gefragt)} if klappt[0] else {"zeit": "alt", "nr": 0}
    monkeypatch.setattr(hype, "lade", lade)
    monkeypatch.setattr(hype, "gespeichert", lambda: {"zeit": "alt", "nr": 0})

    class Sofortpool:
        def submit(self, f, *a):
            wert = f(*a)
            return SimpleNamespace(done=lambda: True, exception=lambda: None, result=lambda: wert)
    e = SimpleNamespace(_hype=None, _hype_neu=None, _hype_gefragt=None, _kalender_fest=None, _hype_pool=Sofortpool(), cfg={}, log=print)
    um = lambda minuten: Sofort.hype(e, datetime(2026, 12, 28, 10, 0, tzinfo=BERLIN) + timedelta(minutes=minuten))
    assert um(0)["nr"] == 0 and um(1)["nr"] == 1  # erst das Gemerkte, dann das Neue
    um(14)
    assert gefragt == ["10:00"]
    um(16)
    assert gefragt == ["10:00", "10:16"]
    klappt[0] = False
    um(32), um(48), um(100)
    assert gefragt == ["10:00", "10:16", "10:32"]
    um(153)
    assert gefragt == ["10:00", "10:16", "10:32", "12:33"]
