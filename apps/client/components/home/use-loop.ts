import { type RefObject, useEffect, useRef, useState } from 'react'

//#region Hook

/**
 * Plays the steps of a small scene again and again while it is on screen.
 * For visitors who prefer less motion it goes straight to the last step.
 *
 * @param steps - How many steps there are
 * @param pace - How long each lasts, in milliseconds
 * @param playing - `true` to move on by itself, `false` to stay until told otherwise
 * @returns The element to watch, the step from `0`, and a way to choose the step
 */
export function useLoop<T extends HTMLElement>(steps: number, pace: number, playing = true): [ref: RefObject<T | null>, step: number, setStep: (step: number) => void] {
  const ref = useRef<T>(null)
  const [step, setStep] = useState(0)

  useEffect(() => {
    if (!ref.current || !playing) return
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    let timer: ReturnType<typeof setTimeout> | undefined
    const watcher = new IntersectionObserver(([entry]) => {
      clearTimeout(timer)
      if (!entry.isIntersecting) return
      if (calm) setStep(steps - 1)
      else timer = setTimeout(() => setStep((step + 1) % steps), pace)
    })
    watcher.observe(ref.current)
    return () => {
      clearTimeout(timer)
      watcher.disconnect()
    }
  }, [steps, pace, playing, step])

  return [ref, step, setStep]
}

//#endregion
