export function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function cleanText(value, max = 100000) {
  if (typeof value !== 'string') return ''
  return value
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/[\u202a-\u202e\u2066-\u2069]/g, '')
    .trim()
    .slice(0, max)
}

export function nonEmpty(value, max = 10000) {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

export function pickString(value, fallback = '') {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback
}
