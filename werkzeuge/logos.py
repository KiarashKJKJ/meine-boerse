"""Die echten Logos der Firmen für die App.

Die Logos gehören den Firmen. Darum stehen sie weder hier auf GitHub noch offen auf der Seite. Hier steht nur, wo jedes zu finden ist und wie
es in sein Kästchen kommt. Geholt werden sie beim Veröffentlichen (app_bauen.py), und auf die Seite kommen sie verschlüsselt: Zu sehen sind sie
nur in der App, mit dem Code. Klappt das Holen nicht, zeigt die App ihre eigenen Zeichen (app/wappen.js).

    python werkzeuge/logos.py logos.json   # holen und als Datei ablegen, nur zum Ansehen und Ausprobieren
"""
from __future__ import annotations

import hashlib
import json
import re
import sys
import time
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from pathlib import Path

import requests

# Freie Sammlungen, jede mit festem Stand: So kommt immer genau das an, was hier geprüft wurde (dazu die Prüfsumme je Datei)
SAMMLUNGEN = {
    "simple": "simple-icons/simple-icons@bdb4f106a53f2468024038146b41b590200caa87/icons/{}.svg",
    "gilbarbara": "gilbarbara/logos@875d71c5a8e4aa90a33f8b3ea15b8945de9cc183/logos/{}.svg",
    "coreui": "coreui/coreui-icons@88d1cfc47fc3cc84114de2a01b04db11a941bdf9/svg/brand/cib-{}.svg",
    "thesvg": "glincker/thesvg@066b478145f23b4ebc4993865dcb5fb3b2920b48/public/icons/{}/default.svg",
}
FORMEN = {"path", "circle", "ellipse", "g", "linearGradient", "radialGradient", "stop"}
ANGABEN = {"d", "fill", "fill-rule", "cx", "cy", "r", "rx", "ry", "fx", "fy", "x1", "x2", "y1", "y2", "offset", "stop-color", "stop-opacity", "gradientUnits", "gradientTransform",
           "transform", "id", "href"}


@dataclass(frozen=True)
class Logo:
    quelle: str                                  # Sammlung:Name
    pruefsumme: str                              # Anfang der SHA-256 der Datei
    farbe: str                                   # Licht hinter dem Kästchen
    grund: tuple[str, str]                       # Kästchen oben und unten
    feld: tuple[float, float, float, float]      # So viel vom Bild kommt hinein: x, y, Breite, Höhe
    platz: tuple[float, float] = (31, 31)        # höchstens so breit und hoch steht es im Kästchen (48 × 48)
    malen: str | dict[str, tuple[int, ...]] = ""  # alles in dieser Farbe, oder je Farbe die Stücke des Umrisses (alle anderen fallen weg). Leer: wie im Original
    rauf: float = 0.0                            # etwas höher als genau in der Mitte


HELL = ("#ffffff", "#e4e8ec")
LOGOS: dict[str, Logo] = {
    "NVDA": Logo("simple:nvidia", "b0e4cfc12712c840", "#a6e83a", ("#1f2a10", "#060903"), (0, 4.06, 24, 15.87), (35, 31), "#76b900"),
    "AAPL": Logo("simple:apple", "2a1509dccd25e6d2", "#f4f1e8", HELL, (2.22, 0, 19.55, 24), (30, 30), "#000", rauf=0.8),
    "MSFT": Logo("thesvg:microsoft", "726aa11548b37715", "#3fc0ff", ("#2a3138", "#0b0e11"), (0, 0, 256, 256), (27, 27),
                 {"#f25022": (0,), "#7fba00": (1,), "#00a4ef": (2,), "#ffb900": (3,)}),
    "GOOGL": Logo("gilbarbara:google-icon", "5bcaca44adebed6d", "#ffdf4f", HELL, (0, 0, 255.88, 261.1), (30, 30)),
    "AMZN": Logo("coreui:amazon", "8acebbab2dde8641", "#ffab40", ("#33465a", "#131a22"), (0, 1.47, 31.99, 29.06), (32, 30), {"#ff9900": (0, 3), "#fff": (1, 2)}),
    "META": Logo("gilbarbara:meta-icon", "3f521ee95d7299f2", "#2f8fff", HELL, (0, 0, 256, 170.04), (35, 30)),
    "AVGO": Logo("gilbarbara:broadcom-icon", "76ac6e3a859b3b55", "#ff4f86", HELL, (0, 0, 256, 256), (35, 35)),
    "TSLA": Logo("simple:tesla", "4b94d9eaf23849d6", "#ff3b30", ("#f0303a", "#c4101b"), (0, 0, 24, 24), (31, 31), "#fff", rauf=-0.6),
    "ORCL": Logo("coreui:oracle", "22990d1e267ee42d", "#c96a55", ("#d95a47", "#b23a29"), (0, 5.88, 32, 20.24), (33, 30), "#fff"),
    "NFLX": Logo("thesvg:netflix", "d199925b1d017cf0", "#d9152a", ("#241214", "#000000"), (-1.15, -1.15, 556.65, 1003.82), (30, 33)),
    "AMD": Logo("simple:amd", "c4c2f985dc1427aa", "#ff7f3a", ("#4a2a18", "#0e0805"), (18.32, 9.14, 5.68, 5.68), (27, 27), {"#fff": (0, 6)}),
    "PLTR": Logo("simple:palantir", "0ea58cb945cc09a7", "#b9a5ea", ("#352a55", "#0b0815"), (2.5, 0, 19, 24), (30, 31), "#fff"),
    "MU": Logo("gilbarbara:micron-icon", "1fefc80663226691", "#35d6d0", ("#164850", "#041114"), (0, 0, 256, 134.56), (34, 30), "#fff"),
    "LLY": Logo("thesvg:eli-lilly", "e1017ded7efc0b7a", "#ffa49c", HELL, (0, 0, 631, 343.96), (41, 30), "#d52b1e"),
    "JPM": Logo("simple:chase", "1323e4a9d6bd891c", "#4f86b8", ("#2489dc", "#0d5ea8"), (0, 0, 24, 23.99), (30, 30), "#fff"),
    "DIS": Logo("thesvg:disney", "e7c00a1a5359e39e", "#5a5cff", ("#2b4bd0", "#0c1a63"), (4.01, 4.06, 284.6, 229.88), (36, 32), {"#fff": (6, 7)}),
}


def _stuecke(d: str) -> list[str]:
    """Den Umriss in seine Stücke zerlegen, jedes mit eigenem festen Anfang. „m“ zählt vom Anfang des Stücks davor, wenn das geschlossen ist.
    War es offen, steht der Anfang nicht fest: Dann bleiben beide zusammen."""
    stuecke, x, y, fest = [], 0.0, 0.0, True
    zahl = r"\s*,?\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)"
    for art, rest in re.findall(r"([Mm])([^Mm]*)", d):
        if art == "m" and not fest:
            stuecke[-1] += art + rest
            continue
        dx, dy, weiter = re.fullmatch(zahl + zahl + r"\s*,?\s*(.*)", rest, re.S).groups()
        x, y = (float(dx), float(dy)) if art == "M" else (x + float(dx), y + float(dy))
        stuecke.append(f"M{x:g} {y:g}{('L' if art == 'M' else 'l') if re.match(r'[-+.0-9]', weiter) else ''}{weiter.strip()}")
        fest = weiter.rstrip().endswith(("z", "Z"))
    return stuecke


def _lesen(s: str, logo: Logo, text: str) -> list:
    """Nur Formen, Farben und Verläufe aus der Datei, in der Schreibweise von app/wappen.js: [Name, {Angaben}, …Kinder]."""
    if isinstance(logo.malen, dict):
        stuecke = _stuecke(" ".join(e.get("d") for e in ET.fromstring(text).iter() if e.tag.endswith("}path")))
        return [["path", {"d": "".join(stuecke[i] for i in welche), "fill": farbe}] for farbe, welche in logo.malen.items()]

    def teil(e: ET.Element) -> list | None:
        name = e.tag.rpartition("}")[2]
        if name not in FORMEN:
            return None
        a = {k.rpartition("}")[2]: v for k, v in e.attrib.items()}
        a.update(re.findall(r"([\w-]+)\s*:\s*([^;]+)", a.pop("style", "")))
        a = {k: v.strip() for k, v in a.items() if k in ANGABEN}
        for k in ("id", "href"):
            if k in a:
                a[k] = ("#" if k == "href" else "") + f"logo-{s}-{a[k].lstrip('#')}"
        a = {k: re.sub(r"url\(#([^)]+)\)", rf"url(#logo-{s}-\1)", v) for k, v in a.items()}
        if logo.malen and name in ("path", "circle"):
            a["fill"] = logo.malen
        return [name, a, *filter(None, map(teil, e))]

    teile = []
    for e in ET.fromstring(text):
        teile += filter(None, map(teil, e if e.tag.endswith("defs") else [e]))
    return teile


def zusammensetzen(dateien: dict[str, str]) -> dict:
    """Aus den geholten Dateien wird je Aktie, was app/wappen.js braucht: Farbe, Verlauf des Kästchens und die Teile auf 48 × 48."""
    fertig = {}
    for s, logo in LOGOS.items():
        teile, (x, y, breit, hoch) = _lesen(s, logo, dateien[s]), logo.feld
        mal = min(logo.platz[0] / breit, logo.platz[1] / hoch)
        bewegen = f"translate({24 - (x + breit / 2) * mal:.3f} {24 - logo.rauf - (y + hoch / 2) * mal:.3f}) scale({mal:.5g})"
        verlaeufe = [t for t in teile if t[0].endswith("Gradient")]
        fertig[s] = {"farbe": logo.farbe, "verlauf": list(logo.grund), "verlaeufe": verlaeufe, "teile": [
            ["rect", {"x": 1, "y": 1, "width": 46, "height": 46, "rx": 12, "fill": "A"}],
            ["g", {"transform": bewegen}, *(t for t in teile if t not in verlaeufe)],
            ["rect", {"x": 1.5, "y": 1.5, "width": 45, "height": 45, "rx": 11.5, "fill": "none", "stroke": "#fff", "stroke-opacity": 0.16}]]}
    return fertig


def _datei(logo: Logo) -> str:
    sammlung, _, name = logo.quelle.partition(":")
    ort = SAMMLUNGEN[sammlung].format(name)
    fehler = ""
    for versuch in range(4):
        # abwechselnd direkt bei GitHub und über das öffentliche Verteilnetz jsDelivr, das dieselbe Datei mit demselben Stand ausliefert
        adresse = "https://raw.githubusercontent.com/" + ort.replace("@", "/", 1) if versuch % 2 == 0 else "https://cdn.jsdelivr.net/gh/" + ort
        try:
            r = requests.get(adresse, timeout=15)
            if r.ok and hashlib.sha256(r.content).hexdigest().startswith(logo.pruefsumme):
                return r.content.decode()
            fehler = f"HTTP {r.status_code}" if not r.ok else "andere Datei als erwartet"
        except requests.RequestException as e:
            fehler = type(e).__name__
        time.sleep(1.5 * versuch)
    raise RuntimeError(f"{logo.quelle}: {fehler}")


def holen() -> dict:
    return zusammensetzen({s: _datei(logo) for s, logo in LOGOS.items()})


if __name__ == "__main__":
    fertig = holen()
    Path(sys.argv[1]).write_text(json.dumps(fertig, ensure_ascii=False), encoding="utf-8")
    print(f"{len(fertig)} Logos, {len(json.dumps(fertig)) / 1024:.0f} kB")
