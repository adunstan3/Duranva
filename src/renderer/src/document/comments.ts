import type { Anchor, Answer, Person, ServerApi, Thread } from '../../../shared/sharing'
import { boundsOf, type Point } from '../scene/geometry'
import type { ElementId, Scene } from '../scene/model'
import { isHidden } from '../scene/tree'

export interface CommentsState {
  readonly threads: readonly Thread[]
  /** Everyone who can be mentioned. */
  readonly people: readonly Person[]
  /** The thread that's being read. */
  readonly open: string | null
  /** Where a new thread goes, while its first comment is being written. */
  readonly draft: Anchor | null
  /** Whether the next click on the canvas says where a comment goes. */
  readonly isPlacing: boolean
}

/** Something on the canvas, or only a spot if there's nothing there. */
export function anchorAt(scene: Scene, id: ElementId | null, point: Point): Anchor {
  const element = id === null ? undefined : scene.elements[id]
  if (!element) return { element: null, x: 0, y: 0, fallback: point }
  const { x, y, width, height } = boundsOf(element)
  return { element: element.id, x: width ? (point.x - x) / width : 0, y: height ? (point.y - y) / height : 0, fallback: point }
}

/** Moves along with the element. Null while that's hidden. Where it was, if it's gone. */
export function placeOf(scene: Scene, anchor: Anchor): Point | null {
  const element = anchor.element === null ? undefined : scene.elements[anchor.element]
  if (!element) return anchor.fallback
  if (isHidden(scene, element.id)) return null
  const { x, y, width, height } = boundsOf(element)
  return { x: x + anchor.x * width, y: y + anchor.y * height }
}

/** The comments on a shared drawing, and which of them is open. */
export class Comments {
  private state: CommentsState = { threads: [], people: [], open: null, draft: null, isPlacing: false }
  private readonly listeners = new Set<() => void>()
  private latest = 0

  constructor(
    readonly drawing: string,
    private readonly server: ServerApi
  ) {}

  readonly getState = (): CommentsState => this.state

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private set(changes: Partial<CommentsState>): void {
    this.state = { ...this.state, ...changes }
    for (const listener of this.listeners) listener()
  }

  /** Called when someone has said something. Keeps what's there if the server can't be reached. */
  async refresh(): Promise<void> {
    const number = ++this.latest
    const [threads, people] = await Promise.all([this.server.listComments(this.drawing), this.server.listPeople(this.drawing)])
    if (number !== this.latest) return
    this.set({ ...(threads.ok ? { threads: threads.value } : {}), ...(people.ok ? { people: people.value } : {}) })
    if (threads.ok && this.state.open && !threads.value.some(({ id }) => id === this.state.open)) this.set({ open: null })
  }

  /** Lets the user click where a comment should go. */
  choosePlace(): void {
    this.set({ isPlacing: true, draft: null, open: null })
  }

  start(anchor: Anchor): void {
    this.set({ isPlacing: false, draft: anchor, open: null })
  }

  open(id: string): void {
    this.set({ isPlacing: false, draft: null, open: id })
    void this.server.seeMentions(id)
  }

  close(): void {
    this.set({ isPlacing: false, draft: null, open: null })
  }

  /** Starts the thread, or answers in the one that's open. Returns why it couldn't, if so. */
  async send(text: string, mentions: readonly string[]): Promise<string | null> {
    const { draft, open } = this.state
    if (draft) {
      const answer = await this.server.addComment(this.drawing, text, mentions, draft)
      if (!answer.ok) return answer.message
      await this.refresh()
      this.set({ draft: null, open: answer.value.id })
      return null
    }
    return open ? this.change(this.server.replyToComment(this.drawing, open, text, mentions)) : null
  }

  async resolve(id: string, isResolved: boolean): Promise<string | null> {
    const problem = await this.change(this.server.resolveComment(this.drawing, id, isResolved))
    if (!problem && isResolved && this.state.open === id) this.close()
    return problem
  }

  remove(id: string): Promise<string | null> {
    return this.change(this.server.removeComment(this.drawing, id))
  }

  private async change(request: Promise<Answer<null>>): Promise<string | null> {
    const answer = await request
    if (!answer.ok) return answer.message
    await this.refresh()
    return null
  }
}
