import { createClient } from '@supabase/supabase-js'

const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key, VITE_APP_TITLE } = import.meta.env

export const TITLE = VITE_APP_TITLE || 'Chessopedia'
export const db = url && key ? createClient(url, key) : null

export const TYPES = {
  playlist: 'Playlists',
  single_video: 'Videos',
}

export const CATEGORIES = [
  'Opening',
  'Middlegame',
  'Endgame',
  'Tactics & Calculation',
  'Checkmate Patterns',
  'Positional Play',
]

export const PHASES = {
  opening: 'Opening',
  middlegame: 'Middlegame',
  endgame: 'Endgame',
  calculation: 'Tactics & Calculation',
}

export const BANDS = ['<1000', '1000-1400', '1400-1800', '1800+']

export const STATUS = {
  not_started: 'Not started',
  in_progress: 'In progress',
  completed: 'Completed',
}

export const SOURCES = {
  stl: 'Saint Louis Chess Club',
  gm: 'Grandmaster Channels',
  community: 'Community & Training',
  chessable: 'Chessable',
}

export function extractVideoId(videoUrl) {
  return videoUrl?.match(/(?:v=|youtu\.be\/)([\w-]{11})/)?.[1] || null
}

export function isPurePositionalPlay(item) {
  if (item.positional_middlegame_study === true) return true
  if (item.opening) return false
  if (Array.isArray(item.openings) && item.openings.length > 0) return false
  const cats = Array.isArray(item.categories) ? item.categories : []
  if (cats.includes('Opening') || cats.includes('Endgame')) return false
  if (item.category === 'Opening' || item.category === 'Endgame') return false
  if (item.phase === 'opening' || item.phase === 'endgame') return false
  return true
}

export function hasCategory(item, category) {
  if (!category) return true
  const matchesCat =
    Array.isArray(item.categories) && item.categories.length
      ? item.categories.includes(category)
      : PHASES[item.phase] === category
  if (!matchesCat) return false
  // Defensive UI guardrail: never let Opening or Endgame items appear in Positional Play
  if (category === 'Positional Play') return isPurePositionalPlay(item)
  return true
}

export function matches(item, q) {
  q = q.trim().toLowerCase()
  if (!q) return true
  if (/^[a-e]\d\d$/.test(q) && item.eco_code) {
    const [a, b = a] = item.eco_code.toLowerCase().split('-')
    if (q >= a && q <= b) return true
  }
  return [
    item.title,
    item.instructor,
    item.channel || item.creator_or_author,
    item.channel_handle,
    item.description,
    item.source_playlist_title,
    item.eco_code,
    item.opening,
    item.series,
    ...(Array.isArray(item.openings) ? item.openings : []),
    ...(Array.isArray(item.categories) ? item.categories : []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .includes(q)
}

// local calendar day, not UTC
export const day = (d = new Date()) => d.toLocaleDateString('en-CA')
