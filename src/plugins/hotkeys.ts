import { attempt } from '../dom.ts'
import type { Plugin } from '../types.ts'

export interface HotkeysOptions {
  /**
  Seconds moved by the left and right arrows. Default `5`.
  */
  seekStep?: number
  /**
  Volume (0 to 1) changed by the up and down arrows. Default `0.1`.
  */
  volumeStep?: number
}

/**
Keyboard shortcuts, active while the focus is inside the player:
Space/K play, arrows seek and volume, M mute, F fullscreen, Home/End and 0-9 jump.
*/
export const hotkeys = ({ seekStep = 5, volumeStep = 0.1 }: HotkeysOptions = {}): Plugin => (player) => {
  const { state } = player

  player.root.addEventListener('keydown', (event) => {
    // Sliders handle their own keys and prevent the default; form fields and focused buttons keep theirs
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
    const { key } = event
    const target = event.target as Element
    if (target.closest('input, textarea, select, [contenteditable]') || (key === ' ' && target.closest('button'))) return

    const volume = state.muted ? 0 : state.volume
    const actions: Record<string, (() => void) | undefined> = {
      ' ': player.togglePlay,
      k: player.togglePlay,
      m: () => player.setMuted(!state.muted),
      f: () => attempt(player.toggleFullscreen),
      arrowleft: () => player.seek(state.currentTime - seekStep),
      arrowright: () => player.seek(state.currentTime + seekStep),
      arrowup: () => player.setVolume(volume + volumeStep),
      arrowdown: () => player.setVolume(volume - volumeStep),
      home: () => player.seek(0),
      end: () => player.seek(state.duration)
    }
    const action = /^\d$/.test(key) ? () => player.seek((state.duration * Number(key)) / 10) : actions[key.toLowerCase()]
    if (!action) return

    event.preventDefault()
    action()
  }, { signal: player.signal })
}
