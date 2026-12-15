export const INTERACTIVE_LESSON_TYPE = 'interactive'

export function defaultVisibilityForLessonType(contentType: string): 'draft' | 'published' {
  return contentType === INTERACTIVE_LESSON_TYPE ? 'draft' : 'published'
}

export function lessonTypeRequiresUrl(contentType: string): boolean {
  return contentType !== INTERACTIVE_LESSON_TYPE
}

/** Publish-time: 2–3 checkpoints per interactive lesson (authored from lesson objectives). */
export function validateCheckpointPublishRequirements(
  blocks: Array<{ type: string }>
): { ok: true } | { ok: false; error: string } {
  const checkpoints = blocks.filter((block) => block.type === 'checkpoint')
  if (checkpoints.length < 2 || checkpoints.length > 3) {
    return {
      ok: false,
      error:
        'Publish with 2 or 3 checkpoint questions written from the lesson objectives (what the student must know after learning).',
    }
  }
  return { ok: true }
}

export function canPublishAuthoredLesson(input: {
  title: string
  contentType: string
  contentUrl?: string | null
  blockCount: number
  blocks?: Array<{ type: string }>
}): { ok: true } | { ok: false; error: string } {
  if (!input.title.trim()) return { ok: false, error: 'Lesson title is required' }

  if (input.contentType === INTERACTIVE_LESSON_TYPE) {
    if (input.blockCount < 1) {
      return { ok: false, error: 'Add at least one content block before publishing' }
    }
    const checkpointGate = validateCheckpointPublishRequirements(input.blocks ?? [])
    if (!checkpointGate.ok) return checkpointGate
    return { ok: true }
  }

  if (!input.contentUrl?.trim()) {
    return { ok: false, error: 'Add a URL or upload a file before publishing' }
  }
  return { ok: true }
}
