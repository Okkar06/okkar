import { m, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import { useState } from 'react'
import { useMediaQuery } from '../hooks/useMediaQuery'
import DotTrail from './DotTrail'
import Mascot from './Mascot'

const RAIL_HEIGHT = 300
const DOTS = 15

/**
 * ScrollRail — reading-progress indicator along the right page edge: a pellet
 * trail the mascot icon eats as the page scrolls. Visual only; it is
 * aria-hidden, takes no pointer events and controls nothing.
 *
 * Tracking the scroll measures the whole page, so it only mounts where the
 * rail is shown: wide screens with motion allowed.
 */
function ScrollRail() {
  const wide = useMediaQuery('(min-width: 1024px)')
  const shouldReduceMotion = useReducedMotion()
  return wide && !shouldReduceMotion ? <Rail /> : null
}

function Rail() {
  const { scrollYProgress } = useScroll()
  const [eaten, setEaten] = useState(0)

  const y = useTransform(scrollYProgress, [0, 1], [0, RAIL_HEIGHT])

  // Rounds to a whole pellet, so React only re-renders 15 times per page.
  useMotionValueEvent(scrollYProgress, 'change', (value) => {
    setEaten(Math.round(value * DOTS))
  })

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed right-5 top-1/2 z-40 -translate-y-1/2"
    >
      <div className="relative h-[300px]">
        <DotTrail
          count={DOTS}
          eaten={eaten}
          orientation="vertical"
          gap="gap-0"
          dotClass="h-1.5 w-1.5"
          className="h-full justify-between"
        />
        <m.div className="absolute -left-2.5 -top-3" style={{ y }}>
          <Mascot size={26} className="rotate-90" />
        </m.div>
      </div>
    </div>
  )
}

export default ScrollRail
