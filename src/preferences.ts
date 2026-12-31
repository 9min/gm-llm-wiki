// Some browser configurations block even the getter for localStorage.
// Disk-backed documents must remain usable when preferences are unavailable.
function storage(name: 'localStorage' | 'sessionStorage') {
  return {
    read(key: string) {
      try {
        return window[name].getItem(key)
      } catch {
        return null
      }
    },
    write(key: string, value?: string) {
      try {
        if (value === undefined) window[name].removeItem(key)
        else window[name].setItem(key, value)
        return true
      } catch {
        return false
      }
    },
  }
}
export const preferences = storage('localStorage')
export const tab = storage('sessionStorage')
