import { ApiError } from './errors.js'
import { isRecord } from './util.js'

export function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

export function sendMethodNotAllowed(res, allow) {
  res.statusCode = 405
  res.setHeader('allow', allow)
  res.end()
}

async function collectBody(req, limit) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += bytes.byteLength
    if (size > limit) {
      req.resume()
      return null
    }
    chunks.push(bytes)
  }
  return Buffer.concat(chunks, size)
}

export async function readBoundedBody(req, limit) {
  const bytes = await collectBody(req, limit)
  return bytes === null ? null : bytes.toString('utf8')
}

export async function readBoundedBytes(req, limit) {
  return collectBody(req, limit)
}

export function parseJsonBody(text) {
  let value
  try {
    value = JSON.parse(text)
  } catch {
    throw new ApiError(400, 'invalid-request', 'Request body must be valid JSON.')
  }
  if (!isRecord(value)) throw new ApiError(400, 'invalid-request', 'Request body must be a JSON object.')
  return value
}

export function isOwner(peer) {
  return peer?.principal?.kind === 'owner'
}
