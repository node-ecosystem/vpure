import { attempt, h } from '../dom.ts'
import type { Plugin } from '../types.ts'

export interface MobileOptions {
  /**
  Seconds moved by a double tap on the sides of the video. Default `10`.
  */
  seekStep?: number
}

const DOUBLE_TAP_DELAY = 300

/**
Touch gestures: a double tap on the left or right third of the video seeks backward or forward,
and the screen is locked to landscape while a landscape video is in fullscreen.
*/
export const mobile = ({ seekStep = 10 }: MobileOptions = {}): Plugin => (player) => {
  const { media, root, signal, state } = player
  const hint = h('div', 'vp-hint')
  let isTouch = false
  let lastTap = -Infinity
  let wasPaused = true
  let startTime = 0

  root.append(hint)
  root.addEventListener('pointerdown', (event) => {
    isTouch = event.pointerType === 'touch'
  }, { signal })

  // This listener runs before the default click handling of the player, which is bound to the root
  media.addEventListener('click', (event) => {
    if (!isTouch) return
    const { left, width } = media.getBoundingClientRect()
    // -1, 0 or 1 for the left, centre or right third
    const side = Math.sign(Math.trunc(((event.clientX - left) / width) * 3) - 1)
    const isDouble = event.timeStamp - lastTap < DOUBLE_TAP_DELAY
    lastTap = event.timeStamp
    if (!isDouble) {
      wasPaused = state.paused
      startTime = state.currentTime
    } else if (side) {
      event.preventDefault()
      // Revert what the first tap may have done: a play/pause toggle, which restarts an ended media
      if (state.paused !== wasPaused) {
        player.togglePlay()
        player.seek(startTime)
      }
      player.seek(state.currentTime + side * seekStep)
      hint.textContent = side < 0 ? `« ${seekStep}s` : `${seekStep}s »`
      hint.dataset.side = `${side}`
      hint.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: 600 })
    }
  }, { signal })

  player.on('fullscreen', (isFullscreen) => {
    if (!isTouch) return
    // Not available in every browser, and `lock` is missing from the TypeScript DOM types
    const orientation = screen.orientation as { lock?: (type: string) => Promise<void>, unlock?: () => void } | undefined
    const { videoWidth, videoHeight } = media as HTMLVideoElement
    if (!isFullscreen) orientation?.unlock?.()
    else if (videoWidth >= videoHeight) attempt(() => orientation?.lock?.('landscape'))
  })
}
