import { useEffect, useRef, useState } from 'react'
import { Button, MenuButton, Row, Section, Segmented, SelectRow, Slider } from './ui.jsx'
import { useStudioProfile } from './use-studio-profile.js'
import { updateStudioAvatar } from '../lib/studio.js'
import { studioMovement } from '../lib/studio-engine/preview.js'
import { paintMovement } from '../lib/studio-engine/render.js'
import { t } from '../lib/i18n.js'
import Icon from './Icon.jsx'
import './studio-assets.css'

const playbackSpeeds = [{ value: 0.25, label: '¼×' }, { value: 0.5, label: '½×' }, { value: 1, label: '1×' }]
const views = [{ value: 'character', label: 'Character' }, { value: 'diagram', label: 'Diagram' }]
const sides = [{ value: '', label: 'Default' }, { value: 'Left', label: 'Left' }, { value: 'Right', label: 'Right' }]
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)')

function MovementPlayer({ exercise, identity, mode, onView, sided, compact }) {
  const stage = useRef(null), rig = useRef(null), diagram = useRef(null), phase = useRef(0)
  const [playing, setPlaying] = useState(() => !reduceMotion().matches)
  const [position, setPosition] = useState(0)
  const [speed, setSpeed] = useState(1)
  const [angle, setAngle] = useState(35)
  const [side, setSide] = useState('')
  const [showControls, setShowControls] = useState(false)
  const [fallback, setFallback] = useState(false)
  const useModel = mode === 'character' && !fallback

  useEffect(() => {
    const media = reduceMotion()
    const sync = () => { if (media.matches) setPlaying(false) }
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    const viewport = stage.current
    let frame, last = 0, lastPosition = 0, visible = true
    const paint = () => {
      if (!viewport.clientWidth || !viewport.clientHeight) return
      const ok = paintMovement({ rig: rig.current, diagram: diagram.current, width: viewport.clientWidth, height: viewport.clientHeight,
        exercise, identity, phase: phase.current, viewAngle: angle, activeSide: side, renderModel: useModel })
      if (useModel && !ok) setFallback(true)
    }
    const tick = now => {
      if (!visible || document.hidden) last = 0
      else if (!last || now - last >= 32) {
        if (last) phase.current = (phase.current + Math.min(now - last, 80) * speed / 2900) % 1
        last = now
        paint()
        if (now - lastPosition >= 85) {
          setPosition(Math.round(phase.current * 100))
          lastPosition = now
        }
      }
      frame = requestAnimationFrame(tick)
    }
    const resize = new ResizeObserver(paint)
    const intersection = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting })
    resize.observe(viewport)
    intersection.observe(viewport)
    paint()
    if (playing) frame = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(frame); resize.disconnect(); intersection.disconnect() }
  }, [exercise, identity, angle, side, useModel, playing, speed])

  const seek = percent => {
    setPlaying(false)
    phase.current = percent / 100
    setPosition(percent)
    const viewport = stage.current
    paintMovement({ rig: rig.current, diagram: diagram.current, width: viewport.clientWidth, height: viewport.clientHeight,
      exercise, identity, phase: phase.current, viewAngle: angle, activeSide: side, renderModel: useModel })
  }

  return <>
    <div className={'studio-motion-stage' + (compact ? ' compact' : '')} ref={stage}>
      <canvas className="studio-canvas" ref={rig} hidden={!useModel} role="img" aria-label={`${exercise[0]} character animation`} />
      <canvas className="studio-canvas" ref={diagram} hidden={useModel} role="img" aria-label={`${exercise[0]} movement diagram`} />
      <button type="button" className="iconbtn studio-play" onClick={() => setPlaying(value => !value)}
        aria-label={playing ? t('Pause') : t('Play')}><Icon name={playing ? 'pause' : 'play'} /></button>
    </div>
    <div className="studio-motion-controls">
      <Slider value={position} onChange={seek} ariaLabel="Rep position" ariaValueText={`${position}% of rep`} />
      <MenuButton title={t('Speed')} value={speed} options={playbackSpeeds} onChange={setSpeed} />
      <button type="button" className="iconbtn" aria-label="View options" aria-expanded={showControls}
        onClick={() => setShowControls(value => !value)}><Icon name="gear" /></button>
    </div>
    {showControls && <Section className="studio-motion-options">
      <Row title="View"><Segmented options={views} value={useModel ? 'character' : 'diagram'} onChange={onView} /></Row>
      {sided && <SelectRow title="Side" options={sides} value={side} onChange={setSide} />}
      <div className="studio-angle"><span>{t('Angle')}</span><Slider min={-180} max={180} value={angle} onChange={setAngle} ariaLabel={t('Angle')} />
        <Button size="sm" variant="ghost" onClick={() => setAngle(35)}>{t('Reset')}</Button></div>
    </Section>}
    {fallback && <div role="status" className="small muted">Diagram shown because WebGL is unavailable.</div>}
  </>
}

function MovementDemonstration({ movement, compact }) {
  const { identity, avatar } = useStudioProfile()
  const [part, setPart] = useState(0)
  const [message, setMessage] = useState('')
  const preview = studioMovement(movement, part, avatar.movementBindings)
  const save = patch => {
    try { updateStudioAvatar(patch); setMessage('') }
    catch { setMessage('This browser could not save your preference.') }
  }
  return <>
    {(preview.parts.length > 0 || preview.choices.length > 0) && <Section className="studio-motion-options">
      {preview.parts.length > 0 && <SelectRow title="Movement step" value={part} onChange={setPart}
        options={preview.parts.map((step, value) => ({ value, label: step.label }))} />}
      {preview.choices.length > 0 && <SelectRow title="Substitute" value={preview.substitute}
        options={[{ value: '', label: 'None' }, ...preview.choices.map(value => ({ value, label: value }))]}
        onChange={value => save({ movementBindings: { ...avatar.movementBindings, [preview.slot]: value } })} />}
    </Section>}
    {preview.exercise && <MovementPlayer key={preview.exercise[0]} exercise={preview.exercise} sided={preview.sided} identity={identity} compact={compact}
      mode={avatar.viewMode === 'diagram' ? 'diagram' : 'character'} onView={value => save({ viewMode: value })} />}
    <p className="small muted studio-motion-note">{preview.note || (!preview.exercise ? 'Demonstration unavailable for this movement.' : '')}</p>
    {message && <span role="status">{message}</span>}
  </>
}

export default function StudioMotion({ movement, compact, mini = false, onToggle }) {
  return <section className="studio-demo" aria-label="Movement demonstration">
    {!mini && <MovementDemonstration key={movement} movement={movement} compact={compact} />}
    {onToggle && <Button size="sm" variant="ghost" icon={mini ? 'expand' : 'minimize'} onClick={onToggle}>
      {mini ? t('Expand') : t('Minimize')}
    </Button>}
  </section>
}
