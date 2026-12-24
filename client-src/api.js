    class StudyApiError extends Error {
      constructor(code, message, status) {
        super(message || code || 'request-failed')
        this.code = code || 'request-failed'
        this.status = status
      }
    }

    async function readResponseError(response) {
      let info = null
      try { info = await response.json() } catch { /* no JSON */ }
      return new StudyApiError(info?.code || (response.status === 401 || response.status === 403 ? 'unauthorized' : 'http-error'), info?.message || response.statusText, response.status)
    }

    async function apiRequest(path, options = {}) {
      let response
      try {
        response = await fetch(`${API_BASE}${path}`, {
          method: options.method ?? 'GET',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: options.raw ? (options.headers ?? {}) : (options.body === undefined ? undefined : { 'content-type': 'application/json' }),
          body: options.raw ? options.raw : options.body === undefined ? undefined : JSON.stringify(options.body),
          signal: options.signal,
        })
      } catch (error) {
        if (error?.name === 'AbortError') throw new StudyApiError('ai-cancelled', 'The request was cancelled.', 499)
        throw new StudyApiError('network', error?.message ?? 'Network request failed.', 0)
      }
      if (!response.ok) throw await readResponseError(response)
      return response.json()
    }

    async function readNdjson(response, onEvent) {
      if (!response.ok) throw await readResponseError(response)
      if (!response.body) throw new StudyApiError('empty-stream', 'No response stream.', 502)
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let result = null
      const consume = (line) => {
        if (!line.trim()) return
        let event
        try { event = JSON.parse(line) } catch { throw new StudyApiError('bad-stream', 'The stream contained unreadable data.', 502) }
        if (event.type === 'error') throw new StudyApiError(event.code, event.message, event.status)
        if (event.type === 'result') result = event
        onEvent?.(event)
      }
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        let newline
        while ((newline = buffer.indexOf('\n')) >= 0) {
          consume(buffer.slice(0, newline))
          buffer = buffer.slice(newline + 1)
        }
      }
      buffer += decoder.decode()
      if (buffer.trim()) consume(buffer)
      if (!result) throw new StudyApiError('bad-stream', 'The response ended without a result.', 502)
      return result
    }

    async function streamRequest(path, body, onEvent, signal) {
      let response
      try {
        response = await fetch(`${API_BASE}${path}`, {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { 'content-type': 'application/json', accept: 'application/x-ndjson' },
          body: JSON.stringify(body),
          signal,
        })
      } catch (error) {
        if (error?.name === 'AbortError') throw new StudyApiError('ai-cancelled', 'The request was cancelled.', 499)
        throw new StudyApiError('network', error?.message ?? 'Network request failed.', 0)
      }
      return readNdjson(response, onEvent)
    }

    const studyApi = {
      state: () => apiRequest('/state'),
      archiveExportFile: () => apiRequest('/archive/export-file', { method:'POST', body:{} }),
      archivePreview: text => apiRequest('/archive/preview', { method:'POST', raw:text, headers:{ 'content-type':'application/json' } }),
      archiveRestore: body => apiRequest('/archive/restore', { method:'POST', body }),
      archiveStatus: () => apiRequest('/archive/status'),
      archiveUndo: body => apiRequest('/archive/undo', { method:'POST', body }),
      syncBuiltin: locale => apiRequest('/builtin/sync', { method:'POST', body:{ locale } }),
      resetBuiltin: body => apiRequest('/builtin/reset', { method:'POST', body }),
      models: () => apiRequest('/models'),
      extract(file) {
        return apiRequest('/extract', {
          method: 'POST', raw: file,
          headers: { 'content-type': 'application/octet-stream', 'x-study-filename': encodeURIComponent(file.name) },
        }).then(data => data.source)
      },
      generate: (body, onEvent, signal) => streamRequest('/generate', body, onEvent, signal),
      createCourse: draft => apiRequest('/courses', { method: 'POST', body: { draft } }),
      deleteCourse: body => apiRequest('/course/delete', { method: 'POST', body }),
      setQuestionActive: body => apiRequest('/question/active', { method: 'POST', body }),
      startSession: body => apiRequest('/session/start', { method: 'POST', body }),
      answer: body => apiRequest('/session/answer', { method: 'POST', body }),
      selfAssess: body => apiRequest('/session/self-assess', { method: 'POST', body }),
      endSession: body => apiRequest('/session/end', { method: 'POST', body }),
      sessionResult: body => apiRequest('/session/result', { method: 'POST', body }),
      review: body => apiRequest('/review', { method: 'POST', body }),
      startRetell: body => apiRequest('/retell/start', { method: 'POST', body }),
      answerRetell: body => apiRequest('/retell/answer', { method: 'POST', body }),
      evaluateRetell: (body, signal) => apiRequest('/retell/evaluate', { method: 'POST', body, signal }),
      gapRetell: body => apiRequest('/retell/gap', { method: 'POST', body }),
      verifyRetellGap: body => apiRequest('/retell/verify', { method: 'POST', body }),
      verifyDelayedRetellGap: body => apiRequest('/retell/verify-delayed', { method: 'POST', body }),
      rateRetell: body => apiRequest('/retell/rate', { method: 'POST', body }),
      abandonRetell: body => apiRequest('/retell/abandon', { method: 'POST', body }),
      companionChat: (body, signal) => apiRequest('/role/companion', { method: 'POST', body, signal }),
      mentorChat: (body, signal) => apiRequest('/role/mentor', { method: 'POST', body, signal }),
      examinerVoice: (body, signal) => apiRequest('/role/examiner-voice', { method: 'POST', body, signal }),
      rehearsalChat: (body, signal) => apiRequest('/role/rehearsal', { method: 'POST', body, signal }),
    }
