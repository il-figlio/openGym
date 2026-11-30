import { expect, it, vi } from 'vitest'
import { STUDIO_GEAR } from '../studio-rewards.js'
import { forms, makeModel, render, TRIANGLE_FLOATS } from './avatar3d.js'
import { studioMovement } from './preview.js'
import { paintMovement } from './render.js'

function triangles(vertices) {
  const result = []
  for (let i = 0; i < vertices.length; i += TRIANGLE_FLOATS) result.push(vertices.subarray(i, i + TRIANGLE_FLOATS).join(','))
  return result
}

it.each(forms)('renders the same accessory geometry on and off $name', ({ id: form }) => {
  for (const outfit of ['Classic', 'Summit']) {
    const appearance = { form, outfit, accent: '#ab80cc' }
    const base = new Map()
    for (const triangle of triangles(makeModel(appearance))) base.set(triangle, (base.get(triangle) || 0) + 1)

    for (const item of STUDIO_GEAR) {
      const equipped = { ...appearance, gear: { [item.slot]: item.name } }
      const detached = triangles(makeModel({ ...equipped, gearOnly: item.slot }))
      const body = new Map(base)
      const worn = triangles(makeModel(equipped)).filter(triangle => {
        const count = body.get(triangle) || 0
        if (count) body.set(triangle, count - 1)
        return count === 0
      })
      expect(detached.length, item.name).toBeGreaterThan(0)
      expect(worn, item.name).toEqual(detached)
    }
  }
})

it('gives each item a distinct position mesh within its slot', () => {
  const silhouettes = new Map()
  for (const item of STUDIO_GEAR) {
    const appearance = { form: 'explorer', gear: { [item.slot]: item.name }, gearOnly: item.slot }
    const vertices = makeModel(appearance)
    const vertexWidth = TRIANGLE_FLOATS / 3
    const points = new Set()
    for (let i = 0; i < vertices.length; i += vertexWidth) {
      const point = vertices.subarray(i, i + 3)
      expect(point.every(Number.isFinite), item.name).toBe(true)
      points.add(point.join(','))
    }
    expect(points.size, item.name).toBeGreaterThan(3)
    const key = item.slot + ':' + [...points].sort().join(';')
    expect(silhouettes.get(key), item.name).toBeUndefined()
    silhouettes.set(key, item.name)
  }
})

it('detaches only the requested socket from a full equipped look', () => {
  const gear = { head: 'Fern circlet', shoulders: 'Field shields', wrists: 'Ion bracers', back: 'Barkplate' }
  for (const slot of Object.keys(gear)) {
    const appearance = { form: 'warden', gearOnly: slot }
    expect(makeModel({ ...appearance, gear })).toEqual(makeModel({ ...appearance, gear: { [slot]: gear[slot] } }))
  }
})

const looks = {
  explorer: { head: 'Beacon crown', shoulders: 'Flight shells', wrists: 'Glacier wraps', back: 'Signal pack' },
  warden: { head: 'Fern circlet', shoulders: 'Field shields', wrists: 'Ion bracers', back: 'Barkplate' },
  paladin: { head: 'Suncrest', shoulders: 'Ember mantles', wrists: 'Gold wrist wraps', back: 'Solar collar' },
  tidal: { head: 'Abyss lens', shoulders: 'Prism pauldrons', wrists: 'Pulse cuffs', back: 'Comet vanes' },
  revenant: { head: 'Rift visor', shoulders: 'Veil guards', wrists: 'Eclipse clasps', back: 'Lunar fins' },
}

it.each(forms)('renders the equipped $name look in real workout poses', ({ id: form }) => {
  function raster(exercise, gear, phase, viewAngle) {
    let pixels
    const context = {
      createImageData: (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
      putImageData: image => { pixels = image.data },
    }
    const rig = { clientWidth: 112, clientHeight: 96, getContext: type => type === '2d' ? context : null }
    expect(paintMovement({
      rig, width: 112, height: 96, exercise, identity: { form, outfit: 'Classic', gear },
      phase, viewAngle, renderModel: true,
    })).toBe(true)
    return pixels
  }

  vi.stubGlobal('window', { devicePixelRatio: 1 })
  try {
    for (const movement of ['Dumbbell Shoulder Press', 'Flat dumbbell press', 'Dumbbell Squat', 'EZ Bar Row']) {
      const { exercise } = studioMovement(movement, 0)
      for (const [phase, angle] of [[0.18, 24], [0.5, 164]]) {
        const plain = raster(exercise, {}, phase, angle)
        const equipped = raster(exercise, looks[form], phase, angle)
        expect(equipped.some((value, index) => value !== plain[index]), movement).toBe(true)
      }
    }
  } finally {
    vi.unstubAllGlobals()
  }
})

it('redraws the software preview when the item, view or canvas size changes', () => {
  const context = {
    createImageData: (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
    putImageData: vi.fn(),
  }
  const canvas = { clientWidth: 48, clientHeight: 48, getContext: () => context }
  const options = { software: true, gearOnly: 'head', gear: { head: 'Rift visor' } }
  render(canvas, options)
  render(canvas, options)
  expect(context.putImageData).toHaveBeenCalledTimes(1)

  render(canvas, { ...options, angle: .7 })
  render(canvas, { ...options, angle: .7, highlightSlot: 'head', highlight: .5 })
  render(canvas, { ...options, gear: { head: 'Halo arc' } })
  expect(context.putImageData).toHaveBeenCalledTimes(4)

  canvas.clientWidth = 56
  render(canvas, { ...options, gear: { head: 'Halo arc' } })
  expect(context.putImageData).toHaveBeenCalledTimes(5)
})

it('reuses the thumbnail raster workspace while painting distinct meshes', () => {
  const allocate = vi.fn((width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }))
  const makeCanvas = () => {
    const ctx = { createImageData: allocate, putImageData: vi.fn() }
    return { clientWidth: 51, clientHeight: 52, ctx, getContext: () => ctx }
  }
  const visor = makeCanvas(), crown = makeCanvas()
  const options = { software: true, thumbnail: true, gearOnly: 'head' }
  render(visor, { ...options, gear: { head: 'Rift visor' } })
  const visorPixels = visor.ctx.putImageData.mock.calls[0][0].data.slice()
  render(crown, { ...options, gear: { head: 'Beacon crown' } })
  expect(allocate).toHaveBeenCalledTimes(1)
  expect(crown.ctx.putImageData.mock.calls[0][0].data).not.toEqual(visorPixels)
})
