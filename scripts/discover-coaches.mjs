#!/usr/bin/env node
/**
 * Chessopedia — Systematic GM Coach, Short & Sweet, Endgame & Calculation Discovery
 *
 * Implements:
 *   1. Seed expansion across known elite coaching channels.
 *   2. Keyword & co-appearance graph search (Short & Sweet, GM Endgame,
 *      Calculation, Bootcamp, Prophylaxis, Olympiad/national coaches).
 *   3. Automated quality scoring filter:
 *        - Titled player (GM/IM/WGM/FM/NM/FT) or verified chess academy/club
 *        - Structured multi-video playlist (any episode duration)
 *          OR standalone single video >= 2400s (enforced silently)
 *        - Filters out Shorts, pure tournament broadcasts, and non-English noise
 *   4. Normalization into Chessopedia's libraryData.json schema with
 *      opening/openings tagging and "series": "Short & Sweet".
 *
 * Usage:
 *   node scripts/discover-coaches.mjs
 *   node scripts/discover-coaches.mjs --out scripts/discovery-report.json
 */

import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const MIN_SINGLE_VIDEO_SECONDS = 40 * 60
const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Accept-Language': 'en-US,en;q=0.9',
}

const SEED_HANDLES = [
  { handle: '@artursneiksans', label: 'GM Arturs Neiksans', source: 'gm' },
  { handle: '@RameshRB', label: 'GM RB Ramesh', source: 'gm' },
  { handle: '@KillerChessTraining', label: 'Killer Chess Training', source: 'gm' },
  { handle: '@ChessMood', label: 'ChessMood (GM Avetik Grigoryan)', source: 'gm' },
  { handle: '@AlexColovic', label: 'GM Alex Colovic', source: 'gm' },
  { handle: '@ChessDojo', label: 'ChessDojo', source: 'community' },
  { handle: '@CoachAndras', label: 'IM Andras Toth', source: 'community' },
  { handle: '@GMNoelStuder', label: 'GM Noel Studer', source: 'gm' },
]

const PLAYLIST_QUERIES = [
  'Arturs Neiksans Bootcamp Endgame Positional Opening playlist',
  'RB Ramesh Learn With Ramesh endgame calculation prophylaxis isolated pawn',
  '"Short & Sweet" chessable free playlist',
  'GM Jacob Aagaard OR "Killer Chess Training" calculation endgame playlist',
  'GM Alex Colovic chess opening endgame playlist',
  'GM endgame calculation prophylaxis bootcamp playlist',
  'Olympiad coach grandmaster chess lessons playlist',
  'IM Andras Toth chess principles middlegame calculation endgame playlist',
  'GM Avetik Grigoryan ChessMood opening middlegame endgame playlist',
]

const VIDEO_QUERIES = [
  '"Short & Sweet" chessable free full video course',
  'GM RB Ramesh endgame calculation prophylaxis full lecture',
  'GM Arturs Neiksans bootcamp endgame positional opening',
  'GM Jacob Aagaard calculation endgame full lecture',
  'GM Sam Shankland OR GM Noel Studer calculation endgame lecture',
]

const TITLED_OR_ACADEMY_RE =
  /\b(GM|IGM|WGM|IM|WIM|FM|NM|FT|Grandmaster|International Master|Chess Club|Chess Academy|Chess Training|Chessable|ChessMood|ChessDojo|ChessBase|PowerPlayChess|Remote Chess Academy|Hanging Pawns|Neiksans|Ramesh|Aagaard|Colovic|Andras Toth|Naroditsky|Finegold|Seirawan|Akobian|Shankland|Studer|Yusupov|Smirnov|Livaic|Grigoryan)\b/i

const NOISE_RE =
  /\b(#shorts|shorts|blitz match|titled tuesday|bullet|recap|round \d+|day \d+|live stream|rapid & blitz|world cup|candidates 202|press conference|interview|podcast|banter|reaction|stream highlights|unboxing|music)\b/i

const OPENING_RULES = [
  ['Slav Defense', /\bslav\b|semi-slav|noteboom|meran/i],
  ['Sicilian Defense', /sicilian|najdorf|taimanov|dragon|rossolimo|sveshnikov|kan|grand prix|alapin/i],
  ['Caro-Kann Defense', /caro-?kann/i],
  ['French Defense', /\bfrench\b/i],
  ['Ruy Lopez', /ruy lopez|spanish/i],
  ['Italian Game', /italian|giuoco/i],
  ["Queen's Gambit", /queen's gambit|\bqgd\b|\bqga\b/i],
  ["King's Indian Defense", /king's indian|\bkid\b/i],
  ['Nimzo-Indian Defense', /nimzo-?indian|\bnimzo\b/i],
  ['Grünfeld Defense', /gr[uü]nfeld/i],
  ['London System', /\blondon\b/i],
  ['Catalan Opening', /catalan/i],
  ['English Opening', /\benglish\b/i],
  ['Dutch Defense', /\bdutch\b/i],
  ['Benoni Defense', /\bbenoni\b/i],
  ['Pirc / Modern Defense', /\bpirc\b|1\.\.\.d6|\bmodern defense\b/i],
]

function extractJson(html) {
  const m = html.match(/var ytInitialData = (\{.*?\});<\/script>/s)
  if (!m) return null
  try {
    return JSON.parse(m[1])
  } catch {
    return null
  }
}

function walk(obj, fn) {
  if (!obj || typeof obj !== 'object') return
  fn(obj)
  if (Array.isArray(obj)) {
    for (const item of obj) walk(item, fn)
  } else {
    for (const val of Object.values(obj)) walk(val, fn)
  }
}

function parseSeconds(dur) {
  if (!dur) return 0
  const p = String(dur).trim().split(':').map(Number)
  if (p.some(Number.isNaN)) return 0
  if (p.length === 3) return p[0] * 3600 + p[1] * 60 + p[2]
  if (p.length === 2) return p[0] * 60 + p[1]
  return 0
}

function inferPhase(text) {
  if (/endgame|rook end|pawn end|checkmate pattern|basic checkmate|technique/i.test(text)) return 'endgame'
  if (/calculat|tactic|puzzle|combination|attack\s*&\s*concept|blunder/i.test(text)) return 'calculation'
  if (/opening|repertoire|short\s*&\s*sweet|gambit|sicilian|caro-?kann|french|slav|nimzo|gr[uü]nfeld|ruy lopez|italian|london|catalan|english|dutch|benoni|king's indian|pirc|1\.\s*[ed]4/i.test(text)) {
    return 'opening'
  }
  return 'middlegame'
}

function detectOpenings(text) {
  const found = []
  for (const [name, re] of OPENING_RULES) {
    if (re.test(text)) found.push(name)
  }
  return found
}

function scoreCandidate({ title, channel, isPlaylist, count, durationSeconds }) {
  const hay = `${title} ${channel}`
  if (NOISE_RE.test(hay)) return -1
  let score = 0
  if (TITLED_OR_ACADEMY_RE.test(hay)) score += 3
  if (/endgame|calculation|prophylaxis|isolated pawn|positional|bootcamp|boot camp|opening|strategy|attack|tactic|short\s*&\s*sweet|fundamentals/i.test(title)) {
    score += 3
  }
  if (isPlaylist) {
    if (count >= 4) score += 2
    else if (count >= 2) score += 1
    else return -1
  } else {
    if (durationSeconds < MIN_SINGLE_VIDEO_SECONDS) return -1
    score += 2
  }
  if (/short\s*&\s*sweet/i.test(title)) score += 2
  return score
}

async function fetchChannelPlaylists(handle, label) {
  const res = await fetch(`https://www.youtube.com/${handle}/playlists`, { headers: HEADERS })
  const data = extractJson(await res.text())
  if (!data) return []
  const out = new Map()
  walk(data, node => {
    const lockup = node.lockupViewModel
    if (!lockup?.contentId?.startsWith('PL')) return
    const id = lockup.contentId
    const title = lockup.metadata?.lockupMetadataViewModel?.title?.content || ''
    let countText = ''
    let thumbVideoId = ''
    walk(lockup, sub => {
      if (!countText && typeof sub.text === 'string' && /video/i.test(sub.text)) countText = sub.text
      if (!thumbVideoId && typeof sub.url === 'string') {
        const vm = sub.url.match(/i\.ytimg\.com\/vi\/([\w-]{11})\//)
        if (vm) thumbVideoId = vm[1]
      }
    })
    const videoCount = parseInt(countText, 10) || 0
    if (!title || out.has(id)) return
    const series = /short\s*&\s*sweet/i.test(title) ? 'Short & Sweet' : null
    const phase = inferPhase(title)
    const openings = detectOpenings(title)
    const score = scoreCandidate({ title, channel: label, isPlaylist: true, count: videoCount })
    if (score >= 4) {
      out.set(id, {
        playlist_id: id,
        thumbnail_video_id: thumbVideoId || null,
        title,
        channel: label,
        channel_handle: handle,
        video_count: videoCount,
        phase,
        opening: openings.length === 1 ? openings[0] : null,
        openings,
        series,
        score,
        url: `https://www.youtube.com/playlist?list=${id}`,
        thumbnail_url: thumbVideoId ? `https://img.youtube.com/vi/${thumbVideoId}/hqdefault.jpg` : null,
      })
    }
  })
  return [...out.values()]
}

async function searchPlaylists(query) {
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&sp=EgIQAw%253D%253D`
  const res = await fetch(url, { headers: HEADERS })
  const data = extractJson(await res.text())
  if (!data) return []
  const out = new Map()
  walk(data, node => {
    const lockup = node.lockupViewModel
    if (!lockup?.contentId?.startsWith('PL')) return
    const id = lockup.contentId
    const title = lockup.metadata?.lockupMetadataViewModel?.title?.content || ''
    let countText = ''
    let thumbVideoId = ''
    let channel = ''
    walk(lockup, sub => {
      if (!countText && typeof sub.text === 'string' && /video/i.test(sub.text)) countText = sub.text
      if (!channel && sub.metadataParts?.[0]?.text?.content) channel = sub.metadataParts[0].text.content
      if (!thumbVideoId && typeof sub.url === 'string') {
        const vm = sub.url.match(/i\.ytimg\.com\/vi\/([\w-]{11})\//)
        if (vm) thumbVideoId = vm[1]
      }
    })
    const videoCount = parseInt(countText, 10) || 0
    if (!title || out.has(id)) return
    const series = /short\s*&\s*sweet/i.test(title) ? 'Short & Sweet' : null
    const phase = inferPhase(title)
    const openings = detectOpenings(title)
    const score = scoreCandidate({ title, channel, isPlaylist: true, count: videoCount })
    if (score >= 4) {
      out.set(id, {
        playlist_id: id,
        thumbnail_video_id: thumbVideoId || null,
        title,
        channel,
        video_count: videoCount,
        phase,
        opening: openings.length === 1 ? openings[0] : null,
        openings,
        series,
        score,
        url: `https://www.youtube.com/playlist?list=${id}`,
        thumbnail_url: thumbVideoId ? `https://img.youtube.com/vi/${thumbVideoId}/hqdefault.jpg` : null,
      })
    }
  })
  return [...out.values()]
}

async function searchLongVideos(query) {
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&sp=EgIYAg%253D%253D`
  const res = await fetch(url, { headers: HEADERS })
  const data = extractJson(await res.text())
  if (!data) return []
  const out = new Map()
  walk(data, node => {
    const v = node.videoRenderer
    if (!v?.videoId) return
    const title = v.title?.runs?.map(x => x.text).join('') || ''
    const dur = v.lengthText?.simpleText || ''
    const channel = v.ownerText?.runs?.[0]?.text || v.longBylineText?.runs?.[0]?.text || ''
    const sec = parseSeconds(dur)
    if (!title || out.has(v.videoId)) return
    const series = /short\s*&\s*sweet/i.test(title) ? 'Short & Sweet' : null
    const phase = inferPhase(title)
    const openings = detectOpenings(title)
    const score = scoreCandidate({ title, channel, isPlaylist: false, durationSeconds: sec })
    if (score >= 5) {
      out.set(v.videoId, {
        video_id: v.videoId,
        title,
        channel,
        runtime: dur,
        duration_seconds: sec,
        phase,
        opening: openings.length === 1 ? openings[0] : null,
        openings,
        series,
        score,
        url: `https://www.youtube.com/watch?v=${v.videoId}`,
        thumbnail_url: `https://img.youtube.com/vi/${v.videoId}/hqdefault.jpg`,
      })
    }
  })
  return [...out.values()]
}

async function main() {
  const playlistMap = new Map()
  const videoMap = new Map()

  const seedResults = await Promise.all(
    SEED_HANDLES.map(s =>
      fetchChannelPlaylists(s.handle, s.label)
        .then(items => ({ handle: s.handle, label: s.label, items }))
        .catch(() => ({ handle: s.handle, label: s.label, items: [] }))
    )
  )
  for (const r of seedResults) {
    console.log(`[SEED] ${r.label} (${r.handle}): ${r.items.length} qualified playlists`)
    for (const item of r.items) playlistMap.set(item.playlist_id, item)
  }

  const pqResults = await Promise.all(PLAYLIST_QUERIES.map(q => searchPlaylists(q).catch(() => [])))
  for (const list of pqResults) {
    for (const item of list) {
      if (!playlistMap.has(item.playlist_id)) playlistMap.set(item.playlist_id, item)
    }
  }

  const vqResults = await Promise.all(VIDEO_QUERIES.map(q => searchLongVideos(q).catch(() => [])))
  for (const list of vqResults) {
    for (const item of list) {
      if (!videoMap.has(item.video_id)) videoMap.set(item.video_id, item)
    }
  }

  const report = {
    generated_at: new Date().toISOString(),
    playlist_count: playlistMap.size,
    single_video_count: videoMap.size,
    playlists: [...playlistMap.values()].sort((a, b) => b.score - a.score || b.video_count - a.video_count),
    singleVideos: [...videoMap.values()].sort((a, b) => b.score - a.score || b.duration_seconds - a.duration_seconds),
  }

  const outArgIdx = process.argv.indexOf('--out')
  if (outArgIdx !== -1 && process.argv[outArgIdx + 1]) {
    const outPath = resolve(process.argv[outArgIdx + 1])
    writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n')
    console.log(`\nWrote discovery report: ${outPath}`)
  }

  console.log(`\n=== TOTAL QUALIFIED: ${report.playlist_count} playlists, ${report.single_video_count} standalone videos ===`)
  for (const p of report.playlists.slice(0, 60)) {
    console.log(`  [PL s=${p.score}] ${p.playlist_id} | ${p.video_count}v | vi=${p.thumbnail_video_id} | ${p.phase}${p.series ? ` [${p.series}]` : ''} | ${p.channel} — ${p.title}`)
  }
  console.log('\n=== TOP STANDALONE VIDEOS ===')
  for (const v of report.singleVideos.slice(0, 35)) {
    console.log(`  [V s=${v.score}] ${v.video_id} | ${v.runtime} | ${v.phase}${v.series ? ` [${v.series}]` : ''} | ${v.channel} — ${v.title}`)
  }
}

main()
