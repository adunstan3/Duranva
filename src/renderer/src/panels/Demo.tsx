import { useEffect, useState } from 'react'
import type { DemoState } from '../../../shared/api'
import { refreshServer } from '../document/server'

const firewall = 'If Windows asks about public and private networks, choose Allow. That means the network this computer is on, not the internet.'

/** For testers, and gone in the final version: a server with made-up people, on this computer or that of someone nearby. */
export function Demo() {
  const { demo } = window.duranva
  const [state, setState] = useState<DemoState | null>(null)
  const [isShared, setShared] = useState(false)
  const [address, setAddress] = useState<string | null>(null)
  const [isBusy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    const refresh = () => void demo?.getState().then(setState)
    refresh()
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [demo])
  if (!demo || !state) return null

  const run = async (task: Promise<DemoState>) => {
    setBusy(true)
    setProblem(null)
    try {
      setState(await task)
      setAddress(null)
    } catch (error) {
      // Electron puts the name of the request in front.
      setProblem((error as Error).message.replace(/^.*?Error: /, ''))
      setState(await demo.getState())
    }
    await refreshServer()
    setBusy(false)
  }

  return (
    <section aria-label="Demo for testers" className="demo">
      <h2>Demo for testers</h2>
      {state.status === 'off' && (
        <>
          <p>Try Duranva as part of a small made-up company, with project folders, about 100 drawings and people to share them with. Starting it can take half a minute. Use only made-up drawings. Everything in the demo is deleted when it ends.</p>
          <label>
            <input type="checkbox" checked={isShared} onChange={(event) => setShared(event.target.checked)} />
            Let others on my network join the demo I start
          </label>
          {isShared && (
            <p className="demo-warning">
              Anyone on your network can then open the demo as any of the made-up people, and what they send isn&apos;t encrypted. {firewall}
            </p>
          )}
          <div className="demo-actions">
            <button type="button" disabled={isBusy} onClick={() => void run(demo.start(isShared))}>
              {isBusy && address === null ? 'Starting…' : 'Start a demo'}
            </button>
            <button type="button" aria-expanded={address !== null} disabled={isBusy} onClick={() => setAddress(address === null ? '' : null)}>
              Join someone&apos;s demo
            </button>
          </div>
          {address !== null && (
            <form
              className="demo-actions"
              onSubmit={(event) => {
                event.preventDefault()
                void run(demo.join(address))
              }}
            >
              <input type="text" aria-label="Address of the demo" placeholder="192.168.1.5:4780" autoFocus value={address} onChange={(event) => setAddress(event.target.value)} />
              <button type="submit" disabled={isBusy || !address.trim()}>
                {isBusy ? 'Joining…' : 'Join'}
              </button>
            </form>
          )}
        </>
      )}
      {state.status === 'running' && (
        <>
          <p>The demo is running on this computer. Choose who to be under Shared drawings, and begin with the drawing “Start here”. Open the website to be someone else at the same time.</p>
          {state.invitations.length > 0 ? (
            <>
              <p>
                Others on your network can join from Duranva, or open this in a browser: <b>{state.invitations.join(' or ')}</b>
              </p>
              <p>
                If they can&apos;t connect, Windows Firewall may be blocking Duranva. It only asks once. Afterwards, change it in Windows Security, under Firewall &amp; network protection, Allow an app through firewall.
              </p>
            </>
          ) : (
            <div className="demo-warning">
              <p>
                <b>Only this computer can use this demo.</b> To let others on your network join, it has to start again, which deletes everything in it. Anyone on your network can then be any of the made-up people, and what they send isn&apos;t encrypted. {firewall}
              </p>
              <button type="button" disabled={isBusy} onClick={() => void run(demo.stop().then(() => demo.start(true)))}>
                {isBusy ? 'One moment…' : 'Start again so others can join'}
              </button>
            </div>
          )}
        </>
      )}
      {state.status === 'joined' && (
        <p>
          You&apos;ve joined the demo at <b>{state.address}</b>. Choose who to be under Shared drawings.
        </p>
      )}
      {state.status !== 'off' && (
        <div className="demo-actions">
          <button type="button" onClick={() => void demo.openWebsite()}>
            Open the website
          </button>
          <button type="button" disabled={isBusy} title={state.status === 'running' ? 'Deletes everything in the demo, for everyone in it.' : undefined} onClick={() => void run(demo.stop())}>
            {state.status === 'running' ? 'Stop the demo' : 'Leave the demo'}
          </button>
        </div>
      )}
      {problem && <p role="alert">{problem}</p>}
    </section>
  )
}
