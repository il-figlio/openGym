import { describe, expect, it } from 'vitest'
import program from '../../studio-source/program.json'
import { effectiveRoutineIds } from './history.js'
import { buildStudioProgram } from './studio-program.js'
import { STUDIO_CYCLES, availableCycleRestDays, cycleProgress, cycleSchedule, importStudioCycle, moveStudioCycleWorkout, startStudioCycle, stopStudioCycle, validStudioCycle } from './studio-cycles.js'
import { mergeStates, stampChange } from './sync-merge.js'
import { weekTally } from './queue.js'
import { saveRotation, stopPass } from './rotation.js'
import { setCycleCalendarOverride } from './studio-cycle-pins.js'

const start = '2026-12-03'
const [build, beast, lean] = STUDIO_CYCLES
const first = 'studio-routine:' + encodeURIComponent(build.weeks[0][0])
function state() {
  return {
    routines: [...buildStudioProgram(program).routines, { id: 'mine', name: 'My routine', ex: [{ id: '2258' }] }],
    dayPlan: { [start]: 'mine', '2026-12-05': 'mine' }, week: { 0: ['mine'] }, workouts: [], studioCycle: null,
  }
}
function logged(day = start) {
  return { d: day, routineIds: [first], entries: [{ id: '2258', sets: [{ done: true }] }] }
}
function installLegacy(s) {
  const days = cycleSchedule(build, start, s.routines)
  const previous = { ...s.dayPlan }
  for (const { date, routine } of days) s.dayPlan[date] = routine
  s.studioCycle = { name: build.name, startedOn: start, days, previous }
}
function calendar(entries, extra = {}) {
  return JSON.stringify({ format: 'bodybeast.calendar', version: 1, name: 'My calendar', weeks: [entries], ...extra })
}

describe('BodyBeast training cycles', () => {
  it('applies the opt-in cycle on the chosen date through the native calendar', () => {
    const s = state()
    const original = structuredClone(s.dayPlan)
    expect(effectiveRoutineIds(s, start)).toEqual(['mine'])
    startStudioCycle(s, build, start, start)
    expect(effectiveRoutineIds(s, start)).toEqual([first])
    expect(effectiveRoutineIds(s, '2026-12-05')).toEqual([])
    expect(s.studioCycle.days[27].date).toBe('2026-12-30')
    expect(s.week[0]).toEqual(['mine'])
    expect(cycleProgress(s).total).toBe(16)
    expect(s.dayPlan).toEqual(original)
    expect(validStudioCycle(s.studioCycle)).toBe(s.studioCycle)
  })

  it('installs the Lean walk only when Lean is started and schedules the phases of Beast', () => {
    const s = state()
    expect(s.routines.some(r => r.id === 'studio-cycle-walk')).toBe(false)
    const days = cycleSchedule(beast, start, s.routines)
    expect(days).toHaveLength(84)
    expect(days[21].routine).toContain('Bulk')
    expect(days[56].routine).toContain('Beast')
    startStudioCycle(s, lean, start, start)
    expect(effectiveRoutineIds(s, '2026-12-04')).toEqual(['studio-cycle-walk'])
    startStudioCycle(s, lean, start, start)
    expect(s.routines.filter(r => r.id === 'studio-cycle-walk')).toHaveLength(1)
    expect(cycleProgress(s).total).toBe(32)
  })

  it('moves a session and counts a logged workout on the new date only', () => {
    const s = state()
    const original = structuredClone(s.dayPlan)
    startStudioCycle(s, build, start, start)
    moveStudioCycleWorkout(s, start, '2026-12-05', start)
    expect(s.dayPlan).toEqual(original)
    expect(effectiveRoutineIds(s, start)).toEqual([])
    expect(effectiveRoutineIds(s, '2026-12-05')).toEqual([first])
    s.workouts.push(logged(), logged('2026-12-05'), logged('2026-12-05'))
    expect([...cycleProgress(s).logged]).toEqual(['2026-12-05'])
    expect(() => moveStudioCycleWorkout(s, '2026-12-05', '2026-12-08', start)).toThrow()
    stopStudioCycle(s)
    expect(s.dayPlan).toEqual({ [start]: 'mine', '2026-12-05': 'mine' })
    expect(s.workouts).toHaveLength(3)
  })

  it('counts cycle days in the weekly tally and keeps the cycle when a rotation pin is swept', () => {
    const s = state()
    saveRotation(s, ['mine'], 'My loop', start, 1)
    startStudioCycle(s, build, start, start)
    expect(weekTally(s, '2026-12-07')).toEqual({ done: 0, planned: 4 })
    stopPass(s, start)
    expect(s.dayPlan[start]).toBeUndefined()
    expect(effectiveRoutineIds(s, start)).toEqual([first])
    setCycleCalendarOverride(s, start)
    expect(effectiveRoutineIds(s, start)).toEqual([])
  })

  it('restores previous pins while preserving edits made after the cycle started', () => {
    const s = state()
    startStudioCycle(s, build, start, start)
    s.dayPlan['2026-12-07'] = 'mine'
    startStudioCycle(s, beast, '2026-12-04', start)
    stopStudioCycle(s)
    expect(s.dayPlan).toEqual({ [start]: 'mine', '2026-12-05': 'mine', '2026-12-07': 'mine' })
  })

  it('imports a local calendar using existing routines and rejects invalid files and dates', () => {
    const s = state()
    const data = { format: 'bodybeast.calendar', version: 1, name: 'My calendar', weeks: [['My routine', null, null, null, null, null, null]] }
    const cycle = importStudioCycle(JSON.stringify(data))
    expect(() => cycleSchedule(cycle, '2026-02-30', s.routines)).toThrow('valid start date')
    expect(() => startStudioCycle(s, cycle, '2026-12-02', start)).toThrow('future start date')
    expect(() => importStudioCycle(JSON.stringify({ ...data, weeks: [['Mine']] }))).toThrow('seven entries')
    expect(() => startStudioCycle(s, { ...cycle, weeks: [['Missing', ...data.weeks[0].slice(1)]] }, start, start)).toThrow('Missing')
    expect(s.studioCycle).toBeNull()
    startStudioCycle(s, cycle, start, start)
    expect(cycleProgress(s).total).toBe(1)
    expect(s.studioCycle.name).toBe('My calendar')
    expect(effectiveRoutineIds(s, start)).toEqual(['mine'])
  })

  it.each([
    ['2026-03-07', '2026-03-09', '2026-04-03'],
    ['2026-10-31', '2026-11-02', '2026-11-27'],
    ['2028-02-28', '2028-03-01', '2028-03-26'],
    ['2026-12-30', '2027-01-01', '2027-01-26'],
  ])('schedules consecutive local calendar dates from %s', (date, third, last) => {
    const days = cycleSchedule(build, date, state().routines)
    expect(days[0].date).toBe(date)
    expect(days[2].date).toBe(third)
    expect(days.at(-1).date).toBe(last)
    expect(new Set(days.map(d => d.date)).size).toBe(days.length)
  })

  it('rejects invalid imports and date overflow before replacing a cycle or installing the walk', () => {
    const s = state()
    startStudioCycle(s, build, start, start)
    const before = structuredClone(s)
    expect(() => startStudioCycle(s, lean, '9999-12-01', start)).toThrow('earlier')
    expect(s).toEqual(before)
    const missing = importStudioCycle(calendar(['mine', null, null, null, null, null, 'missing']))
    expect(() => startStudioCycle(s, missing, start, start)).toThrow('missing')
    expect(s).toEqual(before)
    const empty = Array(7).fill(null)
    for (const json of ['{}', 'null', '[]', 'bad json', calendar(empty), calendar([{}, ...empty.slice(1)]),
      calendar(empty, { weeks: Array(17).fill(build.weeks[0]) }), calendar(build.weeks[0], { name: ' ' }),
      calendar(build.weeks[0], { version: 2 }), calendar([' ', ...empty.slice(1)])]) {
      expect(() => importStudioCycle(json)).toThrow()
    }
    expect(importStudioCycle(calendar(empty, { weeks: Array(16).fill(build.weeks[0]) })).weeks).toHaveLength(16)
  })

  it('resolves editable built-ins by ID and requires an explicit ID for duplicate import names', () => {
    const s = state()
    s.routines.find(r => r.id === first).name = 'My custom chest day'
    s.routines.push(null, { id: 'broken', ex: [] }, { id: 'other', name: ' My routine ', ex: [{ id: '2258' }] })
    expect(cycleSchedule(build, start, s.routines)[0].routine).toBe(first)
    const read = name => importStudioCycle(calendar([name, null, null, null, null, null, null]))
    expect(() => cycleSchedule(read('MY ROUTINE'), start, s.routines)).toThrow('duplicate names')
    expect(cycleSchedule(read('other'), start, s.routines)[0].routine).toBe('other')
    s.routines.push({ id: 'rest', name: 'Reserved', ex: [{ id: '2258' }] })
    expect(() => cycleSchedule(read('Reserved'), start, s.routines)).toThrow('repair')
    s.routines.push({ id: 'mine', name: 'Second ID match', ex: [{ id: '2258' }] })
    expect(() => cycleSchedule(read('mine'), start, s.routines)).toThrow()
    expect(() => cycleSchedule(read('Second ID match'), start, s.routines)).toThrow()
  })

  it('credits the routine that owns completed sets in a combined session and still reads legacy single-routine and unilateral sets', () => {
    const s = state()
    startStudioCycle(s, build, start, start)
    const other = { id: '2258', rid: 'mine', sets: [{ done: true }] }
    s.workouts = [null, { d: start, entries: {} }, { d: start, routineIds: 4, entries: [null, { sets: {} }] },
      { d: start, routineIds: [first, 'mine'], entries: [other] },
      { d: start, routineIds: [first, 'mine'], entries: [{ sets: [{ done: true }] }] },
      { d: start, routineIds: [first], entries: [other, { sets: [{ done: true }] }] }]
    expect(cycleProgress(s).logged.size).toBe(0)
    s.workouts.push({ d: start, routineIds: ['mine', first], entries: [
      other, { rid: first, sets: [null, { sides: { L: { done: true }, R: { done: false } } }] }] })
    expect([...cycleProgress(s).logged]).toEqual([start])
    s.workouts = [{ ...logged(), routineIds: undefined, routineId: first }]
    expect([...cycleProgress(s).logged]).toEqual([start])
  })

  it('moves an unlogged missed workout only to an upcoming, owned, unused rest day', () => {
    const s = state()
    startStudioCycle(s, build, start, start)
    const today = '2026-12-05'
    s.active = { d: '2026-12-08' }
    s.workouts = [{ ...logged('2026-12-09'), routineIds: [] }]
    s.dayPlan['2026-12-12'] = 'mine'
    const restDays = availableCycleRestDays(s, today).map(day => day.date)
    expect(restDays).toContain(today)
    for (const date of ['2026-12-04', '2026-12-08', '2026-12-09', '2026-12-12']) {
      expect(restDays).not.toContain(date)
      const before = structuredClone(s)
      expect(() => moveStudioCycleWorkout(s, start, date, today)).toThrow('available')
      expect(s).toEqual(before)
    }
    s.workouts.push(logged())
    expect(() => moveStudioCycleWorkout(s, start, today, today)).toThrow()
    s.workouts.pop()
    s.active = { d: start }
    expect(() => moveStudioCycleWorkout(s, start, today, today)).toThrow()
    s.active = null
    s.dayPlan[start] = 'rest'
    expect(() => moveStudioCycleWorkout(s, start, today, today)).toThrow()
    s.dayPlan[start] = 'mine'
    const before = structuredClone(s.dayPlan)
    moveStudioCycleWorkout(s, start, today, today)
    expect(s.studioCycle.days.find(d => d.date === today).routine).toBe(first)
    expect(s.dayPlan).toEqual(before)
  })

  it('refuses stale move, start and end sheets after a same-name, same-date replacement', () => {
    const s = state()
    startStudioCycle(s, build, start, start)
    const old = structuredClone(s.studioCycle)
    startStudioCycle(s, build, start, start, old)
    const next = structuredClone(s.studioCycle)
    expect(next.id).not.toBe(old.id)
    expect(() => stopStudioCycle(s, old)).toThrow('changed')
    expect(() => moveStudioCycleWorkout(s, start, '2026-12-05', start, old)).toThrow('changed')
    expect(() => startStudioCycle(s, lean, start, start, null)).toThrow('changed')
    expect(s.studioCycle).toEqual(next)
    moveStudioCycleWorkout(s, start, '2026-12-05', start, next)
    expect(() => moveStudioCycleWorkout(s, start, '2026-12-08', start, next)).toThrow()
  })

  it('preserves manual calendar edits, including an explicit opt-out with an identical underlying value', () => {
    const s = state()
    startStudioCycle(s, build, start, start)
    s.studioCycle.skipped = [start]
    expect(validStudioCycle(s.studioCycle)).toBe(s.studioCycle)
    expect(effectiveRoutineIds(s, start)).toEqual(['mine'])
    expect(() => moveStudioCycleWorkout(s, start, '2026-12-05', start)).toThrow()
    delete s.dayPlan['2026-12-05']
    expect(availableCycleRestDays(s, start).map(d => d.date)).not.toContain('2026-12-05')
    const before = structuredClone(s.dayPlan)
    stopStudioCycle(s)
    expect(s.dayPlan).toEqual(before)
  })

  it('merges competing starts without leftover pins and keeps a separate native edit across a cycle move', () => {
    const original = state()
    const change = (previous, time, mutate) => {
      const next = structuredClone(previous)
      mutate(next)
      next._ts = stampChange(previous, next, time)
      return next
    }
    const firstTab = change(original, 100, s => startStudioCycle(s, beast, start, start))
    const otherTab = change(original, 200, s => startStudioCycle(s, build, '2027-01-07', start))
    for (const merged of [mergeStates(firstTab, otherTab), mergeStates(otherTab, firstTab)]) {
      expect(merged.studioCycle).toEqual(otherTab.studioCycle)
      expect(merged.dayPlan).toEqual(original.dayPlan)
      expect(effectiveRoutineIds(merged, start)).toEqual(['mine'])
      stopStudioCycle(merged)
      expect(merged.dayPlan).toEqual(original.dayPlan)
    }
    const moved = change(firstTab, 300, s => moveStudioCycleWorkout(s, start, '2026-12-05', start))
    const edit = change(firstTab, 400, s => { s.dayPlan['2026-12-05'] = 'rest' })
    const merged = mergeStates(moved, edit)
    expect(merged.studioCycle.days[2].routine).toBe(first)
    expect(effectiveRoutineIds(merged, '2026-12-05')).toEqual([])
    stopStudioCycle(merged)
    expect(merged.dayPlan).toEqual({ ...original.dayPlan, '2026-12-05': 'rest' })
  })

  it('restores surviving pins when moving, replacing, or ending a legacy calendar', () => {
    const s = state()
    installLegacy(s)
    moveStudioCycleWorkout(s, start, '2026-12-05', start)
    expect(s.dayPlan[start]).toBe('rest')
    expect(s.dayPlan['2026-12-05']).toBe(first)
    s.dayPlan['2026-12-07'] = 'mine'
    startStudioCycle(s, lean, '2026-12-04', start)
    const expected = { [start]: 'mine', '2026-12-05': 'mine', '2026-12-07': 'mine' }
    expect(s.dayPlan).toEqual(expected)
    stopStudioCycle(s)
    expect(s.dayPlan).toEqual(expected)
    const deleted = state()
    installLegacy(deleted)
    deleted.routines = deleted.routines.filter(r => r.id !== 'mine')
    stopStudioCycle(deleted)
    expect(deleted.dayPlan).toEqual({})
  })

  it('leaves ordinary calendar entries intact when a restored cycle cannot prove ownership', () => {
    const s = state()
    installLegacy(s)
    const good = structuredClone(s.studioCycle), pins = structuredClone(s.dayPlan)
    for (const record of [{}, 'broken', { ...good, previous: null }, { ...good, days: [null] },
      { ...good, days: good.days.map(d => ({ ...d, date: start })) }, { ...good, version: 42 },
      { ...good, previous: { [start]: {} } }, { ...good, skipped: ['not a date'] }]) {
      s.studioCycle = record
      expect(validStudioCycle(record)).toBeNull()
      expect(cycleProgress(s)).toEqual({ logged: new Set(), total: 0 })
      expect(availableCycleRestDays(s, start)).toEqual([])
      expect(() => moveStudioCycleWorkout(s, start, '2026-12-05', start)).toThrow()
      stopStudioCycle(s)
      expect(s.dayPlan).toEqual(pins)
      expect(s.studioCycle).toBeNull()
    }
  })
})
