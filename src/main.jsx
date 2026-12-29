import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import Card from './Card'
import KnightIcon from './KnightIcon'
import Submit from './Submit'
import { db, TITLE, CATEGORIES, BANDS, hasCategory, matches } from './lib'
import {
  library as curatedLibrary,
  isEligibleSingleVideo,
  groupByOpening,
  getInstructors,
  getChannels,
} from './library'
import { useProgress } from './useProgress'

const PAGE_STEP = 48
const CLUB_PREVIEW_LIMIT = 8

function SearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  )
}

function PlusIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

function App() {
  const [path, setPath] = useState(location.pathname)
  const [all, setAll] = useState(db ? [] : curatedLibrary)
  const [note, setNote] = useState(db ? 'Loading…' : '')
  const [category, setCategory] = useState('')
  const [selectedOpening, setSelectedOpening] = useState('')
  const [format, setFormat] = useState('')
  const [seriesOnly, setSeriesOnly] = useState('')
  const [channel, setChannel] = useState('')
  const [instructor, setInstructor] = useState('')
  const [q, setQ] = useState('')
  const [visibleCount, setVisibleCount] = useState(PAGE_STEP)
  const [band, setBand] = useState(BANDS[0])
  const [ladderVisible, setLadderVisible] = useState(PAGE_STEP)
  const searchRef = useRef(null)
  const p = useProgress()

  useEffect(() => {
    document.title = TITLE
    const pop = () => setPath(location.pathname)
    addEventListener('popstate', pop)
    db?.from('resources')
      .select('*')
      .eq('is_approved', true)
      .order('created_at')
      .then(({ data, error }) => {
        if (error) {
          setAll(curatedLibrary)
          setNote('The library could not load, so curated entries are shown.')
        } else {
          const filtered = data.filter(r =>
            r.resource_type === 'playlist'
              ? true
              : r.resource_type === 'single_video' && isEligibleSingleVideo(r)
          )
          setAll(filtered)
          setNote('')
        }
      })
    return () => removeEventListener('popstate', pop)
  }, [])

  // Reset pagination when filters change
  useEffect(() => {
    setVisibleCount(PAGE_STEP)
  }, [category, selectedOpening, format, seriesOnly, channel, instructor, q])

  useEffect(() => {
    setLadderVisible(PAGE_STEP)
  }, [band])

  const go = to => {
    history.pushState(null, '', to)
    setPath(to)
    window.scrollTo({ top: 0 })
  }

  const focusSearch = () => {
    if (path !== '/') {
      go('/')
      setTimeout(() => searchRef.current?.focus(), 40)
    } else {
      searchRef.current?.focus()
    }
  }

  const status = id => p.items[id]?.status || 'not_started'
  const isLadder = path === '/ladder'
  const isSubmit = path === '/submit'
  const isVideos = !isLadder && !isSubmit

  const channels = useMemo(() => getChannels(all), [all])
  const instructors = useMemo(() => getInstructors(all), [all])

  const baseFiltered = useMemo(
    () =>
      all.filter(r => {
        if (format && r.resource_type !== format) return false
        if (seriesOnly && r.series !== seriesOnly) return false
        if (channel && r.channel !== channel) return false
        if (instructor && r.instructor !== instructor) return false
        return matches(r, q)
      }),
    [all, format, seriesOnly, channel, instructor, q]
  )

  const filteredVideos = useMemo(
    () => baseFiltered.filter(r => hasCategory(r, category)),
    [baseFiltered, category]
  )

  const isOpeningTab = category === 'Opening'
  const openingClubs = useMemo(() => groupByOpening(baseFiltered), [baseFiltered])
  const visibleClubs = selectedOpening
    ? openingClubs.filter(c => c.name === selectedOpening)
    : openingClubs

  const ladderItems = useMemo(() => all.filter(r => r.rating_band === band), [all, band])
  const ladderDone = ladderItems.filter(r => status(r.id) === 'completed').length
  const ladderPct = ladderItems.length ? Math.round((ladderDone / ladderItems.length) * 100) : 0

  const hasFilter = Boolean(
    category || selectedOpening || format || seriesOnly || channel || instructor || q.trim()
  )

  const clearFilters = () => {
    setCategory('')
    setSelectedOpening('')
    setFormat('')
    setSeriesOnly('')
    setChannel('')
    setInstructor('')
    setQ('')
  }

  return (
    <div className="min-h-screen bg-bg text-ink">
      {/* Minimalist Single-Line Fixed Top Navigation */}
      <header className="topbar">
        <div className="mx-auto flex h-full max-w-[1320px] items-center justify-between gap-2 px-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-2 sm:gap-5">
            <button
              type="button"
              onClick={() => go('/')}
              className="flex shrink-0 cursor-pointer items-center gap-2 bg-transparent py-1 text-[19px] font-bold tracking-tight text-ink-strong"
              aria-label={`${TITLE} home`}
            >
              <KnightIcon size={22} className="text-ink-strong" />
              <span>
                {TITLE === 'Chessopedia' ? (
                  <>
                    Chess<span className="font-normal text-ink">opedia</span>
                  </>
                ) : (
                  TITLE
                )}
              </span>
            </button>

            <nav aria-label="Primary" className="flex items-center overflow-x-auto">
              {[
                ['/', 'Videos', isVideos],
                ['/ladder', 'Rating Ladder', isLadder],
                ['/submit', 'Suggest', isSubmit],
              ].map(([to, label, active]) => (
                <button
                  key={to}
                  type="button"
                  onClick={() => go(to)}
                  aria-current={active ? 'page' : undefined}
                  className={`topbar-link ${active ? 'topbar-link-active' : ''}`}
                >
                  {label}
                </button>
              ))}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              className="btn-icon"
              title="Search videos"
              aria-label="Search videos"
              onClick={focusSearch}
            >
              <SearchIcon />
            </button>
            <button
              type="button"
              className="btn-icon hidden sm:inline-flex"
              title="Suggest"
              aria-label="Suggest"
              onClick={() => go('/submit')}
            >
              <PlusIcon />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1320px] px-3 pb-16 pt-[66px] sm:px-4">
        {isSubmit ? (
          <Submit />
        ) : isLadder ? (
          <div className="space-y-4">
            <section className="panel">
              <div className="panel-header">
                <span>Rating Ladder</span>
                <span className="tabular text-[12px] font-semibold text-ink">
                  {ladderDone} / {ladderItems.length} completed
                </span>
              </div>

              <div className="subnav-bar px-2" role="tablist" aria-label="Rating bands">
                {BANDS.map(b => (
                  <button
                    key={b}
                    type="button"
                    role="tab"
                    aria-selected={band === b}
                    onClick={() => setBand(b)}
                    className={`subnav-tab tabular ${band === b ? 'subnav-tab-active' : ''}`}
                  >
                    {b}
                  </button>
                ))}
              </div>

              <div className="grid gap-3 p-3.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-mute">
                      <strong className="tabular text-ink-strong">{band}</strong> progress
                    </span>
                    <span className="tabular font-semibold text-ink-strong">{ladderPct}%</span>
                  </div>
                  <div
                    className="lichess-progress"
                    role="progressbar"
                    aria-valuenow={ladderDone}
                    aria-valuemin={0}
                    aria-valuemax={ladderItems.length || 1}
                    aria-label={`${band} progress`}
                  >
                    <div className="lichess-progress-fill" style={{ width: `${ladderPct}%` }} />
                  </div>
                </div>
                <button type="button" className="btn-lichess shrink-0" onClick={() => go('/')}>
                  All Videos
                </button>
              </div>
            </section>

            {note && <p className="text-[13px] text-mute">{note}</p>}

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {ladderItems.slice(0, ladderVisible).map(r => (
                <Card key={r.id} r={r} status={status(r.id)} onStatus={p.setStatus} />
              ))}
            </div>

            {ladderVisible < ladderItems.length && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  className="btn-lichess"
                  onClick={() => setLadderVisible(n => n + PAGE_STEP)}
                >
                  Show more ({ladderItems.length - ladderVisible} remaining)
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {/* Compact Guide Banner */}
            <section className="panel space-y-0.5 px-4 py-3">
              <h1 className="text-[16px] font-semibold leading-tight text-ink-strong">
                Your Guide to Free Chess Resources on YouTube
              </h1>
              <p className="text-[13px] text-mute">
                Curated playlists and full lectures from Grandmaster coaches and top chess channels on YouTube, organized by opening, theme, and rating level.
              </p>
            </section>

            {/* Sub-Navigation Category Filter Tabs (no subscripts) */}
            <div className="panel">
              <div className="subnav-bar px-2" role="tablist" aria-label="Filter by category">
                <button
                  type="button"
                  role="tab"
                  aria-selected={category === ''}
                  onClick={() => {
                    setCategory('')
                    setSelectedOpening('')
                  }}
                  className={`subnav-tab ${category === '' ? 'subnav-tab-active' : ''}`}
                >
                  All
                </button>
                {CATEGORIES.map(cat => (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={category === cat}
                    onClick={() => {
                      setCategory(cat)
                      if (cat !== 'Opening') setSelectedOpening('')
                    }}
                    className={`subnav-tab ${category === cat ? 'subnav-tab-active' : ''}`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="flex flex-col gap-2 p-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    ['', 'All'],
                    ['playlist', 'Playlists'],
                    ['single_video', 'Videos'],
                  ].map(([val, label]) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => {
                        setFormat(val)
                        if (val === '') setSeriesOnly('')
                      }}
                      className={`btn-lichess ${format === val && !seriesOnly ? 'btn-lichess-active' : ''}`}
                    >
                      {label}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() =>
                      setSeriesOnly(prev => (prev === 'Short & Sweet' ? '' : 'Short & Sweet'))
                    }
                    className={`btn-lichess ${seriesOnly === 'Short & Sweet' ? 'btn-lichess-active' : ''}`}
                  >
                    Short & Sweet
                  </button>
                </div>

                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_minmax(0,1.4fr)_auto]">
                  <select
                    className="field"
                    aria-label="Filter by channel"
                    value={channel}
                    onChange={e => setChannel(e.target.value)}
                  >
                    <option value="">All channels</option>
                    {channels.map(ch => (
                      <option key={ch} value={ch}>
                        {ch}
                      </option>
                    ))}
                  </select>

                  <select
                    className="field"
                    aria-label="Filter by instructor"
                    value={instructor}
                    onChange={e => setInstructor(e.target.value)}
                  >
                    <option value="">All instructors</option>
                    {instructors.map(name => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>

                  <input
                    ref={searchRef}
                    className="field"
                    type="search"
                    aria-label="Search library"
                    placeholder="Search title, GM, channel, opening, or ECO"
                    value={q}
                    onChange={e => setQ(e.target.value)}
                  />

                  {hasFilter && (
                    <button type="button" className="btn-lichess shrink-0" onClick={clearFilters}>
                      Clear
                    </button>
                  )}
                </div>
              </div>
            </div>

            {note && <p className="text-[13px] text-mute">{note}</p>}

            {/* Opening Clubs View (Grouped Across All Channels) */}
            {isOpeningTab ? (
              <div className="space-y-4">
                <section className="panel p-2.5" aria-label="Opening clubs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedOpening('')}
                      className={`btn-lichess ${selectedOpening === '' ? 'btn-lichess-active' : ''}`}
                    >
                      All Openings
                    </button>
                    {openingClubs.map(club => (
                      <button
                        key={club.name}
                        type="button"
                        onClick={() =>
                          setSelectedOpening(prev => (prev === club.name ? '' : club.name))
                        }
                        className={`btn-lichess ${selectedOpening === club.name ? 'btn-lichess-active' : ''}`}
                      >
                        {club.name}
                      </button>
                    ))}
                  </div>
                </section>

                {visibleClubs.length > 0 ? (
                  visibleClubs.map(club => {
                    const isFocused = selectedOpening === club.name
                    const shownItems = isFocused
                      ? club.items
                      : club.items.slice(0, CLUB_PREVIEW_LIMIT)
                    return (
                      <section key={club.name} className="space-y-2.5">
                        <div className="panel flex items-center justify-between gap-2 px-3.5 py-2">
                          <h2 className="text-[13px] font-semibold uppercase tracking-[0.04em] text-ink-strong">
                            {club.name}
                          </h2>
                          <div className="flex items-center gap-2">
                            <span className="tabular text-[12px] text-mute">
                              {club.items.length} {club.items.length === 1 ? 'item' : 'items'}
                            </span>
                            {isFocused ? (
                              <button
                                type="button"
                                className="btn-lichess h-[28px] px-2.5"
                                onClick={() => setSelectedOpening('')}
                              >
                                Show All Clubs
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="btn-lichess h-[28px] px-2.5"
                                onClick={() => setSelectedOpening(club.name)}
                              >
                                {club.items.length > CLUB_PREVIEW_LIMIT
                                  ? `View All ${club.items.length}`
                                  : 'Focus'}
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                          {shownItems.map(r => (
                            <Card
                              key={`${club.name}-${r.id}`}
                              r={r}
                              status={status(r.id)}
                              onStatus={p.setStatus}
                            />
                          ))}
                        </div>
                      </section>
                    )
                  })
                ) : (
                  !note && (
                    <div className="panel flex flex-col items-start gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-[14px] text-mute">
                        No matching opening clubs. Clear a filter or try another search term.
                      </p>
                      <button type="button" className="btn-lichess" onClick={clearFilters}>
                        Reset filters
                      </button>
                    </div>
                  )
                )}
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between text-[12px] text-mute">
                  <span className="tabular">
                    Showing {Math.min(visibleCount, filteredVideos.length)} of{' '}
                    {filteredVideos.length} free {filteredVideos.length === 1 ? 'item' : 'items'}
                  </span>
                </div>

                {/* Dense 3–4 Column Thumbnail Grid */}
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {filteredVideos.slice(0, visibleCount).map(r => (
                    <Card key={r.id} r={r} status={status(r.id)} onStatus={p.setStatus} />
                  ))}
                </div>

                {visibleCount < filteredVideos.length && (
                  <div className="flex justify-center pt-2">
                    <button
                      type="button"
                      className="btn-lichess"
                      onClick={() => setVisibleCount(n => n + PAGE_STEP)}
                    >
                      Show more ({filteredVideos.length - visibleCount} remaining)
                    </button>
                  </div>
                )}

                {!note && !filteredVideos.length && (
                  <div className="panel flex flex-col items-start gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-[14px] text-mute">
                      No matching videos or playlists. Clear a filter or try another search term.
                    </p>
                    <button type="button" className="btn-lichess" onClick={clearFilters}>
                      Reset filters
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </main>
    </div>
  )
}

createRoot(document.getElementById('root')).render(<App />)
