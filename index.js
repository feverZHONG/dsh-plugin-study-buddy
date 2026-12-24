import { ApiError } from './lib/errors.js'
import { isOwner, parseJsonBody, readBoundedBody, readBoundedBytes, sendJson, sendMethodNotAllowed } from './lib/http.js'
import { extractSource } from './lib/extract.js'
import { openStudyStore } from './lib/store.js'
import { examineRetell, generateCourse, listModels } from './lib/ai.js'
import { companionReply, examinerVoiceReply, mentorReply } from './lib/roles.js'
import { rehearsalReply } from './lib/rehearsal.js'
import { API_BASE, ARCHIVE_MAX_BYTES, LIMITS } from './shared/contract.js'

export const name = 'study-buddy'
export const inject = ['webServer', 'storageDomain']

export async function apply(ctx) {
  const store = await openStudyStore(ctx)
  const prefix = API_BASE

  function register(path, method, handler, options = {}) {
    ctx.effect(() => ctx.webServer.register({
      kind: 'exact',
      auth: 'required',
      path: `${prefix}${path}`,
      handler: async (req, res, peer) => {
        if (!isOwner(peer)) {
          sendJson(res, 403, { code: 'forbidden', message: 'Owner access required.' })
          return
        }
        if (req.method !== method) {
          sendMethodNotAllowed(res, method)
          return
        }
        const controller = new AbortController()
        const abort = () => { if (!res.writableEnded) controller.abort() }
        res.on('close', abort)
        const streaming = options.ndjson === true
          && String(req.headers.accept ?? '').toLowerCase().includes('application/x-ndjson')
        const emit = (event) => {
          if (!res.writableEnded) res.write(`${JSON.stringify(event)}\n`)
        }
        try {
          let input = null
          if (method === 'POST') {
            if (options.raw === true) {
              input = await readBoundedBytes(req, options.limit ?? LIMITS.maxFileBytes)
              if (input === null) throw new ApiError(413, 'payload-too-large', 'The uploaded file is too large.')
            } else {
              const essence = String(req.headers['content-type'] ?? '').split(';', 1)[0]?.trim().toLowerCase()
              if (essence !== 'application/json') throw new ApiError(415, 'unsupported-media-type', 'Content-Type must be application/json.')
              const text = await readBoundedBody(req, options.limit ?? LIMITS.jsonBodyBytes)
              if (text === null) throw new ApiError(413, 'payload-too-large', 'The request is too large.')
              input = parseJsonBody(text)
            }
          }
          if (streaming) {
            res.statusCode = 200
            res.setHeader('content-type', 'application/x-ndjson; charset=utf-8')
            res.setHeader('cache-control', 'no-store')
            res.setHeader('x-accel-buffering', 'no')
            res.flushHeaders?.()
            const result = await handler(input, controller.signal, emit, req)
            if (!controller.signal.aborted) emit({ type: 'result', ...result })
            res.end()
          } else {
            const result = await handler(input, controller.signal, emit, req)
            if (!controller.signal.aborted) sendJson(res, 200, result)
          }
        } catch (error) {
          if (controller.signal.aborted || res.writableEnded) return
          if (error instanceof ApiError) {
            if (streaming) {
              emit({ type: 'error', code: error.code, message: error.message, status: error.status })
              res.end()
            } else sendJson(res, error.status, { code: error.code, message: error.message })
            return
          }
          console.error('study-buddy route failed:', error)
          if (streaming) {
            emit({ type: 'error', code: 'internal', message: 'Unexpected server error.' })
            res.end()
          } else sendJson(res, 500, { code: 'internal', message: 'Unexpected server error.' })
        } finally {
          res.off('close', abort)
        }
      },
    }), `study-buddy: ${method} ${prefix}${path}`)
  }

  register('/state', 'GET', async () => store.snapshot())
  register('/archive/export-file', 'POST', async () => store.writeArchiveFile())
  register('/archive/preview', 'POST', async (bytes) => store.previewArchive(bytes), { raw: true, limit: ARCHIVE_MAX_BYTES })
  register('/archive/restore', 'POST', async body => store.restoreArchive(body))
  register('/archive/status', 'GET', async () => store.archiveStatus())
  register('/archive/undo', 'POST', async body => store.undoArchiveRestore(body))
  register('/builtin/sync', 'POST', async body => store.syncBuiltin(body))
  register('/builtin/reset', 'POST', async body => store.resetBuiltin(body))
  register('/models', 'GET', async () => listModels(ctx))
  register('/extract', 'POST', async (bytes, signal, emit, req) => {
    const extracted = await extractSource(bytes, req.headers['x-study-filename'] ?? 'notes.txt')
    return { source: extracted }
  }, { raw: true, limit: LIMITS.maxFileBytes })
  register('/generate', 'POST', async (body, signal, emit) => {
    const draft = await generateCourse(ctx, body, signal, progress => emit({ type: 'progress', ...progress }))
    return { draft }
  }, { ndjson: true })
  register('/courses', 'POST', async body => store.createCourse(body.draft))
  register('/course/delete', 'POST', async body => store.deleteCourse(body))
  register('/question/active', 'POST', async body => store.setQuestionActive(body))
  register('/session/start', 'POST', async body => store.startSession(body))
  register('/session/answer', 'POST', async body => store.answer(body))
  register('/session/self-assess', 'POST', async body => store.selfAssess(body))
  register('/session/end', 'POST', async body => store.endSession(body))
  register('/session/result', 'POST', async body => ({ result: store.sessionResult(body) }))
  register('/review', 'POST', async body => store.review(body))
  register('/retell/start', 'POST', async body => store.startRetell(body))
  register('/retell/answer', 'POST', async body => store.submitRetell(body))
  register('/retell/gap', 'POST', async body => store.setRetellGapVerdict(body))
  register('/retell/verify', 'POST', async body => store.verifyRetellGap(body))
  register('/retell/verify-delayed', 'POST', async body => store.verifyDelayedRetellGap(body))
  register('/retell/rate', 'POST', async body => store.rateRetell(body))
  register('/retell/abandon', 'POST', async body => store.abandonRetell(body))
  register('/role/companion', 'POST', async (body, signal) => companionReply(ctx, store.snapshot(), body, signal))
  register('/role/mentor', 'POST', async (body, signal) => mentorReply(ctx, store.snapshot(), body, signal))
  register('/role/examiner-voice', 'POST', async (body, signal) => examinerVoiceReply(ctx, store.snapshot(), body, signal))
  register('/role/rehearsal', 'POST', async (body, signal) => rehearsalReply(ctx, store.snapshot(), body, signal))
  register('/retell/evaluate', 'POST', async (body, signal) => {
    try {
      const assessed = await examineRetell(ctx, store, body, signal)
      return await store.saveRetellEvaluation(assessed)
    } catch (error) {
      if (body && typeof body.courseId === 'string' && typeof body.attemptId === 'string') {
        try {
          await store.failRetellEvaluation({
            courseId: body.courseId,
            attemptId: body.attemptId,
            code: error?.code ?? 'ai-failed',
          })
        } catch { /* The original error is more useful; the attempt may have been deleted. */ }
      }
      throw error
    }
  })
}
