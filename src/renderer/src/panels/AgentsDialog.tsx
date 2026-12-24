import { useEffect, useState } from 'react'
import type { AgentSettings, AgentState } from '../../../shared/agents'
import { useSession } from '../document/useSession'
import { useEditor } from '../editor/useEditor'
import { Dialog } from './Dialog'

/** Lets AI programs on this computer work in the app. */
export function AgentsDialog() {
  const { editor } = useEditor()
  const { session } = useSession()
  const { agents } = window.duranva
  const [state, setState] = useState<AgentState | null>(null)
  const [copied, setCopied] = useState<string | null>(null)
  useEffect(() => void agents?.getState().then(setState), [agents])
  if (!agents || !state) return null

  const run = (task: Promise<AgentState>) => void task.then(setState, session.report)
  const change = (settings: Partial<Omit<AgentSettings, 'folder'>>) => {
    // The box is ticked at once. The rest follows when it has really happened.
    setState({ ...state, ...settings })
    run(agents.change(settings))
  }
  const copy = (label: string, text: string) => void navigator.clipboard.writeText(text).then(() => setCopied(label), session.report)
  const { isOn, canChange, allowsSensitive, folder, setup, address, addressSetup, problem } = state
  return (
    <Dialog title="AI agents" wide onClose={() => editor.openDialog(null)}>
      <div className="agents">
        <p>
          AI programs on this computer can read your open drawing, answer questions about it, draw in it, and export sections. They work in this window, so you see what they do and can undo it.
        </p>
        <label>
          <input type="checkbox" checked={isOn} onChange={(event) => change({ isOn: event.target.checked })} />
          Let AI agents connect
        </label>
        {problem && <p role="alert">{problem}</p>}
        {isOn && address && (
          <>
            <label>
              <input type="checkbox" checked={canChange} onChange={(event) => change({ canChange: event.target.checked })} />
              They can change drawings
            </label>
            <label>
              <input type="checkbox" checked={allowsSensitive} onChange={(event) => change({ allowsSensitive: event.target.checked })} />
              They can use drawings above UNCLASSIFIED, including CUI
            </label>
            <p className="hint">
              Many AI programs send what they read to a company&apos;s servers. {allowsSensitive ? 'Only connect one that runs entirely on this computer and is approved for these drawings.' : 'Leave this off unless yours runs entirely on this computer.'}
            </p>
            <p>
              They save files in <b>{folder}</b>, and can open drawings you put there.
            </p>
            <div className="agent-actions">
              <button type="button" onClick={() => run(agents.chooseFolder())}>
                Choose another folder
              </button>
            </div>
            <h3>Connect a program</h3>
            <p>Paste this into the program&apos;s settings for MCP servers. MCP is the usual way for AI programs to use other apps.</p>
            <pre aria-label="Setup">{setup}</pre>
            <div className="agent-actions">
              <button type="button" className="primary" onClick={() => copy('setup', setup)}>
                {copied === 'setup' ? 'Copied' : 'Copy setup'}
              </button>
              {addressSetup && (
                <button type="button" title="For programs that connect to an address. It has a password in it, so don't share it." onClick={() => copy('address', addressSetup)}>
                  {copied === 'address' ? 'Copied' : 'Copy with address'}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </Dialog>
  )
}
