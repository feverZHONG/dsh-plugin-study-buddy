function normalize(value) {
  return String(value ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim()
}

/**
 * Grade locally without asking a model. Short answers remain pending until a
 * learner compares them with the reference and records a self-assessment.
 */
export function gradeResponse(question, response) {
  let outcome = 'incorrect'
  let correct = false
  let correctText = ''
  let expected = ''
  if (question.type === 'single') {
    const value = typeof response === 'string' ? response : ''
    correct = value === question.answer
    const option = question.options.find(item => item.id === question.answer)
    correctText = option?.text ?? ''
    expected = correctText
  } else if (question.type === 'multi') {
    const values = Array.isArray(response) ? [...new Set(response.filter(item => typeof item === 'string'))].sort() : []
    const expectedIds = [...question.answer].sort()
    correct = values.length === expectedIds.length && values.every((value, index) => value === expectedIds[index])
    correctText = question.options.filter(item => question.answer.includes(item.id)).map(item => item.text).join('\n')
    expected = correctText
  } else if (question.type === 'truefalse') {
    const value = response === true || response === 'true' ? 'true' : response === false || response === 'false' ? 'false' : ''
    correct = value === question.answer
    correctText = question.answer === 'true' ? 'true' : 'false'
    expected = correctText
  } else if (question.type === 'fill') {
    const candidate = normalize(response)
    correct = candidate.length > 0 && question.answer.some(value => normalize(value) === candidate)
    correctText = question.answer[0] ?? ''
    expected = question.answer.join(' / ')
  } else if (question.type === 'short') {
    const answer = typeof response === 'string' ? response.trim() : ''
    if (!answer) {
      return { outcome: 'pending', correct: null, correctText: question.answer, expected: question.answer, requiresSelfAssessment: true }
    }
    return { outcome: 'pending', correct: null, correctText: question.answer, expected: question.answer, requiresSelfAssessment: true }
  } else {
    throw new Error(`Unknown question type: ${question.type}`)
  }
  outcome = correct ? 'correct' : 'incorrect'
  return { outcome, correct, correctText, expected, requiresSelfAssessment: false }
}

export function applySelfAssessment(outcome, rating) {
  if (rating === 'got') return { outcome: 'correct', correct: true }
  if (rating === 'partial') return { outcome: 'partial', correct: false }
  return { outcome: 'incorrect', correct: false }
}
