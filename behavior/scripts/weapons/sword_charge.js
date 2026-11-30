import { EquipmentSlot, world, system } from '@minecraft/server'
import { useMana } from '../player/mana.js'
import { setActionChargeCount } from '../action_bar.js'
import { getAttackChargeRequiredTicks } from '../skills/skill_data.js'
import { applyChargeSpeedBuff } from '../effects/charge_circle.js'

export function registerSwordCharge ({ itemId, manaCost, baseChargeTicks, attack }) {
  const charges = new Map()

  system.beforeEvents.startup.subscribe(event => {
    event.itemComponentRegistry.registerCustomComponent(
      `${itemId}_charge`,
      {
        onCompleteUse (event) {
          finishCharge(event.source)
        }
      }
    )
  })

  function cancelCharge (player) {
    if (charges.delete(player.id)) setActionChargeCount(0, player)
  }

  function isChargeValid (player, charge) {
    const held = player
      .getComponent('minecraft:equippable')
      ?.getEquipment(EquipmentSlot.Mainhand)
    return (
      held?.typeId === itemId &&
      player.selectedSlotIndex === charge.slot &&
      player.dimension.id === charge.dimensionId &&
      player.getComponent('minecraft:health')?.currentValue > 0
    )
  }

  world.afterEvents.itemStartUse.subscribe(event => {
    if (event.itemStack?.typeId !== itemId) return
    const player = event.source
    charges.set(player.id, {
      startTick: system.currentTick,
      requiredTicks: getAttackChargeRequiredTicks(player, baseChargeTicks),
      slot: player.selectedSlotIndex,
      dimensionId: player.dimension.id
    })
    setActionChargeCount(0, player)
  })

  world.afterEvents.itemReleaseUse.subscribe(event => {
    if (event.itemStack?.typeId === itemId) finishCharge(event.source)
  })

  world.afterEvents.itemStopUse.subscribe(event => {
    if (event.itemStack?.typeId !== itemId) return
    const player = event.source
    const charge = charges.get(player.id)
    // 同じtickのReleaseUse/CompleteUseを先に処理し、新しいチャージも消さない。
    system.run(() => {
      if (charge && player.isValid && charges.get(player.id) === charge)
        cancelCharge(player)
    })
  })

  world.afterEvents.playerLeave.subscribe(event => charges.delete(event.playerId))
  world.afterEvents.playerDimensionChange.subscribe(event =>
    cancelCharge(event.player)
  )
  world.afterEvents.entityDie.subscribe(event => {
    if (event.deadEntity.typeId === 'minecraft:player')
      cancelCharge(event.deadEntity)
  })

  function finishCharge (player) {
    const charge = charges.get(player.id)
    if (!charge) return
    cancelCharge(player)
    if (
      !isChargeValid(player, charge) ||
      system.currentTick - charge.startTick <
        applyChargeSpeedBuff(player, charge.requiredTicks)
    )
      return
    if (!useMana(player, manaCost)) {
      player.sendMessage('MPが足りません。')
      return
    }

    attack(player)
  }

  system.runInterval(() => {
    for (const player of world.getAllPlayers()) {
      const charge = charges.get(player.id)
      if (!charge) continue
      if (!isChargeValid(player, charge)) {
        cancelCharge(player)
        continue
      }
      const requiredTicks = applyChargeSpeedBuff(player, charge.requiredTicks)
      const ratio = Math.min(
        (system.currentTick - charge.startTick) / requiredTicks,
        1
      )
      setActionChargeCount(Math.floor(ratio * 10), player)
    }
  }, 2)
}
