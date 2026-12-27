import { attempt, clamp, formatTime, h, setText } from './dom.ts'
import { createSlider } from './slider.ts'
import type { ControlName, Icons, Labels, Player, PlayerState } from './types.ts'

function paint(element: HTMLElement, icon: string, label: string) {
  element.innerHTML = icon
  element.setAttribute('aria-label', label)
}

export function createControls(
  player: Player,
  names: ControlName[],
  icons: Icons,
  labels: Labels,
  canFullscreen: boolean
): HTMLElement {
  const { state, signal } = player

  const watch = <K extends keyof PlayerState>(key: K, listener: (value: PlayerState[K]) => void) => {
    listener(state[key])
    player.on(key, listener)
  }
  const button = (className: string, onClick: () => void) => {
    const element = h('button', `vp-btn ${className}`, { type: 'button' })
    element.addEventListener('click', onClick, { signal })
    return element
  }
  const hasHours = () => state.duration >= 3600

  // The key order is the layout order: the `controls` option only selects which ones are rendered
  const builders: Record<ControlName, () => HTMLElement | undefined> = {
    play() {
      const element = button('vp-play', player.togglePlay)
      watch('paused', (isPaused) => paint(element, isPaused ? icons.play : icons.pause, isPaused ? labels.play : labels.pause))
      return element
    },

    progress() {
      const slider = createSlider({
        className: 'vp-progress',
        label: labels.seek,
        signal,
        step: () => 5 / state.duration || 0,
        format: (ratio) => formatTime(ratio * state.duration, hasHours()),
        onInput: (ratio) => player.seek(ratio * state.duration)
      })
      const render = () => {
        slider.set(state.currentTime / state.duration || 0)
        slider.element.style.setProperty('--vp-buffered', `${clamp(state.buffered / state.duration || 0)}`)
      }
      watch('currentTime', render)
      player.on('buffered', render)
      player.on('duration', render)
      return slider.element
    },

    time() {
      const current = h('span')
      const total = h('span')
      const render = () => {
        setText(current, formatTime(state.currentTime, hasHours()))
        setText(total, formatTime(state.duration))
      }
      watch('currentTime', render)
      player.on('duration', render)
      return h('div', 'vp-time', {}, current, ' / ', total)
    },

    volume() {
      const mute = button('vp-mute', () => player.setMuted(!state.muted))
      const slider = createSlider({
        className: 'vp-volume-slider',
        label: labels.volume,
        signal,
        step: () => 0.05,
        format: (ratio) => `${Math.round(ratio * 100)}%`,
        onInput: player.setVolume
      })
      let icon: string
      const render = () => {
        const level = state.muted ? 0 : state.volume
        let next = icons.volumeHigh
        if (level === 0) next = icons.volumeMuted
        else if (level < 0.5) next = icons.volumeLow
        if (next !== icon) mute.innerHTML = icon = next
        slider.set(level)
      }
      watch('volume', render)
      watch('muted', (isMuted) => {
        mute.setAttribute('aria-label', isMuted ? labels.unmute : labels.mute)
        render()
      })
      return h('div', 'vp-volume', {}, mute, slider.element)
    },

    fullscreen() {
      if (!canFullscreen) return
      const element = button('vp-fullscreen', () => attempt(player.toggleFullscreen))
      watch('fullscreen', (isFullscreen) => paint(
        element,
        isFullscreen ? icons.fullscreenExit : icons.fullscreenEnter,
        isFullscreen ? labels.exitFullscreen : labels.enterFullscreen
      ))
      return element
    }
  }

  const bar = h('div', 'vp-controls')
  for (const name of Object.keys(builders) as ControlName[]) {
    const element = names.includes(name) && builders[name]()
    if (element) bar.append(element)
  }
  // Pushes the volume and the fullscreen to the right edge
  bar.querySelector('.vp-volume, .vp-fullscreen')?.before(h('div', 'vp-spacer'))
  return bar
}
