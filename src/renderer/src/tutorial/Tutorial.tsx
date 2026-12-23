import { useEffect, useState } from 'react'
import { useSession } from '../document/useSession'
import { useEditor } from '../editor/useEditor'
import { elementsInOrder } from '../scene/model'
import { steps } from './steps'
import { endTutorial, goToStep, useTutorialStep } from './progress'

/** Follows something in the window, which can move, appear or go away at any time. */
function Ring({ target }: { target: string }) {
  const [box, setBox] = useState<DOMRect | null>(null)
  useEffect(() => {
    const measure = () => {
      const next = document.querySelector(target)?.getBoundingClientRect() ?? null
      setBox((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next))
    }
    measure()
    const timer = setInterval(measure, 100)
    return () => clearInterval(timer)
  }, [target])
  const gap = 4
  return (
    box && (
      <div
        className="tutorial-ring"
        style={{ left: box.x - gap, top: box.y - gap, width: box.width + gap * 2, height: box.height + gap * 2 }}
      />
    )
  )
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
