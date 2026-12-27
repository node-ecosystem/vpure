import { createMenu, option } from '../dom.ts'
import type { Plugin } from '../types.ts'

export interface SpeedOptions {
  /**
  Selectable playback rates. Default `[0.5, 0.75, 1, 1.25, 1.5, 2]`.
  */
  rates?: number[]
  /**
  Accessible name of the control. Default `'Playback speed'`.
  */
  label?: string
}

/**
Adds a playback speed menu to the control bar.
*/
export const speed = ({ rates = [0.5, 0.75, 1, 1.25, 1.5, 2], label = 'Playback speed' }: SpeedOptions = {}): Plugin => (player) => {
  const { menu, face, select } = createMenu('vp-speed', label)
  select.append(...rates.map((rate) => option(`${rate}×`, rate)))

  const render = (rate: number) => {
    face.textContent = `${rate}×`
    select.value = `${rate}`
  }
  render(player.state.rate)
  player.on('rate', render)
  select.addEventListener('change', () => player.setRate(Number(select.value)), { signal: player.signal })
  player.addControl(menu)
}
