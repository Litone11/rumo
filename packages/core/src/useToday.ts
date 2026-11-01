import { useEffect, useState } from 'react'
import { addDays, startOfDay } from './dates'

/** Today's date at midnight, refreshed when the day rolls over. */
export function useToday() {
  const [today, setToday] = useState(() => startOfDay(new Date()))

  useEffect(() => {
    const msUntilTomorrow = addDays(today, 1).getTime() - Date.now() + 1000
    const timer = window.setTimeout(() => setToday(startOfDay(new Date())), msUntilTomorrow)
    return () => window.clearTimeout(timer)
  }, [today])

  return today
}
