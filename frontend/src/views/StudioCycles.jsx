import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { fmtDate, todayISO } from '../lib/format.js'
import { REST } from '../lib/rotation.js'
import { STUDIO_CYCLES, availableCycleRestDays, cycleProgress, cycleSchedule, importStudioCycle, moveStudioCycleWorkout, startStudioCycle, stopStudioCycle } from '../lib/studio-cycles.js'
import { ownsStudioCycleDay, validStudioCycle } from '../lib/studio-cycle-pins.js'
import { afterScrollRestore } from '../components/Modals.jsx'
import Icon from '../components/Icon.jsx'
import { Button, Row, Section, TextField } from '../components/ui.jsx'
import './studio-cycles.css'

const update = change => useStore.getState().update(change)
const official = 'https://www.bodi.com/products/body-beast'
const restoreFocus = ref => requestAnimationFrame(() => afterScrollRestore(() => {
  if (!useUI.getState().sheets.length) ref.current?.focus()
}))

function cycleSize(cycle) {
  return `${cycle.weeks.length} weeks · ${cycle.weeks.flat().filter(Boolean).length} workouts`
}

function downloadTemplate() {
  const { name, weeks } = STUDIO_CYCLES[0]
  const blob = new Blob([JSON.stringify({ format: 'bodybeast.calendar', version: 1, name: `${name} example`, weeks: [weeks[0]] }, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'bodybeast-calendar.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function StartCycle({ cycle, expected, close, onStarted }) {
  const [date, setDate] = useState(todayISO)
  const [message, setMessage] = useState('')
  const start = () => {
    try { update(s => startStudioCycle(s, cycle, date, todayISO(), expected)); close(); onStarted() }
    catch (error) { setMessage(error.message) }
  }
  return <div className="studio-cycle-start">
    <h3>{cycle.name}</h3>
    <p className="small muted">{cycleSize(cycle)}</p>
    <p>{cycle.description}</p>
    <label htmlFor="studio-cycle-start">Start date
      <TextField type="date" id="studio-cycle-start" value={date} min={todayISO()}
        onChange={e => { setDate(e.target.value); setMessage('') }} />
    </label>
    <p className="small muted">{expected ? 'This replaces your active cycle. ' : ''}Cycle days take priority in the calendar. Ending the cycle restores the previous schedule.</p>
    {message && <p role="alert">{message}</p>}
    <Button variant="primary" onClick={start} disabled={!date}>{expected ? 'Replace active cycle' : 'Start cycle'}</Button>
  </div>
}

function MoveSession({ day, expected, close, onMoved }) {
  const state = useStore(store => store.S)
  const [message, setMessage] = useState('')
  const restDays = availableCycleRestDays(state)
  const move = to => {
    try { update(s => moveStudioCycleWorkout(s, day.date, to, todayISO(), expected)); close(); onMoved(to) }
    catch (error) { setMessage(error.message) }
  }
  return <>
    <h3>Move workout</h3>
    <p className="small muted">Choose an upcoming rest day in this cycle.</p>
    {message && <p role="alert">{message}</p>}
    {restDays.length ? <Section>{restDays.map(candidate =>
      <Row key={candidate.date} title={fmtDate(candidate.date, true, true)} icon="calendar" onClick={() => move(candidate.date)} />)}</Section> :
      <p>No rest days are available.</p>}
  </>
}

function EndCycle({ expected, close, onEnded }) {
  const [message, setMessage] = useState('')
  const end = () => {
    try { update(s => stopStudioCycle(s, expected)); close(); onEnded() }
    catch (error) { setMessage(error.message) }
  }
  return <div className="studio-cycle-start">
    <h3>End this cycle?</h3>
    <p className="muted">Your previous schedule returns. Logged workouts stay in your history.</p>
    {message && <p role="alert">{message}</p>}
    <Button variant="danger" onClick={end}>End cycle</Button>
    <Button variant="ghost" onClick={close}>Cancel</Button>
  </div>
}

function ActiveCycle({ cycle, state, onEnded }) {
  const weekTitle = useRef(null)
  const [announcement, setAnnouncement] = useState('')
  const today = todayISO()
  const { logged, total } = cycleProgress(state)
  const totalWeeks = cycle.days.length / 7
  const upcoming = cycle.days.findIndex(day => day.date >= today)
  const [week, setWeek] = useState(() => upcoming < 0 ? totalWeeks - 1 : Math.floor(upcoming / 7))
  const current = Math.min(week, totalWeeks - 1)
  const days = cycle.days.slice(current * 7, current * 7 + 7)
  const titleById = new Map(state.routines.map(r => [r.id, r.name]))
  const status = logged.size === total ? 'Complete' : upcoming < 0 ? 'Schedule finished' :
    `${cycle.startedOn > today ? 'Starts' : 'Started'} ${fmtDate(cycle.startedOn, false)}`
  const openMove = day => useUI.getState().openSheet(close => <MoveSession day={day} expected={cycle} close={close}
    onMoved={to => { setAnnouncement(`Workout moved to ${fmtDate(to, true, true)}.`); restoreFocus(weekTitle) }} />)
  const end = () => useUI.getState().openSheet(close => <EndCycle expected={cycle} close={close} onEnded={onEnded} />)
  return <>
    <Section title="Active cycle">
      <Row icon="calendar" title={cycle.name} subtitle={`${status} · ${totalWeeks} weeks`}
        value={`${logged.size}/${total} logged`} />
      <div className="studio-cycle-progress"><progress max={total} value={logged.size} aria-label="Workouts logged in this cycle" /></div>
    </Section>
    <div className="row studio-cycle-week">
      <button type="button" className="iconbtn" aria-label="Previous week" disabled={current === 0} onClick={() => setWeek(current - 1)}><Icon name="chevronLeft" /></button>
      <strong tabIndex={-1} ref={weekTitle}>Week {current + 1} of {totalWeeks}</strong>
      <button type="button" className="iconbtn" aria-label="Next week" disabled={current + 1 >= totalWeeks} onClick={() => setWeek(current + 1)}><Icon name="chevronRight" /></button>
    </div>
    <Section footer="Select an unlogged workout to move it to a rest day. Start today’s workout from Home.">
      {days.map(day => {
        const rest = day.routine === REST
        const name = rest ? 'Rest day' : titleById.get(day.routine) || 'Routine unavailable'
        const done = logged.has(day.date)
        const changed = !ownsStudioCycleDay(state, day.date)
        const canMove = !rest && !done && !changed && titleById.has(day.routine) && state.active?.d !== day.date
        return <Row key={day.date} title={name} subtitle={fmtDate(day.date, true)} icon={done ? 'check' : rest ? 'calendar' : 'dumbbell'}
          value={done ? 'Logged' : changed ? 'Calendar changed' : undefined} accessory={canMove ? 'chevron' : 'none'}
          onClick={canMove ? () => openMove(day) : undefined} />
      })}
    </Section>
    <p role="status" className="studio-cycle-status">{announcement}</p>
    <Button variant="ghost" onClick={end}>End cycle</Button>
  </>
}

export default function StudioCycles() {
  const nav = useNavigate()
  const state = useStore(store => store.S)
  const file = useRef(null)
  const heading = useRef(null)
  const pendingImport = useRef(0)
  const [message, setMessage] = useState('')
  const active = validStudioCycle(state.studioCycle)
  useEffect(() => () => { pendingImport.current += 1 }, [])
  const preview = cycle => {
    const expected = validStudioCycle(useStore.getState().S.studioCycle)
    useUI.getState().openSheet(close => <StartCycle close={close} cycle={cycle} expected={expected} onStarted={() => restoreFocus(heading)} />)
  }
  const upload = async event => {
    const selected = event.target.files?.[0]
    event.target.value = ''
    if (!selected) return
    const request = ++pendingImport.current
    try {
      if (selected.size > 64000) throw new Error('Choose a calendar file under 64 KB.')
      const cycle = importStudioCycle(await selected.text())
      if (request !== pendingImport.current) return
      cycleSchedule(cycle, todayISO(), useStore.getState().S.routines)
      setMessage('')
      preview(cycle)
    } catch (error) { if (request === pendingImport.current) setMessage(error.message) }
  }
  return <div className="narrow studio-cycle-page">
    <div className="hdr">
      <button type="button" className="iconbtn" data-back="/plan" onClick={() => nav('/plan')} aria-label="Back to Plan"><Icon name="chevronLeft" /></button>
      <div className="grow"><h1 tabIndex={-1} ref={heading}>Training cycles</h1><div className="sub">Choose a schedule and a start date.</div></div>
    </div>
    {active && <ActiveCycle key={active.id || `${active.startedOn}|${active.name}`} cycle={active} state={state} onEnded={() => restoreFocus(heading)} />}
    <Section title="BodyBeast schedules" footer="These schedules were written for this app.">
      {STUDIO_CYCLES.map(cycle => <Row key={cycle.id} icon="calendar" title={cycle.name}
        subtitle={`${cycleSize(cycle)} · ${cycle.description}`} accessory="chevron" onClick={() => preview(cycle)} />)}
    </Section>
    <Section title="Bring your own calendar" footer={message ? <span className="studio-cycle-import-error" role="alert">{message}</span> : 'Each week lists seven days. Use your routine names and leave rest days blank with null.'}>
      <Row icon="download" title="Download JSON template" onClick={downloadTemplate} />
      <Row icon="folder" title="Import a training calendar" onClick={() => file.current.click()} />
      <Row icon="link" title="Official Body Beast program" onClick={() => window.open(official, '_blank', 'noopener')} />
    </Section>
    <input hidden ref={file} type="file" accept=".json,application/json" aria-label="Training calendar file" onChange={upload} />
  </div>
}
