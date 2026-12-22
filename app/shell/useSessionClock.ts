import { useEffect, useEffectEvent, useState } from 'react'

// Reconcile the persisted deadline after sleep or background throttling.
export function useSessionClock(
  deadline: number | undefined,
  running: boolean,
  expire: (at: number) => void,
) {
  const [now, setNow] = useState(Date.now)
  const onExpire = useEffectEvent(expire)
  useEffect(() => {
    function checkTime() {
      const at = Date.now()
      setNow(at)
      if (deadline !== undefined && at >= deadline) {
        onExpire(at)
      }
    }
    checkTime()
    const id = setInterval(checkTime, deadline ? 1000 : 30000)
    window.addEventListener('focus', checkTime)
    document.addEventListener('visibilitychange', checkTime)
    return () => {
      clearInterval(id)
      window.removeEventListener('focus', checkTime)
      document.removeEventListener('visibilitychange', checkTime)
    }
  }, [deadline, running])
  return { now, setNow }
}
