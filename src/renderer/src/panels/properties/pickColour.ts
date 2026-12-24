/** How many pixels across are shown, and how large each one is. */
const across = 11
const enlarged = 11
const size = across * enlarged

const hexOf = (parts: Uint8ClampedArray) =>
  `#${[...parts.subarray(0, 3)].map((n) => n.toString(16).padStart(2, '0')).join('').toUpperCase()}`

/**
 * Lets the user click anywhere in the window to take the colour there, with the pixels around the
 * mouse enlarged so that a single one can be picked. Null if they press Escape,
 * or come back to the panel they started from.
 */
export async function pickColour(panel: Element): Promise<string | null> {
  // A page can't take a picture of itself, but some browsers can pick a colour for it.
  if (window.duranva.isWebsite) {
    const { EyeDropper } = window as { EyeDropper?: new () => { open(): Promise<{ sRGBHex: string }> } }
    if (!EyeDropper) throw new Error("This browser can't pick colours from the screen. Edge and Chrome can.")
    return new EyeDropper().open().then(({ sRGBHex }) => sRGBHex.toUpperCase(), () => null)
  }
  const picture = await createImageBitmap(new Blob([await window.duranva.captureWindow()]))
  const canvas = document.createElement('canvas')
  canvas.width = picture.width
  canvas.height = picture.height
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.drawImage(picture, 0, 0)
  const pixelAt = ({ clientX, clientY }: MouseEvent) => ({
    x: Math.min(picture.width - 1, Math.floor((clientX * picture.width) / window.innerWidth)),
    y: Math.min(picture.height - 1, Math.floor((clientY * picture.height) / window.innerHeight))
  })
  const colourAt = (event: MouseEvent) => {
    const { x, y } = pixelAt(event)
    return hexOf(context.getImageData(x, y, 1, 1).data)
  }

  const lens = document.createElement('canvas')
  lens.width = lens.height = size
  const lensContext = lens.getContext('2d')!
  lensContext.imageSmoothingEnabled = false
  const middle = Math.floor(across / 2)
  const enlarge = (event: MouseEvent) => {
    const { x, y } = pixelAt(event)
    // Beyond the edge of the window.
    lensContext.fillStyle = '#808080'
    lensContext.fillRect(0, 0, size, size)
    lensContext.drawImage(canvas, x - middle, y - middle, across, across, 0, 0, size, size)
    lensContext.fillStyle = 'rgb(128 128 128 / 35%)'
    for (let line = 1; line < across; line++) {
      lensContext.fillRect(line * enlarged, 0, 1, size)
      lensContext.fillRect(0, line * enlarged, size, 1)
    }
    // The pixel that a click takes, outlined so that it shows on any colour.
    const start = middle * enlarged
    lensContext.strokeStyle = '#001828'
    lensContext.strokeRect(start - 0.5, start - 0.5, enlarged + 2, enlarged + 2)
    lensContext.strokeStyle = '#FFFFFF'
    lensContext.strokeRect(start + 0.5, start + 0.5, enlarged, enlarged)
  }

  return new Promise((resolve) => {
    const cover = document.createElement('div')
    cover.className = 'colour-picker'
    const loupe = document.createElement('div')
    loupe.hidden = true
    const sample = document.createElement('span')
    loupe.append(lens, sample)
    cover.append(loupe)
    const finish = (colour: string | null) => {
      cover.remove()
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('blur', cancel)
      resolve(colour)
    }
    const cancel = () => finish(null)
    const onKeyDown = (event: KeyboardEvent) => {
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'Escape') cancel()
    }
    let hasLeft = false
    const isBack = ({ clientX: x, clientY: y }: MouseEvent) => {
      const { left, right, top, bottom } = panel.getBoundingClientRect()
      return x >= left && x <= right && y >= top && y <= bottom
    }
    cover.addEventListener('pointermove', (event) => {
      if (isBack(event)) {
        if (hasLeft) cancel()
        return
      }
      hasLeft = true
      cover.classList.add('ready')
      const colour = colourAt(event)
      enlarge(event)
      loupe.hidden = false
      sample.textContent = colour
      // Above the mouse at the bottom of the window, where it wouldn't fit below.
      loupe.classList.toggle('above', event.clientY + size / 2 + 40 > window.innerHeight)
      loupe.style.transform = `translate(${event.clientX}px, ${event.clientY}px)`
    })
    // Nothing underneath may react, not even to the button being pressed.
    cover.addEventListener('pointerdown', (event) => event.preventDefault())
    cover.addEventListener('click', (event) => finish(isBack(event) ? null : colourAt(event)))
    cover.addEventListener('contextmenu', (event) => {
      event.preventDefault()
      cancel()
    })
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('blur', cancel)
    document.body.append(cover)
  })
}
