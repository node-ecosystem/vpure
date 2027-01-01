# vPure

vPure (pronounced _/vɪ pjʊr/_) is a fast and lightweight HTML5 video and audio player, with no dependencies.

Inspired by [vLitejs](https://github.com/vlitejs/vlite), redesigned around a single idea: **the media element is the only source of truth**, and the interface just reflects it.

- **Light**: about 4 kB gzipped for the core, 6 kB with every plugin, plus 3 kB of CSS
- **Complete core**: play, progress bar with buffer and time tooltip, volume slider, fullscreen (including iPhone), auto-hide, touch gestures
- **Tree-shakeable plugins**: hotkeys, playback speed, subtitles, mobile gestures
- **Accessible**: real buttons, ARIA sliders, full keyboard support, visible focus, reduced motion
- **Well-behaved**: no global state, typed API, SSR-safe import, and `destroy()` gives the original element back

### 📦 Size

Size of a default video player, JavaScript and CSS together:

| | vPure | [vLite](https://github.com/vlitejs/vlite) | [Plyr](https://github.com/sampotts/plyr) | [Video.js](https://github.com/videojs/video.js) |
| --- | --- | --- | --- | --- |
| Uncompressed | 27 kB | 47 kB | 230 kB | 821 kB |
| Compressed | 16 kB | 30 kB | 145 kB | 404 kB |
| Gzip | 6 kB | 8 kB | 38 kB | 92 kB |

<details>
<summary>Click to expand details</summary>

Measured with `vpurejs 1.1.2`, `vlitejs 8.1.1`, `plyr 3.8.5` and `@videojs/html 10.10.0` (the `video` player with its default skin), each bundled with Rolldown: as is, minified, then gzipped. vPure and vLite are counted without plugins; with every plugin vPure is 34 kB, 19 kB and 8 kB. Plyr and Video.js include more features in their default player, such as settings menus, picture-in-picture and AirPlay.

</details>

### ⚙️ Install

```sh
# npm
npm install vpurejs

# pnpm
pnpm add vpurejs

# yarn
yarn add vpurejs
```

### 📖 Usage

```html
<video id="player" src="video.mp4" poster="poster.jpg" preload="metadata"></video>
```

```ts
import { createPlayer, hotkeys, speed } from 'vpurejs'
import 'vpurejs/style.css'

const player = createPlayer('#player', {
  plugins: [hotkeys(), speed()]
})

player.on('paused', (paused) => console.log(paused ? 'paused' : 'playing'))
```

`createPlayer` accepts a CSS selector or a `<video>`/`<audio>` element. The element is wrapped, never replaced, so its classes, attributes and listeners are preserved.

The standard attributes of the element are the configuration: `autoplay`, `muted`, `loop`, `poster`, `preload`, and `<source>`/`<track>` children all work as usual. Keeping `controls` in the markup gives a working player before the script loads; vPure removes it when it takes over.

The player fills its container. Size it with CSS on the root element (see the `class` option) or on its parent; the aspect ratio comes from the media, or from the `width` and `height` attributes while it loads.

When the source cannot be loaded, the player tells the user "This media is not available". Change the text with `labels.error`, or style the `.vp-error` element.

### 🔧 Options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `controls` | `ControlName[] \| false` | all | Controls to display, in order, among `'play'`, `'progress'`, `'time'`, `'volume'`, `'spacer'`, `'fullscreen'`. The `'spacer'` pushes the following controls to the right edge. `false` renders no control bar. |
| `bigPlay` | `boolean` | `true` | Large play button over the video, shown until the first playback. |
| `startScreen` | `boolean` | `true` for videos, `false` for audio | Hide the control bar until the first playback. |
| `autoHide` | `number \| false` | `3000` | Delay in ms before hiding the video controls during playback. |
| `class` | `string` | | Extra class names for the root element. |
| `labels` | `Partial<Labels>` | English | Accessible names of the controls and error message, for translations. |
| `icons` | `Partial<Icons>` | | SVG markup by icon name. Inserted as HTML: only pass trusted markup. |
| `plugins` | `Plugin[]` | `[]` | Plugins to enable. |
| `provider` | `Provider` | `html5` | Media backend. |

### 🎛️ Player

| Member | Description |
| --- | --- |
| `media` | The target element. |
| `root` | The element wrapping the media and the controls. |
| `state` | The current state, read-only. |
| `signal` | An `AbortSignal` aborted when the player is destroyed. |
| `play()` | Returns a promise that rejects when the browser blocks playback. |
| `pause()`, `togglePlay()` | |
| `seek(time)` | Seeks to a time in seconds, clamped to the duration. |
| `setVolume(volume)` | Sets the volume from 0 to 1. Unmutes above 0, mutes at 0. |
| `setMuted(muted)` | |
| `setRate(rate)` | Sets the playback rate. |
| `setSource(source)` | Loads a new source. Playback continues if the player was playing. |
| `toggleFullscreen(enter?)` | Toggles the fullscreen, or enters (`true`) or exits (`false`) it. |
| `on(key, listener)` | Subscribes to a state key. Returns the unsubscribe function. |
| `addControl(element)` | Adds an element to the control bar, right after the spacer (at the end without a spacer). |
| `destroy()` | Removes the player and restores the original element. |

#### State

`player.on(key, (value, state) => {})` is called whenever a key changes:

| Key | Type | Description |
| --- | --- | --- |
| `paused` | `boolean` | Not playing. Also true once the media has ended or failed to load. |
| `ended` | `boolean` | |
| `started` | `boolean` | Playback has been requested at least once for the current source. |
| `waiting` | `boolean` | Playback was requested but is stalled waiting for data. |
| `seeking` | `boolean` | |
| `error` | `boolean` | The current source could not be loaded. |
| `currentTime` | `number` | Seconds. |
| `duration` | `number` | Seconds. `NaN` until the metadata is known. |
| `buffered` | `number` | End of the buffered range around `currentTime`, in seconds. |
| `volume` | `number` | 0 to 1. |
| `muted` | `boolean` | |
| `rate` | `number` | |
| `fullscreen` | `boolean` | |
| `idle` | `boolean` | The controls are hidden because of inactivity. |

The state follows the media element whatever triggers a change, so driving the element directly is fine: `player.media.currentTime = 30` updates the interface exactly like `player.seek(30)`. The native events remain available on `player.media`.

### 🧩 Plugins

Plugins are plain functions, imported only when used.

| Plugin | Options | Description |
| --- | --- | --- |
| `hotkeys()` | `seekStep = 5`, `volumeStep = 0.1` | Shortcuts while the focus is inside the player: <kbd>Space</kbd>/<kbd>K</kbd> play, <kbd>←</kbd>/<kbd>→</kbd> seek, <kbd>↑</kbd>/<kbd>↓</kbd> volume, <kbd>M</kbd> mute, <kbd>F</kbd> fullscreen, <kbd>Home</kbd>/<kbd>End</kbd> and <kbd>0</kbd>-<kbd>9</kbd> jump. |
| `speed()` | `rates = [0.5, 0.75, 1, 1.25, 1.5, 2]`, `label` | Playback speed menu. |
| `subtitles()` | `label`, `off`, `icon` | Menu for the `subtitles` and `captions` tracks. Cues are rendered above the control bar. |
| `mobile()` | `seekStep = 10` | Double tap on the left or right third of the video to seek; landscape lock while a landscape video is in fullscreen. |

Menus are native `<select>` elements, so they are accessible and use the system picker on phones.

A plugin receives the player. Register listeners with `player.signal` and they are removed on destroy:

```ts
import type { Plugin } from 'vpurejs'

const download = (): Plugin => (player) => {
  const button = document.createElement('button')
  button.className = 'vp-btn'
  button.textContent = '⬇'
  button.setAttribute('aria-label', 'Download')
  button.addEventListener('click', () => open(player.media.currentSrc), { signal: player.signal })
  player.addControl(button)
}
```

### 🎨 Styling

Override the custom properties on `.vp`, or on the class passed with the `class` option:

| Property | Default | |
| --- | --- | --- |
| `--vp-accent` | `#2f9bff` | Progress, volume and focus colour |
| `--vp-color` | `#fff` | Icons and text |
| `--vp-controls-bg` | gradient | Background of the video control bar |
| `--vp-controls-padding` | `8px` | Side padding of the control bar |
| `--vp-track`, `--vp-buffer` | translucent | Slider track and buffered part |
| `--vp-control-size` | `40px` | Size of the buttons |
| `--vp-track-size` | `4px` | Thickness of the sliders |
| `--vp-thumb-size` | `12px` | Size of the slider thumbs |
| `--vp-transition` | `0.2s` | Duration of the transitions |
| `--vp-font` | system | Font family |

The boolean state keys are mirrored on the root as `data-*` attributes (`data-paused`, `data-waiting`, `data-fullscreen`, `data-idle`...), so any state can be styled without JavaScript:

```css
.vp[data-ended] .vp-media {
  filter: grayscale(1);
}
```

### 🍳 Recipes

**Custom click behaviour.** Clicking the video toggles playback, and a double click toggles the fullscreen. On touch screens a tap first reveals hidden controls. To replace this, cancel the event from a listener on the media:

```ts
player.media.addEventListener('click', (event) => {
  event.preventDefault()
  player.toggleFullscreen()
})
```

**Translations and icons.**

```ts
createPlayer('#player', {
  labels: { play: 'Riproduci', pause: 'Pausa', mute: 'Disattiva audio' },
  icons: { play: '<svg viewBox="0 0 24 24"><path d="M6 4l14 8-14 8z"/></svg>' }
})
```

**Streaming libraries.** vPure only observes the media element, so it needs no adapter for libraries that attach to the same element, such as hls.js:

```ts
import Hls from 'hls.js'

const video = document.querySelector('video')
const hls = new Hls()
hls.loadSource('stream.m3u8')
hls.attachMedia(video)

createPlayer(video)
```

**Custom provider.** A provider adapts another media backend. It receives the target element, pushes every state change through `update`, and returns the playback methods:

```ts
import type { Provider } from 'vpurejs'

const provider: Provider = ({ media, update, signal }) => {
  // Create the backend in `media`, then report its changes:
  // update({ paused: false, currentTime: 12, duration: 60 })
  return {
    play: () => {},
    pause: () => {},
    seek: (time) => {},
    setVolume: (volume) => {},
    setMuted: (muted) => {},
    setRate: (rate) => {},
    setSource: (source) => {}
  }
}

createPlayer('#target', { provider })
```

### 🧭 Design notes

The choices below come from the recurring problems in the [vLitejs issues](https://github.com/vlitejs/vlite/issues).

| vLitejs | vPurejs |
| --- | --- |
| State kept in CSS classes and in flags set by the player's own methods, which can drift from the media ([#181](https://github.com/vlitejs/vlite/issues/181), [#142](https://github.com/vlitejs/vlite/issues/142)) | One store, refreshed from the media element on every media event. The interface only reads it. |
| Interface gated by a "ready" step ([#60](https://github.com/vlitejs/vlite/issues/60), [#116](https://github.com/vlitejs/vlite/issues/116), [#135](https://github.com/vlitejs/vlite/issues/135)) | No ready step: the current state is read at creation, and the loader only shows once playback is requested. |
| Global `registerPlugin`/`registerProvider` with string ids ([#79](https://github.com/vlitejs/vlite/issues/79)) | Plugins and providers are values passed in the options: tree-shakeable, typed, no registration order. |
| Listeners removed one by one; `destroy()` removes the media element from the page | One `AbortController` per player. `destroy()` restores the element and its attributes. |
| `<input type="range">` with touch workarounds ([#149](https://github.com/vlitejs/vlite/issues/149), [#117](https://github.com/vlitejs/vlite/issues/117)) | One slider built on Pointer Events, with a large hit area, used for progress and volume. |
| No buffer bar or tooltips ([#212](https://github.com/vlitejs/vlite/issues/212), [#211](https://github.com/vlitejs/vlite/issues/211)); volume bar as a plugin, no volume level icons ([#89](https://github.com/vlitejs/vlite/issues/89), [#158](https://github.com/vlitejs/vlite/issues/158)) | Built into the core slider. |
| Big play button moving on hover, time misaligned ([#216](https://github.com/vlitejs/vlite/issues/216), [#209](https://github.com/vlitejs/vlite/issues/209)) | Centring with margins and flexbox; hover only changes colours. |
| Fullscreen disabled on iPhone by user agent ([#171](https://github.com/vlitejs/vlite/issues/171)) | Feature detection, with the native video fullscreen as a fallback. |
| Tap handling split between the core and a plugin ([#145](https://github.com/vlitejs/vlite/issues/145), [#179](https://github.com/vlitejs/vlite/issues/179), [#202](https://github.com/vlitejs/vlite/issues/202)) | One click handler: reveal on tap, toggle when visible, cancellable with `preventDefault()`. |
| Forced 16/9 ratio, classes of the target lost ([#109](https://github.com/vlitejs/vlite/issues/109), [#45](https://github.com/vlitejs/vlite/issues/45)) | No forced ratio, the element is wrapped as is. |

### 📌 Notes

- Only HTML5 media are supported. There are no YouTube, Vimeo or Dailymotion providers.
- Live streams have no seek bar support: the duration is displayed as `--:--`.
- On iPhone the fullscreen is the native one, where the cues rendered by `subtitles()` are not visible.
- The controls are always laid out left to right.
- vPure targets evergreen browsers (ES2022, Pointer Events). It is developed against Chromium; Firefox and Safari are not covered by automated tests yet.

### 🛠️ Development

```sh
yarn install
yarn start   # build, then serve the demo on http://localhost:5173
yarn test
yarn lint
yarn build
```

### 📜 License

[MIT](LICENSE)
