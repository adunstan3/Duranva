import type { Comment } from '../../../shared/sharing'

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** What someone wrote, with the people they mentioned in bold. */
export function CommentText({ comment: { text, mentions } }: { comment: Pick<Comment, 'text' | 'mentions'> }) {
  if (mentions.length === 0) return text
  // Longer names first, because one can start with another.
  const names = mentions.map(({ name }) => `@${name}`).sort((a, b) => b.length - a.length)
  const parts = text.split(new RegExp(`(${names.map(escaped).join('|')})`))
  return parts.map((part, i) => (names.includes(part) ? <b key={i}>{part}</b> : part))
}
