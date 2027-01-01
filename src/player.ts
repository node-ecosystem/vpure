import { createControls } from './controls.ts'
import { attempt, clamp, h, noop } from './dom.ts'
import { ICONS } from './icons.ts'
import { html5 } from './providers/html5.ts'
import { createStore } from './store.ts'
import type { ControlName, Labels, Options, Player, PlayerState } from './types.ts'

const LABELS: Labels = {
  video: 'Video player',
  audio: 'Audio player',
  play: 'Play',
  pause: 'Pause',
  mute: 'Mute',
  unmute: 'Unmute',
  enterFullscreen: 'Enter fullscreen',
  exitFullscreen: 'Exit fullscreen',
  seek: 'Seek',
  volume: 'Volume',
  error: 'This media is not available'
}

const AUDIO_CONTROLS: ControlName[] = ['play', 'progress', 'time', 'spacer', 'volume']
const VIDEO_CONTROLS: ControlName[] = ['progress', 'play', 'volume', 'time', 'spacer', 'fullscreen']

// State keys mirrored as `data-*` attributes on the root, for styling
const FLAGS = ['paused', 'ended', 'started', 'waiting', 'seeking', 'error', 'muted', 'fullscreen', 'idle'] as const

const DOUBLE_CLICK_DELAY = 300

// Prefixed fullscreen API: iPhones only support the native fullscreen of the <video> element
interface WebkitDocument {
  webkitFullscreenEnabled?: boolean
  webkitFullscreenElement?: Element | null
  webkitExitFullscreen?: () => void
}
interface WebkitElement {
  webkitRequestFullscreen?: () => void
  webkitEnterFullscreen?: () => void
  webkitExitFullscreen?: () => void
  webkitDisplayingFullscreen?: boolean
}

export function createPlayer(target: string | HTMLElement, options: Options = {}): Player {
  const element = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target
  if (!element) throw new TypeError(`vpure: no element matches "${target}"`)
  if (element.classList.contains('vp-media')) throw new Error('vpure: the element already has a player')

  const media = element as HTMLMediaElement & WebkitElement
  const doc = media.ownerDocument as Document & WebkitDocument
  const isVideo = media.tagName !== 'AUDIO'
  const labels = { ...LABELS, ...options.labels }
  const icons = { ...ICONS, ...options.icons }
  const controller = new AbortController()
  const { signal } = controller

  const store = createStore<PlayerState>({
    paused: true,
    ended: false,
    started: false,
    waiting: false,
    seeking: false,
    error: false,
    currentTime: 0,
    duration: NaN,
    buffered: 0,
    volume: 1,
    muted: false,
    rate: 1,
    fullscreen: false,
    idle: false
  })
  const { state } = store
  const provider = (options.provider ?? html5)({ media, update: store.set, signal })

  const root: HTMLElement & WebkitElement = h(
    'div',
    ['vp', isVideo ? 'vp-video' : 'vp-audio', options.class].filter(Boolean).join(' '),
    { role: 'group', 'aria-label': isVideo ? labels.video : labels.audio, tabindex: '-1' }
  )
  let bar: HTMLElement | undefined
  // Added controls go before this element, so they keep their insertion order
  let slot: Element | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  const play = async () => {
    await provider.play()
  }
  const togglePlay = () => {
    if (state.paused) attempt(play)
    else provider.pause()
  }

  const canFullscreenElement = doc.fullscreenEnabled || doc.webkitFullscreenEnabled
  const canFullscreen = isVideo && !!(canFullscreenElement || media.webkitEnterFullscreen)
  const syncFullscreen = () => store.set({
    fullscreen: (doc.fullscreenElement ?? doc.webkitFullscreenElement) === root || !!media.webkitDisplayingFullscreen
  })
  const toggleFullscreen = async (shouldEnter = !state.fullscreen) => {
    if (!canFullscreen || shouldEnter === state.fullscreen) return
    if (!shouldEnter) {
      if (media.webkitDisplayingFullscreen) media.webkitExitFullscreen?.()
      else if (doc.exitFullscreen) await doc.exitFullscreen()
      else doc.webkitExitFullscreen?.()
    } else if (!canFullscreenElement) media.webkitEnterFullscreen?.()
    else if (root.requestFullscreen) await root.requestFullscreen()
    else root.webkitRequestFullscreen?.()
  }

  // Attributes changed by the player, with their original presence
  const attributes = ['controls', 'playsinline'].map((name) => [name, media.hasAttribute(name)] as const)

  const player: Player = {
    media,
    root,
    state,
    signal,
    play,
    pause: () => provider.pause(),
    togglePlay,
    seek(time) {
      if (Number.isFinite(time)) provider.seek(clamp(time, 0, Number.isFinite(state.duration) ? state.duration : Infinity))
    },
    setVolume(volume) {
      const level = clamp(volume)
      provider.setVolume(level)
      provider.setMuted(level === 0)
    },
    setMuted(isMuted) {
      provider.setMuted(isMuted)
      if (!isMuted && state.volume === 0) provider.setVolume(0.5)
    },
    setRate: (rate) => provider.setRate(rate),
    setSource(source) {
      const shouldResume = !state.paused
      provider.setSource(source)
      if (shouldResume) attempt(play)
    },
    toggleFullscreen,
    on: (key, listener) => (signal.aborted ? noop : store.on(key, listener)),
    addControl(control) {
      bar?.insertBefore(control, slot)
    },
    destroy() {
      if (signal.aborted) return
      attempt(() => toggleFullscreen(false))
      controller.abort()
      clearTimeout(timer)
      store.clear()
      media.classList.remove('vp-media')
      for (const [name, wasPresent] of attributes) media.toggleAttribute(name, wasPresent)
      if (root.parentNode) root.replaceWith(media)
      else media.remove()
    }
  }

  // The media element is wrapped, never replaced: its classes, attributes and listeners are preserved
  media.removeAttribute('controls')
  if (isVideo) media.toggleAttribute('playsinline', true)
  media.classList.add('vp-media')
  media.before(root)
  root.append(media)
  // Audio players have no big play button: their control bar stays visible by default
  if (options.startScreen ?? isVideo) root.dataset.startscreen = ''

  for (const key of FLAGS) {
    const reflect = (isOn: boolean) => root.toggleAttribute(`data-${key}`, isOn)
    reflect(state[key])
    store.on(key, reflect)
  }

  for (const type of ['fullscreenchange', 'webkitfullscreenchange']) doc.addEventListener(type, syncFullscreen, { signal })
  for (const type of ['webkitbeginfullscreen', 'webkitendfullscreen']) media.addEventListener(type, syncFullscreen, { signal })

  if (isVideo) {
    root.append(h('div', 'vp-loader'))
    if (options.bigPlay ?? true) {
      const big = h('button', 'vp-big', { type: 'button', 'aria-label': labels.play })
      big.innerHTML = icons.play
      big.addEventListener('click', () => {
        togglePlay()
        // The button is about to be hidden: keep the focus inside the player for the keyboard
        root.focus({ preventScroll: true })
      }, { signal })
      root.append(big)
    }
  }

  const names = options.controls ?? (isVideo ? VIDEO_CONTROLS : AUDIO_CONTROLS)
  if (names && names.length > 0) {
    bar = createControls(player, names, icons, labels, canFullscreen)
    slot = bar.querySelector(':scope > .vp-spacer')?.nextElementSibling ?? null
    root.append(bar)
  }

  // The live region is always in the page, so screen readers announce the message when it appears
  const message = h('div', 'vp-error', { role: 'alert' })
  const showError = (hasError: boolean) => {
    message.textContent = hasError ? labels.error : ''
  }
  showError(state.error)
  store.on('error', showError)
  root.append(message)

  if (isVideo) {
    const hideDelay = (bar && (options.autoHide ?? 3000)) || 0
    let deadline = 0
    let isTouch = false
    let wasIdle = false
    let lastClick = -Infinity
    let hasToggled = false

    // A single timer is re-armed only when it expires, so pointer moves never create timers
    const tick = () => {
      timer = undefined
      if (state.paused) return
      const rest = deadline - performance.now()
      if (rest > 0) timer = setTimeout(tick, rest)
      else if (!isTouch && bar?.matches(':hover')) wake()
      else store.set({ idle: true })
    }
    const wake = () => {
      store.set({ idle: false })
      if (!hideDelay || state.paused) return
      deadline = performance.now() + hideDelay
      timer ??= setTimeout(tick, hideDelay)
    }

    for (const type of ['pointermove', 'keydown', 'focusin']) root.addEventListener(type, wake, { signal })
    root.addEventListener('pointerdown', (event) => {
      isTouch = event.pointerType === 'touch'
      wasIdle = state.idle
      wake()
    }, { signal })
    root.addEventListener('pointerleave', (event) => {
      if (hideDelay && !state.paused && event.pointerType === 'mouse') store.set({ idle: true })
    }, { signal })
    store.on('paused', wake)
    wake()

    // Clicks on the media surface. Call `preventDefault()` in a click listener of the media to opt out.
    root.addEventListener('click', (event) => {
      if (event.defaultPrevented || event.target !== media) return
      const isDouble = event.timeStamp - lastClick < DOUBLE_CLICK_DELAY
      lastClick = isDouble ? -Infinity : event.timeStamp
      if (isDouble) {
        // Revert what the first click did, so a double click only toggles the fullscreen
        if (hasToggled) togglePlay()
        attempt(toggleFullscreen)
      } else if (isTouch && wasIdle) {
        // On touch screens, a tap on hidden controls only reveals them
        hasToggled = false
      } else {
        togglePlay()
        hasToggled = true
      }
    }, { signal })
  }

  const plugins = options.plugins ?? []
  for (const plugin of plugins) plugin(player)

  return player
}
