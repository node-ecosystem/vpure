export const noop = () => {}

/**
Runs an action whose failure is expected and needs no handling, such as a play request blocked by the browser.
*/
export async function attempt(action: () => unknown) {
  try {
    await action()
  } catch {
    // Expected
  }
}

export const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value))

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  attributes: Record<string, string> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag)
  if (className) element.className = className
  for (const name in attributes) element.setAttribute(name, attributes[name])
  element.append(...children)
  return element
}

export function setText(node: Node, text: string) {
  if (node.textContent !== text) node.textContent = text
}

const pad = (value: number) => `${value}`.padStart(2, '0')

/**
Formats seconds as `m:ss` or `h:mm:ss`. Unknown durations are rendered as `--:--`.
*/
export function formatTime(seconds: number, hasHours = seconds >= 3600): string {
  if (!Number.isFinite(seconds)) return '--:--'
  const total = Math.max(0, Math.floor(seconds))
  const minutes = Math.floor((total % 3600) / 60)
  return `${hasHours ? `${Math.floor(total / 3600)}:${pad(minutes)}` : minutes}:${pad(total % 60)}`
}

/**
A button-sized control backed by a native `<select>`, so the menu is accessible and costs no JS.
*/
export function createMenu(className: string, label: string) {
  const select = h('select', 'vp-select', { 'aria-label': label })
  const face = h('span', 'vp-menu-face')
  return { menu: h('div', `vp-btn vp-menu ${className}`, {}, face, select), face, select }
}

export const option = (text: string, value: string | number) => h('option', '', { value: `${value}` }, text)
