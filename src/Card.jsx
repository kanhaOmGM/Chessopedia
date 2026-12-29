import { useState } from 'react'
import { STATUS, extractVideoId } from './lib'
import { formatDuration, getItemCategories, ytThumb } from './library'

const STATUS_TAG = {
  in_progress: 'tag-warning',
  completed: 'tag-success',
}

export default function Card({ r, status, onStatus, showRating = false }) {
  const isPlaylist = r.resource_type === 'playlist'
  const videoId = r.thumbnail_video_id || r.video_id || extractVideoId(r.url)
  const initialSrc = r.thumbnail_url || (videoId ? ytThumb(videoId) : '')
  const [imgSrc, setImgSrc] = useState(initialSrc)

  const badgeText = isPlaylist
    ? `${r.video_count} ${r.video_count === 1 ? 'video' : 'videos'}`
    : r.runtime_label || (r.duration_seconds ? formatDuration(r.duration_seconds) : '')

  const categories = getItemCategories(r)

  const handleImgError = () => {
    if (videoId && imgSrc.includes('hqdefault.jpg')) {
      setImgSrc(`https://img.youtube.com/vi/${videoId}/mqdefault.jpg`)
    }
  }

  return (
    <article className="video-card">
      <a
        href={r.url}
        target="_blank"
        rel="noopener noreferrer"
        className="thumb-frame"
        aria-label={`${isPlaylist ? 'Watch playlist' : 'Watch'}: ${r.title}`}
      >
        {imgSrc && (
          <img
            src={imgSrc}
            alt={r.title}
            loading="lazy"
            onError={handleImgError}
            className="size-full object-cover"
          />
        )}
        {badgeText && <span className="thumb-badge">{badgeText}</span>}
      </a>

      <div className="flex flex-1 flex-col gap-2 p-2.5">
        <div className="space-y-0.5">
          <h2 className="line-clamp-2 text-[14px] font-semibold leading-snug text-ink-strong">
            <a
              href={r.url}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-primary"
            >
              {r.title}
            </a>
          </h2>
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-[12px] text-mute">
              {r.instructor && r.channel && r.instructor !== r.channel
                ? `${r.instructor} · ${r.channel}`
                : r.channel || r.instructor || r.creator_or_author}
            </p>
            <span className="shrink-0 rounded-[3px] border border-success/45 bg-success/12 px-1.5 py-px text-[10px] font-semibold uppercase tracking-[0.04em] text-[#8dc745]">
              Free
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {categories.slice(0, 3).map(cat => (
            <span key={cat} className="tag">
              {cat}
            </span>
          ))}
          {r.series && <span className="tag tag-primary">{r.series}</span>}
          {r.opening && <span className="tag tag-warning">{r.opening}</span>}
          {showRating && <span className="tag tag-primary tabular">{r.rating_band}</span>}
          {r.eco_code && <span className="tag tabular text-mute">ECO {r.eco_code}</span>}
          {STATUS_TAG[status] && (
            <span className={`tag ${STATUS_TAG[status]}`}>{STATUS[status]}</span>
          )}
        </div>

        <div className="mt-auto flex items-center gap-1.5 border-t border-[#322f2b] pt-2">
          <a
            className={isPlaylist ? 'btn-lichess-green shrink-0' : 'btn-lichess-primary shrink-0'}
            href={r.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            {isPlaylist ? 'Watch Playlist' : 'Watch'}
          </a>
          <select
            className="field min-w-0 flex-1"
            aria-label={`Progress for ${r.title}`}
            value={status}
            onChange={e => onStatus(r.id, e.target.value)}
          >
            {Object.entries(STATUS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </div>
      </div>
    </article>
  )
}
