import { useEffect, useRef } from 'react'

const labels = ['QUICK', 'QUOTES', 'REQUESTS', 'ESTIMATES', 'JOBS']

export default function FlowMotionBackdrop() {
  const layerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const layer = layerRef.current
    if (!layer || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    let frame = 0
    let pointerX = 0
    const paint = () => {
      frame = 0
      const scrollShift = Math.round(window.scrollY * 0.085)
      layer.style.setProperty('--flow-scroll-shift', `${scrollShift}px`)
      layer.style.setProperty('--flow-pointer-shift', `${pointerX}px`)
    }
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(paint)
    }
    const onPointerMove = (event: PointerEvent) => {
      pointerX = Math.round((event.clientX / Math.max(window.innerWidth, 1) - 0.5) * 20)
      schedule()
    }

    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    paint()
    return () => {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('pointermove', onPointerMove)
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [])

  const renderLane = (lane: 'top' | 'bottom') => <div className={`flow-motion-lane flow-motion-lane-${lane}`} key={lane}>
    <div className="flow-motion-track">
      {[0, 1].map((copy) => <div className="flow-motion-set" key={copy} aria-hidden={copy === 1}>
        {labels.map((label, index) => <span className={`flow-motion-chip flow-motion-chip-${index}`} key={label}><i aria-hidden="true">{['↗', '▤', '⌁', '◷', '✦'][index]}</i>{label}</span>)}
      </div>)}
    </div>
  </div>

  return <div className="flow-motion-backdrop" ref={layerRef} aria-hidden="true">{renderLane('top')}{renderLane('bottom')}</div>
}
