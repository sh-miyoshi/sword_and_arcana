import { system, Player } from '@minecraft/server'
import { translate } from './localization.js'
import { resetSkills } from './skills/skill_data.js'
import { applyHealthSkill } from './player/health.js'

system.afterEvents.scriptEventReceive.subscribe(event => {
  if (event.id !== 'my:reset_skills') {
    return
  }

  const player = event.sourceEntity

  if (!(player instanceof Player)) {
    return
  }

  resetSkills(player)

  // 体力スキルの効果も解除
  applyHealthSkill(player)

  player.sendMessage(translate('skill.reset'))
})
