"""Die echten Logos (werkzeuge/logos.py): richtig zerlegt, nur Formen und Farben, und auf der Seite nur verschlüsselt. Ohne Internet, mit ausgedachten Dateien."""
from __future__ import annotations

import base64
import hashlib
import json
from dataclasses import replace
from types import SimpleNamespace

import pytest
from test_app_seite import CODE, js, node  # damit liegt auch werkzeuge/ im Suchpfad
from test_zeichen import SYMBOLE, oklab

import logos

SVG = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 20 10">{}</svg>'


def test_jede_aktie_hat_ein_logo_und_ihre_eigene_farbe():
    assert set(logos.LOGOS) == set(SYMBOLE), "neue Aktie in config.yaml: Sie braucht ein Logo in werkzeuge/logos.py"
    assert len({x.quelle for x in logos.LOGOS.values()}) == len({(x.grund, x.malen if isinstance(x.malen, str) else "", x.quelle) for x in logos.LOGOS.values()}) == len(SYMBOLE)
    farben = {s: oklab(x.farbe) for s, x in logos.LOGOS.items()}
    for s, x in logos.LOGOS.items():
        sammlung, _, name = x.quelle.partition(":")
        assert name and len(logos.SAMMLUNGEN[sammlung].partition("@")[2].partition("/")[0]) == 40, "immer ein fester Stand, nie „main“"
        assert len(x.pruefsumme) == 16 and max(x.platz) <= 42 and min(x.feld[2:]) > 0
        abstand, wer = min((sum((a - b) ** 2 for a, b in zip(farben[s], farben[y])) ** .5 * 100, y) for y in farben if y != s)
        assert abstand >= 8, f"{s} und {wer} sehen sich zu ähnlich"
        assert farben[s][0] >= .55, f"{s} ist auf dem dunklen Grund kaum zu sehen"


def test_umrisse_werden_richtig_zerlegt():
    """Jedes Stück bekommt einen festen Anfang, sonst rutscht es, sobald eines davor fehlt."""
    assert logos._stuecke("M1 2h3v4z M10,20 l1,1Z") == ["M1 2h3v4z", "M10 20l1,1Z"]
    assert logos._stuecke("M1 2h3v4zm5 5h1z m-2.5.5 1 1z") == ["M1 2h3v4z", "M6 7h1z", "M3.5 7.5l1 1z"], "„m“ zählt ab dem Anfang des Stücks davor, und was danach ohne Buchstaben steht, ist eine Linie"
    assert logos._stuecke("M0 0 5 5 0 5z") == ["M0 0L5 5 0 5z"]
    assert logos._stuecke("M1 1h2m3 3h1zm1 0h1z") == ["M1 1h2m3 3h1zm1 0h1z"], "war ein Stück offen, steht der Anfang des nächsten nicht fest: beide bleiben zusammen"


def test_nur_formen_und_farben_kommen_durch():
    bild = SVG.format("""<title>x</title><script>alert(1)</script><style>path{}</style><image href="https://example.com/a.png"/>
      <defs><linearGradient id="a" xlink:href="#b" gradientUnits="userSpaceOnUse"><stop offset="0" style="stop-color:#123456;stop-opacity:.5;filter:url(#x)"/></linearGradient></defs>
      <g onclick="los()" transform="scale(2)"><path d="M0 0h1z" fill="url(#a)" class="k" onload="los()"/><foreignObject/><text>x</text></g>""")
    probe = logos.Logo("simple:x", "0" * 16, "#ffffff", ("#000", "#000"), (0, 0, 20, 10))
    assert logos._lesen("NVDA", probe, bild) == [
        ["linearGradient", {"id": "logo-NVDA-a", "href": "#logo-NVDA-b", "gradientUnits": "userSpaceOnUse"}, ["stop", {"offset": "0", "stop-color": "#123456", "stop-opacity": ".5"}]],
        ["g", {"transform": "scale(2)"}, ["path", {"d": "M0 0h1z", "fill": "url(#logo-NVDA-a)"}]]]
    weiss = replace(probe, malen="#fff")
    assert logos._lesen("NVDA", weiss, SVG.format('<path d="M0 0h1z" fill="red"/><circle r="2"/>')) == [["path", {"d": "M0 0h1z", "fill": "#fff"}], ["circle", {"r": "2", "fill": "#fff"}]]
    teile = replace(probe, malen={"#f00": (0, 2), "#0f0": (1,)})
    assert logos._lesen("NVDA", teile, SVG.format('<path d="M0 0h1zM5 5h1z"/><path d="M9 9h1z"/>')) == [
        ["path", {"d": "M0 0h1zM9 9h1z", "fill": "#f00"}], ["path", {"d": "M5 5h1z", "fill": "#0f0"}]]


def _probe(monkeypatch, dateien: dict[str, str]) -> None:
    """Zwei ausgedachte Logos statt der echten."""
    monkeypatch.setattr(logos, "LOGOS", {
        s: logos.Logo(f"simple:{s.lower()}", hashlib.sha256(d.encode()).hexdigest()[:16], "#aabbcc", ("#111", "#222"), (0, 0, 20, 10), (30, 30), rauf=2.0) for s, d in dateien.items()})


def test_das_logo_steht_mitten_im_kaestchen(monkeypatch):
    dateien = {"NVDA": SVG.format('<path d="M0 0h20v10H0z"/>')}
    _probe(monkeypatch, dateien)
    bild = logos.zusammensetzen(dateien)["NVDA"]
    assert bild["farbe"] == "#aabbcc" and bild["verlauf"] == ["#111", "#222"] and [t[0] for t in bild["teile"]] == ["rect", "g", "rect"]
    x, y, mal = (float(z) for z in logos.re.fullmatch(r"translate\((\S+) (\S+)\) scale\((\S+)\)", bild["teile"][1][1]["transform"]).groups())
    assert (x, y, mal) == (9, 14.5, 1.5), "30 breit und 15 hoch, in der Mitte von 48 × 48, dazu 2 nach oben"


def test_geholt_wird_nur_genau_die_gepruefte_datei(monkeypatch):
    echt, gefragt = SVG.format("<path d='M0 0h1z'/>"), []
    _probe(monkeypatch, {"NVDA": echt})
    monkeypatch.setattr(logos.time, "sleep", lambda s: None)
    antworten = [(404, ""), (200, "falsch"), (200, echt)]

    def get(adresse, timeout):
        gefragt.append(adresse)
        code, text = antworten[min(len(gefragt), len(antworten)) - 1]
        return SimpleNamespace(ok=code == 200, status_code=code, content=text.encode())
    monkeypatch.setattr(logos.requests, "get", get)
    assert set(logos.holen()) == {"NVDA"}
    assert [a.split("/")[2] for a in gefragt] == ["raw.githubusercontent.com", "cdn.jsdelivr.net", "raw.githubusercontent.com"], "die zweite Quelle springt ein"
    antworten[:] = [(200, "falsch")]
    gefragt.clear()
    with pytest.raises(RuntimeError, match="simple:nvda: andere Datei als erwartet"):
        logos.holen()
    assert len(gefragt) == 4

    def kaputt(adresse, timeout):
        raise logos.requests.ConnectionError("https://example.com/geheim")
    monkeypatch.setattr(logos.requests, "get", kaputt)
    with pytest.raises(RuntimeError, match="^simple:nvda: ConnectionError$"):
        logos.holen()


@node
def test_auf_der_seite_liegen_sie_nur_verschluesselt(tmp_path):
    from app_bauen import bauen
    bilder = {"NVDA": {"farbe": "#123456", "verlauf": ["#000", "#111"], "verlaeufe": [], "teile": [["path", {"d": "M1 2h3v4z-ausgedacht"}]]}}
    k = bauen(tmp_path / "s", CODE, "https://ntfy.sh", [], bilder)
    datei = tmp_path / "s" / f"logos-{k['logos']}.bin"
    paket = datei.read_bytes()
    assert not any(wort in p.read_bytes() for p in (tmp_path / "s").rglob("*") if p.is_file() for wort in (b"ausgedacht\"}", b"M1 2h3v4z-"))
    programm = """import { auspacken, schluesselAusCode, unb64 } from "./krypto.js";
      gib(await Promise.all(d.codes.map(async (c) => auspacken(unb64(d.paket), (await schluesselAusCode(c)).kanal, "logos"))));"""
    assert js(programm, paket=base64.urlsafe_b64encode(paket).decode().rstrip("="), codes=[CODE, CODE + "x"]) == [bilder, None], "lesen kann sie nur, wer den Code hat"
    # Neue Logos oder ein neuer Code: neuer Name, damit kein Handy die alten behält. Ohne Logos fehlt beides
    anders = json.loads(json.dumps(bilder).replace("#123456", "#123457"))
    namen = {bauen(tmp_path / f"s{i}", c, "https://ntfy.sh", [], b)["logos"] for i, (c, b) in enumerate([(CODE, bilder), (CODE, anders), (CODE + "x", bilder)])}
    assert len(namen) == 3 and k["logos"] in namen
    ohne = bauen(tmp_path / "ohne", CODE, "https://ntfy.sh", [])
    assert "logos" not in ohne and not list((tmp_path / "ohne").glob("logos-*")) and ohne["version"] == k["version"]


@node
def test_die_app_nimmt_nur_was_sie_kennt():
    app = js("""import { echteLogos, WAPPEN } from "./wappen.js";
      const vorher = JSON.stringify(WAPPEN), alle = Object.keys(WAPPEN).length;
      echteLogos(undefined); echteLogos(null); echteLogos({ XYZ: { teile: [] }, AAPL: { farbe: "#000000" } });
      const gleich = JSON.stringify(WAPPEN) === vorher;
      echteLogos({ NVDA: { farbe: "#123456", verlauf: ["#000", "#111"], verlaeufe: [], teile: [["path", {}]] } });
      gib([gleich, alle === Object.keys(WAPPEN).length, WAPPEN.NVDA.farbe, WAPPEN.NVDA.teile, WAPPEN.AAPL.farbe]);""")
    assert app == [True, True, "#123456", [["path", {}]], "#fff0d2"], "Unbekanntes und Unvollständiges bleibt draußen, dann gilt das gezeichnete Zeichen"
