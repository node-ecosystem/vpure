type Listener<T, K extends keyof T> = (value: T[K], state: Readonly<T>) => void

export interface Store<T> {
  state: T
  set: (patch: Partial<T>) => void
  on: <K extends keyof T>(key: K, listener: Listener<T, K>) => () => void
  clear: () => void
}

export function createStore<T extends object>(state: T): Store<T> {
  const listeners = new Map<keyof T, Set<Listener<T, any>>>()

  return {
    state,
    set(patch) {
      const changed: (keyof T)[] = []
      for (const key in patch) {
        const value = patch[key] as T[typeof key]
        if (Object.is(state[key], value)) continue
        state[key] = value
        changed.push(key)
      }
      // Notify once the whole patch is applied, so listeners always read a consistent state
      for (const key of changed) {
        const group = listeners.get(key) ?? []
        for (const listener of group) listener(state[key], state)
      }
    },
    on(key, listener) {
      let group = listeners.get(key)
      if (!group) listeners.set(key, group = new Set())
      group.add(listener)
      return () => group.delete(listener)
    },
    clear: () => listeners.clear()
  }
}
