import type { Provider } from '../types.ts'

const EVENTS = [
  'loadstart',
  'loadedmetadata',
  'durationchange',
  'canplay',
  'play',
  'playing',
  'pause',
  'waiting',
  'seeking',
  'seeked',
  'ended',
  'timeupdate',
  'progress',
  'volumechange',
  'ratechange',
  'emptied',
  'error'
]

const FUTURE_DATA = 3
const NETWORK_NO_SOURCE = 3

export const html5: Provider = ({ media: element, update, signal }) => {
  if (!/^(VIDEO|AUDIO)$/.test(element.tagName)) {
    throw new TypeError('vpure: the target must be a <video> or <audio> element')
  }
  const media = element as HTMLMediaElement
  let hasStarted = false

  // The whole state is re-read from the element on every event instead of being tracked per event,
  // so it cannot drift from the media, whatever triggered the change (API, native UI, media keys, autoplay policy).
  const sync = (event?: Event) => {
    const { currentTime, buffered } = media
    const hasError = !!media.error || media.networkState === NETWORK_NO_SOURCE
    // A failed `play()` leaves `paused` to false, and some browsers do the same when the media ends
    const isPaused = media.paused || media.ended || hasError

    if (event?.type === 'emptied') hasStarted = false
    else hasStarted ||= !isPaused || currentTime > 0

    let bufferedEnd = 0
    for (let index = 0; index < buffered.length; index++) {
      if (buffered.start(index) <= currentTime + 0.25 && buffered.end(index) >= currentTime) {
        bufferedEnd = buffered.end(index)
      }
    }

    update({
      paused: isPaused,
      ended: media.ended,
      started: hasStarted,
      waiting: !isPaused && media.readyState < FUTURE_DATA,
      seeking: media.seeking,
      error: hasError,
      currentTime,
      duration: media.duration,
      buffered: bufferedEnd,
      volume: media.volume,
      muted: media.muted,
      rate: media.playbackRate
    })
  }

  // Capture is required to catch the `error` events of the <source> children, which do not bubble
  for (const type of EVENTS) media.addEventListener(type, sync, { capture: true, signal })
  sync()

  // Media events are dispatched asynchronously: syncing right after a change keeps the UI immediate
  const apply = <T>(change: () => T) => {
    const result = change()
    sync()
    return result
  }

  return {
    play: () => apply(() => media.play()),
    pause: () => apply(() => media.pause()),
    seek: (time) => apply(() => { media.currentTime = time }),
    setVolume: (volume) => apply(() => { media.volume = volume }),
    setMuted: (muted) => apply(() => { media.muted = muted }),
    setRate: (rate) => apply(() => { media.playbackRate = rate }),
    setSource: (source) => apply(() => {
      media.src = source
      media.load()
    })
  }
}
