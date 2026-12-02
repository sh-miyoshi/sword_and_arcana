import { Player, system, world } from '@minecraft/server'
import { translate } from '../localization.js'
import { getChargeRequiredTicks } from '../skills/skill_data.js'
import { registerItemCharge } from './item_charge.js'

const DEFAULT_HEALING = { radius: 8, amount: 6 }
const HEALING_ROD_ID = 'my:healing_rod'
const healingSettings = new Map()

system.afterEvents.scriptEventReceive.subscribe(
  ({ id, message, sourceEntity }) => {
    if (id !== HEALING_ROD_ID || !(sourceEntity instanceof Player)) return

    const args = message.trim().split(/\s+/)
    if (args.length === 1 && args[0] === 'reset') {
      healingSettings.delete(sourceEntity.id)
      sourceEntity.sendMessage(
        translate('healing_rod.reset', DEFAULT_HEALING.radius, DEFAULT_HEALING.amount)
      )
      return
    }

    const [radius, amount] = args.map(Number)
    if (
      args.length !== 2 ||
      !(radius >= 0.5 && radius <= 32) ||
      !Number.isInteger(amount) ||
      amount < 1 ||
      amount > 100
    ) {
      sourceEntity.sendMessage(
        translate('healing_rod.usage')
      )
      return
    }

    healingSettings.set(sourceEntity.id, { radius, amount })
    sourceEntity.sendMessage(
      translate('healing_rod.settings', radius, amount)
    )
  }
)

world.afterEvents.playerLeave.subscribe(({ playerId }) =>
  healingSettings.delete(playerId)
)

registerItemCharge({
  itemId: HEALING_ROD_ID,
  manaCost: 3,
  getRequiredTicks: player => getChargeRequiredTicks(player, HEALING_ROD_ID),
  release (player) {
    const { radius, amount } = healingSettings.get(player.id) ?? DEFAULT_HEALING
    const dimension = player.dimension
    const origin = player.location
    const targets = dimension.getPlayers({
      location: origin,
      maxDistance: radius
    })
    for (const target of targets) {
      if (!target.isValid) continue
      const health = target.getComponent('minecraft:health')
      if (
        !health ||
        health.currentValue <= 0 ||
        health.currentValue >= health.effectiveMax
      )
        continue
      if (
        health.setCurrentValue(
          Math.min(health.currentValue + amount, health.effectiveMax)
        )
      ) {
        const head = target.getHeadLocation()
        spawnHealingParticle(dimension, 'minecraft:heart_particle', {
          ...head,
          y: head.y + 0.35
        })
      }
    }

    const points = Math.min(64, Math.max(12, Math.ceil(2 * Math.PI * radius)))
    for (let point = 0; point < points; point++) {
      const angle = (2 * Math.PI * point) / points
      spawnHealingParticle(dimension, 'minecraft:villager_happy', {
        x: origin.x + radius * Math.cos(angle),
        y: origin.y + 0.35,
        z: origin.z + radius * Math.sin(angle)
      })
    }

    dimension.playSound('my.heal', origin, { volume: 0.8, pitch: 1 })
  }
})

function spawnHealingParticle (dimension, identifier, position) {
  try {
    dimension.spawnParticle(identifier, position)
  } catch (error) {
    console.warn(`[healing_rod] パーティクルの表示失敗: ${error}`)
  }
}
