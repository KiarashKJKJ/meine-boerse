"""Hype-Radar: Über welche Aktien wird auf Reddit gerade viel mehr geredet als sonst?

Reddit selbst beantwortet Abfragen von GitHub aus nicht. Gezählt wird deshalb bei Tradestie: jeden Tag, in wie vielen Kommentaren im Forum
r/wallstreetbets eine Aktie vorkommt, alle 15 Minuten neu, immer die 50 häufigsten (https://tradestie.com/apps/reddit/api/). Diese Abfrage ist
ausdrücklich erlaubt, solange Tradestie mit Link dabeisteht: Das tut die App auf der Seite zum Radar.

Der Tag ist beim Nachsehen meist noch nicht zu Ende. Wie weit er ist, zeigen die anderen Aktien: Sind zu ihnen erst halb so viele Kommentare da wie sonst
an einem ganzen Tag, ist auch bei dieser nur die Hälfte zu erwarten. Umgekehrt fällt eine Aktie nicht auf, wenn über alles doppelt so viel geredet wird.
Es ist ein Stimmungsbild: In die Kaufsignale fließt es nicht ein.

Nachgesehen im Dezember 2026: Gezählt werden nur 230 bis 460 Kommentare am Tag, davon etwa ein Viertel zu Nvidia. Bei den meisten Aktien sind es keine zehn.
"""
from __future__ import annotations

import json
import math
import re
import time
from datetime import date, datetime, timedelta
from statistics import median
from typing import Callable

import requests

from .config import ordner
from .kalender import NEW_YORK, WOCHENTAG

ADRESSEN = ("https://tradestie.com/v1/apps/reddit", "https://tradestie.com/api/v1/apps/reddit")  # beide sind beschrieben, die zweite ist die ältere
PAUSE_S = 3.5          # höchstens 20 Abfragen in der Minute sind erlaubt
VERGLEICH = 10         # so viele Tage davor zählen als „sonst“ …
MINDESTENS = 5         # … und so viele müssen wenigstens da sein
UNGEWISS = 4.5         # so heiß gilt eine Aktie, über die sonst kaum jemand redet (wie abstand in app/hype.js)
GENUG = (0.25, 0.5)    # Teil der üblichen Kommentare: Vorher sagt ein Tag noch nichts, dann gilt der davor. Der zweite für Wochenenden und vergangene Tage
VIEL = 10              # Kommentare: Darunter ist nichts ein Hype, auch wenn es zehnmal so viele sind wie sonst
TON = 0.05             # ab hier heißt die Stimmung gut oder schlecht (Skala −1 bis 1)
AUFHEBEN = timedelta(days=4)  # danach ist es zu alt für die App: ein langes Wochenende und ein Tag
GLEICH = {"GOOG": "GOOGL"}    # zwei Aktien, dieselbe Firma


def _hole(tag: date) -> dict[str, list]:
    """{„NVDA“: [Kommentare, Ton], …} an diesem Tag. Leer: Da war nichts los. Fehler gehen nach oben."""
    for adresse in ADRESSEN:
        r = requests.get(adresse, params={"date": tag.isoformat()}, headers={"Accept": "application/json"}, timeout=20)
        if r.status_code != 404:
            break
    r.raise_for_status()
    return lesen(r.json())


def lesen(antwort) -> dict[str, list]:
    if isinstance(antwort, dict):  # eingepackt: {„data“: […]}
        antwort = next((x for x in antwort.values() if isinstance(x, list)), None)
    if not isinstance(antwort, list):
        raise ValueError("keine Liste")
    werte: dict[str, list] = {}
    for x in antwort:
        s, k = str(x.get("ticker", "")).upper().lstrip("$"), int(x.get("no_of_comments") or 0)
        if k <= 0 or not re.fullmatch(r"[A-Z]{1,5}(?:[.-][A-Z])?", s):
            continue
        s, ton = GLEICH.get(s, s), float(x.get("sentiment_score") or 0)
        davor, stimmung = werte.get(s, (0, 0.0))
        werte[s] = [davor + k, round((davor * stimmung + k * ton) / (davor + k), 3)]
    return werte


def faellt_auf(k: int, erwartet: float) -> bool:
    """Weit mehr als Zufall: Bei gleich viel Interesse schwankt die Zahl um ihre Wurzel, dazu kommt das Auf und Ab von Tag zu Tag, etwa um die Hälfte.
    So sind es bei 5 erwarteten Kommentaren ab 16, bei 20 ab 53, bei 100 ab 253."""
    return k >= VIEL and k - erwartet >= 3 * math.sqrt(max(erwartet, 1) + (erwartet / 2) ** 2)


def rechnen(tage: dict[str, dict], heute: str, aktien: set[str], laeuft: bool = False) -> dict | None:
    """tage: {„2026-12-28“: {„NVDA“: [Kommentare, Ton], …}, …}. aktien: die eigenen, alle anderen kommen nur kurz vor. laeuft: Der Tag ist noch nicht
    zu Ende. None = zu wenig zum Vergleichen."""
    werktag = lambda t: date.fromisoformat(t).weekday() < 5
    jetzt, davor = tage.get(heute) or {}, [t for t in sorted(tage) if t < heute and tage[t] and werktag(t)][-VERGLEICH:]
    summen = {t: sum(k for k, _ in tage[t].values()) for t in davor}
    summe = sum(k for k, _ in jetzt.values())
    if len(davor) < MINDESTENS or summe < GENUG[0 if laeuft and werktag(heute) else 1] * (ueblich := median(summen.values())):
        return None

    def anteil(t: str, s: str) -> float:
        k = tage[t][s][0] if s in tage[t] else min(k for k, _ in tage[t].values()) / 2  # steht sie nicht unter den 50, sind es weniger als bei der letzten
        return k / summen[t]

    sonst = {s: median(anteil(t, s) for t in davor) for s in jetzt}  # so groß ist ihr Anteil an allen Kommentaren an einem gewöhnlichen Tag

    eigene, andere = [], []
    for s, (k, ton) in jetzt.items():
        erwartet = max(0.1, sonst[s] * (summe - k) / max(0.1, 1 - sonst[s]))  # so viele müssten es sein, gemessen an allen anderen zusammen
        mal = k / min(erwartet, max(0.1, sonst[s] * ueblich))                 # „sonst“ heißt trotzdem höchstens so viele wie an einem ganzen gewöhnlichen Tag
        selten = 2 * sum(s in tage[t] for t in davor) < len(davor)            # „sonst“ ist dann nur geschätzt, eine Zahl wäre geraten
        x = {"s": s, "k": k, "mal": 0 if selten else round(mal, 1), "ton": 1 if ton >= TON else -1 if ton <= -TON else 0, "hype": faellt_auf(k, erwartet), "_": min(mal, UNGEWISS) if selten else mal}
        (eigene if s in aktien else andere).append(x)
    ordnung = lambda x: (not x["hype"], -x["_"] if x["hype"] else -x["k"])
    kurz = lambda liste: [{f: x[f] for f in x if f != "_"} for x in sorted(liste, key=ordnung)]
    return {"tag": heute, "summe": summe, "aktien": kurz(eigene), "andere": [x for x in kurz(andere) if x["hype"]][:3]}


# ---------------------------------------------------------------- Gemerkt
def _datei():
    return ordner("data") / "hype.json"


def _lesen() -> dict:
    try:
        d = json.loads(_datei().read_text(encoding="utf-8"))
        return d if isinstance(d.get("tage"), dict) else {"tage": {}}
    except (OSError, ValueError, AttributeError):
        return {"tage": {}}


def gespeichert() -> dict | None:
    return _lesen().get("ergebnis")


def _fehlen(tage: dict[str, dict], heute: date) -> list[date]:
    """Welche Tage zum Vergleich noch zu holen sind. An Feiertagen ist manchmal nichts da, dann zählt einer davor."""
    fehlen, da, t = [], 0, heute
    for _ in range(24):
        t -= timedelta(days=1)
        if t.weekday() < 5 and da < VERGLEICH:
            x = tage.get(t.isoformat())
            if x is None or not x["voll"]:
                fehlen.append(t)
            da += 1 if x is None or not x["voll"] else bool(x["w"])
    return fehlen


def lade(cfg: dict, jetzt: datetime, log: Callable[[str], None] = print, hole: Callable[[date], dict] = _hole, pause: float = PAUSE_S) -> dict | None:
    """Nachsehen, rechnen und merken. Beim ersten Mal fehlen auch die Tage zum Vergleich, sonst ist es eine einzige Abfrage."""
    alt, heute = _lesen(), jetzt.astimezone(NEW_YORK).date()
    tage: dict[str, dict] = alt["tage"]
    neu: list[str] = []
    for i, t in enumerate([heute, *_fehlen(tage, heute)]):
        if i:
            time.sleep(pause)
        try:
            w = hole(t)
        except (requests.RequestException, ValueError, TypeError, AttributeError) as e:
            status = getattr(getattr(e, "response", None), "status_code", None)
            log(f"Hype: {f'HTTP {status}' if status else type(e).__name__} beim {t:%d.%m.}")
            if not i:
                return alt.get("ergebnis")
            break  # nicht weiter nachbohren, beim nächsten Mal wieder
        if i and w and w == tage[heute.isoformat()]["w"]:
            log(f"Hype: für den {t:%d.%m.} kommt dasselbe wie für heute")  # dann taugt der Vergleich nichts
            break
        tage[t.isoformat()] = {"voll": t < heute, "w": w}
        neu.append(f"{t:%d.%m.} {sum(k for k, _ in w.values())}")
    if len(neu) > 1:
        log("Hype: Kommentare am " + ", ".join(neu))
    werte = {t: x["w"] for t, x in sorted(tage.items())[-24:]}
    aktien = {a["symbol"] for a in cfg["watchlist"]}
    for t in sorted(werte, reverse=True)[:5]:  # heute noch nichts los: Dann gilt der Tag davor
        if d := rechnen(werte, t, aktien, laeuft=t == heute.isoformat()):
            break
    else:
        d = None
    if d:
        d["zeit"] = jetzt.isoformat(timespec="seconds")
        log(f"Hype: {d['tag']}, {d['summe']} Kommentare, davon auffällig: " + (auffaellig(d) or "nichts"))
    _datei().write_text(json.dumps({"tage": {t: tage[t] for t in werte}, "ergebnis": d or alt.get("ergebnis")}, separators=(",", ":")), encoding="utf-8")
    return d or alt.get("ergebnis")


# ---------------------------------------------------------------- Zeigen
def auffaellig(d: dict) -> str:
    """Fürs Protokoll: „PLTR 62 (4.9x), RIVN 15 (sonst kaum)“"""
    return ", ".join(f"{x['s']} {x['k']} ({str(x['mal']) + 'x' if x['mal'] else 'sonst kaum'})" for x in d["aktien"] + d["andere"] if x["hype"])


def fuer_app(d: dict | None, jetzt: datetime) -> list | None:
    """Kurz für die App: [Zeit, Tag, Kommentare, [[Aktie, Kommentare, wievielmal × 10, Ton, Hype?], …], dasselbe für fremde Aktien]. 0-mal = sonst kaum ein Thema."""
    if not d or jetzt - datetime.fromisoformat(d["zeit"]) > AUFHEBEN:
        return None
    kurz = lambda liste: [[x["s"], x["k"], min(999, round(10 * x["mal"])), x["ton"], int(x["hype"])] for x in liste]
    return [int(datetime.fromisoformat(d["zeit"]).timestamp()), d["tag"], d["summe"], kurz(d["aktien"]), kurz(d["andere"])]


def wie_viel(mal: float) -> str:
    """4.9 → „5-mal so viel wie sonst“, 0 → „sonst kaum ein Thema“"""
    if not mal:
        return "sonst kaum ein Thema"
    return "doppelt so viel wie sonst" if mal < 2.3 else f"{'2,5' if mal < 2.75 else round(mal)}-mal so viel wie sonst"


def zeile(d: dict | None, namen: dict[str, str], jetzt: datetime, merk: dict) -> list[str]:
    """Für das Marktupdate: jede Aktie höchstens einmal am Tag, und nur, wenn sie wirklich auffällt. merk: der Merkzettel, damit sich nichts wiederholt."""
    if not d or jetzt - datetime.fromisoformat(d["zeit"]) > AUFHEBEN:
        return []
    tag, davor = d["tag"], merk.get("hype_genannt") or ["", []]
    schon = davor[1] if davor[0] == tag else []
    if not (neu := [x for x in d["aktien"] if x["hype"] and x["s"] in namen and x["s"] not in schon][:3]):
        return []
    merk["hype_genannt"] = [tag, schon + [x["s"] for x in neu]]
    her = (jetzt.astimezone(NEW_YORK).date() - date.fromisoformat(tag)).days
    wann = "" if her <= 0 else " gestern" if her == 1 else f" am {WOCHENTAG[date.fromisoformat(tag).weekday()]}"
    return [f"🗣 Hype auf Reddit{wann}: " + ", ".join(f"{namen[x['s']]} ({wie_viel(x['mal'])})" for x in neu) + ". Nur Stimmung, kein Kaufsignal. Quelle: tradestie.com"]
