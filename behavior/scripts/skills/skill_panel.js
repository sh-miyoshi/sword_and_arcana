import {
  CustomForm,
  ObservableUIRawMessage,
  ObservableBoolean
} from '@minecraft/server-ui'
import { translate } from '../localization.js'

import {
  getHealthSkill,
  getAttackSkill,
  getMagicSkill,
  getSkillPoints,
  upgradeHealthSkill,
  upgradeAttackSkill,
  upgradeMagicSkill,
  MAX_SKILL_LEVEL,
  exchangeExperienceForSkillPoint,
  SKILL_POINT_LEVEL_COST
} from './skill_data.js'

import { applyHealthSkill } from '../player/health.js'
import { restoreMana } from '../player/mana.js'

export function showSkillPanel (player) {
  // -------------------------
  // 表示用Observable
  // -------------------------

  const pointsText = new ObservableUIRawMessage(
    translate('skill.points', getSkillPoints(player))
  )

  const experienceText = new ObservableUIRawMessage(
    translate('skill.experience', player.level)
  )

  const healthText = new ObservableUIRawMessage(
    translate('skill.health', getHealthSkill(player), MAX_SKILL_LEVEL)
  )

  const attackText = new ObservableUIRawMessage(
    translate('skill.attack', getAttackSkill(player), MAX_SKILL_LEVEL)
  )

  const magicText = new ObservableUIRawMessage(
    translate('skill.magic', getMagicSkill(player), MAX_SKILL_LEVEL)
  )

  // -------------------------
  // ボタンの有効/無効
  // -------------------------

  const healthButtonDisabled = new ObservableBoolean(!canUpgradeHealth(player))
  const attackButtonDisabled = new ObservableBoolean(!canUpgradeAttack(player))
  const magicButtonDisabled = new ObservableBoolean(!canUpgradeMagic(player))
  const exchangeButtonDisabled = new ObservableBoolean(
    player.level < SKILL_POINT_LEVEL_COST
  )

  // -------------------------
  // 表示更新
  // -------------------------

  function updateDisplay () {
    const points = getSkillPoints(player)
    const healthLevel = getHealthSkill(player)
    const attackLevel = getAttackSkill(player)
    const magicLevel = getMagicSkill(player)

    pointsText.setData(translate('skill.points', points))
    experienceText.setData(translate('skill.experience', player.level))
    healthText.setData(translate('skill.health', healthLevel, MAX_SKILL_LEVEL))
    attackText.setData(translate('skill.attack', attackLevel, MAX_SKILL_LEVEL))
    magicText.setData(translate('skill.magic', magicLevel, MAX_SKILL_LEVEL))

    healthButtonDisabled.setData(!canUpgradeHealth(player))
    attackButtonDisabled.setData(!canUpgradeAttack(player))
    magicButtonDisabled.setData(!canUpgradeMagic(player))
    exchangeButtonDisabled.setData(player.level < SKILL_POINT_LEVEL_COST)
  }

  // -------------------------
  // UI
  // -------------------------

  const form = new CustomForm(player, translate('skill.title'))
    .header(pointsText)
    .spacer()
    .label(experienceText)
    .button(
      translate('skill.exchange', SKILL_POINT_LEVEL_COST),
      () => {
        if (!exchangeExperienceForSkillPoint(player)) {
          return
        }

        updateDisplay()
      },
      {
        disabled: exchangeButtonDisabled,
        tooltip: translate('skill.exchange.tooltip', SKILL_POINT_LEVEL_COST)
      }
    )
    .divider()

    .label(healthText)
    .button(
      translate('skill.health.upgrade'),
      () => {
        if (!upgradeHealthSkill(player)) {
          return
        }

        // 実際の最大HPに反映
        applyHealthSkill(player)

        // UIだけ更新
        updateDisplay()
      },
      {
        disabled: healthButtonDisabled,
        tooltip: translate('skill.health.tooltip')
      }
    )
    .spacer()
    .divider()

    .label(attackText)
    .button(
      translate('skill.attack.upgrade'),
      () => {
        if (!upgradeAttackSkill(player)) {
          return
        }

        updateDisplay()
      },
      {
        disabled: attackButtonDisabled,
        tooltip: translate('skill.attack.tooltip')
      }
    )
    .spacer()
    .divider()

    .label(magicText)
    .button(
      translate('skill.magic.upgrade'),
      () => {
        if (!upgradeMagicSkill(player)) {
          return
        }

        restoreMana(player, 1)
        updateDisplay()
      },
      {
        disabled: magicButtonDisabled,
        tooltip: translate('skill.magic.tooltip')
      }
    )
    .spacer()
    .closeButton()

  form.show().catch(error => {
    console.error(`Skill panel error: ${error}`)
  })
}

function canUpgradeHealth (player) {
  return getSkillPoints(player) > 0 && getHealthSkill(player) < MAX_SKILL_LEVEL
}

function canUpgradeAttack (player) {
  return getSkillPoints(player) > 0 && getAttackSkill(player) < MAX_SKILL_LEVEL
}

function canUpgradeMagic (player) {
  return getSkillPoints(player) > 0 && getMagicSkill(player) < MAX_SKILL_LEVEL
}
