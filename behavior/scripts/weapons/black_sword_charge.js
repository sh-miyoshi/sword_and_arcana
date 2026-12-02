import {
  EntityDamageCause,
  MolangVariableMap,
  Player,
  system,
  TicksPerSecond,
  world
} from '@minecraft/server'
import { translate } from '../localization.js'
import { applyChargeDamage } from '../combat/damage.js'
import { registerItemCharge } from './item_charge.js'
import { getAttackChargeRequiredTicks } from '../skills/skill_data.js'

const BLACK_SWORD_ID = 'my:black_sword'
const DEFAULT_FAN = { radius: 3, halfAngle: Math.PI / 3 }
const HIT_HEIGHT = 2
const CHARGED_ATTACK_DAMAGE = 8
const DARKNESS_DURATION_TICKS = 5 * TicksPerSecond
const SLASH_SEGMENTS = 8
const SLASH_HALF_ANGLE = Math.PI / 3
const debugPlayers = new Set()
const playerFans = new Map()

system.afterEvents.scriptEventReceive.subscribe(
  ({ id, message, sourceEntity }) => {
    if (id !== 'my:black_sword_debug' || !(sourceEntity instanceof Player))
      return
    const [mode, radiusText, angleText, extra] = message.trim().split(/\s+/)
    if (mode === 'size') {
      const radius = Number(radiusText)
      const angle = Number(angleText)
      if (
        !(radius >= 0.5 && radius <= 12 && angle >= 10 && angle <= 180) ||
        extra !== undefined
      ) {
        sourceEntity.sendMessage(
          translate('black_sword.size_usage')
        )
        return
      }
      playerFans.set(sourceEntity.id, {
        radius,
        halfAngle: (angle * Math.PI) / 360
      })
      sourceEntity.sendMessage(
        translate('black_sword.size', radius, angle)
      )
      return
    }
    if (mode === 'reset') {
      playerFans.delete(sourceEntity.id)
      sourceEntity.sendMessage(
        translate(
          'black_sword.reset',
          DEFAULT_FAN.radius,
          Math.round(DEFAULT_FAN.halfAngle * 360 / Math.PI)
        )
      )
      return
    }
    if (mode !== 'on' && mode !== 'off') {
      sourceEntity.sendMessage(
        translate('black_sword.usage')
      )
      return
    }
    if (mode === 'on') debugPlayers.add(sourceEntity.id)
    else debugPlayers.delete(sourceEntity.id)
    sourceEntity.sendMessage(
      translate(mode === 'on' ? 'black_sword.on' : 'black_sword.off')
    )
  }
)

world.afterEvents.playerLeave.subscribe(({ playerId }) => {
  debugPlayers.delete(playerId)
  playerFans.delete(playerId)
})

registerItemCharge({
  itemId: BLACK_SWORD_ID,
  manaCost: 2,
  getRequiredTicks: player => getAttackChargeRequiredTicks(player, BLACK_SWORD_ID),
  release (player) {
    const { radius, halfAngle } = playerFans.get(player.id) ?? DEFAULT_FAN
    const yaw = (player.getRotation().y * Math.PI) / 180
    const sinYaw = Math.sin(yaw)
    const cosYaw = Math.cos(yaw)
    const origin = player.location
    const eye = player.getHeadLocation()
    showSculkSoulSlash(player)
    try {
      player.dimension.playSound('my.black_sword', origin, {
        volume: 0.6,
        pitch: 1
      })
    } catch (error) {
      console.warn(`[black_sword] 発動音の再生失敗: ${error}`)
    }
    if (debugPlayers.has(player.id))
      showAttackRange(player, origin, yaw, radius, halfAngle)
    const targets = player.dimension.getEntities({
      location: origin,
      maxDistance: Math.hypot(radius, HIT_HEIGHT)
    })
    for (const target of targets) {
      if (
        !target.isValid ||
        target.id === player.id ||
        target.typeId === 'minecraft:armor_stand' ||
        !(target.getComponent('minecraft:health')?.currentValue > 0)
      )
        continue

      const location = target.location
      const dx = location.x - origin.x
      const dz = location.z - origin.z
      const forward = -sinYaw * dx + cosYaw * dz
      const sideways = cosYaw * dx + sinYaw * dz
      if (
        Math.abs(location.y - origin.y) > HIT_HEIGHT ||
        Math.hypot(dx, dz) > radius ||
        Math.atan2(Math.abs(sideways), forward) > halfAngle + 1e-9
      )
        continue

      const head = target.getHeadLocation()
      const offset = { x: head.x - eye.x, y: head.y - eye.y, z: head.z - eye.z }
      const distance = Math.hypot(offset.x, offset.y, offset.z)
      if (
        distance > 0 &&
        player.dimension.getBlockFromRay(
          eye,
          {
            x: offset.x / distance,
            y: offset.y / distance,
            z: offset.z / distance
          },
          { maxDistance: distance }
        )
      )
        continue

      const damaged = applyChargeDamage({
        attacker: player,
        target,
        baseDamage: CHARGED_ATTACK_DAMAGE,
        cause: EntityDamageCause.entityAttack
      })
      if (
        damaged &&
        target.isValid &&
        target.getComponent('minecraft:health')?.currentValue > 0
      ) {
        target.addEffect('minecraft:darkness', DARKNESS_DURATION_TICKS)
      }
    }
  }
})

function showAttackRange (player, origin, yaw, radius, halfAngle) {
  try {
    const drawPoint = (angle, distance) => {
      player.spawnParticle('minecraft:endrod', {
        x: origin.x - Math.sin(angle) * distance,
        y: origin.y + 0.25,
        z: origin.z + Math.cos(angle) * distance
      })
    }
    drawPoint(yaw, 0)
    const sideSteps = Math.ceil(radius / 0.35)
    for (let step = 1; step < sideSteps; step++) {
      const distance = (radius * step) / sideSteps
      drawPoint(yaw - halfAngle, distance)
      drawPoint(yaw + halfAngle, distance)
    }
    const arcSteps = Math.ceil((2 * halfAngle * radius) / 0.35)
    for (let step = 0; step <= arcSteps; step++) {
      drawPoint(yaw - halfAngle + (2 * halfAngle * step) / arcSteps, radius)
    }
  } catch (error) {
    console.warn(`[black_sword] 攻撃範囲の表示失敗: ${error}`)
  }
}

function showSculkSoulSlash (player) {
  try {
    const dimension = player.dimension
    const origin = player.getHeadLocation()
    const forward = player.getViewDirection()
    const yaw = (player.getRotation().y * Math.PI) / 180
    const right = { x: Math.cos(yaw), z: Math.sin(yaw) }
    const molang = new MolangVariableMap()
    molang.setVector3('variable.direction', { x: 0, y: 1, z: 0 })

    for (let segment = 0; segment <= SLASH_SEGMENTS; segment++) {
      const angle = ((2 * segment) / SLASH_SEGMENTS - 1) * SLASH_HALF_ANGLE
      const depth = 0.7 + 1.3 * Math.cos(angle)
      const side = 1.45 * Math.sin(angle)

      dimension.spawnParticle(
        'minecraft:sculk_soul_particle',
        {
          x: origin.x + forward.x * depth + right.x * side,
          y: origin.y + forward.y * depth - 0.4 + side * 0.35,
          z: origin.z + forward.z * depth + right.z * side
        },
        molang
      )
    }
  } catch (error) {
    console.warn(`[black_sword] 斬撃エフェクトの表示失敗: ${error}`)
  }
}
