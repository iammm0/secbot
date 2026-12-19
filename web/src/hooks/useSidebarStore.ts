import { useSyncExternalStore } from 'react'

function readRightOpen() {
  try {
    return localStorage.getItem('secbot-right-rail-open') !== '0'
  } catch {
    return true
  }
}

let state = {
  leftOpen: typeof window !== 'undefined' && !window.matchMedia('(max-width: 767px)').matches,
  rightOpen: readRightOpen(),
}
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
const getSnapshot = () => state

function setOpen(side: 'leftOpen' | 'rightOpen', open: boolean) {
  if (state[side] === open) return
  state = { ...state, [side]: open }
  if (side === 'rightOpen') {
    try {
      localStorage.setItem('secbot-right-rail-open', open ? '1' : '0')
    } catch {
      /* ignore storage restrictions */
    }
  }
  listeners.forEach((listener) => listener())
}

export function useSidebarStore() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

useSidebarStore.setLeftOpen = (open: boolean) => setOpen('leftOpen', open)
useSidebarStore.setRightOpen = (open: boolean) => setOpen('rightOpen', open)
