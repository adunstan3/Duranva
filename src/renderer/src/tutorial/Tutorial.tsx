import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { useSession } from '../document/useSession'
import { useEditor } from '../editor/useEditor'
import { elementsInOrder } from '../scene/model'
import { steps } from './steps'
import { endTutorial, goToStep, useTutorialStep } from './progress'

const gap = 4

/** Stays around something in the window, which can move, appear or go away at any time. */
function Ring({ target }: { target: string }) {
  const ring = useRef<HTMLDivElement>(null)
  const follow = useCallback(() => {
    const box = document.querySelector(target)?.getBoundingClientRect()
    const { style } = ring.current!
    style.display = box ? '' : 'none'
    if (!box) return
    style.left = `${box.x - gap}px`
    style.top = `${box.y - gap}px`
    style.width = `${box.width + gap * 2}px`
    style.height = `${box.height + gap * 2}px`
  }, [target])
  // With every change to the drawing, so that it moves in the same frame as whatever it's around.
  useLayoutEffect(follow)
  // For everything else that moves, such as when a panel opens or the window changes size.
  useEffect(() => {
    let frame = requestAnimationFrame(function next() {
      follow()
      frame = requestAnimationFrame(next)
    })
    return () => cancelAnimationFrame(frame)
  }, [follow])
  return <div ref={ring} className="tutorial-ring" />
}

/** Walks through the basics. Nothing is blocked, so each thing can be tried straight away. */
export function Tutorial() {
  const current = useTutorialStep()
  const { session, state: document } = useSession()
  const { scene, dialog } = useEditor().state
  if (current === null || dialog === 'present') return null

  if (current === 0) {
    const start = async () => {
      const before = session.getState().location
      await session.createNew()
      // It stays where it is if the open drawing couldn't be saved.
      if (session.getState().location !== before) goToStep(1)
    }
    return (
      <section className="tutorial welcome" role="dialog" aria-label="Tutorial">
        <h2>Welcome to Duranva</h2>
        <p>
          Here’s a short tour of the basics, on a blank drawing. You can try each thing as you go.
          {document.location && ' The drawing you have open is kept.'}
        </p>
        <footer>
          <button type="button" onClick={endTutorial}>
            Skip
          </button>
          <button type="button" className="primary" onClick={() => void start().catch(session.report)}>
            Start
          </button>
        </footer>
      </section>
    )
  }

  // The rest is about an open drawing. It carries on when there is one again.
  const step = steps[current - 1]
  if (!step || !document.location) return null
  const isLast = current === steps.length
  const isDone = step.isDone?.(elementsInOrder(scene))
  return (
    <>
      {step.target && <Ring key={current} target={step.target} />}
      <section className="tutorial" role="dialog" aria-label="Tutorial">
        <header>
          <h2>{step.title}</h2>
          <span className="tutorial-count">
            {current} of {steps.length}
          </span>
        </header>
        <p>{step.text}</p>
        <footer>
          {isDone && <span role="status">✓ Done</span>}
          {!isLast && (
            <button type="button" onClick={endTutorial}>
              Skip
            </button>
          )}
          {current > 1 && (
            <button type="button" onClick={() => goToStep(current - 1)}>
              Back
            </button>
          )}
          <button type="button" className="primary" onClick={() => (isLast ? endTutorial() : goToStep(current + 1))}>
            {isLast ? 'Finish' : 'Next'}
          </button>
        </footer>
      </section>
    </>
  )
}
