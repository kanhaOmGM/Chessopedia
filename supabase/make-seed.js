import { writeFileSync } from 'node:fs'
import { library } from '../src/library.js'

const cols = [
  'id',
  'title',
  'channel',
  'channel_handle',
  'instructor',
  'source',
  'series',
  'url',
  'resource_type',
  'phase',
  'categories',
  'from_playlist',
  'opening',
  'openings',
  'rating_band',
  'playlist_id',
  'video_id',
  'thumbnail_url',
  'duration_seconds',
  'video_count',
  'eco_code',
  'description',
]

const q = v => {
  if (v == null) return 'null'
  if (typeof v === 'boolean') return v ? 'true' : 'false'
  if (Array.isArray(v)) {
    return v.length ? `array[${v.map(s => q(s)).join(',')}]::text[]` : `'{}'::text[]`
  }
  return `'${String(v).replaceAll("'", "''")}'`
}

writeFileSync(
  new URL('./seed.sql', import.meta.url),
  `insert into public.resources (${cols.join(',')}) values\n` +
    library.map(r => `(${cols.map(c => q(r[c])).join(',')})`).join(',\n') +
    '\non conflict (id) do nothing;\n'
)
console.log(`Wrote ${library.length} curated rows to supabase/seed.sql`)
