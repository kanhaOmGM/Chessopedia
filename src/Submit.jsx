import { useState } from 'react'
import { db, PHASES, BANDS, extractVideoId } from './lib'
import { ytThumb } from './library'

const MIN_LECTURE_MINUTES = 40

function validate(f) {
  if (f.title.trim().length < 3 || !f.channel.trim()) {
    return 'Add a title and a channel or Grandmaster name.'
  }
  let u
  try {
    u = new URL(f.url)
  } catch {
    return 'Enter a full YouTube link starting with https://'
  }
  if (u.protocol !== 'https:' || !/^(www\.|m\.)?(youtube\.com|youtu\.be)$/.test(u.hostname)) {
    return 'Only https YouTube links are accepted.'
  }
  if (u.pathname.startsWith('/shorts')) {
    return 'Shorts are not accepted.'
  }
  if (f.resource_type === 'playlist') {
    if (!u.searchParams.get('list')) return 'A playlist link must contain “list=”.'
    if (!(Number(f.video_count) >= 2)) return 'A playlist needs at least 2 videos.'
  } else {
    if (!extractVideoId(f.url)) return 'Enter a valid YouTube video link.'
    if (!(Number(f.duration_minutes) >= MIN_LECTURE_MINUTES)) {
      return 'This standalone video does not meet the curation criteria for a full-length lecture.'
    }
  }
  return ''
}

export default function Submit() {
  const empty = {
    title: '',
    channel: '',
    url: '',
    resource_type: 'playlist',
    phase: 'opening',
    rating_band: '1000-1400',
    duration_minutes: '',
    video_count: '',
    eco_code: '',
    description: '',
  }
  const [f, setF] = useState(empty)
  const [msg, setMsg] = useState({ text: '', kind: 'info' })
  const [busy, setBusy] = useState(false)
  const isPlaylist = f.resource_type === 'playlist'

  const input = (name, label, props = {}) => (
    <label className="block text-[13px] font-medium text-ink">
      {label}
      <input
        className="field mt-1"
        value={f[name]}
        onChange={e => setF({ ...f, [name]: e.target.value })}
        {...props}
      />
    </label>
  )

  const select = (name, label, options) => (
    <label className="block text-[13px] font-medium text-ink">
      {label}
      <select
        className="field mt-1"
        value={f[name]}
        onChange={e => setF({ ...f, [name]: e.target.value })}
      >
        {Object.entries(options).map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  )

  const send = async e => {
    e.preventDefault()
    const problem = validate(f)
    if (problem) return setMsg({ text: problem, kind: 'error' })
    if (!db) return setMsg({ text: 'Suggestions are off until Supabase is configured.', kind: 'warn' })

    let parsedUrl
    try {
      parsedUrl = new URL(f.url)
    } catch {
      return setMsg({ text: 'Invalid link.', kind: 'error' })
    }
    const videoId = extractVideoId(f.url)
    const playlistId = isPlaylist ? parsedUrl.searchParams.get('list') : null

    setBusy(true)
    const { error } = await db.from('resources').insert({
      title: f.title.trim(),
      channel: f.channel.trim(),
      url: f.url.trim(),
      resource_type: f.resource_type,
      phase: f.phase,
      rating_band: f.rating_band,
      playlist_id: playlistId,
      video_id: isPlaylist ? null : videoId,
      thumbnail_url: videoId ? ytThumb(videoId) : null,
      duration_seconds: isPlaylist ? null : Number(f.duration_minutes) * 60,
      video_count: isPlaylist ? Number(f.video_count) : null,
      eco_code: f.eco_code.trim().toUpperCase() || null,
      description: f.description.trim(),
      is_approved: false,
    })
    setBusy(false)
    if (error) return setMsg({ text: `Not sent: ${error.message}`, kind: 'error' })
    setF(empty)
    setMsg({ text: 'Sent for review.', kind: 'success' })
  }

  const msgStyle =
    msg.kind === 'error'
      ? 'border-danger/50 bg-danger/12 text-[#f28c8c]'
      : msg.kind === 'success'
        ? 'border-success/50 bg-success/12 text-[#98cc55]'
        : 'border-warning/50 bg-warning/12 text-[#ebb24e]'

  return (
    <section className="panel mx-auto max-w-xl">
      <div className="panel-header">
        <span>Suggest a video or playlist</span>
      </div>

      <form onSubmit={send} noValidate className="space-y-3 p-4">
        <p className="text-[13px] text-mute">
          Share instructive playlists or standalone lectures from Saint Louis Chess Club, Grandmaster channels, or Chessable.
        </p>

        {select('resource_type', 'Format', {
          playlist: 'Playlist',
          single_video: 'Video',
        })}

        {input('title', 'Title', { maxLength: 200, placeholder: 'e.g. Endgame Studies for Beginners' })}
        {input('channel', 'Channel or instructor', { placeholder: 'e.g. Saint Louis Chess Club' })}
        {input('url', 'YouTube link', {
          type: 'url',
          placeholder: isPlaylist
            ? 'https://www.youtube.com/playlist?list=...'
            : 'https://www.youtube.com/watch?v=...',
        })}

        <div className="grid gap-3 sm:grid-cols-2">
          {isPlaylist
            ? input('video_count', 'Number of videos', { type: 'number', min: 2, placeholder: 'e.g. 18' })
            : input('duration_minutes', 'Duration (minutes)', { type: 'number', min: 1, placeholder: 'Exact length' })}
          {select('phase', 'Phase', PHASES)}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {select('rating_band', 'Rating band', Object.fromEntries(BANDS.map(b => [b, b])))}
          {input('eco_code', 'ECO code (optional)', { placeholder: 'e.g. B90-B99' })}
        </div>

        <label className="block text-[13px] font-medium text-ink">
          Description
          <textarea
            className="field mt-1"
            maxLength={600}
            placeholder="Brief summary of the topics covered."
            value={f.description}
            onChange={e => setF({ ...f, description: e.target.value })}
          />
        </label>

        {msg.text && (
          <p role="status" className={`rounded-[3px] border px-3 py-2 text-[13px] ${msgStyle}`}>
            {msg.text}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
          <button
            type="button"
            className="btn-lichess"
            onClick={() => {
              setF(empty)
              setMsg({ text: '', kind: 'info' })
            }}
          >
            Clear
          </button>
          <button className="btn-lichess-green" disabled={busy}>
            {busy ? 'Sending…' : 'Send suggestion'}
          </button>
        </div>
      </form>
    </section>
  )
}
