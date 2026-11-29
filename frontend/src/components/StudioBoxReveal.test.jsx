// @vitest-environment happy-dom
import { StrictMode, act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import StudioBoxReveal from './StudioBoxReveal.jsx'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let host, root, media

beforeEach(() => {
  vi.useFakeTimers()
  host = document.createElement('div')
  root = createRoot(host)
  media = Object.assign(new EventTarget(), { matches: false })
  vi.spyOn(window, 'matchMedia').mockReturnValue(media)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})
afterEach(() => {
  act(() => root.unmount())
  vi.restoreAllMocks()
  vi.useRealTimers()
})
const show = props => act(() => root.render(<StrictMode><StudioBoxReveal {...props} /></StrictMode>))
const advance = ms => act(() => { vi.advanceTimersByTime(ms) })

it('renders a quiet sealed box, then announces opening and delivers the current callback once', () => {
  const first = vi.fn(), latest = vi.fn()
  show({ onComplete: first })
  expect(host.querySelector('[role="status"]').textContent).toBe('')
  expect(host.querySelector('canvas').getAttribute('aria-hidden')).toBe('true')
  expect(host.querySelector('[data-phase="sealed"]')).toBeTruthy()
  show({ opening: true, onComplete: first })
  expect(host.querySelector('[data-phase="opening"] [role="status"]').textContent).toBe('Opening accessory box.')
  advance(650)
  show({ opening: true, onComplete: latest })
  advance(500)
  expect(first).not.toHaveBeenCalled()
  expect(latest).toHaveBeenCalledTimes(1)
  advance(2000)
  expect(latest).toHaveBeenCalledTimes(1)
})

it('immediately delivers the reward once when opened with reduced motion', () => {
  media.matches = true
  const complete = vi.fn()
  show({ opening: true, onComplete: complete })
  expect(complete).toHaveBeenCalledTimes(1)
})

it('finishes early when reduced motion is enabled mid-sequence', () => {
  const complete = vi.fn()
  show({ opening: true, onComplete: complete })
  media.matches = true
  act(() => media.dispatchEvent(new Event('change')))
  expect(complete).toHaveBeenCalledTimes(1)
  advance(2000)
  expect(complete).toHaveBeenCalledTimes(1)
})

it('cancels the result transition if the sheet closes or the sequence is skipped', () => {
  const complete = vi.fn()
  show({ opening: true, onComplete: complete })
  advance(480)
  act(() => root.render(null))
  advance(2000)
  expect(complete).not.toHaveBeenCalled()
})
