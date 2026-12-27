import { createMenu, h, option } from '../dom.ts'
import { svg } from '../icons.ts'
import type { Plugin } from '../types.ts'

export interface SubtitlesOptions {
  /**
  Accessible name of the control. Default `'Subtitles'`.
  */
  label?: string
  /**
  Text of the entry disabling the subtitles. Default `'Off'`.
  */
  off?: string
  /**
  SVG markup of the control. Inserted as HTML: only pass trusted markup.
  */
  icon?: string
}

const ICON = svg('M19 4H5c-1.11 0-2 .9-2 2v12c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm-8 7H9.5v-.5h-2v3h2V13H11v1c0 .55-.45 1-1 1H7c-.55 0-1-.45-1-1v-4c0-.55.45-1 1-1h3c.55 0 1 .45 1 1v1zm7 0h-1.5v-.5h-2v3h2V13H18v1c0 .55-.45 1-1 1h-3c-.55 0-1-.45-1-1v-4c0-.55.45-1 1-1h3c.55 0 1 .45 1 1v1z')

/**
Adds a menu for the `subtitles` and `captions` tracks of the media.
Cues are rendered by the player, above the control bar, instead of by the browser.
*/
export const subtitles = ({ label = 'Subtitles', off = 'Off', icon = ICON }: SubtitlesOptions = {}): Plugin => (player) => {
  const { media, signal } = player
  // Text tracks only exist on HTML media elements
  if (!media.textTracks) return
  const { menu, face, select } = createMenu('vp-subtitles', label)
  const cues = h('div', 'vp-cues')
  let active: TextTrack | undefined

  const list = () => [...media.textTracks].filter((track) => track.kind === 'subtitles' || track.kind === 'captions')

  const render = () => {
    cues.replaceChildren(...[...(active?.activeCues ?? [])].map((cue) => h('div', '', {}, h('span', 'vp-cue', {}, (cue as VTTCue).getCueAsHTML()))))
  }

  const choose = (track?: TextTrack) => {
    active?.removeEventListener('cuechange', render)
    // `hidden` keeps the cues active without the native rendering
    for (const item of list()) item.mode = item === track ? 'hidden' : 'disabled'
    active = track
    active?.addEventListener('cuechange', render, { signal })
    select.value = `${track ? list().indexOf(track) : -1}`
    menu.toggleAttribute('data-active', !!track)
    render()
  }

  // Tracks can be added or removed at any time (new source, streaming libraries)
  const refresh = () => {
    const tracks = list()
    select.replaceChildren(option(off, -1), ...tracks.map((track, index) => option(track.label || track.language || `${index + 1}`, index)))
    menu.hidden = tracks.length === 0
    choose(tracks.find((track) => track === active) ?? tracks.find((track) => track.mode === 'showing'))
  }

  face.innerHTML = icon
  select.addEventListener('change', () => choose(list()[Number(select.value)]), { signal })
  media.textTracks.addEventListener('addtrack', refresh, { signal })
  media.textTracks.addEventListener('removetrack', refresh, { signal })
  // Hands the active track back to the native rendering when the player is destroyed
  signal.addEventListener('abort', () => {
    if (active) active.mode = 'showing'
  })
  refresh()

  player.root.append(cues)
  player.addControl(menu)
}
