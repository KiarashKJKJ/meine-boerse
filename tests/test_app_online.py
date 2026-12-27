"""Der Helfer, der die App veröffentlicht, sobald GitHub Pages eingeschaltet ist oder der Code geändert wurde. Mit nachgemachten Programmen,
ohne Netz und ohne Warten."""
import os
import subprocess
from pathlib import Path

import pytest
import yaml

SKRIPT = Path(__file__).parent.parent / "werkzeuge" / "app_online.sh"
PROGRAMME = {
    # „gh api“ zählt die Runden, „gh workflow run“ merkt sich, in welcher Runde veröffentlicht werden sollte
    "gh": '''n=$(cat "$ORDNER/runde" 2>/dev/null || echo 0)
if [ "$1" = api ]; then echo $((n + 1)) > "$ORDNER/runde"; [ "$n" -ge "$AN" ] && echo workflow || { echo '{"message":"Not Found"}'; exit 1; }
else echo "$n $*" >> "$ORDNER/starts"; fi''',
    # was auf der Seite liegt: nichts, die App zum alten Code oder die richtige
    "curl": '''n=$(cat "$ORDNER/runde" 2>/dev/null || echo 0)
if [ "$n" -ge "$ONLINE" ]; then echo '{"vapid": "x", "pruefwert": "neu"}'; elif [ -n "$ALT" ]; then echo '{"vapid": "x", "pruefwert": "alt"}'; else exit 22; fi''',
    "python": 'case "$1 $2" in *"werkzeuge/app_bauen.py --pruefwert") echo "$PRUEFWERT";; *) exit 1;; esac',
    "sleep": "exit 0",
}


@pytest.mark.skipif(os.name == "nt", reason="läuft nur auf GitHub (Linux)")
@pytest.mark.parametrize("an, online, runden, ausgabe, wahl", [
    (999, 999, [], "GitHub Pages ist noch aus", {}),
    (3, 6, [4], "App ist online", {}),
    (3, 14, [4, 12], "App ist online", {}),                                  # der erste Versuch ging schief
    (0, 999, [1, 9, 17, 25], "trotz 4 Versuchen nicht online", {}),
    (0, 0, [], "App ist online", {}),                                        # war es schon
    (0, 3, [1], "App ist online", {"ALT": "1"}),                             # jemand hat den Code geändert: Sie gehört noch zum alten
    (0, 999, [], "App ist online", {"ALT": "1", "PRUEFWERT": ""}),           # kein Code eingestellt: Dann bleibt sie, wie sie ist
])
def test_app_geht_online_sobald_pages_an_ist(tmp_path, an, online, runden, ausgabe, wahl):
    for name, inhalt in PROGRAMME.items():
        (tmp_path / name).write_text(f"#!/bin/bash\n{inhalt}\n")
        (tmp_path / name).chmod(0o755)
    umgebung = {**os.environ, "PATH": f"{tmp_path}:{os.environ['PATH']}", "ORDNER": str(tmp_path), "AN": str(an), "ONLINE": str(online),
                "GITHUB_REPOSITORY": "wer/was", "GITHUB_REF_NAME": "main", "ALT": "", "PRUEFWERT": "neu", **wahl}
    r = subprocess.run(["bash", str(SKRIPT), "https://example.com/", "60", "60"], env=umgebung, capture_output=True, text=True, timeout=60)
    starts = (tmp_path / "starts").read_text().splitlines() if (tmp_path / "starts").exists() else []
    assert [int(z.split()[0]) for z in starts] == runden and ausgabe in r.stdout.splitlines()[-1] and r.returncode == 0, r
    assert all(z.endswith("workflow run app.yml --repo wer/was --ref main") for z in starts)
    assert ("Der Code ist neu, die App wird veröffentlicht" in r.stdout) == (bool(starts) and "ALT" in wahl), r.stdout


@pytest.mark.skipif(os.name == "nt", reason="läuft nur auf GitHub (Linux)")
@pytest.mark.parametrize("code, neueste, pages, an, hinweis", [
    ("", "a1", "workflow", "ohne Code", "Es fehlt der Code"),            # ein ganz neues Projekt: kein Fehler, aber auch keine App
    ("geheim", "a1", "", "false", "Source „GitHub Actions“ wählen"),
    ("geheim", "b2", "workflow", "false", "schon eine neuere Fassung"),
    ("geheim", "a1", "workflow", "true", ""),
])
def test_gebaut_wird_erst_wenn_alles_da_ist(tmp_path, code, neueste, pages, an, hinweis):
    schritte = yaml.safe_load((SKRIPT.parents[1] / ".github" / "workflows" / "app.yml").read_text(encoding="utf-8"))["jobs"]["bauen"]["steps"]
    pruefung, bau = next(s for s in schritte if s.get("id") == "pages"), next(s for s in schritte if "app_bauen.py" in s.get("run", ""))
    (tmp_path / "gh").write_text('#!/bin/bash\ncase "$2" in */commits/main) echo "$NEUESTE";; */pages) [ -n "$PAGES" ] && echo "$PAGES" || { echo "Not Found"; exit 1; };; esac\n')
    (tmp_path / "gh").chmod(0o755)
    umgebung = {**os.environ, "PATH": f"{tmp_path}:{os.environ['PATH']}", "GITHUB_OUTPUT": str(tmp_path / "aus"), "GITHUB_REPOSITORY": "wer/was",
                "GITHUB_SHA": "a1", "NTFY_THEMA": code, "NEUESTE": neueste, "PAGES": pages}
    r = subprocess.run(["bash", "-e", "-c", pruefung["run"]], env=umgebung, capture_output=True, text=True, timeout=30)
    assert (r.returncode, (tmp_path / "aus").read_text()) == (0, f"an={an}\n") and hinweis in r.stdout and "geheim" not in r.stdout, r
    assert bau["if"] == "steps.pages.outputs.an != 'ohne Code'"
