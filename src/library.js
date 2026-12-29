import libraryData from './libraryData.json' with { type: 'json' }

// Enforced strictly in code for standalone single videos — never exposed in UI labels or copy.
const MIN_SINGLE_VIDEO_SECONDS = 40 * 60

export const OPENING_CLUBS = [
  'Slav Defense',
  'Sicilian Defense',
  'Caro-Kann Defense',
  'French Defense',
  'Ruy Lopez',
  'Italian Game',
  "Queen's Gambit",
  "King's Indian Defense",
  'Nimzo-Indian Defense',
  'Grünfeld Defense',
  'London System',
  'Catalan Opening',
  'English Opening',
  'Dutch Defense',
  'Benoni Defense',
  'Pirc / Modern Defense',
]

export const MULTI_OPENING_CLUB = 'General & Multi-Opening'

export const ytThumb = videoId => `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`

export function parseDurationSeconds(runtime) {
  if (!runtime) return 0
  const parts = String(runtime).trim().split(':').map(Number)
  if (parts.some(Number.isNaN)) return 0
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2]
  if (parts.length === 2) return parts[0] * 60 + parts[1]
  return parts[0] || 0
}

export function formatDuration(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
  return `${m}:${String(sec).padStart(2, '0')}`
}

export const isEligibleSingleVideo = v => {
  // Individual lessons unpacked from GM / club playlists keep their real duration.
  if (v.from_playlist) return true
  const seconds = v.duration_seconds ?? parseDurationSeconds(v.runtime)
  return seconds >= MIN_SINGLE_VIDEO_SECONDS
}

export function getItemOpenings(item) {
  const set = new Set()
  if (Array.isArray(item.openings)) {
    for (const o of item.openings) if (o) set.add(o)
  }
  if (item.opening) set.add(item.opening)
  return [...set]
}

export function getItemCategories(item) {
  if (Array.isArray(item.categories) && item.categories.length) {
    return [...new Set(item.categories)]
  }
  const map = {
    opening: 'Opening',
    middlegame: 'Middlegame',
    endgame: 'Endgame',
    calculation: 'Tactics & Calculation',
  }
  return [map[item.phase] || 'Middlegame']
}

/**
 * Clubs all playlists and individual lessons across every channel into
 * unified opening buckets. Cross-lists multi-opening items under every
 * opening they teach, and collects broad repertoire series under
 * MULTI_OPENING_CLUB.
 */
export function groupByOpening(items) {
  const buckets = new Map()
  const add = (club, item) => {
    if (!buckets.has(club)) buckets.set(club, [])
    const arr = buckets.get(club)
    if (!arr.some(x => x.id === item.id)) arr.push(item)
  }

  for (const item of items) {
    const ops = getItemOpenings(item)
    const cats = getItemCategories(item)
    if (ops.length > 0) {
      for (const op of ops) add(op, item)
    } else if (cats.includes('Opening')) {
      add(MULTI_OPENING_CLUB, item)
    }
  }

  const ordered = []
  for (const club of [...OPENING_CLUBS, MULTI_OPENING_CLUB]) {
    const group = buckets.get(club)
    if (group?.length) {
      ordered.push({ name: club, items: group })
      buckets.delete(club)
    }
  }
  for (const [name, group] of buckets.entries()) {
    if (group.length) ordered.push({ name, items: group })
  }
  return ordered
}

export function getOpeningClubNames(items) {
  return groupByOpening(items).map(g => g.name)
}

export function getShortAndSweet(items) {
  return items.filter(item => item.series === 'Short & Sweet')
}

export function getInstructors(items) {
  const counts = new Map()
  for (const item of items) {
    const name = (item.instructor || '').trim()
    if (!name) continue
    counts.set(name, (counts.get(name) || 0) + 1)
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([name]) => name)
}

export function getChannels(items) {
  const counts = new Map()
  for (const item of items) {
    const name = (item.channel || '').trim()
    if (!name) continue
    counts.set(name, (counts.get(name) || 0) + 1)
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([name]) => name)
}

export const playlists = libraryData.playlists.map(p => ({
  ...p,
  resource_type: 'playlist',
  creator_or_author: p.instructor || p.channel,
  url: p.url || `https://www.youtube.com/playlist?list=${p.playlist_id}`,
  thumbnail_url: p.thumbnail_url || ytThumb(p.thumbnail_video_id),
  duration_seconds: null,
  duration_minutes: null,
  runtime_label: null,
  opening: p.opening ?? null,
  openings: getItemOpenings(p),
  categories: getItemCategories(p),
  series: p.series ?? null,
  channel_handle: p.channel_handle ?? null,
  from_playlist: false,
  is_free: true,
}))

export const singleVideos = libraryData.singleVideos
  .map(v => {
    const duration_seconds = v.duration_seconds ?? parseDurationSeconds(v.runtime)
    return {
      ...v,
      resource_type: 'single_video',
      creator_or_author: v.instructor || v.channel,
      url: v.url || `https://www.youtube.com/watch?v=${v.video_id}`,
      thumbnail_url: v.thumbnail_url || ytThumb(v.video_id),
      duration_seconds,
      duration_minutes: Math.floor(duration_seconds / 60),
      runtime_label: v.runtime || formatDuration(duration_seconds),
      video_count: null,
      opening: v.opening ?? null,
      openings: getItemOpenings(v),
      categories: getItemCategories(v),
      series: v.series ?? null,
      channel_handle: v.channel_handle ?? null,
      from_playlist: Boolean(v.from_playlist),
      is_free: true,
    }
  })
  .filter(isEligibleSingleVideo)

export const archivedMegaPlaylists = libraryData.archivedMegaPlaylists || []
export const library = [...playlists, ...singleVideos]
