import { useLayoutEffect, useRef } from 'react'
import { BODYBEAST_GOLD } from '../lib/bodybeast-brand.js'
import './studio-box-reveal.css'

const duration = 1150
const clamp = value => Math.max(0, Math.min(1, value))
const smooth = value => { const t = clamp(value); return t * t * (3 - 2 * t) }

// Chamfered horizontal section, in clockwise order as seen from above.
function rim(width, depth, y, cut) {
  return [[-width + cut, y, -depth], [width - cut, y, -depth], [width, y, -depth + cut], [width, y, depth - cut],
    [width - cut, y, depth], [-width + cut, y, depth], [-width, y, depth - cut], [-width, y, -depth + cut]]
}

function project([x, y, z]) {
  return [160 + x * .92 - z * .39, 159 + (x * .39 + z * .92) * .43 - y * .90]
}

function path(ctx, points) {
  ctx.beginPath()
  ctx.moveTo(...points[0])
  for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i])
  ctx.closePath()
}

function polygon(ctx, points, fill) {
  path(ctx, points)
  ctx.fillStyle = fill
  ctx.fill()
}

function glow(ctx, x, y, width, height, color, opacity) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(width, height)
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  gradient.addColorStop(0, color)
  gradient.addColorStop(1, color + '00')
  ctx.globalAlpha *= opacity
  ctx.fillStyle = gradient
  ctx.fillRect(-1, -1, 2, 2)
  ctx.restore()
}

// Colors are ordered around the shell. The key light comes from the upper left.
const rubber = ['#374047', '#363e41', '#1b2226', '#242c30', '#384045', '#515a5c', '#343c40', '#454d50']
const steel = ['#69777d', '#5d6769', '#3a4143', '#495154', '#596366', '#798285', '#596366', '#69777d']
const bronze = ['#ae8246', '#c69b57', '#8c693d', '#c39354', '#dcad60', '#edc887', '#b38a50', '#8c693d']
const goldMark = [[0,9],[28,30],[39,30],[50,37],[61,30],[72,30],[100,9],[93,46],[76,58],[69,79],[50,94],[31,79],[24,58],[7,46]]

function brushed(ctx, from, to, stops) {
  const gradient = ctx.createLinearGradient(...from, ...to)
  for (const [offset, color] of stops) gradient.addColorStop(offset, color)
  return gradient
}

function drawCase(ctx, angle, light, accent) {
  const hinge = ([x, y, z]) => [x, 8 + (z + 53) * Math.sin(angle) + (y - 8) * Math.cos(angle),
    -53 + (z + 53) * Math.cos(angle) - (y - 8) * Math.sin(angle)]
  let onLid = false
  const face = (vertices, color) => {
    const points = vertices.map(point => project(onLid ? hinge(point) : point))
    const [[ax, ay], [bx, by], [cx, cy]] = points
    if ((bx - ax) * (cy - ay) > (by - ay) * (cx - ax)) polygon(ctx, points, color)
  }
  const edge = (lower, upper, colors) => {
    lower.forEach((point, i) => {
      const next = (i + 1) % lower.length
      face([point, lower[next], upper[next], upper[i]], colors[i])
    })
  }

  const sole = rim(91, 49, -40, 11)
  const body = rim(98, 56, -31, 14)
  const lip = rim(98, 56, 6, 14)
  edge(sole, body, rubber)
  edge(body, lip, rubber)
  face([[78,-26,56],[-78,-26,56],[-82,-22,56],[-82,1,56],[82,1,56],[82,-22,56]],
    brushed(ctx, [54,145], [228,195], [[0,'#565c5e'], [.5,'#383f42'], [1,'#2b3236']]))
  for (const z of [-27, -14, 18, 31]) {
    face([[98,-23,z-2],[98,-23,z+2],[98,2,z+2],[98,2,z-2]], '#343d40')
  }
  edge(lip, rim(97, 55, 8, 14), bronze)
  face(rim(97, 55, 8, 14), '#5d6261')
  ctx.save()
  const inside = rim(92, 50, 8.1, 12)
  path(ctx, inside.map(project))
  ctx.clip()
  face(inside, '#101519')
  face(rim(90, 48, -8, 12), '#2a3236')
  face(rim(74, 34, -7.9, 8), '#20272b')
  if (light) glow(ctx, ...project([0, -6, 0]), 86, 29, accent, light * .91)
  ctx.restore()

  // Two reinforced closing straps, a gold-edged collar and the BodyBeast inlay.
  for (const x of [-66, 66]) {
    face([[x + 8, -31, 56], [x - 8, -31, 56], [x - 8, 5, 56], [x + 8, 5, 56]], '#20262a')
    face([[x + 4, -23, 56], [x - 4, -23, 56], [x - 4, 3, 56], [x + 4, 3, 56]], '#596064')
    face([[x + 4, -1, 56], [x - 4, -1, 56], [x - 4, 2, 56], [x + 4, 2, 56]], '#d4af6c')
  }
  const collar = (radius, fill) => {
    const circle = Array.from({ length: 12 }, (_, i) => {
      const a = -i * Math.PI / 6
      return [Math.cos(a) * radius, -12 + Math.sin(a) * radius, 56.2]
    })
    face(circle, fill)
  }
  collar(17, '#202529')
  collar(15, '#bd975c')
  collar(13.5, '#474b49')
  polygon(ctx, goldMark.map(([x,y]) => project([(x - 50) * .185, -12 + (50 - y) * .185, 57])), BODYBEAST_GOLD)

  onLid = true
  const seal = rim(97, 55, 8.5, 14)
  const lower = rim(99, 57, 12, 15)
  const shoulder = rim(99, 57, 21, 15)
  const top = rim(91, 49, 29, 12)
  edge(seal, lower, rubber)
  edge(lower, shoulder, rubber)
  edge(shoulder, top, steel)
  face(top, '#4b5356')
  face(rim(85, 43, 29.1, 10), '#343c3f')
  face(rim(82, 40, 29.2, 10), brushed(ctx, [74,108], [226,150], [[0,'#5d686d'], [.4,'#455055'], [1,'#353c40']]))
  for (const x of [-59, 59]) {
    face([[x - 6, 29.3, -40], [x + 5, 29.3, -40], [x + 5, 29.3, 40], [x - 6, 29.3, 40]], '#252e32')
    face([[x - 4, 29.4, -38], [x - 1, 29.4, -38], [x - 1, 29.4, 38], [x - 4, 29.4, 38]], '#bd965a')
  }
  for (const z of [-16, 0, 16]) {
    face([[-32, 29.4, z - 2], [27, 29.4, z - 2], [32, 29.4, z + 1], [-27, 29.4, z + 1]], '#30383c')
    face([[-27, 29.4, z + 1], [32, 29.4, z + 1], [30, 29.4, z + 2.3], [-25, 29.4, z + 2.3]], '#687074')
  }
  face(seal.reverse(), '#485054')
  face(rim(91, 49, 8.4, 12).reverse(), '#151b1e')
  face(rim(83, 40, 8.3, 10).reverse(), '#2b3337')
  for (const z of [-22, 0, 22]) {
    face([[-57, 8.2, z + 2], [52, 8.2, z + 2], [57, 8.2, z - 2], [-52, 8.2, z - 2]], '#384246')
  }
}

function drawBurst(ctx, progress, accent) {
  const t = clamp((progress - .32) / .68)
  if (!t) return
  const light = Math.sin(t * Math.PI)
  ctx.save()
  ctx.globalCompositeOperation = 'screen'
  ctx.globalAlpha = light * .42
  const beam = brushed(ctx, [158,160], [158,59], [[0,accent], [.15,accent], [1,accent + '00']])
  for (const [left, right] of [[-44,-20],[-19,9],[18,52]]) {
    polygon(ctx, [[154 + left * .2, 160],[161 + right * .2,160],[160 + right,54],[160 + left,54]], beam)
  }
  ctx.globalAlpha = 1
  glow(ctx, 160, 159, 62, 14, accent, light * .9)
  glow(ctx, 161, 144 - 57 * t, 58 + 26 * t, 28 + 26 * t, accent, light * .77)
  const star = Math.pow(light, 4)
  const starY = 144 - 57 * t
  glow(ctx, 161, starY, 25, 17, '#fff4db', star * .85)
  ctx.globalAlpha = star * .84
  polygon(ctx, [[161,starY-8],[163,starY-1.1],[180,starY],[163,starY+1.1],
    [161,starY+8],[159,starY+1.1],[142,starY],[159,starY-1.1]], '#fff4db')
  ctx.globalAlpha = 1
  for (let i = 0; i < 20; i++) {
    // Fixed directions make captures repeatable and keep moving particles continuous.
    const flight = clamp((t - (i % 4) * .042) / .83)
    if (!flight || flight === 1) continue
    const direction = i * 2.4
    const spread = Math.sin(direction) * (42 + (i % 3) * 24)
    const rise = 67 + (i % 5) * 15
    const x = 161 + spread * flight
    const y = 143 - rise * flight + 23 * flight * flight
    const length = 1.1 + (1 - flight) * 3
    ctx.save()
    ctx.globalAlpha *= Math.sin(Math.PI * flight)
    ctx.translate(x, y)
    ctx.rotate(Math.atan2(spread, rise))
    polygon(ctx, [[0,-length], [1.2,0], [0,length], [-1.2,0]], i % 3 ? accent : '#fff3d5')
    ctx.restore()
  }
  ctx.restore()
}

function paint(canvas, progress, accent) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(canvas.width / 320, 0, 0, canvas.height / 320, 0, 0)
  ctx.clearRect(0, 0, 320, 320)
  const lift = clamp((progress - .14) / .48)
  const angle = 1.74 * (1 - Math.pow(1 - lift, 3)) + .055 * Math.sin(lift * Math.PI * 2)
  const light = Math.sin(Math.PI * clamp((progress - .19) / .81))
  glow(ctx, 162, 205, 109, 24, '#000000', .83)
  drawCase(ctx, angle, light, accent)
  if (progress > .80) {
    ctx.save()
    ctx.globalCompositeOperation = 'destination-out'
    ctx.globalAlpha = smooth((progress - .80) / .20)
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, 320, 320)
    ctx.restore()
  }
  drawBurst(ctx, progress, accent)
}

export default function StudioBoxReveal({ accent = BODYBEAST_GOLD, opening = false, compact = false, onComplete }) {
  const canvas = useRef(null)
  const latest = useRef({ accent, onComplete })
  const completed = useRef(false)

  useLayoutEffect(() => {
    latest.current = { accent, onComplete }
    if (!opening) paint(canvas.current, 0, accent)
  }, [accent, opening, onComplete])

  useLayoutEffect(() => {
    if (!opening) { completed.current = false; return }
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame, timer
    const finish = () => {
      if (completed.current) return
      completed.current = true
      cancelAnimationFrame(frame)
      clearTimeout(timer)
      latest.current.onComplete?.()
    }
    if (media.matches) { finish(); return }
    const start = performance.now()
    const draw = now => {
      const t = clamp((now - start) / duration)
      paint(canvas.current, t, latest.current.accent)
      if (t < 1) frame = requestAnimationFrame(draw)
    }
    const motionChanged = () => { if (media.matches) finish() }
    frame = requestAnimationFrame(draw)
    timer = setTimeout(finish, duration)
    media.addEventListener('change', motionChanged)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(timer)
      media.removeEventListener('change', motionChanged)
    }
  }, [opening])

  const resolution = compact ? 256 : 640
  return <div className={'studio-box-reveal' + (compact ? ' studio-box-reveal--compact' : '')}
    data-phase={opening ? 'opening' : 'sealed'}>
    <canvas width={resolution} height={resolution} ref={canvas} aria-hidden="true" />
    {!compact && <span className="studio-box-reveal-status" role="status">{opening ? 'Opening accessory box.' : ''}</span>}
  </div>
}
