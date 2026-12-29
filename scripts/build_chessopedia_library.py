#!/usr/bin/env python3
"""
Chessopedia library builder & mega-playlist unpacker.

Inspects giant mixed lecture playlists (e.g., "Lectures with GM Ben Finegold",
"Lectures with GM Varuzhan Akobian", "Lectures with GM Yasser Seirawan", etc.),
extracts individual videos with real YouTube IDs, runtimes, and thumbnails,
clusters them into normalized `opening`/`openings` tags and multi-category
`categories[]` arrays, and writes the updated `src/libraryData.json`.

Multi-category rules:
  - Tactics & Calculation  -> also tagged with Middlegame
  - Checkmate Patterns     -> also tagged with Middlegame
  - Positional Play        -> also tagged with Middlegame

Filtering rules (enforced silently in code only):
  - Videos unpacked from a GM / club playlist keep their real duration.
  - Standalone single videos not unpacked from a playlist are kept only if >= 2400s.

Usage:
  python scripts/build_chessopedia_library.py
"""

from __future__ import annotations

import json
import re
import sys
import urllib.request
import uuid
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_PATH = ROOT / "src" / "libraryData.json"
MIN_STANDALONE_SECONDS = 40 * 60

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "en-US,en;q=0.9",
}

# Playlists to unpack into individual lesson cards (mega / mixed lecture series)
UNPACK_PLAYLIST_IDS = {
    "PLVWaFpMwtaGiBxi79IUqnqn67WF5g5PR4",  # Lectures with GM Ben Finegold (STL)
    "PLVWaFpMwtaGguNTCmp2fAFJxhKi0JEpp6",  # Lectures with GM Varuzhan Akobian (STL)
    "PLVWaFpMwtaGiVZ77NhhvGGGzvF7oFSWcA",  # Lectures with GM Yasser Seirawan (STL)
    "PLVWaFpMwtaGickkUClULhNa74dCLPAbc9",  # Lectures with GM Josh Friedel (STL)
    "PLVWaFpMwtaGjiHb-vMzFo9aP90l0kyRSw",  # Lectures with GM Dariusz Swiercz (STL)
    "PLVWaFpMwtaGgJ4IFHRSsU9-0Gq3y4Gopg",  # Lectures with Jonathan Schrantz (STL)
    "PLbBLZ-pYs8HjQInwA6Du778V04ihSr5Gp",  # Chess Openings Explained (STL)
    "PLFzVKZL5ZLmeW3YrGzj2stjl3wHrBzcmb",  # GM Neiksans Boot Camp
    "PLkmlTc7B4ToigFusl_UkWWNsWbQtDuOd-",  # Learn With Ramesh — Full Coaching Sessions
}

OPENING_RULES = [
    ("Slav Defense", re.compile(r"\bslav\b|semi-slav|noteboom|meran|anti-moscow", re.I)),
    ("Sicilian Defense", re.compile(r"sicilian|najdorf|taimanov|dragon|rossolimo|sveshnikov|\bkan\b|grand prix|alapin|paulsen|sozin|scheveningen", re.I)),
    ("Caro-Kann Defense", re.compile(r"caro-?kann", re.I)),
    ("French Defense", re.compile(r"\bfrench\b|winawer|mccutcheon|tarrasch french", re.I)),
    ("Ruy Lopez", re.compile(r"ruy lopez|\bspanish\b|marshall attack|berlin defense", re.I)),
    ("Italian Game", re.compile(r"italian|giuoco|evans gambit|two knights", re.I)),
    ("Queen's Gambit", re.compile(r"queen'?s gambit|\bqgd\b|\bqga\b|semi-tarrasch|tarrasch defense", re.I)),
    ("King's Indian Defense", re.compile(r"king'?s indian|\bkid\b|benko", re.I)),
    ("Nimzo-Indian Defense", re.compile(r"nimzo-?indian|\bnimzo\b|queen'?s indian", re.I)),
    ("Grünfeld Defense", re.compile(r"gr[uü]nfeld", re.I)),
    ("London System", re.compile(r"\blondon\b|jobava", re.I)),
    ("Catalan Opening", re.compile(r"catalan", re.I)),
    ("English Opening", re.compile(r"\benglish\b|1\.\s*c4", re.I)),
    ("Dutch Defense", re.compile(r"\bdutch\b|leningrad|stonewall", re.I)),
    ("Benoni Defense", re.compile(r"\bbenoni\b", re.I)),
    ("Pirc / Modern Defense", re.compile(r"\bpirc\b|1\.\.\.d6|\bmodern defense\b", re.I)),
]

CHECKMATE_RE = re.compile(
    r"checkmate|mating\s+(net|attack|pattern|idea)|back[\s-]?rank|smothered|greek\s+gift|"
    r"king\s+hunt|mate\s+in\s+\d|boden|arabian\s+mate|legal'?s\s+mate|mate\b",
    re.I,
)
TACTICS_CALC_RE = re.compile(
    r"tactic|calculat|combinat|candidate\s+move|sacrific|puzzle|blunder|fork|pin\b|skewer|"
    r"deflect|decoy|overloaded|discovered|dynamic|sharp|counterattack|killer\s+tactic|"
    r"thinking\s+in\s+chess|thinking\s+aloud|thought\s+process",
    re.I,
)
POSITIONAL_RE = re.compile(
    r"position|strateg|outpost|pawn\s+struct|prophylax|weak\s+square|isolated|iqp|"
    r"bishop\s+pair|improv\w*\s+(your\s+)?piece|piece\s+(placement|activity|maneuver|coordination)|"
    r"maneuver|imbalanc|blockad|closed\s+position|pawn\s+break|space|restric|good\s+bishop|"
    r"bad\s+bishop|when\s+to\s+trade|exchang\w*\s+(piece|bishop)|minority\s+attack|"
    r"open\s+file|seventh\s+rank|planning|plan\b|maroczy|color\s+complex|fortress|simplify|"
    r"converting|conversion|capablanca|karpov",
    re.I,
)
ENDGAME_RE = re.compile(
    r"endgame|end\s+game|ending|lucena|philidor|opposition|triangulation|zugzwang|"
    r"rook\s+vs|bishop\s+vs|pawn\s+end|rook\s+end|queen\s+vs|bishop\s*&\s*pawn|"
    r"knight\s*&\s*pawn|wrong\s+rook|minor\s+piece\s+end|basic\s+checkmate|"
    r"tablebase|theoretical\s+draw|endgame\s+stud|conversion\s+technique|"
    r"endgame\s+speedrun",
    re.I,
)
OPENING_RE = re.compile(
    r"\bopening(?!\s+(?:lines?|up|the|files?|diagonals?))\b|repertoire|gambit|move\s+order|"
    r"variation|defense|defence|system|1\.\s*e4|1\.\s*d4|1\.\s*c4|1\.\s*nf3|theory|"
    r"explained|scotch|vienna|petrov|philidor|alekhine|scandinavian|pirc|trompowsky|"
    r"colle|reti|bird|larsen",
    re.I,
)
POSITIONAL_ENDGAME_EXCL_RE = re.compile(
    r"\bendgames?\b|\bendings?\b|tablebase|theoretical\s+draw|conversion\s+technique|"
    r"endgame\s+speedrun|rook\s+vs|bishop\s+vs|bishop\s*&\s*pawn|knight\s*&\s*pawn|"
    r"queen\s+vs|king\s*&\s*\d+\s*vs|zugzwang",
    re.I,
)
POSITIONAL_OPENING_EXCL_RE = re.compile(
    r"\bopening(?!\s+(?:lines?|up|the|files?|diagonals?))\b|repertoire|gambit|move[\s-]?order|"
    r"\btheory\b",
    re.I,
)
NOISE_RE = re.compile(
    r"\[deleted video\]|\[private video\]|#shorts|\bshorts\b|\blive\s+round\b|round\s+\d+\b",
    re.I,
)

INSTRUCTOR_RE = re.compile(
    r"\b((?:W?GM|W?IM|FM|NM)\s+[A-Z][a-zA-Z'-]+(?:\s+[A-Z][a-zA-Z'-]+)?)\b"
)


def yt_thumb(video_id: str) -> str:
    return f"https://img.youtube.com/vi/{video_id}/hqdefault.jpg"


def parse_seconds(runtime: str | None) -> int:
    if not runtime:
        return 0
    parts = runtime.strip().split(":")
    if not all(p.isdigit() for p in parts):
        return 0
    nums = [int(p) for p in parts]
    if len(nums) == 3:
        return nums[0] * 3600 + nums[1] * 60 + nums[2]
    if len(nums) == 2:
        return nums[0] * 60 + nums[1]
    return nums[0]


def format_runtime(seconds: int) -> str:
    s = max(0, int(seconds))
    h, rem = divmod(s, 3600)
    m, sec = divmod(rem, 60)
    if h > 0:
        return f"{h}:{m:02d}:{sec:02d}"
    return f"{m}:{sec:02d}"


def detect_openings(text: str, existing: list[str] | None = None) -> list[str]:
    found: list[str] = []
    seen = set()
    for o in existing or []:
        if o and o not in seen:
            found.append(o)
            seen.add(o)
    for name, regex in OPENING_RULES:
        if regex.search(text) and name not in seen:
            found.append(name)
            seen.add(name)
    return found


def classify_categories(
    title: str,
    description: str = "",
    fallback_phase: str | None = None,
    opening: str | None = None,
    openings: list[str] | None = None,
    series: str | None = None,
    positional_middlegame_study: bool = False,
) -> list[str]:
    text = f"{title} {description}"
    cats: set[str] = set()

    has_opening_tag = bool(opening) or bool(openings)
    is_opening = has_opening_tag or bool(OPENING_RE.search(text)) or fallback_phase == "opening"
    is_endgame = bool(ENDGAME_RE.search(text)) or fallback_phase == "endgame"

    if is_opening:
        cats.add("Opening")
    if is_endgame:
        cats.add("Endgame")

    has_checkmate = bool(CHECKMATE_RE.search(text))
    has_tactics = bool(TACTICS_CALC_RE.search(text)) or fallback_phase == "calculation"
    has_positional = bool(POSITIONAL_RE.search(text))

    # Required multi-category tagging: keep specialized themes visible under Middlegame too
    if has_checkmate:
        cats.add("Checkmate Patterns")
        cats.add("Middlegame")
    if has_tactics:
        cats.add("Tactics & Calculation")
        cats.add("Middlegame")

    # Positional Play exclusion rule: exclude Opening & Endgame items unless explicitly opted in
    excluded_from_positional = (
        is_opening
        or is_endgame
        or has_opening_tag
        or bool(POSITIONAL_OPENING_EXCL_RE.search(title))
        or bool(POSITIONAL_ENDGAME_EXCL_RE.search(title))
        or (series == "Short & Sweet" and is_opening)
    )
    if has_positional and (positional_middlegame_study or not excluded_from_positional):
        cats.add("Positional Play")
        cats.add("Middlegame")

    if fallback_phase == "middlegame" and not (has_checkmate or has_tactics or ("Positional Play" in cats)):
        cats.add("Middlegame")

    if series == "Short & Sweet" and not cats:
        cats.add("Opening")

    if not cats:
        cats.add("Middlegame")

    order = [
        "Opening",
        "Middlegame",
        "Endgame",
        "Tactics & Calculation",
        "Checkmate Patterns",
        "Positional Play",
    ]
    return [c for c in order if c in cats]


def primary_phase_from_categories(categories: list[str]) -> str:
    if "Endgame" in categories:
        return "endgame"
    if "Opening" in categories:
        return "opening"
    if "Tactics & Calculation" in categories or "Checkmate Patterns" in categories:
        return "calculation"
    return "middlegame"


def fetch_html(url: str) -> str:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=20) as resp:
        return resp.read().decode("utf-8", errors="replace")


def extract_initial_data(html: str) -> dict | None:
    m = re.search(r"var ytInitialData = (\{.*?\});</script>", html, re.S)
    if not m:
        return None
    try:
        return json.loads(m.group(1))
    except json.JSONDecodeError:
        return None


def walk(obj, fn):
    if isinstance(obj, dict):
        fn(obj)
        for v in obj.values():
            walk(v, fn)
    elif isinstance(obj, list):
        for item in obj:
            walk(item, fn)


def fetch_playlist_videos(playlist_id: str) -> list[dict]:
    url = f"https://www.youtube.com/playlist?list={playlist_id}"
    try:
        data = extract_initial_data(fetch_html(url))
    except Exception as exc:
        print(f"  [WARN] failed {playlist_id}: {exc}", file=sys.stderr)
        return []
    if not data:
        return []

    seen = set()
    videos = []

    def visitor(node: dict):
        # Modern YouTube playlist format: lockupViewModel
        lvm = node.get("lockupViewModel")
        if isinstance(lvm, dict):
            vid = lvm.get("contentId", "")
            if (
                vid
                and len(vid) == 11
                and vid not in seen
                and re.match(r"^[\w-]{11}$", vid)
            ):
                meta = lvm.get("metadata", {}).get("lockupMetadataViewModel", {})
                title = (meta.get("title") or {}).get("content", "").strip()
                if title and not NOISE_RE.search(title):
                    dur = ""
                    overlays = (
                        lvm.get("contentImage", {})
                        .get("thumbnailViewModel", {})
                        .get("overlays", [])
                    )
                    for ov in overlays:
                        badges = (ov.get("thumbnailBottomOverlayViewModel") or {}).get("badges", [])
                        for b in badges:
                            t = (b.get("thumbnailBadgeViewModel") or {}).get("text", "")
                            if t and re.match(r"^\d+:\d+(?::\d+)?$", t.strip()):
                                dur = t.strip()
                                break
                        if dur:
                            break
                    duration_seconds = parse_seconds(dur)
                    if duration_seconds > 0:
                        seen.add(vid)
                        videos.append(
                            {
                                "video_id": vid,
                                "title": title,
                                "runtime": dur,
                                "duration_seconds": duration_seconds,
                            }
                        )

        # Legacy YouTube playlist format: playlistVideoRenderer
        vr = node.get("playlistVideoRenderer")
        if not isinstance(vr, dict):
            return
        vid = vr.get("videoId")
        if not vid or vid in seen:
            return
        title_obj = vr.get("title", {})
        title = "".join(r.get("text", "") for r in title_obj.get("runs", [])) or title_obj.get("simpleText", "")
        title = title.strip()
        if not title or NOISE_RE.search(title):
            return
        dur = (vr.get("lengthText") or {}).get("simpleText", "")
        sec_str = vr.get("lengthSeconds")
        duration_seconds = int(sec_str) if str(sec_str).isdigit() else parse_seconds(dur)
        if duration_seconds <= 0:
            return
        runtime = dur or format_runtime(duration_seconds)
        seen.add(vid)
        videos.append(
            {
                "video_id": vid,
                "title": title,
                "runtime": runtime,
                "duration_seconds": duration_seconds,
            }
        )

    walk(data, visitor)
    return videos


def deterministic_id(video_id: str) -> str:
    return str(uuid.uuid5(uuid.NAMESPACE_URL, f"https://www.youtube.com/watch?v={video_id}"))


def clean_instructor(title: str, fallback: str) -> str:
    m = INSTRUCTOR_RE.search(title)
    if m:
        candidate = m.group(1).strip()
        if re.search(r"neiksans", candidate, re.I):
            return "GM Arturs Neiksans"
        if re.search(r"ramesh", candidate, re.I):
            return "GM RB Ramesh"
        if re.search(r"akobian", candidate, re.I):
            return "GM Varuzhan Akobian"
        # Filter accidental title fragments like "GM Games" or "GM Neiksans Boot"
        if not re.search(r"\b(Game|Games|Class|Course|Opening|Endgame|Lecture|Play|Boot|Camp|Secrets?|Rules?|Tips?|Guide|Speedrun|Lessons?)\b$", candidate, re.I):
            return candidate
    return fallback


def normalize_existing(item: dict, is_playlist: bool) -> dict:
    title = item.get("title", "")
    desc = item.get("description", "")
    # For single videos and focused playlists, detect openings from title + description
    openings = detect_openings(f"{title} {desc}", item.get("openings") or [])
    if item.get("opening") and item["opening"] not in openings:
        openings.insert(0, item["opening"])
    opening = item.get("opening")
    if opening is None and len(openings) == 1:
        opening = openings[0]
    categories = classify_categories(
        title=title,
        description=desc,
        fallback_phase=item.get("phase"),
        opening=opening,
        openings=openings if is_playlist or opening else (openings if item.get("phase") == "opening" else []),
        series=item.get("series"),
        positional_middlegame_study=bool(item.get("positional_middlegame_study")),
    )
    out = dict(item)
    out["opening"] = opening
    out["openings"] = openings
    out["categories"] = categories
    out["phase"] = primary_phase_from_categories(categories)
    if "series" not in out:
        out["series"] = None
    if "instructor" not in out or not out["instructor"]:
        out["instructor"] = out.get("channel")
    if not is_playlist and "from_playlist" not in out:
        out["from_playlist"] = False
    return out


def main() -> None:
    data = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    old_playlists = data.get("playlists", [])
    old_videos = data.get("singleVideos", [])

    # Preserve existing standalone videos (enforce silent 40m rule for non-playlist standalone items)
    video_by_id: dict[str, dict] = {}
    for v in old_videos:
        nv = normalize_existing(v, is_playlist=False)
        if not nv.get("from_playlist") and (nv.get("duration_seconds") or 0) < MIN_STANDALONE_SECONDS:
            continue
        video_by_id[nv["video_id"]] = nv

    kept_playlists: list[dict] = []
    archived_playlists: list[dict] = []
    unpacked_stats: list[tuple[str, int, int]] = []

    print("Unpacking giant mixed lecture playlists...")
    for pl in old_playlists:
        pid = pl["playlist_id"]
        if pid in UNPACK_PLAYLIST_IDS:
            raw_items = fetch_playlist_videos(pid)
            if not raw_items:
                # Fallback: keep playlist intact if fetch failed
                kept_playlists.append(normalize_existing(pl, is_playlist=True))
                print(f"  [KEEP] {pl['title']} (fetch returned 0 videos)")
                continue

            added = 0
            for rv in raw_items:
                vid = rv["video_id"]
                title = rv["title"]
                # Skip titles with non-instructional chatter/interviews if super short (<3 min)
                if rv["duration_seconds"] < 180:
                    continue

                openings = detect_openings(title)
                opening = openings[0] if len(openings) == 1 else (openings[0] if openings else None)
                categories = classify_categories(
                    title=title,
                    description="",
                    fallback_phase=None,
                    opening=opening,
                    openings=openings,
                    series=pl.get("series"),
                )
                instructor = clean_instructor(title, pl.get("instructor") or pl.get("channel"))
                entry = {
                    "id": deterministic_id(vid),
                    "video_id": vid,
                    "title": title,
                    "instructor": instructor,
                    "channel": pl.get("channel"),
                    "channel_handle": pl.get("channel_handle"),
                    "source": pl.get("source", "gm"),
                    "phase": primary_phase_from_categories(categories),
                    "categories": categories,
                    "opening": opening,
                    "openings": openings,
                    "series": pl.get("series"),
                    "rating_band": pl.get("rating_band", "1000-1400"),
                    "runtime": rv["runtime"],
                    "duration_seconds": rv["duration_seconds"],
                    "eco_code": None,
                    "is_free": True,
                    "from_playlist": True,
                    "source_playlist_id": pid,
                    "source_playlist_title": pl["title"],
                    "url": f"https://www.youtube.com/watch?v={vid}",
                    "thumbnail_url": yt_thumb(vid),
                    "description": f"From {pl['title']} ({pl.get('channel')}).",
                }

                if vid in video_by_id:
                    # Merge categories and openings without duplicating the card
                    cur = video_by_id[vid]
                    merged_cats = []
                    for c in [
                        "Opening",
                        "Middlegame",
                        "Endgame",
                        "Tactics & Calculation",
                        "Checkmate Patterns",
                        "Positional Play",
                    ]:
                        if c in cur.get("categories", []) or c in categories:
                            merged_cats.append(c)
                    merged_ops = list(dict.fromkeys((cur.get("openings") or []) + openings))
                    cur["categories"] = merged_cats
                    cur["phase"] = primary_phase_from_categories(merged_cats)
                    cur["openings"] = merged_ops
                    cur["opening"] = cur.get("opening") or opening
                    cur["from_playlist"] = True
                    cur.setdefault("source_playlist_id", pid)
                    cur.setdefault("source_playlist_title", pl["title"])
                else:
                    video_by_id[vid] = entry
                    added += 1

            archived_playlists.append(
                {
                    "playlist_id": pid,
                    "title": pl["title"],
                    "channel": pl.get("channel"),
                    "instructor": pl.get("instructor"),
                    "original_video_count": pl.get("video_count"),
                    "unpacked_count": len(raw_items),
                    "url": pl.get("url"),
                }
            )
            unpacked_stats.append((pl["title"], len(raw_items), added))
            print(f"  [UNPACKED] {pl['title']} -> fetched {len(raw_items)} videos ({added} new unique)")
        else:
            kept_playlists.append(normalize_existing(pl, is_playlist=True))

    final_videos = list(video_by_id.values())
    cat_counts = Counter()
    for item in kept_playlists + final_videos:
        for c in item.get("categories", []):
            cat_counts[c] += 1

    instructor_counts = Counter(
        item.get("instructor") or item.get("channel") for item in kept_playlists + final_videos
    )

    out = {
        "catalog": "Chessopedia — Free Chess Improvement Guide",
        "version": "5.0.0",
        "playlists": kept_playlists,
        "singleVideos": final_videos,
        "archivedMegaPlaylists": archived_playlists,
    }
    DATA_PATH.write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print("\n=== SUMMARY ===")
    print(f"Kept focused playlists: {len(kept_playlists)}")
    print(f"Unpacked mega-playlists: {len(archived_playlists)}")
    print(f"Total videos (deduplicated): {len(final_videos)}")
    print(f"Total catalog items: {len(kept_playlists) + len(final_videos)}")
    print("\nCategory distribution (multi-category counts):")
    for c in [
        "Opening",
        "Middlegame",
        "Endgame",
        "Tactics & Calculation",
        "Checkmate Patterns",
        "Positional Play",
    ]:
        print(f"  - {c}: {cat_counts[c]}")
    print("\nTop 12 instructors:")
    for inst, n in instructor_counts.most_common(12):
        print(f"  - {inst}: {n}")


if __name__ == "__main__":
    main()
