export const DAILY_POINTS = 20
export const WEEKLY_POINTS = 30
export const WEEKLY_TARGET = 3
export const BOX_PRICE = 70

// The catalog, preview, and workout all use these names to select a rig attachment. Earlier
// unlocks are recognized on profiles that reached them before points were introduced.
export const STUDIO_GEAR = [
  { id: 'beacon-crown', slot: 'head', inspiredBy: 'explorer', name: 'Beacon crown', price: 0, description: 'A faceted signal crystal on a light headset mast.' },
  { id: 'halo-arc', slot: 'head', inspiredBy: 'revenant', name: 'Halo arc', price: 60, legacyAt: 3, description: 'A thin energy arc with an open center that frames your character’s head.' },
  { id: 'rift-visor', slot: 'head', inspiredBy: 'revenant', name: 'Rift visor', price: 70, description: 'An angular obsidian brow guard with two amethyst accents.' },
  { id: 'field-shields', slot: 'shoulders', inspiredBy: 'warden', name: 'Field shields', price: 0, description: 'Compact shoulder shells with softened edges and a muted metal rim.' },
  { id: 'prism-pauldrons', slot: 'shoulders', inspiredBy: 'tidal', name: 'Prism pauldrons', price: 100, legacyAt: 5, description: 'Cyan crystal fins seated in angular shoulder shells.' },
  { id: 'ember-mantles', slot: 'shoulders', inspiredBy: 'paladin', name: 'Ember mantles', price: 90, description: 'Layered copper-red shoulder pieces with a narrow gold seam.' },
  { id: 'pulse-cuffs', slot: 'wrists', inspiredBy: 'tidal', name: 'Pulse cuffs', price: 0, description: 'Wide graphite cuffs with one bright accent stripe.' },
  { id: 'gold-wrist-wraps', slot: 'wrists', inspiredBy: 'paladin', name: 'Gold wrist wraps', price: 40, legacyAt: 1, description: 'Gold woven lifting wraps with a low-profile closure.' },
  { id: 'ion-bracers', slot: 'wrists', inspiredBy: 'warden', name: 'Ion bracers', price: 80, description: 'Bark-brown forearm guards with aged bronze edges and fern inlays.' },
  { id: 'signal-pack', slot: 'back', inspiredBy: 'explorer', name: 'Signal pack', price: 0, description: 'A shallow slate pack with a fog-gray shell and a glacier-blue signal bar.' },
  { id: 'comet-vanes', slot: 'back', inspiredBy: 'tidal', name: 'Comet vanes', price: 120, legacyAt: 8, description: 'A pair of translucent, tapered teal fins.' },
  { id: 'lunar-fins', slot: 'back', inspiredBy: 'revenant', name: 'Lunar fins', price: 110, description: 'Shallow silver crescent fins with violet light channels.' },
]
export const STUDIO_SLOTS = { head: 'Head', shoulders: 'Shoulders', wrists: 'Wrists', back: 'Back' }

const byId = new Map(STUDIO_GEAR.map(item => [item.id, item]))
const number = value => Number.isSafeInteger(value) && value >= 0 ? value : 0
const strings = values => Array.isArray(values) ? [...new Set(values.filter(v => typeof v === 'string'))] : []

export function rewardState(avatar = {}) {
  const { rewards } = avatar
  return {
    points: number(rewards?.points),
    days: strings(rewards?.days),
    bonusWeeks: strings(rewards?.bonusWeeks),
    owned: strings(rewards?.owned).filter(id => byId.has(id)),
    legacyCompletions: rewards ? number(rewards.legacyCompletions) : number(avatar.completions),
  }
}

export function ownsGear(rewards, item) {
  return item.price === 0 || rewards.owned.includes(item.id) || rewards.legacyCompletions >= (item.legacyAt ?? Infinity)
}

export function gearAvailable(slot, name, avatar) {
  if (name === 'None') return Object.hasOwn(STUDIO_SLOTS, slot)
  const item = STUDIO_GEAR.find(item => item.slot === slot && item.name === name)
  return Boolean(item && ownsGear(rewardState(avatar), item))
}

export const boxPool = rewards => STUDIO_GEAR.filter(item => !ownsGear(rewards, item))

function mondayOf(day) {
  const date = typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(day + 'T00:00:00Z') : null
  if (!date || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== day) return null
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7))
  return date.toISOString().slice(0, 10)
}

export function weekTrainingDays(rewards, day) {
  const week = mondayOf(day)
  return week ? rewards.days.filter(trained => mondayOf(trained) === week).length : 0
}

export function awardTrainingDay(avatar, day) {
  const rewards = rewardState(avatar), week = mondayOf(day)
  if (!week || rewards.days.includes(day)) return rewards
  rewards.days.push(day)
  rewards.points += DAILY_POINTS
  if (weekTrainingDays(rewards, day) >= WEEKLY_TARGET && !rewards.bonusWeeks.includes(week)) {
    rewards.bonusWeeks.push(week)
    rewards.points += WEEKLY_POINTS
  }
  return rewards
}

export function redeemGear(rewards, id) {
  const item = byId.get(id)
  if (!item) throw new Error('This accessory is unavailable.')
  if (ownsGear(rewards, item)) throw new Error('You already own this accessory.')
  return spend(rewards, item, item.price)
}

export function openRewardBox(rewards, random = Math.random) {
  const available = boxPool(rewards)
  if (!available.length) throw new Error('You own every accessory in this box.')
  const item = available[Math.floor(random() * available.length)]
  return spend(rewards, item, BOX_PRICE)
}

function spend(rewards, item, price) {
  if (rewards.points < price) throw new Error(`${price - rewards.points} more points needed.`)
  return { item, rewards: { ...rewards, points: rewards.points - price, owned: [...rewards.owned, item.id] } }
}
