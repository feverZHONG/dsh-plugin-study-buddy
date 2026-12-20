#!/usr/bin/env node
// Local-only research tooling for manually calibrating the retell examiner.
// It never calls a model or the network, and it never changes a study archive.
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { canonicalJson, parseArchive } from '../lib/archive.js'
import { isRecord } from '../lib/util.js'

export const CALIBRATION_TOOL = 'study-buddy-examiner-calibration'
export const CALIBRATION_VERSION = 1
export const CALIBRATION_KEY_FORMAT = 'study-buddy-examiner-calibration-key'
export const CALIBRATION_RATINGS_FORMAT = 'study-buddy-examiner-calibration-ratings'
export const CALIBRATION_REPORT_FORMAT = 'study-buddy-examiner-calibration-report'
export const GAP_RATINGS = Object.freeze(['supported', 'overstated', 'unsupported', 'unsure'])
export const MISSED_RATINGS = Object.freeze(['none', 'possible', 'clear'])
export const DEFAULT_LIMIT = 12
export const MAX_LIMIT = 50

export const GAP_RATING_LABELS = Object.freeze({
  supported: '有依据',
  overstated: '过度或类型过强',
  unsupported: '无依据或错误',
  unsure: '无法判断',
})
export const MISSED_LABELS = Object.freeze({ none: '未发现明显漏报', possible: '可能有重要漏报', clear: '有明显重要漏报' })
export const KIND_LABELS = Object.freeze({ missing: '遗漏（missing）', misconception: '误解（misconception）', imprecise: '不精确（imprecise）', unsupported: '缺依据（unsupported）' })
export const MODE_LABELS = Object.freeze({ cold: '冷启动复验（cold）', targeted: '带提示定向修补（targeted）', variant: '延迟变式复验（variant）' })
export const LEARNER_VERDICT_LABELS = Object.freeze({ accepted: '学习者已记下', dismissed: '学习者已忽略', unreviewed: '学习者尚未处理', unknown: '未知' })

const PLACEHOLDER_RATER = '填写评审者代号'
const PACKAGE_VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version

export class CalibrationError extends Error {}

function fail(message) {
  throw new CalibrationError(message)
}

function sha256(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex')
}

function rank(seed, scope, id) {
  return sha256(`${CALIBRATION_TOOL}\0${CALIBRATION_VERSION}\0${seed}\0${scope}\0${id}`)
}

function hashSort(items, seed, scope, idOf) {
  return items
    .map(item => ({ item, rank: rank(seed, scope, idOf(item)) }))
    .sort((a, b) => a.rank.localeCompare(b.rank) || idOf(a.item).localeCompare(idOf(b.item)))
    .map(entry => entry.item)
}

function fence(text) {
  const runs = String(text ?? '').match(/`+/g) ?? []
  const length = Math.max(3, ...runs.map(run => run.length + 1))
  return '`'.repeat(length)
}

function fenced(text, language = 'text') {
  const body = String(text ?? '').replace(/\r\n/g, '\n')
  const marker = fence(body)
  return `${marker}${language}\n${body}\n${marker}`
}

function oneLine(text) {
  return String(text ?? '').replace(/\s+/g, ' ').trim()
}

function percentage(numerator, denominator) {
  return denominator > 0 ? `${(numerator / denominator * 100).toFixed(1)}%` : '—'
}

function rate(numerator, denominator) {
  return denominator > 0 ? numerator / denominator : null
}

function parseInteger(value, label, minimum, maximum) {
  if (!/^\d+$/.test(String(value ?? ''))) fail(`${label} 必须是 ${minimum}–${maximum} 的整数。`)
  const number = Number(value)
  if (!Number.isInteger(number) || number < minimum || number > maximum) fail(`${label} 必须是 ${minimum}–${maximum} 的整数。`)
  return number
}

function readJsonFile(path, label) {
  let text
  try { text = readFileSync(path, 'utf8') } catch { fail(`无法读取${label}：${path}`) }
  try { return JSON.parse(text) } catch { fail(`${label}不是有效 JSON：${path}`) }
}

function gapKind(gap) {
  return typeof gap.kind === 'string' && gap.kind ? gap.kind : 'unknown'
}

function learnerVerdict(gap) {
  return typeof gap.learnerVerdict === 'string' && gap.learnerVerdict ? gap.learnerVerdict : 'unknown'
}

function candidateFromArchive(archive) {
  if (!isRecord(archive) || archive.formatVersion !== 2 || !isRecord(archive.payload) || archive.payload.schemaVersion !== 5) {
    fail('考官校准包当前只接受学习搭子 v0.6.0 导出的完整档案（formatVersion 2 / schema 5）。请在插件“学习档案”中重新导出后再试。')
  }
  const candidates = []
  let assessedAttempts = 0
  let skippedWithoutContext = 0
  for (const course of archive.payload.courses) {
    const sessions = new Map(course.retellSessions.map(session => [session.id, session]))
    for (const attempt of course.retellAttempts) {
      if (attempt.status !== 'assessed' || !isRecord(attempt.evaluation) || !Array.isArray(attempt.evaluation.gaps)) continue
      assessedAttempts += 1
      const gaps = attempt.evaluation.gaps
      // A claim-verification sheet needs claims to verify. Zero-gap evaluations
      // are counted but not sampled; this tool cannot estimate examiner recall.
      if (gaps.length === 0) continue
      const session = sessions.get(attempt.sessionId)
      const node = session ? course.nodes.find(item => item.id === session.nodeId) : null
      if (!session || !node) { skippedWithoutContext += 1; continue }
      gaps.forEach((gap, index) => {
        if (!isRecord(gap) || typeof gap.id !== 'string' || !gap.id
          || typeof gap.point !== 'string' || !gap.point.trim()
          || !Array.isArray(gap.sourceIds) || gap.sourceIds.some(id => typeof id !== 'string')) {
          fail(`档案中 ${oneLine(node.title) || '未知知识点'} 的第 ${index + 1} 条考官意见格式不完整，无法用于校准。`)
        }
      })
      candidates.push({ stableId: `${course.id}\u0000${attempt.id}`, course, session, node, attempt, gaps })
    }
  }
  return { candidates, assessedAttempts, skippedWithoutContext }
}

function packetItemFor(candidate, itemId, itemClaims) {
  const { course, session, node, attempt } = candidate
  const priorAnswers = course.retellAttempts
    .filter(item => item.sessionId === attempt.sessionId && item.index < attempt.index)
    .sort((a, b) => a.index - b.index)
    .map(item => item.text)
  const passages = node.sourceIds.map(id => {
    const chunk = course.chunks.find(item => item.id === id)
    return chunk ? { id: chunk.id, text: chunk.text } : { id, text: '（档案中未找到该原文段落）' }
  })
  const claims = itemClaims.map(gap => ({
    claimId: gap.claimId,
    kind: gapKind(gap.gap),
    point: gap.gap.point,
    citedPassageIds: [...gap.gap.sourceIds],
  }))
  return {
    itemId,
    task: typeof session.prompt === 'string' ? session.prompt : '',
    variantCue: session.mode === 'variant' && typeof session.variantCue === 'string' ? session.variantCue : '',
    priorAnswers,
    answer: attempt.text,
    point: {
      title: node.title,
      summary: node.summary ?? '',
      thinkPrompt: node.thinkPrompt ?? '',
      explanation: Array.isArray(node.explanation) ? node.explanation : [],
    },
    passages,
    claims,
  }
}

function renderContext(packetItems, digest) {
  const lines = [
    '# 学习搭子 · 考官缺口校准：第一遍（独立阅读）',
    '',
    `> 包指纹：\`${digest}\``,
    '> 本文件含未脱敏的课程资料、学习者原始回答与经编排的评审编号。只交给明确同意参与的评审者；不要上传公开仓库、云笔记或第三方服务。',
    '',
    '## 怎么用',
    '',
    '1. 这一遍**只看**任务、本轮此前回答、当前回答和参考资料，不看考官意见。逐条在评分模板的 `independentGaps` 里写下你认为当前回答相对参考资料存在的实质缺口或错误；如果没有，写“无明显缺口”。',
    '2. 你对全部条目写完第一遍后，再打开 `02-claims.md` 看考官具体提出了什么，逐条给 `gaps` 填评级，并给 `missed`、`notes` 填值。',
    '3. 本包只评审考官在 `evaluation.gaps` 中明确列出的缺口陈述，不评审 `gapUpdates` 的 resolved/open，也不评审学习效果。',
    '4. `priorAnswers` 只含同一轮此前的学习者回答，不含此前考官反馈，以避免重复 AI 判断造成锚定；因此你看到的信息与考官当时看到的并非逐字相同。请在 `notes` 记下使你不能判断的缺失信息。',
    '',
  ]
  for (const item of packetItems) {
    lines.push(`## ${item.itemId}`, '')
    lines.push('### 本轮任务与提示', '')
    lines.push(fenced(item.task || '（无额外任务文字）'), '')
    if (item.variantCue) {
      lines.push('### 本轮变式线索', '')
      lines.push(fenced(item.variantCue), '')
    }
    if (item.priorAnswers.length > 0) {
      lines.push(`### 本轮此前回答（${item.priorAnswers.length} 条）`, '')
      item.priorAnswers.forEach((answer, index) => {
        lines.push(`#### 此前回答 ${index + 1}`, '')
        lines.push(fenced(answer), '')
      })
    }
    lines.push('### 当前要评审的回答', '')
    lines.push(fenced(item.answer || '（空）'), '')
    lines.push('### 参考资料', '')
    lines.push(`**知识点：** ${oneLine(item.point.title)}`, '')
    lines.push(`**概述：** ${oneLine(item.point.summary) || '（无）'}`, '')
    if (item.point.thinkPrompt) lines.push(`**思考提示：** ${oneLine(item.point.thinkPrompt)}`, '')
    if (item.point.explanation.length > 0) {
      lines.push('#### 结构化详解（原始结构）', '')
      lines.push(fenced(JSON.stringify(item.point.explanation, null, 2), 'json'), '')
    }
    if (item.passages.length > 0) {
      lines.push('#### 原文段落', '')
      for (const passage of item.passages) {
        lines.push(`##### [${passage.id}]`, '')
        lines.push(fenced(passage.text), '')
      }
    } else {
      lines.push('#### 原文段落', '', '（该知识点没有关联原文段落）', '')
    }
    lines.push('---', '')
  }
  return `${lines.join('\n').trimEnd()}\n`
}

function renderClaims(packetItems, digest) {
  const lines = [
    '# 学习搭子 · 考官缺口校准：第二遍（核对考官意见）',
    '',
    `> 包指纹：\`${digest}\``,
    '> 只有完成 `01-context.md` 的第一遍独立记录后，才打开这一份。请不要修改原回答或参考资料。',
    '',
    '## 评级取值',
    '',
    '- `supported` 有依据：当前回答确实存在该短处，考官陈述准确，语气与缺口类型都不过度。',
    '- `overstated` 过度或类型过强：确有值得指出之处，但陈述夸大、把局部推成全部，或把普通遗漏说成误解等；仍有真实成分。',
    '- `unsupported` 无依据或错误：当前回答其实已讲到，或考官陈述与回答／参考资料冲突、无中生有。',
    '- `unsure` 无法判断：资料不足、语义含糊，或必须靠缺失的上下文才能决定。请不要猜。',
    '',
    '对每个条目，再在评分模板填 `missed`：`none`、`possible`、`clear`；`notes` 可写边界理由。',
    '',
  ]
  for (const item of packetItems) {
    lines.push(`## ${item.itemId}`, '')
    if (item.claims.length === 0) {
      lines.push('（考官未列出缺口。）', '')
      continue
    }
    for (const claim of item.claims) {
      lines.push(`### ${claim.claimId} · ${KIND_LABELS[claim.kind] ?? claim.kind}`, '')
      lines.push(fenced(claim.point), '')
      lines.push(`考官引用：${claim.citedPassageIds.length > 0 ? claim.citedPassageIds.map(id => `\`${id}\``).join('、') : '（未引用）'}`, '')
    }
  }
  return `${lines.join('\n').trimEnd()}\n`
}

function renderTemplate(items, digest) {
  const ratings = {}
  for (const item of items) {
    ratings[item.itemId] = {
      independentGaps: '',
      gaps: Object.fromEntries(item.claims.map(claim => [claim.claimId, ''])),
      missed: '',
      notes: '',
    }
  }
  return `${JSON.stringify({
    format: CALIBRATION_RATINGS_FORMAT,
    version: CALIBRATION_VERSION,
    packetDigest: digest,
    rater: PLACEHOLDER_RATER,
    items: ratings,
  }, null, 2)}\n`
}

function renderKitReadme(key) {
  return [
    '# 学习搭子 · 考官校准材料',
    '',
    `- 包指纹：\`${key.packetDigest}\``,
    `- 抽取：${key.selectedAttempts} 个带考官缺口的已评价回答，共 ${key.claims} 条缺口陈述`,
    `- 生成时间：${key.createdAt}`,
    '',
    '## 文件',
    '',
    '- `01-context.md`：第一遍独立阅读用的任务、回答和参考资料（不含考官意见）。',
    '- `02-claims.md`：第二遍要逐条评级的考官缺口陈述。',
    '- `ratings.template.json`：每个评审者复制一份后填写；`rater` 用自己的匿名代号，不改 `packetDigest`、条目键或陈述键。',
    '- `key.json`：含考官原始判定、学习者处理与随机化对应关系。**不要交给尚未完成评级的评审者**；汇总时才用。',
    '',
    '## 评审步骤',
    '',
    '1. 先完成 `01-context.md`，把每条回答自己的缺口判断写进模板 `independentGaps`。',
    '2. 再对照 `02-claims.md` 给每个 `gaps` 键填入 `supported`、`overstated`、`unsupported` 或 `unsure`。',
    '3. 每个条目填 `missed`（`none`、`possible`、`clear`）与可选 `notes`。不要留空字符串。',
    '4. 把填好的 JSON 交回协调者；协调者用 `examiner-calibration.mjs score --key key.json --ratings <文件>` 汇总。',
    '',
    '## 隐私与解释边界',
    '',
    '本包仍含原始回答、课程资料与教学弱点，只是隐藏了插件 ID、课程名、时间与考官总体结论。脚本不会自动识别自由文本中的姓名或其他个人信息。',
    '这是对“考官已提出的缺口是否准确、是否过度”的人工核对，不是对考官漏报的全部估计，也不是学习效果或用户满意度证据。不要设一个未经事先说明的通过线，更不要用几个方便样本宣称考官“可靠”。',
    '',
  ].join('\n')
}

/**
 * Build a calibration kit entirely in memory. The archive is validated first
 * and is never modified. No network or model call occurs anywhere here.
 */
export function prepareCalibration(input, { limit = DEFAULT_LIMIT, seed, now = new Date().toISOString() } = {}) {
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) fail(`--limit 必须是 1–${MAX_LIMIT} 的整数。`)
  if (seed !== undefined && (typeof seed !== 'string' || !seed.trim() || seed.length > 200)) fail('--seed 必须是 1–200 个字符的非空文本。')
  const chosenSeed = seed === undefined ? randomBytes(8).toString('hex') : seed
  let archive
  try { archive = parseArchive(input) } catch (error) {
    fail(`无法读取或校验学习档案：${error?.message ?? '未知错误'}`)
  }
  const { candidates, assessedAttempts, skippedWithoutContext } = candidateFromArchive(archive)
  if (candidates.length === 0) fail('这个档案里没有带考官缺口陈述的已评价反讲回答；请先在 v0.6.0 中完成至少一轮有反馈的反讲，再导出完整档案。')
  const ordered = hashSort(candidates, chosenSeed, 'select', item => item.stableId).slice(0, limit)
  const selected = hashSort(ordered, chosenSeed, 'present', item => item.stableId)
  const courseLabels = new Map()
  const keyItems = []
  const packetItems = []
  selected.forEach((candidate, itemIndex) => {
    const itemId = `R-${String(itemIndex + 1).padStart(2, '0')}`
    if (!courseLabels.has(candidate.course.id)) courseLabels.set(candidate.course.id, `C${courseLabels.size + 1}`)
    const claims = hashSort(candidate.gaps.map((gap, index) => ({ gap, index })), chosenSeed, `claims\0${candidate.stableId}`, entry => `${entry.gap.id}\0${entry.index}`)
      .map((entry, claimIndex) => ({ ...entry, claimId: `${itemId}-C${claimIndex + 1}` }))
    const packetItem = packetItemFor(candidate, itemId, claims)
    packetItems.push(packetItem)
    keyItems.push({
      itemId,
      courseId: candidate.course.id,
      courseLabel: courseLabels.get(candidate.course.id),
      nodeId: candidate.node.id,
      pointTitle: oneLine(candidate.node.title),
      mode: candidate.session.mode,
      attemptIndex: candidate.attempt.index,
      verdict: candidate.attempt.evaluation.verdict ?? 'unknown',
      claims: claims.map(({ gap, claimId }) => ({
        claimId,
        gapId: gap.id,
        kind: gapKind(gap),
        point: gap.point,
        learnerVerdict: learnerVerdict(gap),
        learnerVerified: Boolean(gap.learnerVerifiedAt || gap.learnerDelayedVerifiedAt),
      })),
    })
  })
  const packetDigest = sha256(canonicalJson(packetItems))
  const claimsCount = packetItems.reduce((sum, item) => sum + item.claims.length, 0)
  const key = {
    format: CALIBRATION_KEY_FORMAT,
    version: CALIBRATION_VERSION,
    tool: CALIBRATION_TOOL,
    pluginVersion: PACKAGE_VERSION,
    createdAt: now,
    archive: {
      formatVersion: archive.formatVersion,
      createdAt: archive.createdAt,
      createdBy: archive.createdBy,
    },
    seed: chosenSeed,
    requestedLimit: limit,
    assessedAttempts,
    eligibleAttempts: candidates.length,
    skippedWithoutContext,
    selectedAttempts: packetItems.length,
    claims: claimsCount,
    packetDigest,
    items: keyItems,
  }
  const files = {
    '01-context.md': renderContext(packetItems, packetDigest),
    '02-claims.md': renderClaims(packetItems, packetDigest),
    'ratings.template.json': renderTemplate(packetItems, packetDigest),
    'key.json': `${JSON.stringify(key, null, 2)}\n`,
    'README.md': renderKitReadme(key),
  }
  return { key, files }
}

/** Write a kit into a new or empty directory, never overwriting an earlier sheet. */
export function writeCalibrationKit(archivePath, outDir, options = {}) {
  let archiveText
  try { archiveText = readFileSync(archivePath, 'utf8') } catch { fail(`无法读取学习档案：${archivePath}`) }
  const target = resolve(outDir)
  if (existsSync(target)) {
    if (!statSync(target).isDirectory()) fail(`输出路径已存在且不是目录：${target}`)
    if (readdirSync(target).length > 0) fail(`输出目录不是空的，拒绝覆盖已有文件：${target}`)
  } else {
    mkdirSync(target, { recursive: true })
  }
  const kit = prepareCalibration(archiveText, options)
  for (const [name, content] of Object.entries(kit.files)) {
    writeFileSync(join(target, name), content, { encoding: 'utf8', flag: 'wx', mode: 0o600 })
  }
  return { ...kit, outDir: target }
}

function validateKey(raw) {
  if (!isRecord(raw) || raw.format !== CALIBRATION_KEY_FORMAT || raw.version !== CALIBRATION_VERSION) fail('key.json 不是本工具生成的考官校准密钥（格式或版本不符）。')
  if (typeof raw.packetDigest !== 'string' || !/^[a-f0-9]{64}$/.test(raw.packetDigest)) fail('key.json 缺少有效的包指纹。')
  if (!Array.isArray(raw.items) || raw.items.length === 0) fail('key.json 没有条目。')
  const itemIds = new Set()
  const claimIds = new Set()
  for (const item of raw.items) {
    if (!isRecord(item) || typeof item.itemId !== 'string' || !/^R-\d{2,}$/.test(item.itemId) || itemIds.has(item.itemId)) fail('key.json 的条目编号无效或重复。')
    itemIds.add(item.itemId)
    if (!Array.isArray(item.claims) || item.claims.length === 0) fail(`key.json 的 ${item.itemId} 没有缺口陈述。`)
    for (const claim of item.claims) {
      if (!isRecord(claim) || typeof claim.claimId !== 'string' || !claim.claimId.startsWith(`${item.itemId}-C`) || claimIds.has(claim.claimId)) fail(`key.json 的 ${item.itemId} 含无效或重复的缺口编号。`)
      if (typeof claim.kind !== 'string' || typeof claim.learnerVerdict !== 'string') fail(`key.json 的 ${claim.claimId} 缺少类型或学习者处理记录。`)
      claimIds.add(claim.claimId)
    }
  }
  return raw
}

/** Strictly validate one completed ratings file against the key's blinding digest. */
export function parseRatings(raw, key) {
  if (!isRecord(raw) || raw.format !== CALIBRATION_RATINGS_FORMAT || raw.version !== CALIBRATION_VERSION) fail('评分文件不是本工具的评分模板（格式或版本不符）。')
  if (raw.packetDigest !== key.packetDigest) fail('评分文件的 packetDigest 与 key.json 不一致，可能对应了另一包材料。')
  const rater = typeof raw.rater === 'string' ? raw.rater.trim() : ''
  if (!rater || rater === PLACEHOLDER_RATER) fail('评分文件的 rater 需填写评审者的匿名代号，不能留空或保留模板占位文字。')
  if (rater.length > 120) fail('rater 代号过长（最多 120 个字符）。')
  if (!isRecord(raw.items)) fail('评分文件缺少 items 对象。')
  const expectedItems = new Map(key.items.map(item => [item.itemId, item]))
  for (const id of Object.keys(raw.items)) if (!expectedItems.has(id)) fail(`评分文件包含未知条目 ${id}。`)
  const parsedItems = {}
  const problems = []
  for (const [itemId, keyItem] of expectedItems) {
    const item = raw.items[itemId]
    if (!isRecord(item)) { problems.push(`${itemId} 缺失或不是对象`); continue }
    const unknownItemKeys = Object.keys(item).filter(name => !['independentGaps', 'gaps', 'missed', 'notes'].includes(name))
    if (unknownItemKeys.length > 0) problems.push(`${itemId} 含未知字段 ${unknownItemKeys.join('、')}`)
    if (typeof item.independentGaps !== 'string') problems.push(`${itemId}.independentGaps 必须是字符串`)
    if (typeof item.notes !== 'string') problems.push(`${itemId}.notes 必须是字符串`)
    if ((item.independentGaps?.length ?? 0) > 8000) problems.push(`${itemId}.independentGaps 超过 8000 字符`)
    if ((item.notes?.length ?? 0) > 8000) problems.push(`${itemId}.notes 超过 8000 字符`)
    if (!MISSED_RATINGS.includes(item.missed)) problems.push(`${itemId}.missed 必须填写 ${MISSED_RATINGS.join('、')} 之一`)
    if (!isRecord(item.gaps)) { problems.push(`${itemId}.gaps 缺失或不是对象`); continue }
    const expectedClaims = new Set(keyItem.claims.map(claim => claim.claimId))
    for (const claimId of Object.keys(item.gaps)) if (!expectedClaims.has(claimId)) problems.push(`${itemId}.gaps 含未知陈述 ${claimId}`)
    const gaps = {}
    for (const claim of keyItem.claims) {
      const value = item.gaps[claim.claimId]
      if (!GAP_RATINGS.includes(value)) problems.push(`${claim.claimId} 必须填写 ${GAP_RATINGS.join('、')} 之一`)
      else gaps[claim.claimId] = value
    }
    parsedItems[itemId] = {
      independentGaps: item.independentGaps ?? '',
      gaps,
      missed: item.missed,
      notes: item.notes ?? '',
    }
  }
  if (problems.length > 0) {
    const shown = problems.slice(0, 12).join('；')
    fail(`评分文件 ${rater || '(未填代号)'} 未通过检查（共 ${problems.length} 项）：${shown}${problems.length > 12 ? '；…' : ''}`)
  }
  return { rater, packetDigest: raw.packetDigest, items: parsedItems }
}

function emptyCounts() {
  return Object.fromEntries(GAP_RATINGS.map(value => [value, 0]))
}

function bump(table, key, rating) {
  if (!table[key]) table[key] = emptyCounts()
  table[key][rating] += 1
}

/**
 * Aggregate one or more completed blind ratings. This is descriptive only:
 * no threshold, significance test, or pass/fail verdict is produced.
 */
export function scoreCalibration(rawKey, rawRatingsList) {
  const key = validateKey(rawKey)
  if (!Array.isArray(rawRatingsList) || rawRatingsList.length === 0) fail('至少需要一份填好的评分文件。')
  const ratings = rawRatingsList.map(raw => parseRatings(raw, key))
  const byRater = new Map()
  for (const rating of ratings) {
    if (byRater.has(rating.rater)) fail(`评审者代号重复：${rating.rater}。每位评审者需要不同的代号。`)
    byRater.set(rating.rater, rating)
  }
  const overall = emptyCounts()
  const byMode = {}
  const byKind = {}
  const byLearnerVerdict = {}
  const missed = Object.fromEntries(MISSED_RATINGS.map(value => [value, 0]))
  let totalClaims = 0
  for (const keyItem of key.items) {
    totalClaims += keyItem.claims.length
    for (const claim of keyItem.claims) {
      for (const rating of ratings) {
        const value = rating.items[keyItem.itemId].gaps[claim.claimId]
        overall[value] += 1
        bump(byMode, keyItem.mode, value)
        bump(byKind, claim.kind, value)
        bump(byLearnerVerdict, claim.learnerVerdict, value)
      }
    }
    for (const rating of ratings) missed[rating.items[keyItem.itemId].missed] += 1
  }
  const allRatings = ratings.length * totalClaims
  const sumCounts = counts => Object.values(counts).reduce((sum, n) => sum + n, 0)
  const decisive = allRatings - overall.unsure
  const perRater = ratings.map(rating => {
    const counts = emptyCounts()
    for (const keyItem of key.items) {
      for (const claim of keyItem.claims) counts[rating.items[keyItem.itemId].gaps[claim.claimId]] += 1
    }
    return { rater: rating.rater, counts, missed: Object.fromEntries(MISSED_RATINGS.map(value => [value, key.items.filter(item => rating.items[item.itemId].missed === value).length])) }
  })
  const interRater = []
  for (let i = 0; i < ratings.length; i += 1) {
    for (let j = i + 1; j < ratings.length; j += 1) {
      const a = ratings[i]
      const b = ratings[j]
      let common = 0
      let exact = 0
      let positiveA = 0
      let positiveB = 0
      let bothPositive = 0
      let bothNegative = 0
      for (const keyItem of key.items) {
        for (const claim of keyItem.claims) {
          common += 1
          const va = a.items[keyItem.itemId].gaps[claim.claimId]
          const vb = b.items[keyItem.itemId].gaps[claim.claimId]
          if (va === vb) exact += 1
          if (va === 'unsure' || vb === 'unsure') continue
          const pa = va === 'supported'
          const pb = vb === 'supported'
          if (pa) positiveA += 1
          if (pb) positiveB += 1
          if (pa && pb) bothPositive += 1
          if (!pa && !pb) bothNegative += 1
        }
      }
      const decisivePairs = positiveA + positiveB - bothPositive + bothNegative
      const observed = decisivePairs > 0 ? (bothPositive + bothNegative) / decisivePairs : null
      const expected = decisivePairs > 0 ? (positiveA / decisivePairs) * (positiveB / decisivePairs) + ((decisivePairs - positiveA) / decisivePairs) * ((decisivePairs - positiveB) / decisivePairs) : null
      let kappa = null
      let kappaNote = ''
      if (decisivePairs === 0) kappaNote = '两名评审者没有共同的非 unsure 评级'
      else if (expected === null || Math.abs(1 - expected) < 1e-12) kappaNote = '无变异，kappa 无法定义'
      else kappa = (observed - expected) / (1 - expected)
      interRater.push({
        a: a.rater, b: b.rater, commonClaims: common, exactAgreementCount: exact, exactAgreementRate: rate(exact, common),
        decisivePairs, binaryAgreementCount: bothPositive + bothNegative, binaryAgreementRate: observed, kappa, kappaNote,
      })
    }
  }
  return {
    format: CALIBRATION_REPORT_FORMAT,
    version: CALIBRATION_VERSION,
    packetDigest: key.packetDigest,
    createdAt: new Date().toISOString(),
    raters: ratings.map(rating => rating.rater),
    items: key.items.length,
    totalClaims,
    expectedRatings: allRatings,
    overall: {
      counts: overall,
      total: allRatings,
      decisive,
      supportedShareOfAll: rate(overall.supported, allRatings),
      supportedShareOfDecisive: rate(overall.supported, decisive),
    },
    byMode,
    byKind,
    byLearnerVerdict,
    perRater,
    missed,
    interRater,
  }
}

function modeLabel(mode) {
  return MODE_LABELS[mode] ?? mode
}

function kindLabel(kind) {
  return KIND_LABELS[kind] ?? kind
}

function learnerVerdictLabel(verdict) {
  return LEARNER_VERDICT_LABELS[verdict] ?? verdict
}

function countsRow(label, counts) {
  const total = sumCounts(counts)
  return `| ${label} | ${total} | ${counts.supported} | ${counts.overstated} | ${counts.unsupported} | ${counts.unsure} | ${percentage(counts.supported, total)} |`
}

function sumCounts(counts) {
  return Object.values(counts).reduce((sum, n) => sum + n, 0)
}

function renderCountsTable(table, labelOf) {
  const lines = ['| 分组 | 已评次数 | 有依据 | 过度或类型过强 | 无依据或错误 | 无法判断 | 有依据占该组 |', '|:--|--:|--:|--:|--:|--:|--:|']
  for (const [name, counts] of Object.entries(table)) lines.push(countsRow(labelOf(name), counts))
  return lines
}

export function renderCalibrationReport(report) {
  const { overall, missed } = report
  const lines = [
    '# 学习搭子 · 考官缺口人工校准汇总',
    '',
    `- 包指纹：\`${report.packetDigest}\``,
    `- 评审者：${report.raters.map(name => `\`${name}\``).join('、')}（${report.raters.length} 人）`,
    `- 条目：${report.items} 个已评价回答；考官缺口陈述：${report.totalClaims} 条；应收评级：${report.expectedRatings} 次`,
    '',
    '## 总体分布（描述性）',
    '',
    '| 判定 | 次数 | 占全部 | 占已决定（不含 unsure） |',
    '|:--|--:|--:|--:|',
    ...GAP_RATINGS.map(value => `| ${GAP_RATING_LABELS[value]}（\`${value}\`） | ${overall.counts[value]} | ${percentage(overall.counts[value], overall.total)} | ${value === 'unsure' ? '—' : percentage(overall.counts[value], overall.decisive)} |`),
    '',
    `- 已决定评级（不含 \`unsure\`）：${overall.decisive} / ${overall.total}。`,
    `- \`supported\` 占全部评级：${percentage(overall.counts.supported, overall.total)}；占已决定评级：${percentage(overall.counts.supported, overall.decisive)}。`,
    '- 这里只统计考官**已经提出**的缺口；分母不是所有应被指出的缺口。没有预设通过线，这些比例本身不是“考官可靠”的证明。',
    '',
    '## 每位评审者',
    '',
    '| 评审者 | 已评陈述 | 有依据 | 过度 | 无依据 | 无法判断 | 有依据占已决定 |',
    '|:--|--:|--:|--:|--:|--:|--:|',
    ...report.perRater.map(r => `| \`${r.rater}\` | ${sumCounts(r.counts)} | ${r.counts.supported} | ${r.counts.overstated} | ${r.counts.unsupported} | ${r.counts.unsure} | ${percentage(r.counts.supported, sumCounts(r.counts) - r.counts.unsure)} |`),
    '',
    '## 按反讲模式（模式未在盲评材料中展示）',
    '',
    ...renderCountsTable(report.byMode, modeLabel),
    '',
    '## 按考官给出的缺口类型',
    '',
    ...renderCountsTable(report.byKind, kindLabel),
    '',
    '## 当时学习者对同一陈述的处理（另一视角，不是准确性金标准）',
    '',
    ...renderCountsTable(report.byLearnerVerdict, learnerVerdictLabel),
    '',
    '## 评审者间一致度',
    '',
  ]
  if (report.interRater.length === 0) lines.push('只有一位评审者，无法计算评审者间一致度。')
  else {
    lines.push('| 评审者对 | 共同陈述 | 四类完全一致 | 非 unsure 共同评级 | 二分类一致 | Cohen κ | 备注 |', '|:--|--:|--:|--:|--:|--:|:--|')
    for (const pair of report.interRater) {
      const kappa = pair.kappa === null ? '—' : pair.kappa.toFixed(3)
      const note = pair.kappaNote || '二分类为 supported 对 overstated／unsupported；仅作描述'
      lines.push(`| \`${pair.a}\` × \`${pair.b}\` | ${pair.commonClaims} | ${pair.exactAgreementCount}（${percentage(pair.exactAgreementCount, pair.commonClaims)}） | ${pair.decisivePairs} | ${pair.binaryAgreementCount}（${percentage(pair.binaryAgreementCount, pair.decisivePairs)}） | ${kappa} | ${note} |`)
    }
    lines.push('', '小样本、便利抽样、非独立金标准；κ 与一致率仅帮助发现明显分歧，不应当作统计显著性结论。')
  }
  lines.push(
    '',
    '## 评审者自报的漏报',
    '',
    `- 未发现明显漏报（\`none\`）：${missed.none}；可能有重要漏报（\`possible\`）：${missed.possible}；有明显重要漏报（\`clear\`）：${missed.clear}。`,
    '- 这是对“本轮考官未列出的缺口”的粗略整体判断，不替代对考官漏报率的系统估计。',
    '',
    '## 解读边界',
    '',
    '- 只核对 `evaluation.gaps` 中的陈述；未核对 `gapUpdates` 的 resolved／open，也未核对长时学习效果。',
    '- 第一遍独立记录旨在减少锚定，但 `missed` 仍是看过考官意见后的自报；本包也没有做到对考官完全盲评。',
    '- 若要据此决定是否扩展考官驱动的功能，请先与维护者约定决策规则并完成足够、来源清楚的样本；本报告不替你下结论。',
    '',
  )
  return `${lines.join('\n').trimEnd()}\n`
}

const USAGE = `学习搭子考官缺口人工校准（本地、无模型、无网络）

用法：
  node scripts/examiner-calibration.mjs prepare --archive <完整档案.json> --out <新目录> [--limit 12] [--seed <文本>]
  node scripts/examiner-calibration.mjs score --key <key.json> --ratings <已填评分.json> [--ratings <第二份.json> ...] [--json] [--out <报告文件>]

说明：
  prepare 只读取 v0.6.0 导出的 v2 / schema 5 档案，不修改档案；输出目录必须不存在或为空，不覆盖旧材料。
  score 严格核对包指纹、条目与评级取值；默认输出 Markdown，加 --json 输出机器可读汇总。
  只评审考官已经列出的缺口陈述；不是学习效果、漏报率或考官整体可靠性的证明。
`

function parseFlags(args, spec) {
  const result = {}
  for (let i = 0; i < args.length; i += 1) {
    const flag = args[i]
    if (flag === '--help' || flag === '-h') { result.help = true; continue }
    const def = spec[flag]
    if (!def) fail(`未知选项：${flag}\n\n${USAGE}`)
    if (def.boolean) { result[def.name] = true; continue }
    const value = args[i + 1]
    if (value === undefined || value.startsWith('--')) fail(`选项 ${flag} 缺少值。`)
    i += 1
    if (def.multiple) (result[def.name] ??= []).push(value)
    else result[def.name] = value
  }
  return result
}

function main(argv) {
  const [command, ...rest] = argv
  if (!command || command === '--help' || command === '-h' || command === 'help') { process.stdout.write(USAGE); return }
  if (command === 'prepare') {
    const flags = parseFlags(rest, { '--archive': { name: 'archive' }, '--out': { name: 'out' }, '--limit': { name: 'limit' }, '--seed': { name: 'seed' } })
    if (flags.help) { process.stdout.write(USAGE); return }
    if (!flags.archive || !flags.out) fail(`prepare 需要 --archive 与 --out。\n\n${USAGE}`)
    const limit = flags.limit === undefined ? DEFAULT_LIMIT : parseInteger(flags.limit, '--limit', 1, MAX_LIMIT)
    const kit = writeCalibrationKit(flags.archive, flags.out, { limit, seed: flags.seed })
    process.stdout.write([
      `已生成考官校准材料：${kit.outDir}`,
      `抽样：候选人 ${kit.key.eligibleAttempts} 个带缺口的已评价回答，抽取 ${kit.key.selectedAttempts} 个，共 ${kit.key.claims} 条考官缺口陈述。`,
      `包指纹：${kit.key.packetDigest}`,
      `seed：${kit.key.seed}（复现抽题时使用）`,
      '提醒：材料含未脱敏的原始回答；key.json 不要交给尚未完成评级的评审者。',
      '',
    ].join('\n'))
    return
  }
  if (command === 'score') {
    const flags = parseFlags(rest, { '--key': { name: 'key' }, '--ratings': { name: 'ratings', multiple: true }, '--json': { name: 'json', boolean: true }, '--out': { name: 'out' } })
    if (flags.help) { process.stdout.write(USAGE); return }
    if (!flags.key || !flags.ratings || flags.ratings.length === 0) fail(`score 需要 --key 与至少一份 --ratings。\n\n${USAGE}`)
    const key = readJsonFile(flags.key, '校准密钥')
    const ratings = flags.ratings.map(path => readJsonFile(path, '评分文件'))
    const report = scoreCalibration(key, ratings)
    const output = flags.json ? `${JSON.stringify(report, null, 2)}\n` : renderCalibrationReport(report)
    if (flags.out) {
      const target = resolve(flags.out)
      if (existsSync(target)) fail(`报告目标已存在，拒绝覆盖：${target}`)
      writeFileSync(target, output, { encoding: 'utf8', flag: 'wx', mode: 0o600 })
    }
    process.stdout.write(output)
    return
  }
  fail(`未知命令：${command}\n\n${USAGE}`)
}

const isMain = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  try { main(process.argv.slice(2)) } catch (error) {
    process.stderr.write(`${error instanceof CalibrationError ? error.message : `未预期错误：${error?.stack ?? error}`}\n`)
    process.exitCode = 1
  }
}
