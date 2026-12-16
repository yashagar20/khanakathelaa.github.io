import { useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom'

// Everything here moves things. Nothing fades: opacity is never animated.
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

// Where each visited page was scrolled to, and the path at each step of the history.
const spots = new Map(), trail = []
let swiped = false // the browser already animated this step itself (a swipe back on a phone)
history.scrollRestoration = 'manual'
addEventListener('popstate', e => { swiped = !!e.hasUAVisualTransition })

/** The pages in the bottom bar. Moving between them changes the page under the bar; nothing slides. */
export const TABS = ['/delivery', '/account/orders', '/dining']

/** Pages that count as one screen change in place; moving between screens slides. */
const screenOf = ({ pathname, search }) => {
  if (pathname === '/login' || pathname === '/signup') return 'auth'
  if (pathname.startsWith('/owner')) return 'owner'
  return pathname.startsWith('/thela/') && new URLSearchParams(search).has('tab') ? pathname + '#about' : pathname
}

/** Puts a page back where it was left. Its content may still be loading, so this tries for a moment. */
function settle(top) {
  window.scrollTo({ top, behavior: 'instant' })
  if (!top) return
  const end = performance.now() + 1000
  let mine = true
  const stop = () => { mine = false }
  for (const e of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(e, stop, { once: true, passive: true })
  const again = () => {
    if (!mine || Math.abs(scrollY - top) < 2 || performance.now() > end) return
    window.scrollTo({ top, behavior: 'instant' }); requestAnimationFrame(again)
  }
  requestAnimationFrame(again)
}

/** A new page slides over the old one, which stays still. Going back slides it off again. */
export function usePageSlide() {
  const now = useLocation(), type = useNavigationType(), [shown, setShown] = useState(now), at = useRef(history.state?.idx ?? 0)
  const same = screenOf(now) === screenOf(shown)
  useLayoutEffect(() => { trail[history.state?.idx ?? 0] = now.pathname }, [now])
  useLayoutEffect(() => {
    const idx = history.state?.idx ?? 0, back = !!now.state?.back || (type === 'POP' && idx < at.current)
    at.current = idx
    if (same) return setShown(now)
    spots.set(shown.key, scrollY)
    const change = () => { flushSync(() => setShown(now)); settle(type === 'POP' ? spots.get(now.key) ?? 0 : 0) }
    const tabs = TABS.includes(now.pathname) && TABS.includes(shown.pathname)
    const plain = tabs || !document.startViewTransition || document.hidden || still() || now.state?.flood || (type === 'POP' && swiped) || (type === 'REPLACE' && !back)
    // Wait a tick: React cannot flush from inside its own commit.
    let live = true
    queueMicrotask(() => {
      if (!live) return
      if (plain) return change()
      document.documentElement.dataset.way = back ? 'back' : 'on'
      const t = document.startViewTransition(() => {
        const before = new Set(document.getAnimations())
        change()
        // The page arrives finished: nothing on it starts its own entrance while it slides.
        for (const a of document.getAnimations()) if (!before.has(a) && a.effect.getComputedTiming().endTime !== Infinity && !a.effect.target?.closest('.toast, .splash')) a.finish()
      })
      for (const p of [t.ready, t.finished, t.updateCallbackDone]) p.catch(() => {})
    })
    return () => { live = false }
  }, [now])
  return same ? now : shown
}

/** For back arrows. Steps back through the history when that leads to the right page, so it slides the right way. */
export function useBack(to) {
  const nav = useNavigate()
  return () => {
    const idx = history.state?.idx ?? 0
    if (idx && (!to || trail[idx - 1] === to)) nav(-1)
    else nav(to ?? '/delivery', { replace: true, state: { back: true } })
  }
}

/** The finder's opening: a glow rises over the page with the dark close behind it, then the finder takes over. */
export function flood(change) {
  const box = document.querySelector('.flood')
  if (still() || !box || !box.hidden) return change()
  box.hidden = false
  const at = (y, offset, easing) => ({ transform: `translateY(${y}dvh)`, offset, easing })
  box.firstChild.animate([at(100, 0, 'cubic-bezier(.2, .6, .4, 1)'), at(-20, .26, 'linear'), at(-75, .6, 'cubic-bezier(.3, 0, .75, .85)'), at(-215, 1)], { duration: 1500, fill: 'forwards' })
    .finished.catch(() => {}).then(() => { change(); return new Promise(r => setTimeout(r, 90)) }).then(() => { box.hidden = true; box.firstChild.getAnimations().forEach(a => a.cancel()) })
}

/** The greeting comes apart: the question becomes the box you type in, and the name becomes the title. */
export function unpack(page, hi, question) {
  const foot = page.querySelector('.ask-foot'), head = page.querySelector('header'), input = foot.querySelector('input'), title = head.querySelector('h1')
  const mid = r => r.top + r.height / 2, box = input.getBoundingClientRect(), when = { duration: 780, fill: 'backwards' }, GO = 'cubic-bezier(.16, 1, .3, 1)'
  const move = (from, to) => [{ ...from, offset: 0 }, { ...from, offset: .16, easing: GO }, { ...to, offset: 1 }]
  title.querySelectorAll('i').forEach(i => i.getAnimations().forEach(a => a.finish()))
  foot.animate(move({ transform: `translateY(${mid(question) - mid(box)}px)` }, { transform: 'none' }), when)
  input.animate(move({ textIndent: `${question.left - box.left - 5}px` }, { textIndent: '0px' }), when)
  head.animate(move({ transform: `translateY(${mid(hi) - mid(title.getBoundingClientRect())}px)` }, { transform: 'none' }), when)
  for (const b of page.querySelectorAll('header > button, form > div > button')) b.animate({ transform: ['scale(0)', 'none'] }, { duration: 220, delay: 120, easing: GO, fill: 'backwards' })
}

/** A closed sheet drops away. React has already let go of it, so a copy does the leaving. */
export function dropAway(dialog) {
  if (still()) return
  const r = dialog.getBoundingClientRect()
  if (!r.width) return
  const shade = document.createElement('div'), copy = dialog.cloneNode(true)
  shade.className = 'leaving'; shade.inert = true; shade.ariaHidden = 'true'
  copy.querySelectorAll('[id]').forEach(e => e.removeAttribute('id'))
  Object.assign(copy.style, { position: 'fixed', margin: 0, left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' })
  copy.setAttribute('open', ''); shade.append(document.createElement('div'), copy); document.body.append(shade)
  shade.firstChild.animate({ backgroundColor: ['rgb(8 8 10 / .78)', 'rgb(8 8 10 / 0)'] }, { duration: 200, easing: 'ease-in', fill: 'forwards' })
  copy.animate({ transform: ['none', `translateY(${innerHeight - r.top + 60}px)`] }, { duration: 200, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' }).finished.catch(() => {}).then(() => shade.remove())
}
