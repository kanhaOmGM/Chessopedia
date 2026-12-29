import { useEffect, useState } from 'react'
import { day } from './lib'

const KEY = 'sc-progress'
const load = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {}
  } catch {
    return {}
  }
}

export function useProgress() {
  const [data, setData] = useState(() => ({ items: {}, days: [], ...load() }))

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(data))
    } catch {}
  }, [data])

  const setStatus = (id, status) => {
    const at = new Date().toISOString()
    setData(d => ({
      items: { ...d.items, [id]: { status, at } },
      days: [...new Set([...d.days, day()])],
    }))
  }

  return { ...data, setStatus }
}
