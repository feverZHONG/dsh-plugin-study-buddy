// Shared by Host imports and the generated browser module. Keep this file free
// of runtime-specific imports; the client build strips leading `export` tokens.
export const PACKAGE_NAME = '@feverZHONG/dsh-plugin-study-buddy'
export const PANEL_ID = 'study-buddy'
export const NS = 'study-buddy'
export const API_BASE = '/study-buddy'
export const FORMAT = 'study-buddy.v1'
export const DOMAIN_NAME = 'study_buddy'
export const STATE_KEY = 'state'
export const STATE_SCHEMA_VERSION = 5
export const DELAYED_VARIANT_MS = 24 * 60 * 60 * 1000
export const ARCHIVE_FORMAT = 'study-buddy.archive'
export const ARCHIVE_FORMAT_VERSION = 2
export const ARCHIVE_MAX_BYTES = 64 * 1024 * 1024
export const ARCHIVE_FILE_EXTENSION = '.json'

export const LIMITS = Object.freeze({
  maxSources: 10,
  maxFileBytes: 100 * 1024 * 1024,
  maxProjectChars: 150000,
  maxDecompressedBytes: 120 * 1024 * 1024,
  maxChunkChars: 1800,
  maxNodes: 48,
  maxQuestionsPerNode: 8,
  maxOptions: 8,
  maxQuestionPrompt: 6000,
  maxExplanationChars: 40000,
  maxRetellAnswer: 8000,
  maxRetellAttempts: 3,
  maxRetellContext: 18000,
  maxRehearsalAnswer: 4000,
  maxRehearsalAnswers: 8,
  maxRehearsalReply: 1600,
  maxRehearsalMessages: 17,
  jsonBodyBytes: 12 * 1024 * 1024,
  sessionDefaultCount: 6,
  sessionMaxCount: 24,
})

export const QUESTION_TYPES = Object.freeze(['single', 'multi', 'truefalse', 'fill', 'short'])
export const REVIEW_RATINGS = Object.freeze(['again', 'hard', 'good', 'easy'])
export const MASTERY = Object.freeze({ new: 'new', practicing: 'practicing', weak: 'weak', mastered: 'mastered' })

export function round1(value) {
  return Math.round(value * 10) / 10
}
