const paths = {
  locked: 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v9H5z',
  unlocked: 'M7 11V8a5 5 0 0 1 9.6-2M5 11h14v9H5z',
  visible: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z',
  hidden: 'M3 3l18 18M10 5.2A10 10 0 0 1 22 12s-1 1.8-3 3.7M6 7C3.5 9 2 12 2 12s4 7 10 7c1.5 0 2.9-.4 4-1',
  open: 'M6 9l6 6 6-6',
  closed: 'M9 6l6 6-6 6'
}

export const Icon = ({ name }: { name: keyof typeof paths }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={paths[name]} />
  </svg>
)
