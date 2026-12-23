const hexOf = (parts: Uint8ClampedArray) =>
  `#${[...parts.subarray(0, 3)].map((n) => n.toString(16).padStart(2, '0')).join('').toUpperCase()}`

/**
 * Lets the user click anywhere in the window to take the colour there. Null if they press Escape,
 * or come back to the panel they started from.
 */
export async function pickColour(panel: Element): Promise<string | null> {
  const picture = await createImageBitmap(new Blob([await window.duranva.captureWindow()]))
  const canvas = document.createElement('canvas')
  canvas.width = picture.width
  canvas.height = picture.height
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.drawImage(picture, 0, 0)
  const colourAt = ({ clientX, clientY }: MouseEvent) => {
    const x = Math.min(picture.width - 1, Math.floor((clientX * picture.width) / window.innerWidth))
    const y = Math.min(picture.height - 1, Math.floor((clientY * picture.height) / window.innerHeight))
    return hexOf(context.getImageData(x, y, 1, 1).data)
  }

  return new Promise((resolve) => {
    const cover = document.createElement('div')
    cover.className = 'colour-picker'
    const sample = document.createElement('span')
    sample.hidden = true
    cover.append(sample)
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
      sample.hidden = false
      sample.textContent = colour
      sample.style.setProperty('--sample', colour)
      sample.style.transform = `translate(${Math.min(event.clientX + 16, window.innerWidth - 110)}px, ${Math.min(event.clientY + 16, window.innerHeight - 40)}px)`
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
