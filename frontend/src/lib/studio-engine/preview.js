import { comboSteps } from './combos.js'
import { hasFloorMotion, floorMotionHasSide } from './floor.js'
import { hasProgramMotion, programMotionHasSide } from './motions.js'

const basics = [
  ['Incline dumbbell fly', 'The arms open in a wide arc with a soft bend at the elbows.', 'fly', 30],
  ['Incline dumbbell press', 'The elbows fold beneath the weights as the dumbbells lower toward the chest.', 'press', 30],
  ['Flat dumbbell press', 'Both weights rise together above the chest from a flat bench.', 'press', 0],
  ['Close-grip dumbbell press', 'The weights stay close together as the elbows travel alongside the torso.', 'close', 0],
  ['Partial chest fly', 'A shorter opening arc keeps the dumbbells in the upper part of the fly.', 'partial', 0],
  ['Decline push-up', 'The feet stay on the bench while the chest lowers between planted hands.', 'push', 0],
  ['Lying dumbbell triceps extension', 'The upper arms stay nearly still while the forearms fold toward the head.', 'extend', 0],
]
const simplify = name => name.toLowerCase().replace(/[^a-z0-9]/g, '')
const aliases = {
  inclinedumbbellchestpress: 'Incline dumbbell press', dumbbellchestpress: 'Flat dumbbell press',
  closegripchestpress: 'Close-grip dumbbell press', dumbbellchestpressfreemotionchest: 'Flat dumbbell press',
}
const bench = {
  tricepdumbbellextension: 'extend', dumbbellpullover: 'pullover', lyingezbartricepextension: 'skull',
  closegrippresstofly: 'combo', dumbbellchestpresswrotation: 'rotate',
}
const incomplete = {
  'Seat swivel': 'The workbook lists a seated swivel without specifying its setup.',
  'Freemotion shoulder': 'The workbook names the machine without specifying the shoulder movement.',
  'Beast Abs': 'Timed core work. Choose a movement for the timed set.',
  'Cricket Crunch': 'The worksheet tracks each side. A verified demonstration is pending.',
}
const substitutions = {
  'Seat swivel': ['Russian Twist', 'In and Outs'],
  'Freemotion shoulder': ['Dumbbell Shoulder Press', 'Dumbbell Lateral Raise'],
  'Cricket Crunch': ['Figure 4 Crunch', 'Crunch'],
  'Beast Abs': ['Crunch', 'Speed Mountain Climber', 'Side Plank', 'Russian Twist'],
  'Delt Raise + Reverse Lunge / Delt raise': ['Dumbbell Lateral Raise', 'Alternating Dumbbell Front Raise', 'Reverse Dumbbell Fly'],
}

export function studioMovement(movement, part, saved) {
  const parts = comboSteps[movement] || []
  const step = parts[part]
  const slot = step ? `${movement} / ${step.label}` : movement
  const choices = substitutions[slot] || []
  const substitute = choices.includes(saved?.[slot]) ? saved[slot] : ''
  let name = substitute || (step ? step.exercise : movement)
  let note = substitute ? `Your substitute: ${substitute}` : step?.note
  if (name === 'Stiff Leg Dumbbell Squat') {
    name = 'Stiff Leg Dumbbell Leg Deadlift'
    note = 'The corresponding Bulk Legs card shows a stiff-leg deadlift.'
  }
  if (!name) return { parts, slot, choices, substitute, note }
  const canonical = aliases[simplify(name)] || name
  const key = simplify(canonical)
  const exercise = basics.find(item => simplify(item[0]) === key) || [canonical, '', bench[key] || 'program', 0]
  const playable = exercise[2] !== 'program' || hasFloorMotion(canonical) || hasProgramMotion(canonical)
  return { exercise: playable ? exercise : null, parts, slot, choices, substitute,
    note: note || exercise[1] || incomplete[canonical], sided: floorMotionHasSide(canonical) || programMotionHasSide(canonical) }
}
