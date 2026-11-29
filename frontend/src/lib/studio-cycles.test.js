import { describe, expect, it } from 'vitest'
import program from '../../studio-source/program.json'
import { effectiveRoutineIds } from './history.js'
import { buildStudioProgram } from './studio-program.js'
import { STUDIO_CYCLES, cycleProgress, cycleSchedule, importStudioCycle, moveStudioCycleWorkout, startStudioCycle, stopStudioCycle } from './studio-cycles.js'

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

describe('BodyBeast training cycles', () => {
  it('applies the opt-in cycle on the chosen date through the native calendar', () => {
    const s = state()
    expect(effectiveRoutineIds(s, start)).toEqual(['mine'])
    startStudioCycle(s, build, start, start)
    expect(effectiveRoutineIds(s, start)).toEqual([first])
    expect(effectiveRoutineIds(s, '2026-12-05')).toEqual([])
    expect(s.studioCycle.days[27].date).toBe('2026-12-30')
    expect(s.week[0]).toEqual(['mine'])
    expect(cycleProgress(s).total).toBe(16)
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
    startStudioCycle(s, build, start, start)
    moveStudioCycleWorkout(s, start, '2026-12-05', start)
    expect(effectiveRoutineIds(s, start)).toEqual([])
    expect(effectiveRoutineIds(s, '2026-12-05')).toEqual([first])
    s.workouts.push(logged(), logged('2026-12-05'), logged('2026-12-05'))
    expect([...cycleProgress(s).logged]).toEqual(['2026-12-05'])
    expect(() => moveStudioCycleWorkout(s, '2026-12-05', '2026-12-08', start)).toThrow()
    stopStudioCycle(s)
    expect(s.dayPlan).toEqual({ [start]: 'mine', '2026-12-05': 'mine' })
    expect(s.workouts).toHaveLength(3)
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
})
