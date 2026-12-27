"""Jede Aktie ein Unikat (app/wappen.js) und die Markt-Karte (app/marktkarte.js): Farben, Formen und die Aufteilung der Fläche"""
from __future__ import annotations

import random

import pytest
from test_app_seite import js, node

from signal_system.config import lade_config

SYMBOLE = [a["symbol"] for a in lade_config()["watchlist"]]


def oklab(hexfarbe: str) -> tuple[float, float, float]:
    """In diesem Farbraum sind zwei Farben gleich verschieden, wenn der Abstand gleich ist."""
    r, g, b = ((c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in (int(hexfarbe[i:i + 2], 16) / 255 for i in (1, 3, 5)))
    lang, mittel, kurz = ((.4122214708 * r + .5363325363 * g + .0514459929 * b) ** (1 / 3), (.2119034982 * r + .6806995451 * g + .1073969566 * b) ** (1 / 3),
                          (.0883024619 * r + .2817188376 * g + .6299787005 * b) ** (1 / 3))
    return (.2104542553 * lang + .793617785 * mittel - .0040720468 * kurz, 1.9779984951 * lang - 2.428592205 * mittel + .4505937099 * kurz,
            .0259040371 * lang + .7827717662 * mittel - .808675766 * kurz)


@node
def test_jede_aktie_hat_ihr_eigenes_zeichen_und_ihre_eigene_farbe():
    wappen = js("""import { WAPPEN } from "./wappen.js"; gib(WAPPEN);""")
    assert set(SYMBOLE) == set(wappen), "neue Aktie in config.yaml: Sie braucht ein Zeichen in app/wappen.js"
    assert len({str(w["teile"]) for w in wappen.values()}) == len({w["was"] for w in wappen.values()}) == len({w["farbe"] for w in wappen.values()}) == len(SYMBOLE)
    farben = {s: oklab(w["farbe"]) for s, w in wappen.items()}
    for s in SYMBOLE:
        abstand, wer = min((sum((a - b) ** 2 for a, b in zip(farben[s], farben[x])) ** .5 * 100, x) for x in SYMBOLE if x != s)
        assert abstand >= 8, f"{s} und {wer} sehen sich zu ähnlich"
        assert farben[s][0] >= .55, f"{s} ist auf dem dunklen Grund kaum zu sehen"


@node
def test_die_flaechen_der_markt_karte_stimmen():
    """Jede Kachel so groß wie ihr Anteil, keine liegt über einer anderen, alle zusammen füllen das Feld, und keine wird zum Strich."""
    zufall = random.Random(16)
    faelle = [[1.15 + min(9, abs(zufall.gauss(0, s))) for _ in range(n)] for n in (1, 2, 3, 7, 16) for s in (0, .8, 2.5, 6) for _ in range(6)]
    faelle = [sorted(f, reverse=True) for f in faelle] + [[10.15] + [1.15] * 15]
    app = js("""import { aufteilen } from "./marktkarte.js"; gib(d.faelle.map((f) => aufteilen(f, 1, 0.97)));""", faelle=faelle)
    for werte, kacheln in zip(faelle, app):
        assert len(kacheln) == len(werte)
        for w, (x, y, breit, hoch) in zip(werte, kacheln):
            assert breit * hoch == pytest.approx(.97 * w / sum(werte)) and min(x, y) >= -1e-9 and x + breit <= 1 + 1e-9 and y + hoch <= .97 + 1e-9
            assert len(werte) < 4 or max(breit / hoch, hoch / breit) < 6, (werte, breit, hoch)  # meistens unter 2, ganz selten bis 5
        for i, (x, y, breit, hoch) in enumerate(kacheln):
            for x2, y2, breit2, hoch2 in kacheln[:i]:
                assert min(x + breit, x2 + breit2) - max(x, x2) < 1e-9 or min(y + hoch, y2 + hoch2) - max(y, y2) < 1e-9
