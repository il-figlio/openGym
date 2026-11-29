import { allExercises } from './exercises.js'
import { readStudioProgram, studioExerciseId } from './studio.js'

const simplify = name => name.toLowerCase().replace(/[^a-z0-9]/g, '')
const secondsAfter = set => Number(set.rest?.match(/^(\d+) sec$/)?.[1]) || 0
const catalogueNames = {
  'Dumbbell Chest Press': 'dumbbell bench press',
  'Incline Dumbbell Chest Press': 'dumbbell incline bench press',
}

export function buildStudioProgram(program) {
  const catalogue = new Map(allExercises({}).map(item => [simplify(item.n), item]))
  const names = [...new Set(program.flatMap(routine => routine.sets.map(set => set.exercise)))]
  const customEx = names.map(name => {
    const source = catalogue.get(simplify(catalogueNames[name] || name))
    const { bp = 'full body', eq = '', tg, sm, primaries, secondaries, cat } = source || {}
    return { id: studioExerciseId(name), n: name, bp, eq, tg, sm, primaries, secondaries, cat, custom: true }
  })
  const routines = program.map(workout => ({
    id: 'studio-routine:' + encodeURIComponent(workout.name), name: workout.name, emoji: 'dumbbell',
    ex: studioSets(workout.sets),
  }))
  return { routines, customEx }
}

function studioSets(sets) {
  const groups = []
  for (const set of sets) {
    const parent = groups.at(-1)
    const previous = parent?.at(-1)
    // Keep a prescribed circuit in its original chronological order. Adjacent repeats of the
    // same rep-based exercise can share OpenGym's pyramid rows and their individual rests.
    if (previous?.exercise === set.exercise && previous.group === set.group && previous.side === set.side &&
      previous.reps?.endsWith(' reps') && set.reps?.endsWith(' reps')) parent.push(set)
    else groups.push([set])
  }
  return groups.map(group => {
    const first = group[0], count = Number(first.reps?.match(/^\d+/)?.[0]) || 0
    const timed = first.reps?.endsWith(' sec')
    const rest = secondsAfter(first)
    const side = first.side === 'Both sides'
    const unspecified = !count || group.some(set => set.rest === 'Rest' || set.rest === 'Not specified')
    return {
      id: studioExerciseId(first.exercise), sets: group.length, mode: timed ? 'time' : 'reps', weight: 0, prog: 'off',
      ...(timed ? { sec: count } : { reps: count * (side ? 2 : 1) }),
      ...(side ? { side: true, ...(timed ? { sideRestOff: true } : {}) } : {}),
      ...(group.length > 1 ? {
        pyramid: group.map(set => Number(set.reps.match(/^\d+/)[0]) * (side ? 2 : 1)),
        pyramidRest: group.map(secondsAfter), restOff: true,
      } : rest ? { restSec: rest } : { restOff: true }),
      notes: [first.groupType, first.tempo, unspecified && [!count && 'Target unspecified',
        group.some(set => set.rest === 'Rest') && 'Rest as needed',
        group.some(set => set.rest === 'Not specified') && 'Rest unspecified'].filter(Boolean).join(' · ')].filter(Boolean).join(' · '),
    }
  })
}

export async function loadStudioProgram() {
  return buildStudioProgram(await readStudioProgram())
}
