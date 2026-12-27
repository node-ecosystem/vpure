import { clamp, h } from './dom.ts'

export interface SliderOptions {
  className: string
  label: string
  signal: AbortSignal
  /**
  Ratio (0 to 1) moved by an arrow key.
  */
  step: () => number
  /**
  Text of a ratio, used by the tooltip and by assistive technologies.
  */
  format: (ratio: number) => string
  onInput: (ratio: number) => void
}

export interface Slider {
  element: HTMLElement
  set: (ratio: number) => void
}

export function createSlider({ className, label, signal, step, format, onInput }: SliderOptions): Slider {
  const tip = h('div', 'vp-tip')
  const track = h(
    'div',
    'vp-track',
    {},
    h('div', 'vp-bars', {}, h('div', 'vp-buffer'), h('div', 'vp-fill')),
    h('div', 'vp-thumb'),
    tip
  )
  const element = h(
    'div',
    `vp-slider ${className}`,
    { role: 'slider', tabindex: '0', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': '100' },
    track
  )
  let value = 0
  let text: string | undefined

  const point = (event: PointerEvent) => {
    const { left, width } = track.getBoundingClientRect()
    const ratio = width ? clamp((event.clientX - left) / width) : 0
    element.style.setProperty('--vp-hover', `${ratio}`)
    tip.textContent = format(ratio)
    return ratio
  }
  const release = () => {
    delete element.dataset.drag
  }

  element.addEventListener('pointerdown', (event) => {
    if (event.button) return
    element.setPointerCapture(event.pointerId)
    element.dataset.drag = ''
    onInput(point(event))
  }, { signal })
  // `pointerenter` covers a pointer already resting on the slider when it becomes interactive again
  for (const type of ['pointerenter', 'pointermove'] as const) {
    element.addEventListener(type, (event) => {
      const ratio = point(event)
      if ('drag' in element.dataset) onInput(ratio)
    }, { signal })
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    element.addEventListener(type, release, { signal })
  }

  element.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const keys: Record<string, number | undefined> = {
      ArrowRight: value + step(),
      ArrowUp: value + step(),
      ArrowLeft: value - step(),
      ArrowDown: value - step(),
      PageUp: value + 0.1,
      PageDown: value - 0.1,
      Home: 0,
      End: 1
    }
    const next = keys[event.key]
    if (next === undefined) return

    event.preventDefault()
    onInput(clamp(next))
  }, { signal })

  return {
    element,
    set(ratio) {
      value = clamp(ratio)
      element.style.setProperty('--vp-value', `${value}`)
      const next = format(value)
      if (next === text) return

      text = next
      element.setAttribute('aria-valuenow', `${Math.round(value * 100)}`)
      element.setAttribute('aria-valuetext', next)
    }
  }
}
