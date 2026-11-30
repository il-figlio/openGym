import { useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useUI } from '../store/useUI.js'
import { todayISO } from '../lib/format.js'
import { setStudioGear, updateStudioAvatar, withStudioWallet } from '../lib/studio.js'
import { BODYBEAST_GOLD } from '../lib/bodybeast-brand.js'
import { bindTurntable, forms, render } from '../lib/studio-engine/avatar3d.js'
import { BOX_PRICE, DAILY_POINTS, WEEKLY_POINTS, WEEKLY_TARGET, STUDIO_GEAR, STUDIO_SLOTS,
  boxPool, openRewardBox, ownsGear, redeemGear, rewardState, weekTrainingDays } from '../lib/studio-rewards.js'
import { characterPalettes, useStudioProfile } from './use-studio-profile.js'
import { Button, Row, Section, Segmented } from './ui.jsx'
import Icon from './Icon.jsx'
import StudioBoxReveal from './StudioBoxReveal.jsx'
import './studio-rewards.css'

const points = amount => `${amount} pts`
const gearViews = [{ value: 'item', label: 'Item' }, { value: 'avatar', label: 'On your avatar' }]
const catalogViews = [{ value: 'all', label: 'All gear' }, { value: 'owned', label: 'Owned' }, { value: 'redeem', label: 'Can redeem' }]
const allOptions = { value: '', label: 'All' }
const slotOptions = [allOptions, ...Object.entries(STUDIO_SLOTS).map(([value, label]) => ({ value, label }))]
const collectionOptions = [allOptions, ...forms.map(form => ({
  value: form.id, label: form.name.split(' ').at(-1), name: form.name,
})), { value: 'training', label: 'Training' }]
const collectionOf = item => item.inspiredBy || 'training'
const neutralGearColor = '#b9a489'
const gearCameras = {
  head: { angle: .36, target: [0, 1.72, 0], halfHeight: .36 },
  shoulders: { angle: .36, target: [0, 1.43, 0], halfHeight: .52 },
  wrists: { angle: .64, target: [.27, 1.06, .02], halfHeight: .38 },
  back: { angle: Math.PI + .36, target: [0, 1.29, -.14], halfHeight: .49 },
}
const itemCameras = {
  'rift-visor': { angle: .37, target: [0, 1.65, .06], halfHeight: .27 },
  'ion-bracers': { angle: .75, target: [.30, .99, .04], halfHeight: .32 },
  'signal-pack': { angle: Math.PI + .54, target: [0, 1.25, -.19], halfHeight: .39 },
  'ember-mantles': { angle: .46, target: [0, 1.42, .03], halfHeight: .50 },
  'suncrest': { angle: .22, target: [0, 1.77, .12], halfHeight: .33 },
  'abyss-lens': { angle: .30, target: [0, 1.66, .14], halfHeight: .28 },
  'barkplate': { angle: Math.PI + .38, target: [0, 1.26, -.22], halfHeight: .43 },
  'solar-collar': { angle: Math.PI + .38, target: [0, 1.32, -.20], halfHeight: .43 },
  'training-pack': { angle: Math.PI + .38, target: [0, 1.26, -.22], halfHeight: .43 },
}
const gearCamera = item => itemCameras[item.id] || gearCameras[item.slot]
const gearColor = item => characterPalettes[item.inspiredBy]?.color || neutralGearColor

function GearInspiration({ item }) {
  const form = forms.find(form => form.id === item.inspiredBy)
  return <span className="studio-gear-family" style={{ '--gear-family-accent': gearColor(item) }}>{form?.name ?? 'Training gear'}</span>
}

function GearTier({ item }) {
  const tier = item.price >= 90 ? 'Signature' : item.price > 0 ? 'Core' : 'Starter'
  return <span className="studio-gear-tier" data-tier={tier.toLowerCase()}>{tier}</span>
}

const pendingThumbnails = new Map()
let thumbnailObserver

function watchThumbnail(canvas, enter) {
  if (typeof IntersectionObserver !== 'function') {
    enter()
    return () => {}
  }
  thumbnailObserver ||= new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue
      const draw = pendingThumbnails.get(target)
      pendingThumbnails.delete(target)
      thumbnailObserver.unobserve(target)
      draw?.()
    }
  }, { rootMargin: '160px 0px' })
  pendingThumbnails.set(canvas, enter)
  thumbnailObserver.observe(canvas)
  return () => {
    pendingThumbnails.delete(canvas)
    thumbnailObserver.unobserve(canvas)
  }
}

function GearThumbnail({ identity: { form, accent, outfit }, item }) {
  const ref = useRef(null)
  useEffect(() => {
    const canvas = ref.current
    let frame, observer
    const draw = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (canvas.clientWidth) render(canvas, { form, accent, outfit, gear: { [item.slot]: item.name }, gearOnly: item.slot,
          angle: gearCamera(item).angle, software: true, thumbnail: true })
      })
    }
    const stopWatching = watchThumbnail(canvas, () => {
      if (typeof ResizeObserver === 'function') {
        observer = new ResizeObserver(draw)
        observer.observe(canvas)
      } else window.addEventListener('resize', draw)
      draw()
    })
    return () => {
      stopWatching()
      observer?.disconnect()
      window.removeEventListener('resize', draw)
      cancelAnimationFrame(frame)
    }
  }, [form, accent, outfit, item])
  return <canvas className="studio-gear-art studio-gear-model" style={{ '--gear-light': gearColor(item) }} width="160" height="160" aria-hidden="true" ref={ref} />
}

function GearPreview({ identity, item, form, onAvatar, animateIn, highlightRun }) {
  const ref = useRef(null)
  const controller = useRef(null)
  const options = useRef(null)
  const entryFrame = useRef(null)
  const lastOnAvatar = useRef(onAvatar)
  const stopEntry = () => cancelAnimationFrame(entryFrame.current)
  const rotate = direction => {
    stopEntry()
    controller.current?.rotate(direction * Math.PI / 8)
  }
  useEffect(() => {
    if (onAvatar) cancelAnimationFrame(entryFrame.current)
    options.current = { ...identity, camera: onAvatar ? gearCamera(item) : undefined, gearOnly: onAvatar ? undefined : item.slot,
      highlightSlot: onAvatar ? item.slot : undefined,
      gear: { ...(onAvatar ? identity.gear : {}), [item.slot]: item.name } }
    if (lastOnAvatar.current !== onAvatar) controller.current?.view(gearCamera(item).angle)
    else controller.current?.redraw()
    lastOnAvatar.current = onAvatar
  }, [identity, item, onAvatar])
  useEffect(() => {
    const view = bindTurntable(ref.current, () => options.current)
    controller.current = view
    const angle = gearCamera(item).angle
    if (animateIn) {
      const start = performance.now()
      const turn = now => {
        const progress = Math.min(Math.max((now - start) / 420, 0), 1)
        view.view(angle - .54 * (1 - progress) ** 3)
        if (progress < 1) entryFrame.current = requestAnimationFrame(turn)
      }
      view.view(angle - .54)
      entryFrame.current = requestAnimationFrame(turn)
    } else view.view(angle)
    return () => {
      cancelAnimationFrame(entryFrame.current)
      view.destroy()
      controller.current = null
    }
  }, [item, animateIn])
  useEffect(() => {
    if (!onAvatar || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const start = performance.now()
    let frame
    function pulse(now) {
      const progress = Math.min(Math.max((now - start) / 870, 0), 1)
      options.current.highlight = .78 * Math.sin(Math.PI * progress) ** 1.5
      if (progress < 1) frame = requestAnimationFrame(pulse)
    }
    frame = requestAnimationFrame(pulse)
    return () => cancelAnimationFrame(frame)
  }, [item, onAvatar, highlightRun])
  const label = onAvatar ? `${form.name} wearing ${item.name}` : item.name
  return <div className={'studio-character-stage studio-reward-hero studio-gear-preview' + (onAvatar ? ' studio-gear-try-on' : ' studio-gear-model')}
    style={{ '--character-accent': identity.accent, '--gear-light': gearColor(item) }} data-nodrag>
    <canvas className="studio-canvas" aria-label={`${label}, rotatable preview`} ref={ref} onPointerDownCapture={stopEntry} onKeyDownCapture={stopEntry} />
    <div className="studio-gear-rotation" role="group" aria-label="Rotate gear preview">
      <button type="button" aria-label="Rotate left" onClick={() => rotate(-1)}><Icon name="chevronLeft" /></button>
      <button type="button" aria-label="Reset angle" onClick={() => { stopEntry(); controller.current?.view(gearCamera(item).angle) }}><Icon name="reset" /></button>
      <button type="button" aria-label="Rotate right" onClick={() => rotate(1)}><Icon name="chevronRight" /></button>
    </div>
  </div>
}

function buy(action, item) {
  return withStudioWallet(avatar => {
    const rewards = rewardState(avatar)
    const result = action === 'box' ? openRewardBox(rewards) : redeemGear(rewards, item.id)
    updateStudioAvatar({ rewards: result.rewards })
    return result.item
  })
}

function RewardSheet({ close, kind, item }) {
  const { rewards, identity, form } = useStudioProfile()
  const [revealed, setRevealed] = useState(null)
  const [pendingBoxItem, setPendingBoxItem] = useState(null)
  const [animateIn, setAnimateIn] = useState(false)
  const [view, setView] = useState('item')
  const [highlightRun, setHighlightRun] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const pending = useRef(false)
  const heading = useRef(null)
  const headingId = useId()
  const gear = revealed || item
  const opening = Boolean(pendingBoxItem)
  const owned = gear && ownsGear(rewards, gear)
  const wearing = gear && identity.gear[gear.slot] === gear.name
  const eligible = kind === 'box' && !gear && !opening ? boxPool(rewards) : []
  const price = gear?.price ?? BOX_PRICE
  useEffect(() => {
    const dialog = heading.current?.closest('[role="dialog"]')
    dialog?.setAttribute('aria-labelledby', headingId)
    return () => dialog?.removeAttribute('aria-labelledby')
  }, [headingId])
  useEffect(() => {
    if (kind === 'box' && (opening || revealed)) heading.current?.focus({ preventScroll: true })
  }, [opening, revealed, kind])
  const act = async callback => {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setMessage('')
    try { await callback() }
    catch (error) { setMessage(error.message) }
    finally { pending.current = false; setBusy(false) }
  }
  const finishBoxReveal = (skip = false) => {
    if (!pendingBoxItem) return
    setAnimateIn(!skip && !matchMedia('(prefers-reduced-motion: reduce)').matches)
    setRevealed(pendingBoxItem)
    setPendingBoxItem(null)
  }
  const purchase = () => act(async () => {
    if (opening) return
    const acquired = await buy(kind, gear)
    setView('item')
    if (kind === 'box') setPendingBoxItem(acquired)
    else setRevealed(acquired)
  })
  const equipOnAvatar = () => act(async () => {
    await setStudioGear(gear.slot, gear.name)
    setView('avatar')
    setHighlightRun(value => value + 1)
  })
  return <div className={'studio-reward-sheet' + (animateIn ? ' revealed' : '')}>
    <h3 id={headingId} tabIndex={-1} ref={heading}>{gear?.name || 'Accessory box'}</h3>
    {gear
      ? <GearPreview identity={identity} item={gear} form={form} onAvatar={view === 'avatar'} animateIn={animateIn} highlightRun={highlightRun} />
      : <div className="studio-reward-hero studio-box-stage"><StudioBoxReveal accent={identity.accent} opening={opening} onComplete={finishBoxReveal} /></div>}
    {gear ? <>
      <Segmented className="studio-gear-views" value={view} options={gearViews} onChange={setView} of={gear.name} />
      <GearTier item={gear} />
      <p className="small muted studio-gear-meta"><GearInspiration item={gear} /> <span>·</span> {STUDIO_SLOTS[gear.slot]} <span>·</span> {wearing ? 'Equipped' : revealed ? 'Added to Locker' : owned ? 'Owned' : points(price)}</p>
      <p className="studio-gear-description">{gear.description}</p>
    </> : !opening && (eligible.length ? <>
      <p>One of {eligible.length} unowned accessories. Each has the same chance. Scroll to see all rewards and direct prices.</p>
      <div className="studio-box-pool" role="region" aria-label="Possible box rewards" tabIndex={0} data-nodrag>
        <ul>
          {eligible.map(candidate => <li key={candidate.id}><span>{candidate.name}</span><small>{points(candidate.price)}</small></li>)}
        </ul>
      </div>
    </> : <p>You've collected every accessory available from the box.</p>)}
    {message && <p role="status" className="small">{message}</p>}
    {opening && <Button variant="ghost" onClick={() => finishBoxReveal(true)}>Skip animation</Button>}
    {!owned && !opening && (gear || eligible.length > 0) && <Button variant="primary" icon={kind === 'box' ? 'gift' : 'sparkles'} disabled={busy || rewards.points < price}
      onClick={purchase}>
      {rewards.points < price ? `${price - rewards.points} more points needed` : kind === 'box' ? `Open for ${points(price)}` : `Redeem for ${points(price)}`}
    </Button>}
    {owned && <Button variant="primary" icon={wearing ? 'check' : 'sparkles'} disabled={busy || wearing}
      onClick={equipOnAvatar}>{wearing ? 'Equipped' : 'Equip accessory'}</Button>}
    <Button variant="ghost" onClick={close}>Done</Button>
  </div>
}

export function openRewardDetail(item) {
  useUI.getState().openSheet(close => <RewardSheet close={close} kind="item" item={item} />)
}

export function RewardShopEntry() {
  const { rewards } = useStudioProfile()
  const nav = useNavigate()
  return <Section className="studio-reward-entry">
    <Row icon="trophy" iconTint="var(--orange)" title="Rewards" subtitle="Redeem gear or open an accessory box."
      value={points(rewards.points)} accessory="chevron" onClick={() => nav('/locker/rewards')} />
  </Section>
}

function CatalogFilters({ label, options, value, onChange }) {
  const id = useId()
  return <div className="studio-filter-group" role="group" aria-labelledby={id}>
    <span id={id} className="studio-filter-label">{label}</span>
    <div className="studio-filter-chips">
      {options.map(option => <button type="button" className="studio-filter-chip" key={option.value}
        aria-pressed={option.value === value} aria-label={option.name} onClick={() => onChange(option.value)}>{option.label}</button>)}
    </div>
  </div>
}

function catalogEmptyText(view, scoped, unowned, rewards) {
  if (!scoped.length) return 'No gear matches these filters.'
  if (view === 'owned') return 'You haven’t collected gear in this selection yet.'
  if (!unowned.length) return 'You’ve collected all gear in this selection.'
  const nearest = unowned.reduce((cheapest, item) => item.price < cheapest.price ? item : cheapest)
  return `${points(nearest.price - rewards.points)} more for ${nearest.name}.`
}

export default function StudioRewards() {
  const nav = useNavigate()
  const { rewards, identity } = useStudioProfile()
  const [catalogView, setCatalogView] = useState('all')
  const [slot, setSlot] = useState('')
  const [collection, setCollection] = useState('')
  const catalogModes = useRef(null)
  const week = weekTrainingDays(rewards, todayISO())
  const boxRemaining = boxPool(rewards).length
  const owned = STUDIO_GEAR.filter(item => ownsGear(rewards, item))
  const scoped = STUDIO_GEAR.filter(item => (!slot || item.slot === slot) && (!collection || collectionOf(item) === collection))
  const unowned = scoped.filter(item => !ownsGear(rewards, item))
  const catalog = catalogView === 'owned' ? scoped.filter(item => ownsGear(rewards, item))
    : catalogView === 'redeem' ? unowned.filter(item => rewards.points >= item.price) : scoped
  const boxGap = BOX_PRICE - rewards.points
  const boxText = !boxRemaining ? owned.length === STUDIO_GEAR.length ? 'Collection complete.' : 'All box rewards collected.'
    : boxGap > 0 ? `${points(boxGap)} to earn before you can open a box.` : 'One surprise accessory you don’t own yet.'
  const resetFilters = () => {
    setCatalogView('all')
    setSlot('')
    setCollection('')
    catalogModes.current?.querySelector('button')?.focus({ preventScroll: true })
  }
  return <div className="narrow studio-reward-shop" style={{ '--bodybeast-gold': BODYBEAST_GOLD }}>
    <div className="hdr"><div className="row studio-reward-heading">
      <button type="button" className="iconbtn" aria-label="Back to Locker" data-back="/locker" onClick={() => nav('/locker')}>
        <Icon name="chevronLeft" /></button>
      <div><h1>Rewards</h1><div className="sub">BodyBeast Locker</div></div>
    </div><span className="tag studio-balance" aria-label={`${rewards.points} points available`}>{points(rewards.points)}</span></div>
    <div className="card studio-box-card">
      <StudioBoxReveal accent={identity.accent} compact />
      <div><h3>Accessory box</h3>
        <p className="small muted">{boxText}</p>
        <Button size="sm" variant="tinted" icon="gift" disabled={!boxRemaining}
          onClick={() => useUI.getState().openSheet(close => <RewardSheet close={close} kind="box" />)}>
          View box · {points(BOX_PRICE)}
        </Button>
      </div>
    </div>
    <Section title="Earn points">
      <Row icon="dumbbell" iconTint="var(--acc)" title="Complete a workout" subtitle="First completed workout each day" value={`+${DAILY_POINTS}`} />
      <Row icon="calendar" iconTint="var(--orange)" title="Train 3 days in a week" subtitle={`${Math.min(week, WEEKLY_TARGET)} of ${WEEKLY_TARGET} training days · Monday to Sunday`} value={`+${WEEKLY_POINTS}`} />
    </Section>
    <Section title="Gear collection" footer={`${owned.length} of ${STUDIO_GEAR.length} collected. Gear fits all five characters.`}>
      <div className="studio-catalog-filters">
        <div ref={catalogModes}><Segmented value={catalogView} options={catalogViews} onChange={setCatalogView} of="Gear collection" /></div>
        <CatalogFilters label="Slot" value={slot} options={slotOptions} onChange={setSlot} />
        <CatalogFilters label="Collection" value={collection} options={collectionOptions} onChange={setCollection} />
        <div className="studio-catalog-summary">
          <span role={catalog.length ? 'status' : undefined}>{catalog.length} {catalog.length === 1 ? 'item' : 'items'}</span>
          {(slot || collection || catalogView !== 'all') && <button type="button" className="studio-clear-filters" onClick={resetFilters}>Clear filters</button>}
        </div>
      </div>
      {catalog.length ? <div className="studio-reward-grid">
        {catalog.map(item => {
          const status = identity.gear[item.slot] === item.name ? 'Equipped' : ownsGear(rewards, item) ? 'Owned' : points(item.price)
          return <button type="button" className="studio-gear-card" key={item.id} onClick={() => openRewardDetail(item)}>
            <GearThumbnail item={item} identity={identity} />
            <span><strong>{item.name}</strong><GearInspiration item={item} /><small>{STUDIO_SLOTS[item.slot]} · {status}</small></span>
          </button>
        })}
      </div> : <p className="studio-catalog-empty small muted" role="status">{catalogEmptyText(catalogView, scoped, unowned, rewards)}</p>}
    </Section>
  </div>
}
