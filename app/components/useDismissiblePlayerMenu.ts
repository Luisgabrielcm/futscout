"use client"

import { useLayoutEffect, type RefObject } from "react"

const menus = new Set<HTMLDetailsElement>()
function dismiss(event: PointerEvent | KeyboardEvent) {
  const keyboard = event instanceof KeyboardEvent
  if (keyboard && event.key !== "Escape") return
  for (const menu of menus) {
    if (!menu.open || !keyboard && event.target instanceof Node && menu.contains(event.target)) continue
    menu.open = false
    if (keyboard) menu.querySelector("summary")?.focus({ preventScroll: true })
  }
}

/** One listener pair for every player surface; register before an interactive paint. */
export function useDismissiblePlayerMenu(ref: RefObject<HTMLDetailsElement | null>, enabled = true) {
  useLayoutEffect(() => {
    const element = ref.current
    if (!enabled || !element) return
    menus.add(element)
    if (menus.size === 1) {
      document.addEventListener("pointerdown", dismiss)
      document.addEventListener("keydown", dismiss)
    }
    return () => {
      menus.delete(element)
      if (!menus.size) {
        document.removeEventListener("pointerdown", dismiss)
        document.removeEventListener("keydown", dismiss)
      }
    }
  }, [ref, enabled])
}
