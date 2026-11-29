import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { isoOf } from '../lib/format.js'
import { setsDone } from '../lib/history.js'
import { t } from '../lib/i18n.js'
import { applyStudioAppearance, createStudioProfile, parseStudioBackup, selectStudioProfile, setStudioGear, studioAsset, studioAvatar, studioProfile, studioProfileBackup,
  updateStudioAvatar, updateStudioProfile } from '../lib/studio.js'
import { bindTurntable, forms, render } from '../lib/studio-engine/avatar3d.js'
import { characterPalettes, outfitAvailable, outfits, prepareStudioLook, useStudioProfile } from './use-studio-profile.js'
import { ownsGear, STUDIO_GEAR, STUDIO_SLOTS } from '../lib/studio-rewards.js'
import { openRewardDetail, RewardShopEntry } from './StudioRewards.jsx'
import { Button, Row, Section, SelectRow, Switch, TextField } from './ui.jsx'
import Icon from './Icon.jsx'
import './studio-assets.css'

const accents = [
  ['Glacier', '#62b4eb'], ['Fern', '#8db58a'], ['Coral', '#ef947b'], ['Amethyst', '#b39adf'], ['Amber', '#e4b666'],
]

function CharacterPreview({ form, identity }) {
  const canvas = useRef(null), controller = useRef(null), appearance = useRef(identity)
  const [back, setBack] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  useEffect(() => {
    const element = canvas.current
    const view = bindTurntable(element, () => appearance.current)
    controller.current = view
    const onResize = () => {
      if (element.clientWidth && !render(element, { ...appearance.current, angle: 0.34 })) setUnavailable(true)
      view.redraw()
    }
    const observer = new ResizeObserver(onResize)
    observer.observe(element)
    onResize()
    return () => { observer.disconnect(); view.destroy(); controller.current = null }
  }, [])
  useEffect(() => {
    appearance.current = identity
    controller.current?.redraw()
  }, [identity])
  return <div className="card studio-character-card">
    <div className="studio-character-stage" style={{ '--character-accent': identity.accent }}>
      <canvas ref={canvas} className="studio-canvas" aria-label={form.name + ', rotatable preview'} />
      {unavailable && <div className="studio-character-fallback" role="status">3D preview unavailable</div>}
      <Button size="sm" icon="repeat" className="studio-turn" onClick={() => {
        controller.current?.view(!back ? Math.PI + 0.15 : 0.34)
        setBack(!back)
      }}>{back ? 'Show front' : 'Show back'}</Button>
    </div>
    <div className="studio-character-label"><strong>{form.name}</strong><span className="small muted">{form.type}</span></div>
  </div>
}

function CharacterPortrait({ form }) {
  return <span className="studio-portrait" aria-hidden="true" style={{
    backgroundImage: `url("${studioAsset('avatars.webp')}")`, backgroundPosition: `${forms.indexOf(form) * 25}% 48%`,
  }} />
}

export function StudioLockerEntry() {
  const { form } = useStudioProfile()
  const nav = useNavigate()
  return <button type="button" className="studio-locker-link" aria-label="Locker" title={`Customize ${form.name}`} onClick={() => nav('/locker')}>
    <CharacterPortrait form={form} /><span>Locker</span></button>
}

function chooseCharacter(selected, onChange) {
  useUI.getState().openSheet(close => <>
    <h3>Choose a character</h3>
    <div className="sect-b">{forms.map(form =>
      <button type="button" className="lrow tap studio-form-row" key={form.id} onClick={() => { close(); onChange(form.id) }}>
        <CharacterPortrait form={form} />
        <span className="lrow-m"><span className="lrow-t">{form.name}</span><span className="lrow-s">{form.type}</span></span>
        {selected === form.id && <Icon name="check" className="lrow-k" />}
      </button>)}</div>
  </>)
}

function chooseGear(title, options, selected, onChange) {
  useUI.getState().openSheet(close => <>
    <h3>{title}</h3>
    <div className="sect-b">{options.map(({ name, available, note }) =>
      <Row key={name} title={name} subtitle={note} icon={available ? 'sparkles' : 'lock'}
        accessory={selected === name ? 'check' : 'none'} onClick={available ? () => { close(); onChange(name) } : undefined} />)}</div>
  </>)
}

function AccessoryPicker({ slot, close }) {
  const { identity, rewards } = useStudioProfile()
  const [message, setMessage] = useState('')
  const changing = useRef(false)
  const choose = async name => {
    if (changing.current) return
    changing.current = true
    setMessage('')
    try { await setStudioGear(slot, name); close() }
    catch (error) { setMessage(error.message) }
    finally { changing.current = false }
  }
  const preview = item => { if (!changing.current) openRewardDetail(item) }
  const selected = identity.gear[slot]
  return <>
    <h3>{STUDIO_SLOTS[slot]}</h3>
    <div className="sect-b">
      <Row title="None" accessory={selected === 'None' ? 'check' : 'none'} onClick={() => choose('None')} />
      {STUDIO_GEAR.filter(item => item.slot === slot).map(item => {
        const owned = ownsGear(rewards, item)
        return <Row key={item.id} title={item.name} icon={owned ? 'sparkles' : 'lock'}
          subtitle={owned ? undefined : `Preview · ${item.price} pts`}
          accessory={selected === item.name ? 'check' : owned ? 'none' : 'chevron'}
          onClick={owned ? () => choose(item.name) : () => preview(item)} />
      })}
    </div>
    {message && <p role="status" className="small">{message}</p>}
  </>
}

function NameSheet({ initial, title, onSave, close }) {
  const [name, setName] = useState(initial)
  const [error, setError] = useState('')
  return <form onSubmit={event => {
    event.preventDefault()
    try { onSave(name); close() }
    catch (issue) { setError(issue.message) }
  }}>
    <h3>{title}</h3>
    <TextField aria-label="Profile name" value={name} onChange={event => setName(event.target.value)} required maxLength={48} />
    {error && <p role="status" className="small">{error}</p>}
    <Button className="studio-name-save" type="submit" variant="primary">{t('Save')}</Button>
  </form>
}

function downloadJson(data, name) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name.replace(/[^\p{L}\p{N}_ .-]/gu, '_')
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

export function StudioLocker() {
  const nav = useNavigate()
  const { avatar, form, profile, profiles, completions, identity, program } = useStudioProfile()
  const file = useRef(null), historyFile = useRef(null), lookFile = useRef(null)
  const lookRequest = useRef(0)
  const [message, setMessage] = useState('')
  const [lookMessage, setLookMessage] = useState('')
  const matchAppAccent = avatar.matchAppAccent !== false
  const save = action => {
    try { action(); setMessage('') }
    catch (error) { setMessage(error.message || 'The browser could not save this change.') }
  }
  const openName = create => useUI.getState().openSheet(close => <NameSheet close={close}
    initial={create ? '' : profile.name} title={create ? 'New profile' : 'Rename profile'}
    onSave={name => {
      if (!create) return updateStudioProfile({ name })
      useStore.getState().assertStudioProfileSaved()
      createStudioProfile({ name })
    }} />)
  const openCharacter = () => chooseCharacter(form.id, value => save(() => {
    if (value !== form.id) updateStudioProfile({ form: value, accent: characterPalettes[value].color })
  }))
  const loadLook = async event => {
    const selected = event.target.files?.[0]
    event.target.value = ''
    if (!selected) return
    const request = ++lookRequest.current
    try {
      const text = await selected.text()
      if (request !== lookRequest.current) return
      if (studioProfile().id !== profile.id) throw new Error('The active profile changed. Choose the look file again.')
      const currentAvatar = studioAvatar()
      const { appearance, locked } = prepareStudioLook(JSON.parse(text), { avatar: currentAvatar, identity, program })
      applyStudioAppearance(appearance)
      setLookMessage(locked.length ? `Look applied. Still locked: ${locked.join(', ')}.` : 'Look applied.')
    } catch (error) {
      if (request === lookRequest.current) setLookMessage(error instanceof SyntaxError ? 'Choose a BodyBeast look file.' : error.message)
    }
  }
  const importFile = async (event, importHistory) => {
    const selected = event.target.files?.[0]
    event.target.value = ''
    if (!selected) return
    try {
      const backup = parseStudioBackup(await selected.text())
      if (!importHistory) {
        const { profile: saved, data } = backup
        if (!saved || !forms.some(form => form.id === saved.form) || !/^#[\da-f]{6}$/i.test(saved.accent))
          throw new Error('The backup does not contain a valid character profile.')
        let training = null
        if (backup.version === 2) {
          const { readBackupFile } = await import('../lib/backup-media.js')
          training = (await readBackupFile(new Blob([JSON.stringify(backup.training)]))).state
        }
        useStore.getState().assertStudioProfileSaved()
        createStudioProfile({ name: saved.name, form: saved.form, accent: saved.accent }, data, training)
        setMessage('Profile imported.')
        return
      }
      if (backup.version === 2) throw new Error('Choose Restore profile backup to bring back this BodyBeast profile.')
      const { appendStudioHistory, prepareStudioHistory } = await import('../lib/studio-import.js')
      const { S, update } = useStore.getState()
      const workouts = prepareStudioHistory(backup, S)
      let count = 0
      update(state => { count = appendStudioHistory(state, workouts) })
      setMessage(count ? `Imported ${count} workout${count === 1 ? '' : 's'}.` : 'No new workouts to import.')
    } catch (error) { setMessage(error instanceof SyntaxError ? 'Choose a Training Studio profile backup.' : error.message) }
  }
  return <div className="narrow studio-locker">
    <div className="hdr">
      <div className="row"><button type="button" className="iconbtn" aria-label="Back to Home" onClick={() => nav('/home')}><Icon name="chevronLeft" /></button>
        <div><h1>Locker</h1><div className="sub">{profile.name}</div></div></div>
      <button type="button" className="iconbtn" aria-label="Choose a character" onClick={openCharacter}>
        <Icon name="personCircle" /></button>
    </div>
    <CharacterPreview form={form} identity={identity} />
    <RewardShopEntry />
    <Section title="Appearance">
      <Row icon="personCircle" iconTint="var(--acc)" title="Character" value={form.name} accessory="chevron"
        onClick={openCharacter} />
      <Row icon="sparkles" iconTint="var(--purple)" title="Outfit" value={identity.outfit} accessory="chevron"
        onClick={() => chooseGear('Outfit', outfits.map(name => {
          const available = outfitAvailable(name, avatar, program)
          return { name, available, note: available ? '' : name === 'Midnight' ? 'Unlocks after 3 workouts' : 'Complete the Build or Bulk series' }
        }), identity.outfit, value => save(() => updateStudioAvatar({ outfit: value })))} />
      <Row icon="palette" iconTint="var(--blue)" title="Accent" className="studio-accent-row">
        <div className="studio-swatches" role="group" aria-label="Accent color">
          {accents.map(([name, color]) => <button type="button" className="swatch" aria-label={name} aria-pressed={identity.accent === color}
            key={color} style={{ background: color }} onClick={() => save(() => updateStudioProfile({ accent: color }))}>
            {identity.accent === color && <Icon name="check" />}
          </button>)}
          <span className="swatch studio-custom-accent"><Icon name="plus" />
            <input type="color" value={identity.accent} aria-label="Choose custom accent"
              onChange={event => save(() => updateStudioProfile({ accent: event.target.value }))} /></span>
        </div>
      </Row>
    </Section>
    <Section title="App theme">
      <Row icon="palette" iconTint="var(--acc)" title="Match character color" subtitle="Use your character accent throughout BodyBeast.">
        <Switch checked={matchAppAccent} aria-label="Match character color" onChange={value => save(() => updateStudioAvatar({ matchAppAccent: value }))} />
      </Row>
      <Row title="Use character palette" value={characterPalettes[form.id].label} accessory="chevron"
        onClick={() => save(() => updateStudioProfile({ accent: characterPalettes[form.id].color }))} />
      {!matchAppAccent && <Row title="Choose app colors" accessory="chevron" onClick={() => nav('/settings/look')} />}
    </Section>
    <Section title="Gear" footer="Earn points to add more gear to your Locker.">
      {Object.entries(STUDIO_SLOTS).map(([slot, label]) => <Row key={slot} title={label} value={identity.gear[slot]} accessory="chevron"
        onClick={() => useUI.getState().openSheet(close => <AccessoryPicker slot={slot} close={close} />)} />)}
      <Row icon="trophy" iconTint="var(--orange)" title="Workouts completed" value={completions} />
    </Section>
    <Section title="Looks" footer={lookMessage ? <span role="status">{lookMessage}</span> : null}>
      <Row icon="folder" title="Import look" subtitle="Apply a BodyBeast appearance file." onClick={() => lookFile.current.click()} />
      <Row icon="download" title="Export look" subtitle="Share your character, outfit, colors, and gear." onClick={() => save(() => downloadJson({
        format: 'bodybeast.look', version: 1, ...identity, matchAppAccent,
      }, `${form.name} - BodyBeast look.json`))} />
      <input ref={lookFile} type="file" aria-label="BodyBeast look file" accept=".json,application/json" onChange={loadLook} hidden />
    </Section>
    <Section title="Profiles and data" footer={message ? <span role="status">{message}</span> : null}>
      <SelectRow icon="personCircle" title="Local profile" value={profile.id} onChange={id => save(() => { useStore.getState().assertStudioProfileSaved(); selectStudioProfile(id) })}
        options={profiles.map(p => ({ value: p.id, label: p.name }))} />
      <Row icon="pencil" title="Rename profile" accessory="chevron" onClick={() => openName(false)} />
      <Row icon="plusCircle" title="New profile" accessory="chevron" onClick={() => openName(true)} />
      <Row icon="download" title="Export profile backup" subtitle="Character, rewards, and training data as JSON. Media files export separately in Settings." onClick={() => save(() => downloadJson(studioProfileBackup(useStore.getState().S), profile.name + ' - training profile.json'))} />
      <Row icon="folder" title="Restore profile backup" subtitle="Import a backup as a new local profile." onClick={() => file.current.click()} />
      <Row icon="history" title="Import workout history" onClick={() => historyFile.current.click()} />
      <input ref={file} type="file" aria-label="Profile backup file" accept=".json,application/json" onChange={event => importFile(event, false)} hidden />
      <input ref={historyFile} type="file" aria-label="Workout history file" accept=".json,application/json" onChange={event => importFile(event, true)} hidden />
    </Section>
  </div>
}

export function StudioRings({ workouts }) {
  const nav = useNavigate()
  const first = new Date(), last = isoOf(first)
  first.setDate(first.getDate() - 6)
  const recent = workouts.filter(w => w.d >= isoOf(first) && w.d <= last && setsDone(w) > 0)
  const values = [recent.length, recent.reduce((n, w) => n + setsDone(w), 0), new Set(recent.map(w => w.d)).size]
  const labels = ['Workouts', 'Sets logged', 'Training days']
  const keys = ['sessions', 'sets', 'days']
  const defaults = [3, 60, 3]
  const saved = useStudioProfile().avatar.goals
  const goals = keys.map((key, i) => Number.isInteger(saved?.[key]) && saved[key] > 0 ? saved[key] : defaults[i])
  return <section className="card studio-rings" aria-label="Training rings">
    <div className="row between"><div><h3>Training rings</h3><div className="small muted">Last 7 days</div></div>
      <button type="button" aria-label="Open training stats" className="iconbtn" onClick={() => nav('/stats')}><Icon name="chart" /></button></div>
    <div className="studio-ring-body"><div className="studio-ring-dial" aria-hidden="true">
      {values.map((value, i) => <i key={labels[i]} style={{ '--fill': `${Math.min(1, value / goals[i])}turn` }} />)}
    </div><dl>{values.map((value, i) => <div key={labels[i]}><dt>{labels[i]}</dt><dd>{value}<small> / {goals[i]}</small></dd></div>)}</dl></div>
  </section>
}
