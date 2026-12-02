import { Player, system, world } from '@minecraft/server'
import { translate } from '../localization.js'

const FIRE_BALL_ID = 'my:fire_ball'
const SPEED = 1.5
const LIFETIME_TICKS = 40

const activeFireBalls = new Map()
const tracingPlayers = new Set()

system.afterEvents.scriptEventReceive.subscribe(({ id, message, sourceEntity }) => {
  if (id !== 'my:fire_ball_trace' || !(sourceEntity instanceof Player)) return
  const mode = message.trim()
  if (mode !== 'on' && mode !== 'off') {
    sourceEntity.sendMessage(translate('fire_ball.usage'))
    return
  }
  if (mode === 'on') tracingPlayers.add(sourceEntity.id)
  else tracingPlayers.delete(sourceEntity.id)
  sourceEntity.sendMessage(translate(mode === 'on' ? 'fire_ball.on' : 'fire_ball.off'))
})

world.afterEvents.playerLeave.subscribe(({ playerId }) => tracingPlayers.delete(playerId))

function logTrajectory (id, startedAt, event, data = {}) {
  console.warn(`[fire_ball_trace] ${JSON.stringify({
    id, tick: system.currentTick - startedAt, event, ...data
  })}`)
}

export function shootFireBall (player) {
  const direction = player.getViewDirection()
  const head = player.getHeadLocation()
  const spawnLocation = {
    x: head.x + direction.x,
    y: head.y + direction.y,
    z: head.z + direction.z
  }

  const ball = player.dimension.spawnEntity(FIRE_BALL_ID, spawnLocation)
  const projectile = ball.getComponent('minecraft:projectile')

  if (!projectile) {
    ball.remove()
    return
  }

  projectile.owner = player
  const initialVelocity = {
    x: direction.x * SPEED,
    y: direction.y * SPEED,
    z: direction.z * SPEED
  }
  projectile.shoot(
    initialVelocity,
    {
      uncertainty: 0
    }
  )

  const startedAt = system.currentTick
  const playerId = player.id
  const id = ball.id
  const trace = tracingPlayers.has(playerId)
  activeFireBalls.set(id, { ball, startedAt, playerId, trace })
  if (trace) {
    logTrajectory(id, startedAt, 'launch', { direction, position: spawnLocation, initialVelocity })
  }

  system.runTimeout(() => {
    if (activeFireBalls.delete(id) && trace && tracingPlayers.has(playerId)) {
      logTrajectory(id, startedAt, 'end', { reason: ball.isValid ? 'timeout' : 'removed' })
    }

    if (ball.isValid) {
      ball.remove()
    }
  }, LIFETIME_TICKS)

  return ball
}

system.runInterval(() => {
  for (const [id, { ball, startedAt, playerId, trace }] of activeFireBalls) {
    const recording = trace && tracingPlayers.has(playerId)
    if (!ball.isValid) {
      activeFireBalls.delete(id)
      if (recording) logTrajectory(id, startedAt, 'end', { reason: 'removed' })
      continue
    }

    const location = ball.location
    if (recording && system.currentTick > startedAt) {
      logTrajectory(id, startedAt, 'flight', { position: location, velocity: ball.getVelocity() })
    }

    ball.dimension.spawnParticle('minecraft:basic_flame_particle', location)
    ball.dimension.spawnParticle('minecraft:basic_flame_particle', {
      x: location.x + (Math.random() - 0.5) * 0.35,
      y: location.y + (Math.random() - 0.5) * 0.35,
      z: location.z + (Math.random() - 0.5) * 0.35
    })
  }
}, 1)
