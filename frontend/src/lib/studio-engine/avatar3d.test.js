import { expect, it, vi } from 'vitest'
import { STUDIO_GEAR } from '../studio-rewards.js'
import { forms, makeModel, render, TRIANGLE_FLOATS } from './avatar3d.js'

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
