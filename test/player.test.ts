import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { Window } from 'happy-dom'

import { createPlayer, formatTime, hotkeys, mobile, speed, type Options, type Player, type Provider } from '../src/index.ts'

const dom = new Window() as unknown as typeof globalThis
const { document } = dom
Object.assign(globalThis, { document })

const players: Player[] = []

afterEach(() => {
  for (const player of players.splice(0)) player.destroy()
  document.body.replaceChildren()
})

// Overrides read-only properties of an object, such as the `duration` of a media element
function stub(target: object, properties: Record<string, unknown>) {
  for (const [name, value] of Object.entries(properties)) {
    Object.defineProperty(target, name, { value, configurable: true, writable: true })
  }
}

function mount(properties: Record<string, unknown> = {}, tag: 'video' | 'audio' = 'video') {
  const media = document.createElement(tag)
  media.className = 'mine'
  media.setAttribute('controls', '')
  document.body.append(media)
  stub(media, properties)
  return media
}

function create(target: HTMLElement, options?: Options) {
  const player = createPlayer(target, options)
  players.push(player)
  return player
}

const find = (player: Player, selector: string) => player.root.querySelector<HTMLElement>(selector)!
const div = (className: string) => Object.assign(document.createElement('div'), { className })
const label = (player: Player, selector: string) => find(player, selector).getAttribute('aria-label')
const fire = (target: EventTarget, type: string) => target.dispatchEvent(new dom.Event(type))
const key = (target: EventTarget, value: string) => target.dispatchEvent(new dom.KeyboardEvent('keydown', { key: value, bubbles: true, cancelable: true }))
const click = (target: EventTarget, clientX = 0) => target.dispatchEvent(new dom.MouseEvent('click', { bubbles: true, cancelable: true, clientX }))
const pointer = (target: EventTarget, type: string, init: PointerEventInit = {}) => target.dispatchEvent(new dom.PointerEvent(type, { bubbles: true, pointerId: 1, ...init }))
const tap = (target: EventTarget, clientX = 0) => {
  pointer(target, 'pointerdown', { pointerType: 'touch', clientX })
  click(target, clientX)
}

function stubFullscreen() {
  let current: Element | null = null
  const change = (element: Element | null) => {
    current = element
    fire(document, 'fullscreenchange')
  }
  stub(document, { fullscreenEnabled: true, exitFullscreen: async () => change(null) })
  Object.defineProperty(document, 'fullscreenElement', { get: () => current, configurable: true })
  stub(dom.HTMLElement.prototype, { async requestFullscreen(this: Element) { change(this) } })
}

// A media backend that is not an HTML media element
const fakeProvider: Provider = ({ update }) => {
  update({ duration: 60 })
  return {
    play: () => update({ paused: false }),
    pause: () => update({ paused: true }),
    seek: (currentTime) => update({ currentTime }),
    setVolume: (volume) => update({ volume }),
    setMuted: (isMuted) => update({ muted: isMuted }),
    setRate: (rate) => update({ rate }),
    setSource: () => {}
  }
}

test('wraps the media element and restores it on destroy', async () => {
  const media = mount()
  const player = create(media)

  assert.equal(media.parentElement, player.root)
  assert.equal(player.root.parentElement, document.body)
  assert.equal(media.hasAttribute('controls'), false)
  assert.ok(media.classList.contains('mine'))

  player.destroy()
  assert.equal(media.parentElement, document.body)
  assert.equal(player.root.isConnected, false)
  assert.equal(media.className, 'mine')
  assert.ok(media.hasAttribute('controls'))
  assert.equal(media.hasAttribute('playsinline'), false)

  await media.play()
  assert.equal(player.state.paused, true, 'media listeners are removed')
})

test('rejects a target that is not a media element without touching it', () => {
  const element = document.createElement('div')
  document.body.append(element)

  assert.throws(() => createPlayer(element), TypeError)
  assert.equal(element.parentElement, document.body)
})

test('follows the media element whatever triggers the change', async () => {
  const media = mount()
  const player = create(media)

  await media.play()
  assert.equal(player.state.paused, false)
  assert.equal('paused' in player.root.dataset, false)
  assert.equal(label(player, '.vp-play'), 'Pause')

  media.pause()
  assert.equal(player.state.paused, true)
  assert.equal(label(player, '.vp-play'), 'Play')
})

test('offers to play again when the media ends', async () => {
  const media = mount()
  const player = create(media)
  await player.play()

  // Some browsers leave `paused` to false at the end of the media
  stub(media, { ended: true })
  fire(media, 'ended')

  assert.equal(player.state.ended, true)
  assert.equal(player.state.paused, true)
  assert.equal(label(player, '.vp-play'), 'Play')
})

test('syncs with a media that is already loaded and playing', async () => {
  const media = mount({ duration: 125, readyState: 4 })
  media.currentTime = 65
  await media.play()

  const player = create(media)
  const { paused, started, waiting, duration } = player.state

  assert.deepEqual({ paused, started, waiting, duration }, { paused: false, started: true, waiting: false, duration: 125 })
  assert.equal(find(player, '.vp-time').textContent, '1:05 / 2:05')
  assert.equal(find(player, '.vp-progress').style.getPropertyValue('--vp-value'), `${65 / 125}`)
})

test('only waits for data once playback is requested', async () => {
  const media = mount({ readyState: 0 })
  const player = create(media)
  assert.equal(player.state.waiting, false)
  assert.equal(find(player, '.vp-time').textContent, '0:00 / --:--')

  await player.play()
  assert.equal(player.state.waiting, true)
  assert.ok('waiting' in player.root.dataset)

  stub(media, { readyState: 4 })
  fire(media, 'playing')
  assert.equal(player.state.waiting, false)
})

test('reports a failed source as paused instead of loading forever', async () => {
  const media = mount({ readyState: 0 })
  const player = create(media)
  await player.play()

  stub(media, { networkState: 3 })
  fire(media, 'error')
  const { error, paused, waiting } = player.state

  assert.deepEqual({ error, paused, waiting }, { error: true, paused: true, waiting: false })
})

test('tells the user when the source is not available', () => {
  const media = mount()
  const player = create(media, { labels: { error: 'Gone' } })
  const message = find(player, '[role="alert"]')
  assert.equal(message.textContent, '')

  stub(media, { error: { code: 4 } })
  fire(media, 'error')
  assert.equal(message.textContent, 'Gone')

  stub(media, { error: null })
  fire(media, 'emptied')
  assert.equal(message.textContent, '')
})

test('waits for the source selection before reporting a missing source', async () => {
  const loading = create(mount({ networkState: 3 }))
  const media = mount()
  const changed = create(media)
  stub(media, { load: () => stub(media, { networkState: 3 }) })
  changed.setSource('https://example.com/next.mp4')
  const direct = create(mount())
  stub(direct.media, { networkState: 3 })
  fire(direct.media, 'emptied')
  const errors = () => [loading, changed, direct].map((player) => player.state.error)
  assert.deepEqual(errors(), [false, false, false])

  await sleep(0)
  assert.deepEqual(errors(), [true, true, true])
})

test('seeks with the keyboard and the pointer on the progress slider', () => {
  const player = create(mount({ duration: 100, readyState: 4 }))
  const slider = find(player, '.vp-progress')
  stub(find(player, '.vp-progress .vp-track'), { getBoundingClientRect: () => ({ left: 100, width: 200 }) })

  key(slider, 'ArrowRight')
  assert.equal(player.state.currentTime, 5)
  key(slider, 'End')
  assert.equal(player.state.currentTime, 100)

  pointer(slider, 'pointerdown', { clientX: 150 })
  assert.equal(player.state.currentTime, 25)
  assert.equal(slider.getAttribute('aria-valuetext'), '0:25')
  pointer(slider, 'pointermove', { clientX: 200 })
  assert.equal(player.state.currentTime, 50)

  pointer(slider, 'pointerup')
  pointer(slider, 'pointermove', { clientX: 250 })
  assert.equal(player.state.currentTime, 50, 'hovering does not seek')
  assert.equal(find(player, '.vp-progress .vp-tip').textContent, '1:15')
})

test('mutes at zero volume and restores an audible volume on unmute', () => {
  const player = create(mount())
  const icon = () => find(player, '.vp-mute path').getAttribute('d')
  const audibleIcon = icon()

  player.setVolume(0)
  assert.deepEqual([player.state.volume, player.state.muted], [0, true])
  assert.equal(label(player, '.vp-mute'), 'Unmute')
  assert.notEqual(icon(), audibleIcon)

  player.setMuted(false)
  assert.deepEqual([player.state.volume, player.state.muted], [0.5, false])
  assert.equal(icon(), audibleIcon)
})

test('toggles playback on click, and only the fullscreen on double click', () => {
  stubFullscreen()
  const media = mount()
  const player = create(media)

  click(media)
  assert.equal(player.state.paused, false)

  click(media)
  assert.equal(player.state.paused, true, 'the toggle of the first click is reverted')
  assert.equal(player.state.fullscreen, true)
  assert.equal(label(player, '.vp-fullscreen'), 'Exit fullscreen')
})

test('lets a click listener of the media cancel the default action', () => {
  const media = mount()
  const player = create(media)
  media.addEventListener('click', (event) => event.preventDefault())

  click(media)
  assert.equal(player.state.paused, true)
})

test('a tap pauses when the controls are visible and only reveals them when hidden', async () => {
  const media = mount()
  const player = create(media, { autoHide: 50 })
  await player.play()

  tap(media)
  assert.equal(player.state.paused, true)

  await player.play()
  await sleep(350)
  assert.equal(player.state.idle, true)

  tap(media)
  assert.deepEqual([player.state.idle, player.state.paused], [false, false])
})

test('hides the video controls until the first playback by default', () => {
  assert.ok('startscreen' in create(mount()).root.dataset)
  assert.equal('startscreen' in create(mount(), { startScreen: false }).root.dataset, false)
  assert.equal('startscreen' in create(mount({}, 'audio')).root.dataset, false)
})

test('renders the controls in the requested order, and added ones after the spacer', () => {
  stubFullscreen()
  const player = create(mount(), { controls: ['play', 'volume', 'time', 'spacer', 'fullscreen', 'play'] })
  player.addControl(div('first'))
  player.addControl(div('second'))

  assert.deepEqual(
    [...find(player, '.vp-controls').children].map((element) => element.className),
    ['vp-btn vp-play', 'vp-volume', 'vp-time', 'vp-spacer', 'first', 'second', 'vp-btn vp-fullscreen']
  )
})

test('renders only the requested controls', () => {
  const partial = create(mount(), { controls: ['play', 'time'] })
  assert.deepEqual([...find(partial, '.vp-controls').children].map((element) => element.className), ['vp-btn vp-play', 'vp-time'])

  const bare = create(mount(), { controls: false })
  assert.equal(find(bare, '.vp-controls'), null)
  assert.notEqual(find(bare, '.vp-big'), null)

  const audio = create(mount({}, 'audio'))
  assert.ok(audio.root.classList.contains('vp-audio'))
  assert.equal(find(audio, '.vp-big'), null)
  assert.notEqual(find(audio, '.vp-volume'), null)
})

test('keeps playing when the source changes', async () => {
  const media = mount()
  const player = create(media)
  await player.play()

  player.setSource('https://example.com/next.mp4')
  await sleep(0)

  assert.equal(media.src, 'https://example.com/next.mp4')
  assert.equal(player.state.paused, false)
})

test('works with a custom provider on any element', () => {
  const element = document.createElement('div')
  document.body.append(element)
  const player = create(element, { provider: fakeProvider })

  find(player, '.vp-play').click()
  assert.equal(player.state.paused, false)
  assert.equal('paused' in player.root.dataset, false)

  player.seek(90)
  assert.equal(player.state.currentTime, 60, 'clamped to the duration')
  assert.equal(find(player, '.vp-time').textContent, '1:00 / 1:00')
})

test('hotkeys use the configured steps and leave focused controls alone', () => {
  const player = create(mount({ duration: 100, readyState: 4 }), { plugins: [hotkeys({ seekStep: 30, volumeStep: 0.25 })] })

  key(player.root, 'ArrowRight')
  assert.equal(player.state.currentTime, 30)
  key(player.root, 'ArrowDown')
  assert.equal(player.state.volume, 0.75)
  key(player.root, '5')
  assert.equal(player.state.currentTime, 50)

  key(find(player, '.vp-progress'), 'ArrowRight')
  assert.equal(Math.round(player.state.currentTime), 55, 'the slider step applies, not both')

  key(find(player, '.vp-play'), ' ')
  assert.equal(player.state.paused, true, 'space is left to the focused button')
  key(player.root, ' ')
  assert.equal(player.state.paused, false)
})

test('speed plugin adds a menu bound to the playback rate', () => {
  const media = mount()
  const player = create(media, { plugins: [speed({ rates: [1, 1.5, 2] })] })
  const select = find(player, '.vp-speed select') as HTMLSelectElement

  assert.deepEqual([...select.options].map((item) => item.value), ['1', '1.5', '2'])
  select.value = '1.5'
  fire(select, 'change')

  assert.equal(media.playbackRate, 1.5)
  assert.equal(find(player, '.vp-speed .vp-menu-face').textContent, '1.5×')
  assert.equal(find(player, '.vp-speed').previousElementSibling, find(player, '.vp-spacer'), 'inserted after the spacer')
})

test('mobile double tap seeks and reverts what the first tap did', () => {
  const media = mount({ duration: 60, readyState: 4, getBoundingClientRect: () => ({ left: 0, width: 300 }) })
  media.currentTime = 50
  const player = create(media, { plugins: [mobile()] })

  tap(media, 20)
  assert.equal(player.state.paused, false, 'the first tap toggles playback')
  // Playing an ended media restarts it from the beginning
  media.currentTime = 0
  fire(media, 'timeupdate')
  tap(media, 20)

  assert.equal(player.state.paused, true)
  assert.equal(player.state.currentTime, 40)
  assert.equal(find(player, '.vp-hint').textContent, '« 10s')
})

test('formats times', () => {
  assert.equal(formatTime(0), '0:00')
  assert.equal(formatTime(65.9), '1:05')
  assert.equal(formatTime(3725), '1:02:05')
  assert.equal(formatTime(65, true), '0:01:05')
  assert.equal(formatTime(NaN), '--:--')
})
