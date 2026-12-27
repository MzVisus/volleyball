/**
 * StoryData.js — Chapter & Stage Definitions (6.0-Star System), Dialogue Scripts & Progress Persistence
 *
 * Chapter 1: 《排球猴的一生》 — 11 Stages (1.1 ~ 1.11) across 4 Narrative Acts
 * Difficulty Curve: 1.0★ → 3.5★ (out of 6.0★; reserving 4.0★ ~ 6.0★ for Chapter 2+)
 * Nickname Arc:
 *   - Freshman & Sophomore (1.2 ~ 1.6): 「阿猴」 (affectionate rookie nickname from seniors & teammates)
 *   - Junior & Senior (1.7 ~ 1.11): 「猴哥」 (respected Ace & pillar nickname from juniors & team manager)
 */

import { CHAPTER_2_SPEAKERS, CHAPTER_2_ACTS, CHAPTER_2_STAGES } from './StoryChapter2Data.js';

const STORAGE_KEY = 'ace_point_3d_story_progress_v3';

export const MAX_DIFFICULTY_STARS = 6;

export const STORY_TITLES = {
  eternal_monkey_bro: {
    id: 'eternal_monkey_bro',
    name: '永遠的猴哥',
    icon: '🏆',
    desc: '完成第一章《排球猴的一生》全 11 小節解鎖',
  },
  b_league_legend: {
    id: 'b_league_legend',
    name: '乙組傳奇王牌',
    icon: '👑',
    desc: '完成第二章《熱血乙組！青春的起跳線》全 10 小節解鎖',
  },
};

export const STORY_SKILLS = {
  cut_spin_mastery: {
    id: 'cut_spin_mastery',
    name: '半顆球變線切球',
    icon: '🌀',
    desc: '1.6 暑假野場領悟：切球旋轉弧度 +15%、扣球球速永久 +15%',
  },
  girlfriend_cheer_buff: {
    id: 'girlfriend_cheer_buff',
    name: '戀愛的應援力量',
    icon: '💖',
    desc: '2.3 圖書館與排球場領悟：體力恢復效率永久 +22%、Perfect 光圈判定永久 +12%',
  },
  rainy_night_resolve: {
    id: 'rainy_night_resolve',
    name: '心意相通的決心',
    icon: '💞',
    desc: '2.7 雨夜告白領悟：全屬性微幅永久提升（移速/扣球/跳躍/切球全面強化）',
  },
};

/**
 * Character & NPC Profiles for Dialogue Portraits
 * (`hero` dynamically reflects the player's customized heroProfile at runtime)
 */
export const STORY_SPEAKERS = {
  hero: {
    id: 'hero',
    name: '主角（排球猴）',
    roleTag: 'PROTAGONIST',
    accent: '#f97316',
    usePlayerHero: true,
  },
  narrator: {
    id: 'narrator',
    name: '旁白',
    roleTag: 'NARRATION',
    accent: '#facc15',
    isNarrator: true,
  },
  street_guy: {
    id: 'street_guy',
    name: '野場路人大哥',
    roleTag: 'STREET PLAYER',
    accent: '#fb923c',
    profile: {
      gender: 'male',
      hairStyle: 'spiky',
      hairColor: '#451a03',
      skinHex: '#d9a482',
      eyeColor: '#b45309',
      jerseyPreset: 'white_gold',
      number: 7,
    },
  },
  senior: {
    id: 'senior',
    name: '系隊學長・阿凱',
    roleTag: 'CAPTAIN #1',
    accent: '#38bdf8',
    profile: {
      gender: 'male',
      hairStyle: 'bob',
      hairColor: '#1e293b',
      skinHex: '#e6c2a8',
      eyeColor: '#0284c7',
      jerseyPreset: 'navy_cyan',
      number: 1,
    },
  },
  teammate: {
    id: 'teammate',
    name: '舉球學長・阿翔',
    roleTag: 'SETTER #2',
    accent: '#2dd4bf',
    profile: {
      gender: 'male',
      hairStyle: 'spiky',
      hairColor: '#1e3a8a',
      skinHex: '#eed0bc',
      eyeColor: '#0ea5e9',
      jerseyPreset: 'orange_black',
      number: 2,
    },
  },
  junior: {
    id: 'junior',
    name: '系隊學弟・小宇',
    roleTag: 'JUNIOR #5',
    accent: '#34d399',
    profile: {
      gender: 'male',
      hairStyle: 'bob',
      hairColor: '#7c2d12',
      skinHex: '#f4d8c6',
      eyeColor: '#16a34a',
      jerseyPreset: 'emerald_white',
      number: 5,
    },
  },
  manager: {
    id: 'manager',
    name: '球經・小晴',
    roleTag: 'MANAGER',
    accent: '#f472b6',
    profile: {
      gender: 'female',
      hairStyle: 'ponytail',
      hairColor: '#5c2d16',
      skinHex: '#fff0ea',
      eyeColor: '#ec4899',
      jerseyPreset: 'white_gold',
      number: 0,
    },
  },
  master: {
    id: 'master',
    name: '神秘野場高手',
    roleTag: 'MYSTERY ACE',
    accent: '#c084fc',
    profile: {
      gender: 'male',
      hairStyle: 'ponytail',
      hairColor: '#e2e8f0',
      skinHex: '#dda272',
      eyeColor: '#a855f7',
      jerseyPreset: 'midnight_violet',
      number: 99,
    },
  },
  rival: {
    id: 'rival',
    name: '宿敵王牌・黑川',
    roleTag: 'RIVAL ACE #4',
    accent: '#ef4444',
    profile: {
      gender: 'male',
      hairStyle: 'spiky',
      hairColor: '#181c2a',
      skinHex: '#fde0c8',
      eyeColor: '#ef4444',
      jerseyPreset: 'navy_cyan',
      number: 4,
    },
  },
  darkhorse: {
    id: 'darkhorse',
    name: '黑馬王牌・赤司',
    roleTag: 'FINALIST #9',
    accent: '#f43f5e',
    profile: {
      gender: 'male',
      hairStyle: 'spiky',
      hairColor: '#be123c',
      skinHex: '#eed0bc',
      eyeColor: '#f59e0b',
      jerseyPreset: 'crimson_gold',
      number: 9,
    },
  },
  referee: {
    id: 'referee',
    name: '主審裁判',
    roleTag: 'REFEREE',
    accent: '#e2e8f0',
    isNarrator: true,
  },
  ...CHAPTER_2_SPEAKERS,
};

export const CHAPTER_1_ACTS = [
  {
    id: 1,
    title: '階段一：高中與大一菜鳥期——大家口中的「阿猴」',
    rangeLabel: '1.0★ ～ 1.5★',
    stageIds: ['1-1', '1-2', '1-3'],
  },
  {
    id: 2,
    title: '階段二：大二挫折與暑假特訓',
    rangeLabel: '2.0★ ～ 2.5★',
    stageIds: ['1-4', '1-5', '1-6'],
  },
  {
    id: 3,
    title: '階段三：大三巔峰與宿敵對決——晉升為「猴哥」',
    rangeLabel: '2.5★ ～ 3.0★',
    stageIds: ['1-7', '1-8'],
  },
  {
    id: 4,
    title: '階段四：大四最後一舞與醫院終章',
    rangeLabel: '3.0★ ～ 3.5★ 封頂',
    stageIds: ['1-9', '1-10', '1-11'],
  },
];

export const CHAPTER_1_STAGES = [
  // ==================== ACT 1: 高中與大一菜鳥期——大家口中的「阿猴」 (1.0★ ~ 1.5★) ====================
  {
    id: '1-1',
    code: '1.1',
    actId: 1,
    chapterId: 1,
    heroCallname: '主角（排球猴）',
    title: '高中野場的排球猴',
    difficultyStars: 1.0,
    difficultyLabel: '入門教學',
    venue: 'sky_rooftop',
    sunsetBoost: 0.95,
    summary: '高中放學後的黃昏戶外野場，憑野性直覺跟路人打野球！AI 球速極慢、完全不會攔網，打滿 7 分即過關。',
    ruleTags: ['黃昏夕陽野場', '7分即過關', '無攔網・極慢速'],
    targetScore: 7,
    winByTwo: false,
    startScore: { player: 0, opp: 0 },
    servingTeam: 'player',
    aiConfig: {
      aiMoveSpeed: 3.1,
      aiServePower: 11.0,
      aiSpikePower: 9.8,
      aiBlockChance: 0.0,
      aiBlockReactDelay: 0.65,
      aiErrorMargin: 0.62,
      aiFloatChance: 0.08,
      aiDiveChance: 0.08,
      aiWristCutChance: 0.05,
      aiJumpServeChance: 0.1,
      disableOppSetterAttack: true,
      disableAllySetterAttack: true,
    },
    initialBuffs: {
      speedMult: 1.0,
      spikePowerMult: 1.0,
      perfectWindowMult: 1.25,
      cutSpinMult: 1.0,
      label: '🐒 野性直覺（新手入門輔助）',
    },
    introDialogue: [
      {
        speaker: 'narrator',
        expr: 'warm',
        text: '高中放學後的午後五點半，溫暖的橘紅夕陽灑滿社區戶外野場。',
      },
      {
        speaker: 'street_guy',
        expr: 'confident',
        text: '喂！背書包的同學！我們這邊剛好缺一咖，要不要上來打場野球？',
      },
      {
        speaker: 'hero',
        expr: 'fierce',
        text: '排球嗎？我沒受過正規訓練，但跑跳我很拿手——算我一個！！',
      },
      {
        speaker: 'street_guy',
        expr: 'warm',
        text: '夠熱血！這場輕鬆打，我們球速放慢也不會攔網，先拿 7 分就算贏。抓準光圈把球扣下去吧！',
      },
    ],
    victoryDialogue: [
      {
        speaker: 'street_guy',
        expr: 'shock',
        text: '靠！你小子第一次打球就跳這麼高、滿場亂竄簡直像隻排球猴一樣啊！',
      },
      {
        speaker: 'hero',
        expr: 'fierce',
        text: '呼……呼……掌心「啪！」一聲把球釘進地板也太爽了吧！！這就是排球嗎！！',
      },
      {
        speaker: 'narrator',
        expr: 'warm',
        text: '黃昏夕陽照亮滿是汗水的臉龐。主角從此愛上排球，暗自下定決心——考上大學後，一定要加入系隊！',
      },
    ],
    defeatDialogue: [
      {
        speaker: 'street_guy',
        expr: 'confident',
        text: '哈哈差一點！別急，盯準收縮光圈變金色時再起跳扣球，再來一場吧！',
      },
      {
        speaker: 'hero',
        expr: 'fierce',
        text: '抓到感覺了！再打一局，這次一定贏！',
      },
    ],
  },

  {
    id: '1-2',
    code: '1.2',
    actId: 1,
    chapterId: 1,
    heroCallname: '阿猴',
    title: '大一雜工「阿猴」與祖傳考古題奇蹟',
    difficultyStars: 1.5,
    difficultyLabel: '簡單',
    venue: 'night_campus',
    sunsetBoost: 0.0,
    summary: '剛進大學系隊只能幫學長撿球買飲料，大家親切喊他「阿猴」。賽前學長遞出《系隊祖傳考古題》，全屬性大幅覺醒！打滿 8 分獲勝。',
    ruleTags: ['大一「阿猴」期', '8分隊內賽', '考古題全屬性強化'],
    targetScore: 8,
    winByTwo: false,
    startScore: { player: 0, opp: 0 },
    servingTeam: 'player',
    aiConfig: {
      aiMoveSpeed: 4.1,
      aiServePower: 13.0,
      aiSpikePower: 11.8,
      aiBlockChance: 0.16,
      aiBlockReactDelay: 0.42,
      aiErrorMargin: 0.48,
      aiFloatChance: 0.18,
      aiDiveChance: 0.22,
      aiWristCutChance: 0.14,
      aiJumpServeChance: 0.25,
      disableOppSetterAttack: true,
      disableAllySetterAttack: true,
    },
    initialBuffs: {
      speedMult: 0.88,
      spikePowerMult: 0.88,
      perfectWindowMult: 0.92,
      cutSpinMult: 1.0,
      label: '🎒 大一雜工「阿猴」（熬夜能力受限中）',
      isDebuff: true,
    },
    preMatchUpgradeBuffs: {
      speedMult: 1.15,
      spikePowerMult: 1.2,
      perfectWindowMult: 1.25,
      cutSpinMult: 1.0,
      label: '📘 祖傳考古題覺醒（速度+15%・扣球+20%・Perfect+25%）',
      isDebuff: false,
    },
    introDialogue: [
      {
        speaker: 'narrator',
        expr: 'cool',
        text: '順利考上大學加入系隊，因為在場上總愛亂跳，學長與隊友親切地幫他取了綽號——「阿猴」。',
      },
      {
        speaker: 'teammate',
        expr: 'confident',
        text: '阿猴，去撿球！撿完順便幫學長們買幾杯冰紅茶、把球網架好喔！',
      },
      {
        speaker: 'hero',
        expr: 'sweat',
        text: '是……白天撿球買飲料，晚上又要熬夜讀微積分，根本沒時間練球，腳步好重啊……',
      },
      {
        speaker: 'senior',
        expr: 'warm',
        text: '（神秘兮兮地塞過來一本厚厚的影印本）阿猴，這本《系隊祖傳考古題》拿去！不用熬夜念書了，多出來的時間好好練球！',
      },
      {
        speaker: 'hero',
        expr: 'fierce',
        text: '哇靠！！這就是歷屆學長的心血結晶嗎！？省下熬夜時間狂練了好幾週，今天 8 分隊內賽請學長驗收！！',
      },
    ],
    introEventBanner: {
      kicker: 'SPECIAL ITEM ACQUIRED • 考古題奇蹟',
      title: '📘 獲得《系隊祖傳考古題》！',
      subtitle: '阿猴省下熬夜時間瘋狂練球・全屬性大幅覺醒！',
      stats: ['⚡ 移動速度 +15%', '💥 扣球力道 +20%', '✨ Perfect 判定區間 +25%'],
    },
    victoryDialogue: [
      {
        speaker: 'senior',
        expr: 'shock',
        text: '喂喂喂！阿猴，你拿到考古題多練了幾週，這球速跟彈跳怎麼跟開掛一樣！？',
      },
      {
        speaker: 'teammate',
        expr: 'confident',
        text: '哈哈，阿猴這下不只是雜工了！下次系際盃說不定會叫你上去頂喔！',
      },
      {
        speaker: 'hero',
        expr: 'fierce',
        text: '謝謝學長！！我隨時準備好上場！',
      },
    ],
    defeatDialogue: [
      {
        speaker: 'senior',
        expr: 'confident',
        text: '阿猴，剛變強節奏還沒抓穩吧？把考古題換來的體力發揮出來，再打一場 8 分賽！',
      },
      {
        speaker: 'hero',
        expr: 'fierce',
        text: '沒問題！這次一定贏給學長看！',
      },
    ],
  },

  {
    id: '1-3',
    code: '1.3',
    actId: 1,
    chapterId: 1,
    heroCallname: '阿猴',
    title: '替補上場！抓住學長的目光',
    difficultyStars: 1.5,
    difficultyLabel: '簡單偏易',
    venue: 'night_campus',
    timeOfDay: 'day',
    officials: { mainRef: true, secondRef: true, lineJudges: false, scorerTable: false },
    sunsetBoost: 0.0,
    summary: '系際盃室外預賽關鍵局從「我方 10 : 11 落後」替補上場！學長喊：「阿猴，上去頂幾分！」個人拿下 3 分並帶領球隊贏得 15 分即過關。',
    ruleTags: ['室外預賽・主副審', '10:11 落後殘局', '個人需拿 3 分'],
    targetScore: 15,
    winByTwo: false,
    startScore: { player: 10, opp: 11 },
    servingTeam: 'player',
    personalScoreGoal: 3,
    aiConfig: {
      aiMoveSpeed: 4.5,
      aiServePower: 13.6,
      aiSpikePower: 12.4,
      aiBlockChance: 0.22,
      aiBlockReactDelay: 0.36,
      aiErrorMargin: 0.44,
      aiFloatChance: 0.2,
      aiDiveChance: 0.28,
      aiWristCutChance: 0.16,
      aiJumpServeChance: 0.32,
      disableOppSetterAttack: true,
      disableAllySetterAttack: true,
    },
    initialBuffs: {
      speedMult: 1.15,
      spikePowerMult: 1.2,
      perfectWindowMult: 1.25,
      cutSpinMult: 1.0,
      label: '🔥 阿猴替補奇兵（個人拿 3 分＋贏 15 分）',
    },
    introDialogue: [
      {
        speaker: 'narrator',
        expr: 'cool',
        text: '正式系際盃陷入苦戰，比分停在令人屏息的 10 : 11 落後。場邊學長突然朝板凳席大喊——',
      },
      {
        speaker: 'senior',
        expr: 'fierce',
        text: '阿猴，上去頂幾分！表現好以後先發就有你的位置！',
      },
      {
        speaker: 'teammate',
        expr: 'confident',
        text: '阿猴別緊張，球我都舉給你！幫球隊親自搶下至少 3 分，帶我們逆轉贏到 15 分！',
      },
      {
        speaker: 'hero',
        expr: 'fierce',
        text: '交給我吧學長！！看我把這場 10 : 11 逆轉回來！！',
      },
    ],
    introEventBanner: {
      kicker: 'SUBSTITUTION • 阿猴替補登場',
      title: '🔥 10 : 11 關鍵局替補上場！',
      subtitle: '個人直接拿下 3 分並帶領球隊贏得 15 分！',
      stats: ['🎯 個人得分目標：3 分', '🏆 球隊獲勝分數：15 分'],
    },
    goalReachedBanner: {
      kicker: 'TARGET ACHIEVED • 驚豔全場',
      title: '🌟 阿猴個人 3 分達成！學長刮目相看！',
      subtitle: '全隊氣勢沸騰！一鼓作氣帶領球隊拿下 15 分吧！',
      stats: ['✅ 個人任務達成', '🔥 目標：15 分獲勝'],
    },
    victoryDialogue: [
      {
        speaker: 'senior',
        expr: 'fierce',
        text: '（圍過來大力拍肩）阿猴你打得太猛了吧！！關鍵球一顆都沒手軟，以後先發候補算你一份！',
      },
      {
        speaker: 'teammate',
        expr: 'warm',
        text: '阿猴太神啦！晚上慶功宴學長請吃宵夜，走！',
      },
      {
        speaker: 'hero',
        expr: 'warm',
        text: '謝謝學長們！！（我終於真正融入這支系隊了！）',
      },
    ],
    defeatGoalMissedDialogue: [
      {
        speaker: 'senior',
        expr: 'cool',
        text: '阿猴，球隊雖然險勝到 15 分，但你個人直接得分還不到 3 分喔！下次更果斷地搶分！',
      },
      {
        speaker: 'hero',
        expr: 'sweat',
        text: '了解！再給我一次機會，這次我一定要親自拿下 3 分！',
      },
    ],
    defeatDialogue: [
      {
        speaker: 'senior',
        expr: 'sweat',
        text: '阿猴別氣餒，差一點就能逆轉了！調整呼吸再上一次！',
      },
      {
        speaker: 'hero',
        expr: 'fierce',
        text: '再來！這次一定逆轉給學長看！',
      },
    ],
  },

  // ==================== ACT 2: 大二挫折與暑假特訓 (2.0★ ~ 2.5★) ====================
  {
    id: '1-4',
    code: '1.4',
    actId: 2,
    chapterId: 1,
    heroCallname: '阿猴',
    title: '大二第一場正式先發比賽',
    difficultyStars: 2.0,
    difficultyLabel: '輕鬆',
    venue: 'wind_rain_court',
    timeOfDay: 'day',
    officials: { mainRef: true, secondRef: true, lineJudges: false, scorerTable: false },
    sunsetBoost: 0.0,
    summary: '升上大二首度以先發身份在室外球場披掛上陣，熱血沸騰迎戰友校系隊！10 分制拿下勝利建立信心。',
    ruleTags: ['室外先發・主副審', '10分制獲勝', '輕鬆建立信心'],
    targetScore: 10,
    winByTwo: false,
    startScore: { player: 0, opp: 0 },
    servingTeam: 'player',
    aiConfig: {
      aiMoveSpeed: 4.8,
      aiServePower: 14.0,
      aiSpikePower: 13.0,
      aiBlockChance: 0.28,
      aiBlockReactDelay: 0.32,
      aiErrorMargin: 0.38,
      aiFloatChance: 0.24,
      aiDiveChance: 0.34,
      aiWristCutChance: 0.2,
      aiJumpServeChance: 0.4,
      disableOppSetterAttack: true,
      disableAllySetterAttack: true,
    },
    initialBuffs: {
      speedMult: 1.15,
      spikePowerMult: 1.2,
      perfectWindowMult: 1.25,
      cutSpinMult: 1.0,
      label: '⚡ 大二先發「阿猴」（士氣高昂）',
    },
    introDialogue: [
      {
        speaker: 'narrator',
        expr: 'warm',
        text: '新學年展開，升上大二的「阿猴」終於首度以正式先發身份站上友校交流賽的球場！',
      },
      {
        speaker: 'teammate',
        expr: 'confident',
        text: '阿猴，大二第一場正式先發緊張嗎？今天這場 10 分賽就放開手腳轟炸對面吧！',
      },
      {
        speaker: 'hero',
        expr: 'fierce',
        text: '完全不緊張，熱血沸騰到快起飛了！！看我拿下先發首勝！！',
      },
    ],
    victoryDialogue: [
      {
        speaker: 'hero',
        expr: 'confident',
        text: '贏了！！原來從先發第一球打到最後一球這麼爽快！',
      },
      {
        speaker: 'senior',
        expr: 'warm',
        text: '打得好啊阿猴！保持這股氣勢，下個月就要迎戰你第一次的正式系際盃了！',
      },
    ],
    defeatDialogue: [
      {
        speaker: 'teammate',
        expr: 'confident',
        text: '阿猴剛打先發太亢奮啦，穩住節奏再打一局 10 分賽！',
      },
      {
        speaker: 'hero',
        expr: 'fierce',
        text: '好！這場一定要拿下！',
      },
    ],
  },

  {
    id: '1-5',
    code: '1.5',
    actId: 2,
    chapterId: 1,
    heroCallname: '阿猴',
    title: '第一次系際盃：預賽殘酷淘汰',
    difficultyStars: 2.0,
    difficultyLabel: '劇情敗北戰',
    venue: 'night_campus',
    timeOfDay: 'day',
    officials: { mainRef: true, secondRef: true, lineJudges: false, scorerTable: false },
    sunsetBoost: 0.0,
    summary: '首度參加正式系際盃室外預賽，因配合生疏陷入苦戰，打到 8:15 劇情落敗（不卡關重打），賽後阿猴決心展開暑假特訓！',
    ruleTags: ['室外預賽・主副審', '8:15 預賽淘汰', '暑假特訓契機'],
    targetScore: 15,
    winByTwo: false,
    startScore: { player: 6, opp: 11 },
    servingTeam: 'opp',
    scriptedLossMode: 'prelim_elimination',
    aiConfig: {
      aiMoveSpeed: 5.2,
      aiServePower: 14.8,
      aiSpikePower: 13.8,
      aiBlockChance: 0.42,
      aiBlockReactDelay: 0.25,
      aiErrorMargin: 0.3,
      aiFloatChance: 0.28,
      aiDiveChance: 0.44,
      aiWristCutChance: 0.28,
      aiJumpServeChance: 0.5,
      disableOppSetterAttack: false,
      disableAllySetterAttack: true,
    },
    initialBuffs: {
      speedMult: 1.1,
      spikePowerMult: 1.12,
      perfectWindowMult: 1.15,
      cutSpinMult: 1.0,
      label: '💦 正式系際盃壓力（配合生疏・劇情戰）',
      isDebuff: true,
    },
    introDialogue: [
      {
        speaker: 'narrator',
        expr: 'cool',
        text: '大二正式系際盃開打。然而面對正式賽高強度節奏，新陣容的補位與舉球頻頻失誤……',
      },
      {
        speaker: 'teammate',
        expr: 'sweat',
        text: '抱歉阿猴！剛剛那球我舉太開了！比分已經被拉到 6 : 11……',
      },
      {
        speaker: 'hero',
        expr: 'sweat',
        text: '可惡，我的直球扣殺一直被對面摸清路線！但還沒結束——再拚一下！！',
      },
    ],
    scriptedOutcomeDialogue: [
      {
        speaker: 'referee',
        expr: 'cool',
        text: '嗶——嗶——嗶————！（8 : 15，預賽殘酷淘汰）',
      },
      {
        speaker: 'hero',
        expr: 'pain',
        text: '唔……8 比 15……連預賽都過不了嗎……我的球只會直直往正前方打，根本突破不了正式賽防守……',
      },
      {
        speaker: 'senior',
        expr: 'cool',
        text: '阿猴，別太自責。正式系際盃光靠蠻力跟直覺是不夠的——趁這個暑假好好磨練新的進攻武器吧。',
      },
      {
        speaker: 'hero',
        expr: 'fierce',
        text: '（緊握拳頭）我絕不甘心止步於此！這個暑假，我一定要泡在野場把真正能得分的絕招練出來！！',
      },
    ],
  },

  {
    id: '1-6',
    code: '1.6',
    actId: 2,
    chapterId: 1,
    heroCallname: '阿猴',
    title: '暑假野場奇遇：神秘路人的啟發',
    difficultyStars: 2.0,
    difficultyLabel: '技巧教學關',
    venue: 'sky_rooftop',
    sunsetBoost: 0.95,
    summary: '暑假回到黃昏野場遇見神秘路人高手，學習「切半顆球變線」！成功打出 3 次側旋／上旋 Perfect 切球即過關，失敗無懲罰可無限嘗試。',
    ruleTags: ['技巧特訓（無限嘗試）', '3次 Perfect 旋轉切球', '永久切球+15%'],
    targetScore: 99,
    winByTwo: false,
    startScore: { player: 0, opp: 0 },
    servingTeam: 'opp',
    spinDrillGoal: 3,
    aiConfig: {
      aiMoveSpeed: 3.6,
      aiServePower: 11.4,
      aiSpikePower: 10.2,
      aiBlockChance: 0.0,
      aiBlockReactDelay: 0.6,
      aiErrorMargin: 0.55,
      aiFloatChance: 0.05,
      aiDiveChance: 0.15,
      aiWristCutChance: 0.05,
      aiJumpServeChance: 0.1,
      disableOppSetterAttack: true,
      disableAllySetterAttack: true,
    },
    initialBuffs: {
      speedMult: 1.15,
      spikePowerMult: 1.2,
      perfectWindowMult: 1.32,
      cutSpinMult: 1.0,
      label: '🌀 切球特訓：打出 3 次側旋／上旋 Perfect 切球',
    },
    introDialogue: [
      {
        speaker: 'narrator',
        expr: 'warm',
        text: '酷暑的傍晚，阿猴獨自回到高中時愛上排球的黃昏野場特訓，卻看見一名神秘路人打出詭異的急轉彎弧線球！',
      },
      {
        speaker: 'hero',
        expr: 'shock',
        text: '哇！？剛剛那球在空中急拐彎掉進邊線！？前輩你是怎麼打的！？',
      },
      {
        speaker: 'master',
        expr: 'cool',
        text: '看你扣球總愛硬打球心，這樣很容易被攔網盯死。想突破高牆，就得學會「切半顆球變線」。',
      },
      {
        speaker: 'master',
        expr: 'confident',
        text: '起跳後移動準心切向球體側邊或下緣（也能在擊球瞬間甩鼠轉腕），抓準金色 Perfect 光圈打出 3 次側旋或上旋切球！失敗沒關係，陪你練到領悟為止。',
      },
    ],
    introEventBanner: {
      kicker: 'TECHNIQUE TRAINING • 暑假特訓任務',
      title: '🌀 切半顆球變線特訓！',
      subtitle: '成功打出 3 次帶「側旋或上旋」的 Perfect 切球即過關（可無限嘗試）',
      stats: ['🎯 目標：3 次 Perfect 旋轉切球', '♾️ 失敗無懲罰'],
    },
    victoryEventBanner: {
      kicker: 'SKILL MASTERED • 領悟全新境界',
      title: '🌀 領悟絕技【半顆球變線切球】！',
      subtitle: '阿猴正式蛻變・切球旋轉弧度與球速永久強化！',
      stats: ['🌀 切球旋轉弧度永久 +15%', '⚡ 扣球球速永久 +15%'],
    },
    victoryDialogue: [
      {
        speaker: 'master',
        expr: 'warm',
        text: '漂亮！球切開空氣急轉直下的聲音聽到了嗎？你已經摸到變線切球的門檻了。',
      },
      {
        speaker: 'hero',
        expr: 'fierce',
        text: '太神奇了……感覺眼前的球場突然寬闊了兩倍！謝謝前輩指點！！',
      },
      {
        speaker: 'narrator',
        expr: 'warm',
        text: '夕陽西下，神秘高手已消失在球場盡頭。而經過這個暑假，昔日的菜鳥「阿猴」，即將以全新的姿態重返系隊！',
      },
    ],
  },

  // ==================== ACT 3: 大三巔峰與宿敵對決——晉升為「猴哥」 (2.5★ ~ 3.0★) ====================
  {
    id: '1-7',
    code: '1.7',
    actId: 3,
    chapterId: 1,
    heroCallname: '猴哥',
    title: '大三旗開得勝！王牌「猴哥」的誕生',
    difficultyStars: 2.5,
    difficultyLabel: '普通偏易',
    venue: 'autumn_maple',
    timeOfDay: 'day',
    officials: { mainRef: true, secondRef: true, lineJudges: false, scorerTable: false },
    sunsetBoost: 0.0,
    summary: '大三成為系隊絕對王牌，學弟妹與球經開始尊敬地喊他「猴哥」！帶著暑假領悟的切球重返室外預賽賽場，12 分制勢如破竹奪勝。',
    ruleTags: ['室外預賽・主副審', '切球+15% 永久加持', '12分制獲勝'],
    targetScore: 12,
    winByTwo: false,
    startScore: { player: 0, opp: 0 },
    servingTeam: 'player',
    aiConfig: {
      aiMoveSpeed: 5.1,
      aiServePower: 15.0,
      aiSpikePower: 13.8,
      aiBlockChance: 0.36,
      aiBlockReactDelay: 0.27,
      aiErrorMargin: 0.34,
      aiFloatChance: 0.28,
      aiDiveChance: 0.42,
      aiWristCutChance: 0.26,
      aiJumpServeChance: 0.48,
      disableOppSetterAttack: false,
      disableAllySetterAttack: true,
    },
    initialBuffs: {
      speedMult: 1.15,
      spikePowerMult: 1.2,
      perfectWindowMult: 1.22,
      cutSpinMult: 1.15,
      label: '👑 王牌「猴哥」（切球弧度/球速 +15%）',
    },
    introDialogue: [
      {
        speaker: 'narrator',
        expr: 'warm',
        text: '轉眼升上大三。帶著暑假修煉出的變線切球，主角正式扛起系隊王牌大旗——學弟妹與球經全都改口尊敬地喊他「猴哥」！',
      },
      {
        speaker: 'junior',
        expr: 'fierce',
        text: '猴哥！今天的 12 分開幕戰快秀一手你暑假練出的變線切球給我們看啦！',
      },
      {
        speaker: 'manager',
        expr: 'warm',
        text: '猴哥加油！大家都在場邊替你歡呼喔！',
      },
      {
        speaker: 'hero',
        expr: 'confident',
        text: '哈哈，交給我吧！今年我們絕對不會再止步預賽——這場旗開得勝只是開始！！',
      },
    ],
    victoryDialogue: [
      {
        speaker: 'junior',
        expr: 'shock',
        text: '猴哥這球太神啦！！球直接在空中拐彎釘在線上，對面完全傻眼了！',
      },
      {
        speaker: 'manager',
        expr: 'confident',
        text: '猴哥超帥的！這股氣勢一定能一路殺進大三總決賽！',
      },
      {
        speaker: 'hero',
        expr: 'fierce',
        text: '走吧！把去年失去的全部贏回來！',
      },
    ],
    defeatDialogue: [
      {
        speaker: 'junior',
        expr: 'confident',
        text: '猴哥別急，多用側旋／轉腕切球避開攔網，我們再打一場 12 分賽！',
      },
      {
        speaker: 'hero',
        expr: 'fierce',
        text: '好！剛才太急著硬打了，這次用切球掌控全場！',
      },
    ],
  },

  {
    id: '1-8',
    code: '1.8',
    actId: 3,
    chapterId: 1,
    heroCallname: '猴哥',
    title: '大三總決賽：倒在宿敵面前',
    difficultyStars: 3.0,
    difficultyLabel: '劇情惜敗戰・宿敵登場',
    venue: 'campus_practice_gym',
    timeOfDay: 'day',
    officials: { mainRef: true, secondRef: true, lineJudges: true, scorerTable: true },
    sunsetBoost: 0.0,
    summary: '殺進大三總決賽遇上「宿敵王牌・黑川」！雙方激戰至 13:15 網前遭封殺惜敗（劇情推進戰），猴哥發誓大四討回來！',
    ruleTags: ['決賽・主副審＋司線員', '11:12 決勝激戰', '13:15 劇情惜敗'],
    targetScore: 15,
    winByTwo: false,
    startScore: { player: 11, opp: 12 },
    servingTeam: 'opp',
    scriptedLossMode: 'rival_wall',
    aiConfig: {
      aiMoveSpeed: 5.6,
      aiServePower: 15.8,
      aiSpikePower: 14.4,
      aiBlockChance: 0.62,
      aiBlockReactDelay: 0.2,
      aiErrorMargin: 0.28,
      aiFloatChance: 0.32,
      aiDiveChance: 0.52,
      aiWristCutChance: 0.34,
      aiJumpServeChance: 0.58,
      disableOppSetterAttack: false,
      disableAllySetterAttack: true,
    },
    initialBuffs: {
      speedMult: 1.15,
      spikePowerMult: 1.2,
      perfectWindowMult: 1.2,
      cutSpinMult: 1.15,
      label: '⚔️ 大三總決賽：直面宿敵高牆（劇情戰）',
    },
    introDialogue: [
      {
        speaker: 'narrator',
        expr: 'cool',
        text: '大三總決賽！猴哥率領系隊殺入決戰，擋在球網對面的，是制霸校園聯賽的冷酷宿敵——黑川。',
      },
      {
        speaker: 'rival',
        expr: 'cool',
        text: '你就是他們口中的「猴哥」？靠變線切球打進決賽確實有兩下子，但在我的攔網面前還不夠看。',
      },
      {
        speaker: 'junior',
        expr: 'fierce',
        text: '猴哥別輸給他！現在 11 : 12，就靠你轟破他的攔網了！',
      },
      {
        speaker: 'hero',
        expr: 'fierce',
        text: '放馬過來吧黑川！！這一局我一定會打穿你的高牆！！',
      },
    ],
    scriptedOutcomeDialogue: [
      {
        speaker: 'rival',
        expr: 'confident',
        text: '（雙手精準封死網前路線，「砰！」一聲把猴哥的決殺重扣直接攔死——比分 13 : 15！）',
      },
      {
        speaker: 'rival',
        expr: 'cool',
        text: '球路被我看穿了。你的切球很有潛力，但關鍵球的起跳節奏還太稚嫩——明年若還能站上決賽，再來挑戰我吧。',
      },
      {
        speaker: 'manager',
        expr: 'sweat',
        text: '猴哥……只差兩分而已……你的右膝剛才落地是不是撞到了？',
      },
      {
        speaker: 'hero',
        expr: 'fierce',
        text: '沒事，只是小抽筋！黑川你給我等著——大四最後一年，我一定親手把這場敗仗討回來！！',
      },
    ],
  },

  // ==================== ACT 4: 大四最後一舞與醫院終章 (3.0★ ~ 3.5★ 封頂) ====================
  {
    id: '1-9',
    code: '1.9',
    actId: 4,
    chapterId: 1,
    heroCallname: '猴哥',
    title: '大四系際盃預賽：背負舊傷的最後一年',
    difficultyStars: 3.0,
    difficultyLabel: '普通',
    venue: 'night_campus',
    timeOfDay: 'day',
    officials: { mainRef: true, secondRef: true, lineJudges: false, scorerTable: false },
    sunsetBoost: 0.0,
    summary: '大四最後一屆系際盃室外預賽開打！球經替「猴哥」右膝貼上運動貼布並顯示「右膝耐久度」條（預賽消耗低，不影響發揮）。12 分制穩健晉級！',
    ruleTags: ['室外預賽・主副審', '球經貼紮・右膝狀態條', '12分制晉級'],
    targetScore: 12,
    winByTwo: false,
    startScore: { player: 0, opp: 0 },
    servingTeam: 'player',
    kneeMechanics: {
      enabled: true,
      initialDurability: 100,
      maxDurability: 100,
      jumpCost: 2,
      spikeCost: 1,
      diveCost: 3,
      stopCost: 0,
      warnThreshold: 15,
      canBreak: false,
    },
    aiConfig: {
      aiMoveSpeed: 5.6,
      aiServePower: 15.8,
      aiSpikePower: 14.5,
      aiBlockChance: 0.48,
      aiBlockReactDelay: 0.22,
      aiErrorMargin: 0.28,
      aiFloatChance: 0.32,
      aiDiveChance: 0.5,
      aiWristCutChance: 0.34,
      aiJumpServeChance: 0.56,
      disableOppSetterAttack: false,
      disableAllySetterAttack: true,
    },
    initialBuffs: {
      speedMult: 1.15,
      spikePowerMult: 1.2,
      perfectWindowMult: 1.2,
      cutSpinMult: 1.15,
      label: '🩹 大四王牌「猴哥」（右膝貼紮・預賽低耗）',
    },
    introDialogue: [
      {
        speaker: 'narrator',
        expr: 'warm',
        text: '時光飛逝來到大四最後一屆系際盃。長年瘋狂起跳留下的右膝舊傷，如今必須層層貼上運動貼布才能上場。',
      },
      {
        speaker: 'manager',
        expr: 'sweat',
        text: '（蹲在板凳旁細心幫主角貼好白色運動貼布）猴哥，我幫你把右膝加壓固定好了……你的膝蓋還撐得住嗎？',
      },
      {
        speaker: 'junior',
        expr: 'sweat',
        text: '猴哥，預賽我們多幫你分擔防守，你別太勉強起跳喔！',
      },
      {
        speaker: 'hero',
        expr: 'confident',
        text: '哈哈謝啦小晴、小宇！貼紮之後穩得很！先穩穩拿下這場 12 分預賽，再去跟黑川算去年的帳！',
      },
    ],
    victoryDialogue: [
      {
        speaker: 'junior',
        expr: 'confident',
        text: '猴哥穩得可怕！12 分預賽輕鬆晉級！',
      },
      {
        speaker: 'hero',
        expr: 'fierce',
        text: '膝蓋目前還撐得住……接下來就是冠軍前哨戰——黑川，我來了！',
      },
    ],
    defeatDialogue: [
      {
        speaker: 'manager',
        expr: 'sweat',
        text: '猴哥別急，穩穩用切球得分，我們再打一場預賽一定能晉級！',
      },
      {
        speaker: 'hero',
        expr: 'fierce',
        text: '大四最後一年絕不倒在預賽！再來！',
      },
    ],
  },

  {
    id: '1-10',
    code: '1.10',
    actId: 4,
    chapterId: 1,
    heroCallname: '猴哥',
    title: '大四總決賽（冠軍前哨）：跨越宿敵的高牆',
    difficultyStars: 3.5,
    difficultyLabel: '微挑戰',
    venue: 'campus_practice_gym',
    timeOfDay: 'day',
    officials: { mainRef: true, secondRef: true, lineJudges: true, scorerTable: true },
    sunsetBoost: 0.0,
    summary: '準決賽再度對決去年擊敗自己的「宿敵・黑川」！善用切球變線避開攔網，在 15 分制中成功復仇晉級最終決賽！',
    ruleTags: ['準決賽・主副審＋司線員', '宿敵復仇戰', '15分制'],
    targetScore: 15,
    winByTwo: false,
    startScore: { player: 0, opp: 0 },
    servingTeam: 'player',
    kneeMechanics: {
      enabled: true,
      initialDurability: 88,
      maxDurability: 100,
      jumpCost: 3,
      spikeCost: 2,
      diveCost: 5,
      stopCost: 1,
      warnThreshold: 30,
      canBreak: false,
    },
    aiConfig: {
      aiMoveSpeed: 6.0,
      aiServePower: 16.6,
      aiSpikePower: 15.1,
      aiBlockChance: 0.6,
      aiBlockReactDelay: 0.19,
      aiErrorMargin: 0.25,
      aiFloatChance: 0.34,
      aiDiveChance: 0.56,
      aiWristCutChance: 0.42,
      aiJumpServeChance: 0.64,
      disableOppSetterAttack: false,
      disableAllySetterAttack: true,
    },
    initialBuffs: {
      speedMult: 1.15,
      spikePowerMult: 1.22,
      perfectWindowMult: 1.2,
      cutSpinMult: 1.15,
      label: '🔥 宿敵復仇戰（善用側旋／轉腕切球！）',
    },
    introDialogue: [
      {
        speaker: 'rival',
        expr: 'cool',
        text: '猴哥，你真的拖著貼滿貼布的右膝又殺上來了啊……看來去年那一球讓你記了一整年。',
      },
      {
        speaker: 'hero',
        expr: 'fierce',
        text: '黑川！這一年我把變線切球練到閉眼都能拐過你的指尖——今天 15 分內，我就要親手跨越你這道高牆！！',
      },
      {
        speaker: 'rival',
        expr: 'fierce',
        text: '有骨氣！那就讓我見識你大四最後的覺悟吧！',
      },
    ],
    victoryDialogue: [
      {
        speaker: 'rival',
        expr: 'shock',
        text: '……那記切球竟然在網前最後一瞬間硬生生拐開了我的雙手！？',
      },
      {
        speaker: 'rival',
        expr: 'warm',
        text: '（伸手與猴哥擊掌）漂亮，我輸得心服口服。猴哥——連我的份一起，拿下最終決賽吧！',
      },
      {
        speaker: 'manager',
        expr: 'sweat',
        text: '猴哥贏了！！可是你的右膝貼布已經鬆開了，而且剛剛都在發抖……決賽真的沒問題嗎？',
      },
      {
        speaker: 'hero',
        expr: 'fierce',
        text: '（咬牙一笑）跨過黑川了，只差最後一場最終決賽——無論如何，我都要站上場打完它！',
      },
    ],
    defeatDialogue: [
      {
        speaker: 'rival',
        expr: 'cool',
        text: '還差一點。直球會被我攔死，起跳時多用左右切球與轉手腕變線吧！',
      },
      {
        speaker: 'hero',
        expr: 'fierce',
        text: '我看透你的攔網時機了！再打一次，這次一定親手跨越你！',
      },
    ],
  },

  {
    id: '1-11',
    code: '1.11',
    actId: 4,
    chapterId: 1,
    heroCallname: '猴哥',
    title: '大四最終決賽：黑馬對決與醫院的終點',
    difficultyStars: 3.5,
    difficultyLabel: '任務：完成比賽／劇情強制失敗結局',
    venue: 'anime_gym',
    officials: { mainRef: true, secondRef: true, lineJudges: true, scorerTable: true },
    sunsetBoost: 0.0,
    summary: '最終決賽對上兇猛黑馬！右膝開局僅剩 30% 殘血，起跳、急停、魚躍皆急速耗損——激戰中段倒地送醫，於黃昏病房迎來無憾青春終章！',
    ruleTags: ['決賽・主副審＋司線員', '任務：完成比賽', '右膝 30% 殘血開局'],
    targetScore: 15,
    winByTwo: true,
    startScore: { player: 4, opp: 5 },
    servingTeam: 'opp',
    isChapterFinale: true,
    missionLabel: '完成比賽（堅持到最後一刻）',
    kneeMechanics: {
      enabled: true,
      initialDurability: 30, // 開局即為 30% 殘血狀態！
      maxDurability: 100,
      jumpCost: 6,
      spikeCost: 5,
      diveCost: 9,
      stopCost: 3, // 急停也會消耗右膝耐久度！
      warnThreshold: 35,
      canBreak: true,
      midMatchTriggerPlayer: 7,
      midMatchTriggerOpp: 8,
    },
    aiConfig: {
      // Strictly fair 3.5★ matching 1.10 (zero superhuman speed!)
      aiMoveSpeed: 6.0,
      aiServePower: 16.6,
      aiSpikePower: 15.1,
      aiBlockChance: 0.6,
      aiBlockReactDelay: 0.19,
      aiErrorMargin: 0.25,
      aiFloatChance: 0.34,
      aiDiveChance: 0.56,
      aiWristCutChance: 0.42,
      aiJumpServeChance: 0.64,
      disableOppSetterAttack: false,
      disableAllySetterAttack: true,
    },
    initialBuffs: {
      speedMult: 1.12,
      spikePowerMult: 1.2,
      perfectWindowMult: 1.2,
      cutSpinMult: 1.15,
      label: '🩹 右膝殘血 30%（起跳／扣殺／急停／魚躍急速耗損）',
      isDebuff: true,
    },
    introDialogue: [
      {
        speaker: 'narrator',
        expr: 'warm',
        text: '大四最終冠軍決賽！剛剛拚盡全力跨過宿敵黑川，猴哥的右膝早已逼近崩潰臨界點，如今僅剩 30% 的殘血支撐……',
      },
      {
        speaker: 'darkhorse',
        expr: 'fierce',
        text: '能打倒黑川果然是真王牌！但我們黑馬隊的進攻不會停手，冠軍獎盃我們收下了！',
      },
      {
        speaker: 'manager',
        expr: 'sweat',
        text: '猴哥！你的右膝已經腫起來了，連站著都在發抖……拜託不要硬撐好不好！',
      },
      {
        speaker: 'junior',
        expr: 'sweat',
        text: '猴哥，你的膝蓋真的還撐得住嗎！？',
      },
      {
        speaker: 'hero',
        expr: 'fierce',
        text: '（深吸一口氣，露出全場最可靠的王牌笑容）別露出那種表情啊——這是我最後一場比賽，只要還能站著，我就會陪大家堅持到最後一刻！上吧！！',
      },
    ],
    introEventBanner: {
      kicker: 'FINAL MISSION • 大四最終決賽',
      title: '🎯 任務目標：完成比賽（堅持到最後一刻）',
      subtitle: '右膝耐久度僅剩 30%！每次起跳、扣殺、急停與魚躍都將逼近極限！',
      stats: ['🩹 右膝殘血 30%', '🔥 3.5★ 黑馬對決'],
    },
    collapseDialogue: [
      {
        speaker: 'hero',
        expr: 'pain',
        text: '（再次奮力起跳扣球——空中右膝傳來一聲清脆的「喀！！」劇痛炸開，重重摔落單膝跪倒在球場地板上，再也站不起來……）',
      },
      {
        speaker: 'referee',
        expr: 'cool',
        text: '嗶——嗶——！（裁判緊急吹哨暫停比賽！黑馬對手趁勢拿下關鍵分！）',
      },
      {
        speaker: 'junior',
        expr: 'shock',
        text: '猴哥！！你的膝蓋！！醫護人員——快叫救護車！！',
      },
      {
        speaker: 'manager',
        expr: 'pain',
        text: '（衝上場哭著扶住主角）猴哥！！撐住啊！！我們立刻送你去醫院！！',
      },
    ],
    hospitalDialogue: [
      {
        speaker: 'narrator',
        expr: 'warm',
        text: '消毒水的氣味混著午後微風。白色醫院病房裡，右腳打上厚重石膏的主角緩緩睜開雙眼——',
      },
      {
        speaker: 'junior',
        expr: 'warm',
        text: '（紅著眼眶緊緊圍在病床邊）猴哥！你終於醒了！決賽雖然輸了，但你在場上的樣子真的超帥！',
      },
      {
        speaker: 'manager',
        expr: 'warm',
        text: '（擦著眼淚微笑）對啊猴哥，大家都說你倒下前那一跳帥到全場起立鼓掌……沒能拿到冠軍沒關係，你沒事真的太好了！',
      },
      {
        speaker: 'senior',
        expr: 'warm',
        text: '（笑著拍拍主角肩膀）從大一那個只會撿球的「阿猴」，一路成長到今天讓全隊仰望的「猴哥」……你已經把最棒的青春都留在球場上了。',
      },
      {
        speaker: 'hero',
        expr: 'warm',
        text: '（望向病房窗外灑進來的溫暖黃昏夕陽，輕輕笑了起來）……是啊，這四年打排球，真的超快樂。一點遺憾都沒有了。',
      },
      {
        speaker: 'narrator',
        expr: 'warm',
        text: '膝蓋爆掉再也跳不起來，決賽也在遺憾中落幕。但從大一被人喊著「阿猴」的菜鳥，到大四成為大家口中最可靠的「猴哥」，這段滿是汗水與青春的排球生涯已經沒有遺憾——《第一章：排球猴的一生》完。',
      },
    ],
    epilogue: {
      chapterTag: 'CHAPTER 1 FINALE • 夕陽病房與青春終章',
      title: '《第一章：排球猴的一生》完',
      memories: [
        { code: '1.1', icon: '🌅', label: '高中黃昏野場', note: '夕陽下憑野性直覺愛上排球' },
        { code: '1.2', icon: '📘', label: '阿猴與考古題', note: '大一雜工熬夜翻身的奇蹟' },
        { code: '1.3', icon: '🔥', label: '10:11 替補奇兵', note: '「阿猴，上去頂幾分！」一戰成名' },
        { code: '1.6', icon: '🌀', label: '暑假野場切球', note: '神秘高手點醒的變線絕技' },
        { code: '1.7', icon: '👑', label: '王牌「猴哥」誕生', note: '大三扛起全隊信任的精神支柱' },
        { code: '1.11', icon: '🏥', label: '夕陽下的病房', note: '右腳石膏與無憾的熱血青春' },
      ],
      narration:
        '膝蓋爆掉再也跳不起來，決賽也在遺憾中落幕。\n但從大一被人喊著「阿猴」的菜鳥，到大四成為大家口中最可靠的「猴哥」，\n這段滿是汗水與青春的排球生涯已經沒有遺憾——\n《第一章：排球猴的一生》完。',
      unlockTitleId: 'eternal_monkey_bro',
    },
  },
];

/**
 * Explicit Per-Stage AI Base Stat Floors (Lv.1 ~ Lv.15) & Featured Ace Scouting Profiles
 * Guarantees every stage's AI meets its exact star-tier physical floor (Jump / Attack / Defense / Move)
 * and equips iconic Story stages with unique visual & tactical Ace players!
 */
export const STORY_STAGE_ACE_PROFILES = {
  '1-1': {
    aiStatFloors: { attack: 1, defense: 1, jump: 1, stamina: 1 },
    floorNote: 'AI 下限極低（全 Lv.1・無攔網・球速溫和）',
    featuredAce: null,
  },
  '1-2': {
    aiStatFloors: { attack: 2, defense: 1, jump: 2, stamina: 2 },
    floorNote: '隊內練習賽下限（攻/跳 Lv.2・防守 Lv.1）',
    featuredAce: null,
  },
  '1-3': {
    aiStatFloors: { attack: 2, defense: 2, jump: 2, stamina: 2 },
    floorNote: '系際盃預賽下限（全 Lv.2・基本單人攔網）',
    featuredAce: null,
  },
  '1-4': {
    aiStatFloors: { attack: 3, defense: 2, jump: 4, stamina: 3 },
    floorNote: '友校先發下限（跳躍 Lv.4・扣球 Lv.3・地面偏慢）',
    featuredAce: {
      id: 'spring_jumper',
      slot: 'oppSpiker',
      emoji: '🦘',
      title: '彈簧腿「跳跳人」',
      tagName: '🦘 跳跳人 #7',
      jerseyNumber: 7,
      gender: 'male',
      heightScale: 1.07,
      hairColor: 0xa3e635,
      eyeColor: '#84cc16',
      faceStyle: 'confident',
      auraColor: 0xa3e635,
      customPalette: { main: '#1e293b', accent: '#a3e635', trim: '#bef264' },
      appearanceDesc: '身形瘦高、亮萊姆綠球鞋與酷炫髮色，腳底帶有彈簧光環',
      strengths: ['起跳高度極高（跳躍下限 Lv.8）', '滯空時間超長（1.42x 滯空）', '高打點強扣'],
      weaknesses: ['地面橫向移動偏慢（防守下限 Lv.2）'],
      prepTip: '建議在賽前補強【防守】或練習【E 鍵網前攔網】封鎖他的高空滯空扣殺，或用吊球／變線打他移動較慢的空檔！',
      statFloors: { attack: 6, defense: 2, jump: 8, stamina: 5 },
      moveSpeedMult: 0.78,
      hangTimeMult: 1.42,
      blockReachMult: 1.05,
    },
  },
  '1-5': {
    aiStatFloors: { attack: 3, defense: 3, jump: 4, stamina: 4 },
    floorNote: '預賽強敵下限（攔網高度與範圍極大）',
    featuredAce: {
      id: 'iron_tower',
      slot: 'oppBlocker',
      emoji: '🧱',
      title: '兩米巨塔「鐵壁大高個」',
      tagName: '🧱 鐵壁大高個 #1',
      jerseyNumber: 1,
      gender: 'male',
      heightScale: 1.16,
      hairColor: 0x334155,
      eyeColor: '#ef4444',
      faceStyle: 'cool',
      auraColor: 0xf43f5e,
      customPalette: { main: '#0f172a', accent: '#e11d48', trim: '#fda4af' },
      appearanceDesc: '壓迫感十足的兩米高巨塔身材，身穿黑紅鐵壁戰袍',
      strengths: ['身高極高（1.16x 巨塔）', '攔網判定範圍超大（1.55x）', '正面直線硬扣極易被攔死'],
      weaknesses: ['轉身追防變線球較吃力（本關為劇情敗北成長戰）'],
      prepTip: '兩米巨塔的網前封鎖範圍極大！正面直線硬扣幾乎都會撞牆——體驗被高牆攔死的震撼，決心展開暑假特訓！',
      statFloors: { attack: 5, defense: 4, jump: 7, stamina: 5 },
      moveSpeedMult: 0.88,
      hangTimeMult: 1.12,
      blockReachMult: 1.55,
      forceTowerBlock: true,
    },
  },
  '1-6': {
    aiStatFloors: { attack: 3, defense: 3, jump: 3, stamina: 3 },
    floorNote: '黃昏野場切球特訓（需成功打出 3 次帶旋轉的 Perfect 切球）',
    featuredAce: {
      id: 'spin_hermit',
      slot: 'oppSpiker',
      emoji: '🌀',
      title: '野場隱士「切球怪客」',
      tagName: '🌀 切球怪客 #99',
      jerseyNumber: 99,
      gender: 'male',
      heightScale: 1.01,
      hairColor: 0x38bdf8,
      eyeColor: '#06b6d4',
      faceStyle: 'confident',
      auraColor: 0x38bdf8,
      customPalette: { main: '#0c4a6e', accent: '#38bdf8', trim: '#e0f2fe' },
      appearanceDesc: '銀藍髮色的神祕野場高手，眼神從容、擅長各種魔球角度',
      strengths: ['切球角度刁鑽', '親自陪練指導半顆球側旋／上旋技巧'],
      weaknesses: ['本關無限嘗試，打滿 3 顆 Perfect 旋轉切球即傳授秘技！'],
      prepTip: '建議將點數投資在【攻擊】提升切球馬格努斯旋轉極限，空中瞄準排球左／右半顆切下去或甩鼠轉腕！',
      statFloors: { attack: 5, defense: 5, jump: 4, stamina: 5 },
      moveSpeedMult: 1.0,
      hangTimeMult: 1.0,
      blockReachMult: 1.0,
    },
  },
  '1-7': {
    aiStatFloors: { attack: 4, defense: 5, jump: 4, stamina: 5 },
    floorNote: '大三強敵下限（極高地面救球速度・普通扣球難打穿）',
    featuredAce: {
      id: 'lightning_libero',
      slot: 'oppSpiker',
      emoji: '⚡',
      title: '閃電自由人「救球狂魔」',
      tagName: '⚡ 救球狂魔 #12',
      jerseyNumber: 12,
      gender: 'male',
      heightScale: 0.91,
      hairColor: 0xfacc15,
      eyeColor: '#eab308',
      faceStyle: 'fierce',
      auraColor: 0xfacc15,
      customPalette: { main: '#0f172a', accent: '#facc15', trim: '#fef08a' },
      appearanceDesc: '嬌小靈活的金色閃電造型，腳下帶有高速金黃電光環',
      strengths: ['地面移動速度極快（1.34x 疾速）', '防守下限 Lv.9＋超高魚躍救球率', '普通直線扣球幾乎打不穿'],
      weaknesses: ['身形較矮（0.91x），難以應付大角度變線切球與貼網急墜球'],
      prepTip: '普通直線重扣會被「救球狂魔」輕鬆救起！請用剛學會的【左右半顆球變線切球】與【滾輪吊球】戲耍得分！',
      statFloors: { attack: 5, defense: 9, jump: 4, stamina: 7 },
      moveSpeedMult: 1.34,
      hangTimeMult: 1.0,
      blockReachMult: 0.92,
      diveChanceBonus: 0.32,
    },
  },
  '1-8': {
    aiStatFloors: { attack: 5, defense: 5, jump: 5, stamina: 5 },
    floorNote: '大三總決賽下限（攻防跳體全面 Lv.5+・高壓節奏）',
    featuredAce: {
      id: 'cold_ace',
      slot: 'oppSpiker',
      emoji: '❄️',
      title: '全能宿敵「冷面王牌」',
      tagName: '❄️ 冷面王牌 #4',
      jerseyNumber: 4,
      gender: 'male',
      heightScale: 1.05,
      hairColor: 0x312e81,
      eyeColor: '#818cf8',
      faceStyle: 'cool',
      auraColor: 0x6366f1,
      customPalette: { main: '#090d16', accent: '#6366f1', trim: '#c7d2fe' },
      appearanceDesc: '身穿暗黑深靛色戰袍、神情冷靜自帶紫藍寒氣光環的全能王牌',
      strengths: ['攻守跳體全面均衡（全項下限 Lv.7）', '精準攔網＋斜線變線扣殺', '無明顯短板'],
      weaknesses: ['本關為大三 13:15 惜敗宿命戰，記住他的節奏為大四復仇做準備！'],
      prepTip: '冷面王牌沒有單一弱點！建議均衡配置【攻擊 / 防守 / 跳躍】，體驗宿敵的高壓節奏。',
      statFloors: { attack: 7, defense: 7, jump: 7, stamina: 7 },
      moveSpeedMult: 1.1,
      hangTimeMult: 1.08,
      blockReachMult: 1.15,
    },
  },
  '1-9': {
    aiStatFloors: { attack: 5, defense: 5, jump: 5, stamina: 5 },
    floorNote: '大四系際盃預賽下限（全 Lv.5・右膝耐久條首次登場）',
    featuredAce: null,
  },
  '1-10': {
    aiStatFloors: { attack: 6, defense: 6, jump: 6, stamina: 6 },
    floorNote: '宿敵決戰下限（全 Lv.6+・雙人併跳攔網啟動）',
    featuredAce: {
      id: 'cold_ace_awakened',
      slot: 'oppSpiker',
      emoji: '👑',
      title: '全能宿敵「冷面王牌」（完全體）',
      tagName: '👑 冷面王牌・完全體 #4',
      jerseyNumber: 4,
      gender: 'male',
      heightScale: 1.06,
      hairColor: 0x1e1b4b,
      eyeColor: '#a855f7',
      faceStyle: 'fierce',
      auraColor: 0xa855f7,
      customPalette: { main: '#090d16', accent: '#9333ea', trim: '#facc15' },
      appearanceDesc: '黑紫金完全體戰袍，雙眼銳利、周身散發紫金王者氣場',
      strengths: ['全能力覺醒（攻/跳/體下限 Lv.9、防 Lv.8）', '雙人併跳攔網＋高速跳發', '極快反應速度'],
      weaknesses: ['面對大角度側旋切球與快速節奏變換仍有突破口'],
      prepTip: '最終宿敵復仇戰！強烈建議在賽前點高【攻擊】與【跳躍】並補【體力】，善用切球變線閃過雙人攔網！',
      statFloors: { attack: 9, defense: 8, jump: 9, stamina: 9 },
      moveSpeedMult: 1.15,
      hangTimeMult: 1.12,
      blockReachMult: 1.2,
    },
  },
  '1-11': {
    aiStatFloors: { attack: 7, defense: 4, jump: 6, stamina: 6 },
    floorNote: '最終決賽黑馬下限（超強重砲扣球・接球強烈震動扣體力）',
    featuredAce: {
      id: 'berserk_hammer',
      slot: 'oppSpiker',
      emoji: '🔨',
      title: '黑馬重砲「暴走重鎚」',
      tagName: '🔨 暴走重鎚 #18',
      jerseyNumber: 18,
      gender: 'male',
      heightScale: 1.09,
      hairColor: 0xef4444,
      eyeColor: '#f97316',
      faceStyle: 'fierce',
      auraColor: 0xef4444,
      customPalette: { main: '#18090c', accent: '#ef4444', trim: '#facc15' },
      appearanceDesc: '紅黑火焰配色的高大重砲體格，腳下燃燒赤紅衝擊光環',
      strengths: ['扣球力道下限極高（攻擊 Lv.11 暴走重鎚！）', '接球會產生劇烈震動與大量體力消耗'],
      weaknesses: ['防守站位較大意（防守下限 Lv.3・移動 0.88x），本關目標為堅持完成比賽！'],
      prepTip: '暴走重鎚的每一記重扣都極具破壞力，且右膝僅剩 30% 耐久！建議補強【防守】減免接球體力衝擊，拚盡全力完成最後一舞！',
      statFloors: { attack: 11, defense: 3, jump: 8, stamina: 7 },
      moveSpeedMult: 0.88,
      hangTimeMult: 1.05,
      blockReachMult: 1.05,
    },
  },
};

// Attach explicit aiStatFloors, floorNote & featuredAce directly onto each stage in CHAPTER_1_STAGES!
CHAPTER_1_STAGES.forEach((stage) => {
  const extra = STORY_STAGE_ACE_PROFILES[stage.id];
  if (extra) {
    stage.aiStatFloors = extra.aiStatFloors;
    stage.floorNote = extra.floorNote;
    stage.featuredAce = extra.featuredAce;
  }
});

export { CHAPTER_2_ACTS, CHAPTER_2_STAGES };

export const ALL_STORY_STAGES = [...CHAPTER_1_STAGES, ...CHAPTER_2_STAGES];

export const STORY_CHAPTERS = [
  {
    id: 1,
    code: 'CHAPTER 01',
    title: '第一章：排球猴的一生',
    subtitle: '新手入門到進階成長篇・從「阿猴」到「猴哥」全 11 小節（1.0★ → 3.5★ / 滿分 6.0★）',
    rangeLabel: '1.0★ → 3.5★',
    unlocked: true,
    acts: CHAPTER_1_ACTS,
    stages: CHAPTER_1_STAGES,
    unlockTitleId: 'eternal_monkey_bro',
  },
  {
    id: 2,
    code: 'CHAPTER 02',
    title: '第二章：熱血乙組！青春的起跳線',
    subtitle: '高中乙組校隊熱血成長篇・夢想、戀愛、家庭和解與全國乙組冠軍戰（2.5★ → 4.5★ / 滿分 6.0★）',
    rangeLabel: '2.5★ → 4.5★',
    unlocked: true,
    acts: CHAPTER_2_ACTS,
    stages: CHAPTER_2_STAGES,
    unlockTitleId: 'b_league_legend',
  },
  {
    id: 3,
    code: 'CHAPTER 03',
    title: '第三章：甲組頂點與職業殿堂（敬請期待）',
    subtitle: 'COMING SOON — 預留 4.5★ ～ 6.0★ 甲組聯賽與職業世界級殿堂篇章，敬請期待！',
    rangeLabel: '4.5★ → 6.0★',
    unlocked: false,
    acts: [],
    stages: [],
    unlockTitleId: null,
  },
];

export function getChapterById(chapterId) {
  return STORY_CHAPTERS.find((c) => c.id === Number(chapterId)) || STORY_CHAPTERS[0];
}

export function getStageById(stageId) {
  return ALL_STORY_STAGES.find((s) => s.id === stageId) || null;
}

export function getNextStageId(stageId) {
  const stage = getStageById(stageId);
  if (!stage) return null;
  const chapter = getChapterById(stage.chapterId || 1);
  const list = chapter?.stages || [];
  const idx = list.findIndex((s) => s.id === stageId);
  if (idx >= 0 && idx < list.length - 1) {
    return list[idx + 1].id;
  }
  return null;
}

/**
 * LocalStorage-backed Story Progress Manager (v3 — Chapter 1 + Chapter 2 + passive skills + titles)
 */
export class StoryProgressStore {
  constructor() {
    this.data = this._load();
  }

  _defaultData() {
    return {
      unlockedStages: ['1-1', '2-1'],
      clearedStages: [],
      unlockedSkills: [],
      unlockedTitles: [],
      highestClearedStar: 1.0, // Default unlocked Free Match star tier = 1.0★!
    };
  }

  _load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return this._defaultData();
      const parsed = JSON.parse(raw);
      const clearedStages = Array.isArray(parsed.clearedStages) ? parsed.clearedStages : [];
      const computedMax = this._computeMaxClearedStarFromIds(clearedStages);
      const storedMax = Number.isFinite(parsed.highestClearedStar) ? parsed.highestClearedStar : 1.0;
      return {
        unlockedStages:
          Array.isArray(parsed.unlockedStages) && parsed.unlockedStages.length > 0
            ? Array.from(new Set(['1-1', '2-1', ...parsed.unlockedStages]))
            : ['1-1', '2-1'],
        clearedStages,
        unlockedSkills: Array.isArray(parsed.unlockedSkills) ? parsed.unlockedSkills : [],
        unlockedTitles: Array.isArray(parsed.unlockedTitles) ? parsed.unlockedTitles : [],
        highestClearedStar: Math.max(1.0, computedMax, storedMax),
      };
    } catch {
      return this._defaultData();
    }
  }

  _computeMaxClearedStarFromIds(stageIds = []) {
    let best = 1.0;
    for (const sid of stageIds) {
      const st = getStageById(sid);
      if (st && typeof st.difficultyStars === 'number' && st.difficultyStars > best) {
        best = st.difficultyStars;
      }
    }
    return best;
  }

  getHighestClearedStar() {
    const computed = this._computeMaxClearedStarFromIds(this.data.clearedStages);
    return Math.max(1.0, computed, this.data.highestClearedStar || 1.0);
  }

  _save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // ignore private browsing / quota errors
    }
  }

  isStageUnlocked(stageId) {
    return this.data.unlockedStages.includes(stageId);
  }

  isStageCleared(stageId) {
    return this.data.clearedStages.includes(stageId);
  }

  hasSkill(skillId) {
    return this.data.unlockedSkills.includes(skillId);
  }

  hasTitle(titleId) {
    return this.data.unlockedTitles.includes(titleId);
  }

  getClearedCount(chapterId = 1) {
    const ch = getChapterById(chapterId);
    const list = ch?.stages || CHAPTER_1_STAGES;
    return list.filter((s) => this.isStageCleared(s.id)).length;
  }

  getTotalClearedCount() {
    return ALL_STORY_STAGES.filter((s) => this.isStageCleared(s.id)).length;
  }

  markStageCleared(stageId) {
    if (!this.data.clearedStages.includes(stageId)) {
      this.data.clearedStages.push(stageId);
    }
    const stageObj = getStageById(stageId);
    if (stageObj && typeof stageObj.difficultyStars === 'number') {
      this.data.highestClearedStar = Math.max(this.data.highestClearedStar || 1.0, stageObj.difficultyStars);
    }
    const nextId = getNextStageId(stageId);
    if (nextId && !this.data.unlockedStages.includes(nextId)) {
      this.data.unlockedStages.push(nextId);
    }
    if (stageId === '1-6' && !this.data.unlockedSkills.includes('cut_spin_mastery')) {
      this.data.unlockedSkills.push('cut_spin_mastery');
    }
    if (stageId === '1-11' && !this.data.unlockedTitles.includes('eternal_monkey_bro')) {
      this.data.unlockedTitles.push('eternal_monkey_bro');
    }
    if (stageId === '2-3' && !this.data.unlockedSkills.includes('girlfriend_cheer_buff')) {
      this.data.unlockedSkills.push('girlfriend_cheer_buff');
    }
    if (stageId === '2-7' && !this.data.unlockedSkills.includes('rainy_night_resolve')) {
      this.data.unlockedSkills.push('rainy_night_resolve');
    }
    if (stageId === '2-10' && !this.data.unlockedTitles.includes('b_league_legend')) {
      this.data.unlockedTitles.push('b_league_legend');
    }
    this._save();
  }

  unlockChapterStages(chapterId = 1) {
    const ch = getChapterById(chapterId);
    const list = ch?.stages || [];
    list.forEach((s) => {
      if (!this.data.unlockedStages.includes(s.id)) {
        this.data.unlockedStages.push(s.id);
      }
      if (typeof s.difficultyStars === 'number') {
        this.data.highestClearedStar = Math.max(this.data.highestClearedStar || 1.0, s.difficultyStars);
      }
    });
    this._save();
  }

  unlockAllStages() {
    ALL_STORY_STAGES.forEach((s) => {
      if (!this.data.unlockedStages.includes(s.id)) {
        this.data.unlockedStages.push(s.id);
      }
      if (typeof s.difficultyStars === 'number') {
        this.data.highestClearedStar = Math.max(this.data.highestClearedStar || 1.0, s.difficultyStars);
      }
    });
    this._save();
  }

  resetProgress() {
    this.data = this._defaultData();
    this._save();
  }
}
