export interface PlayerState {
  /**
  Not playing. Also true once the media has ended or failed to load.
  */
  paused: boolean
  ended: boolean
  /**
  Playback has been requested at least once for the current source.
  */
  started: boolean
  /**
  Playback was requested but is stalled waiting for data.
  */
  waiting: boolean
  seeking: boolean
  /**
  The current source could not be loaded.
  */
  error: boolean
  /**
  Seconds.
  */
  currentTime: number
  /**
  Seconds. `NaN` until the metadata is known.
  */
  duration: number
  /**
  End of the buffered range around `currentTime`, in seconds.
  */
  buffered: number
  /**
  0 to 1.
  */
  volume: number
  muted: boolean
  rate: number
  fullscreen: boolean
  /**
  The controls are hidden because of inactivity.
  */
  idle: boolean
}

/**
The part of the state owned by the provider.
*/
export type MediaState = Omit<PlayerState, 'fullscreen' | 'idle'>

export interface ProviderContext {
  /**
  The target element.
  */
  media: HTMLElement
  /**
  Pushes state changes to the player.
  */
  update: (patch: Partial<MediaState>) => void
  /**
  Aborted when the player is destroyed.
  */
  signal: AbortSignal
}

export interface ProviderApi {
  play: () => Promise<void> | void
  pause: () => void
  seek: (time: number) => void
  setVolume: (volume: number) => void
  setMuted: (isMuted: boolean) => void
  setRate: (rate: number) => void
  setSource: (source: string) => void
}

/**
Adapts a media backend to the player. It must push every state change through `update`.
*/
export type Provider = (context: ProviderContext) => ProviderApi

/**
Extends a player. Register listeners with `player.signal` so they are removed on destroy.
*/
export type Plugin = (player: Player) => void

export type ControlName = 'play' | 'progress' | 'time' | 'volume' | 'spacer' | 'fullscreen'

export type IconName =
  | 'play'
  | 'pause'
  | 'volumeHigh'
  | 'volumeLow'
  | 'volumeMuted'
  | 'fullscreenEnter'
  | 'fullscreenExit'

export type LabelName =
  | 'video'
  | 'audio'
  | 'play'
  | 'pause'
  | 'mute'
  | 'unmute'
  | 'enterFullscreen'
  | 'exitFullscreen'
  | 'seek'
  | 'volume'
  | 'error'

/**
SVG markup by icon name. Inserted as HTML: only pass trusted markup.
*/
export type Icons = Record<IconName, string>

export type Labels = Record<LabelName, string>

export interface Options {
  /**
  Controls to display, in order, or `false` for none. The `'spacer'` pushes the controls after it to the right edge. Defaults to all the controls available for the media type.
  */
  controls?: ControlName[] | false
  /**
  Large play button over the video. Default `true`.
  */
  bigPlay?: boolean
  /**
  Hide the control bar until the first playback. Default `true` for videos, `false` for audio.
  */
  startScreen?: boolean
  /**
  Delay in ms before hiding the video controls during playback, or `false` to keep them visible. Default `3000`.
  */
  autoHide?: number | false
  /**
  Extra class names for the root element.
  */
  class?: string
  labels?: Partial<Labels>
  icons?: Partial<Icons>
  plugins?: Plugin[]
  /**
  Media backend. Defaults to the HTML5 provider.
  */
  provider?: Provider
}

export interface Player {
  /**
  The target element.
  */
  readonly media: HTMLMediaElement
  /**
  The element wrapping the media and the controls.
  */
  readonly root: HTMLElement
  readonly state: Readonly<PlayerState>
  /**
  Aborted when the player is destroyed.
  */
  readonly signal: AbortSignal
  /**
  Rejects when the browser blocks playback (e.g. autoplay policy).
  */
  play: () => Promise<void>
  pause: () => void
  togglePlay: () => void
  /**
  Seeks to a time in seconds, clamped to the media duration.
  */
  seek: (time: number) => void
  /**
  Sets the volume (0 to 1). Unmutes when above 0, mutes at 0.
  */
  setVolume: (volume: number) => void
  setMuted: (isMuted: boolean) => void
  setRate: (rate: number) => void
  /**
  Loads a new source. Playback continues if the player was playing.
  */
  setSource: (source: string) => void
  /**
  Toggles the fullscreen, or enters (`true`) or exits (`false`) it.
  */
  toggleFullscreen: (shouldEnter?: boolean) => Promise<void>
  /**
  Subscribes to the changes of a state key. Returns the unsubscribe function.
  */
  on: <K extends keyof PlayerState>(
    key: K,
    listener: (value: PlayerState[K], state: Readonly<PlayerState>) => void
  ) => () => void
  /**
  Adds an element to the control bar, right after the spacer, or at the end without a spacer. No-op when the controls are disabled.
  */
  addControl: (element: HTMLElement) => void
  /**
  Removes the player and restores the original element.
  */
  destroy: () => void
}
