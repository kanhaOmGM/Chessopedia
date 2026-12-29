#!/usr/bin/env python3
"""
Patch src/libraryData.json so Positional Play excludes all Opening and Endgame items,
while preserving every ID and valid Opening, Middlegame, Endgame, Tactics & Calculation,
and Checkmate Patterns tags. Prints a complete audit split by removal reason.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_PATH = ROOT / "src" / "libraryData.json"

ENDGAME_TITLE_RE = re.compile(
    r"\bendgames?\b|\bendings?\b|tablebase|theoretical\s+draw|conversion\s+technique|"
    r"endgame\s+speedrun|rook\s+vs|bishop\s+vs|bishop\s*&\s*pawn|knight\s*&\s*pawn|"
    r"queen\s+vs|king\s*&\s*\d+\s*vs|zugzwang",
    re.I,
)
OPENING_TITLE_RE = re.compile(
    r"\bopening(?!\s+(?:lines?|up|the|files?|diagonals?))\b|repertoire|gambit|move[\s-]?order|"
    r"\btheory\b",
    re.I,
)


def main() -> None:
    data = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    removed_opening = []
    removed_endgame = []
    kept = []

    for bucket in ("playlists", "singleVideos"):
        for item in data.get(bucket, []):
            cats = list(item.get("categories") or [])
            title = item.get("title", "")
            # Fix false Opening tag on "Break Through in Closed Positions" (description said "opening lines")
            if title == "Break Through in Closed Positions" and not item.get("opening") and not item.get("openings"):
                if "Opening" in cats:
                    cats.remove("Opening")
                    item["categories"] = cats
                    item["phase"] = "middlegame"

            # Ensure Bishop & Pawn Studies is tagged Endgame if missed
            if ENDGAME_TITLE_RE.search(title) and "Endgame" not in cats:
                cats.append("Endgame")
                item["categories"] = cats
                item["phase"] = "endgame"

            if "Positional Play" not in cats:
                continue

            if item.get("positional_middlegame_study") is True:
                kept.append(item)
                continue

            has_opening_tag = bool(item.get("opening")) or bool(item.get("openings"))
            is_opening = has_opening_tag or "Opening" in cats or bool(OPENING_TITLE_RE.search(title))
            is_endgame = "Endgame" in cats or bool(ENDGAME_TITLE_RE.search(title))

            if is_opening or is_endgame:
                new_cats = [c for c in cats if c != "Positional Play"]
                if not new_cats:
                    new_cats = ["Opening" if is_opening else "Endgame"]
                item["categories"] = new_cats
                rec = {
                    "kind": "Playlist" if bucket == "playlists" else "Video",
                    "title": title,
                    "channel": item.get("channel"),
                    "kept_categories": new_cats,
                    "openings": item.get("openings") or ([item["opening"]] if item.get("opening") else []),
                }
                if is_opening:
                    removed_opening.append(rec)
                if is_endgame:
                    removed_endgame.append(rec)
            else:
                kept.append(item)

    data["version"] = "5.1.0"
    DATA_PATH.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(f"Kept in Positional Play: {len(kept)}")
    print(f"Removed for Opening ({len(removed_opening)}):")
    for r in removed_opening:
        ops = f" | clubs={r['openings']}" if r["openings"] else ""
        print(f"  - [{r['kind']}] {r['title']} ({r['channel']}) -> kept={r['kept_categories']}{ops}")

    print(f"\nRemoved for Endgame ({len(removed_endgame)}):")
    for r in removed_endgame:
        ops = f" | clubs={r['openings']}" if r["openings"] else ""
        print(f"  - [{r['kind']}] {r['title']} ({r['channel']}) -> kept={r['kept_categories']}{ops}")

    # Verify zero leaks remain
    leaks = [
        x["title"]
        for x in data["playlists"] + data["singleVideos"]
        if "Positional Play" in x.get("categories", [])
        and (
            x.get("opening")
            or x.get("openings")
            or "Opening" in x.get("categories", [])
            or "Endgame" in x.get("categories", [])
        )
    ]
    print(f"\nRemaining Opening/Endgame leaks in Positional Play: {len(leaks)}")
    if leaks:
        raise SystemExit(f"FAIL: {leaks}")


if __name__ == "__main__":
    main()
