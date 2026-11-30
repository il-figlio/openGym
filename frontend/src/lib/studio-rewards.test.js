import { describe, expect, it } from 'vitest'
import {
  BOX_PRICE, DAILY_POINTS, STUDIO_GEAR, STUDIO_SLOTS, WEEKLY_POINTS, awardTrainingDay,
  boxPool, gearAvailable, openRewardBox, ownsGear, redeemGear, rewardState,
} from './studio-rewards.js'

describe('BodyBeast v1 gear economy', () => {
  it('has six distinct choices per slot and a full look for each character', () => {
    expect(STUDIO_GEAR).toHaveLength(24)
    expect(new Set(STUDIO_GEAR.map(item => item.id)).size).toBe(24)
    expect(new Set(STUDIO_GEAR.map(item => item.name)).size).toBe(24)
    const slots = Object.keys(STUDIO_SLOTS)
    for (const slot of slots) {
      const gear = STUDIO_GEAR.filter(item => item.slot === slot)
      expect(gear).toHaveLength(6)
      expect(gear.filter(item => item.price === 0)).toHaveLength(1)
    }
    expect(STUDIO_GEAR.filter(item => item.inspiredBy === null)).toHaveLength(4)
    for (const family of ['explorer', 'warden', 'paladin', 'tidal', 'revenant']) {
      const gear = STUDIO_GEAR.filter(item => item.inspiredBy === family)
      expect(gear).toHaveLength(slots.length)
      expect(new Set(gear.map(item => item.slot))).toEqual(new Set(slots))
    }
  })

  it('keeps legacy unlocks and lets the first training day buy Tempo wraps', () => {
    const legacy = { completions: 8 }
    for (const item of STUDIO_GEAR.filter(item => item.legacyAt)) {
      expect(gearAvailable(item.slot, item.name, legacy)).toBe(true)
    }
    const rewards = awardTrainingDay({}, '2026-11-30')
    const redeemed = redeemGear(rewards, 'tempo-wraps').rewards
    expect(redeemed.points).toBe(0)
    expect(gearAvailable('wrists', 'Tempo wraps', { rewards: redeemed })).toBe(true)
    expect(() => redeemGear(redeemed, 'tempo-wraps')).toThrow('already own')
  })

  it('credits distinct days and awards the weekly bonus only once', () => {
    let rewards = rewardState()
    for (const date of ['2026-11-30', '2026-11-30', '2026-12-01', '2026-12-04', '2026-12-05']) {
      rewards = awardTrainingDay({ rewards }, date)
    }
    expect(rewards.points).toBe(4 * DAILY_POINTS + WEEKLY_POINTS)
    expect(rewards.bonusWeeks).toEqual(['2026-11-30'])
  })

  it('keeps owned IDs from newer builds when a local wallet earns points', () => {
    const rewards = awardTrainingDay({ rewards: { owned: ['unknown-future-item', 'rift-visor'] } }, '2026-11-30')
    expect(rewards.owned).toEqual(['unknown-future-item', 'rift-visor'])
    expect(boxPool(rewards).some(item => item.id === 'unknown-future-item' || item.id === 'rift-visor')).toBe(false)
  })

  it('draws each eligible item once and leaves cheap gear available for direct redemption', () => {
    let rewards = rewardState({ rewards: { points: 5000, legacyCompletions: 8, owned: ['rift-visor'] } })
    const initial = boxPool(rewards)
    expect(initial.length).toBeGreaterThan(0)
    expect(initial.every(item => item.price >= BOX_PRICE && !ownsGear(rewards, item))).toBe(true)
    expect(initial.map(item => item.id)).not.toContain('rift-visor')
    const drawn = new Set()
    while (boxPool(rewards).length) {
      const result = openRewardBox(rewards, () => 0)
      drawn.add(result.item.id)
      rewards = result.rewards
    }
    expect(drawn.size).toBe(initial.length)
    expect(rewards.points).toBe(5000 - initial.length * BOX_PRICE)
    expect(() => openRewardBox(rewards)).toThrow('every accessory in this box')
    expect(redeemGear(rewards, 'tempo-wraps').item.price).toBe(20)
  })
})
