/**
 * Canonical D-ADM-01 application field schema.
 * Competency self-assessments are generated from the published profile at runtime.
 */

export const APPLICATION_ANSWER_KINDS = [
  'none',
  'not_applicable',
  'text',
  'choice',
  'yes_no',
] as const
export type ApplicationAnswerKind = (typeof APPLICATION_ANSWER_KINDS)[number]

export const CORE_APPLICATION_FIELD_KEYS = [
  'education',
  'experience',
  'motivation',
  'expected_outcomes',
  'study_time',
  'computer_access',
] as const
export type CoreApplicationFieldKey = (typeof CORE_APPLICATION_FIELD_KEYS)[number]

export type ApplicationFieldDefinition = {
  key: string
  label: string
  description: string
  /** When true, applicant may select “none / no experience / no qualification”. */
  allowNone: boolean
  /** When true, free-text detail is expected unless answer_kind is none/not_applicable. */
  requiresTextUnlessNone: boolean
  input: 'textarea' | 'select' | 'yes_no'
  choices?: Array<{ value: string; label: string }>
}

export const CORE_APPLICATION_FIELDS: ApplicationFieldDefinition[] = [
  {
    key: 'education',
    label: 'Education and qualifications',
    description:
      'Highest relevant education or training. Formal academic qualifications are not universally mandatory — you may select “None / no formal qualification”.',
    allowNone: true,
    requiresTextUnlessNone: true,
    input: 'textarea',
  },
  {
    key: 'experience',
    label: 'Work, internship, or practical experience',
    description:
      'Relevant employment, internship, workshop, or project experience. Select “None” if you have no experience yet.',
    allowNone: true,
    requiresTextUnlessNone: true,
    input: 'textarea',
  },
  {
    key: 'motivation',
    label: 'Motivation for this programme',
    description: 'Why you want to join this programme and what you hope to gain.',
    allowNone: false,
    requiresTextUnlessNone: true,
    input: 'textarea',
  },
  {
    key: 'expected_outcomes',
    label: 'Expected learning outcomes',
    description: 'What skills or outcomes you expect from completing the programme.',
    allowNone: false,
    requiresTextUnlessNone: true,
    input: 'textarea',
  },
  {
    key: 'study_time',
    label: 'Study time available',
    description: 'How much time you can regularly dedicate to study each week.',
    allowNone: false,
    requiresTextUnlessNone: true,
    input: 'select',
    choices: [
      { value: 'under_5_hours', label: 'Under 5 hours per week' },
      { value: '5_to_10_hours', label: '5–10 hours per week' },
      { value: '10_to_15_hours', label: '10–15 hours per week' },
      { value: 'over_15_hours', label: 'More than 15 hours per week' },
    ],
  },
  {
    key: 'computer_access',
    label: 'Computer and internet access',
    description: 'Do you have reliable access to a computer and internet for online study?',
    allowNone: false,
    requiresTextUnlessNone: false,
    input: 'yes_no',
  },
]

export function competencyFieldKey(competencyCode: string): string {
  return `competency:${competencyCode.trim()}`
}

export function isCompetencyFieldKey(fieldKey: string): boolean {
  return fieldKey.startsWith('competency:')
}

export function parseCompetencyCodeFromFieldKey(fieldKey: string): string | null {
  if (!isCompetencyFieldKey(fieldKey)) return null
  const code = fieldKey.slice('competency:'.length).trim()
  return code || null
}

export function buildCompetencyFieldDefinition(input: {
  code: string
  label: string
  description?: string | null
}): ApplicationFieldDefinition {
  return {
    key: competencyFieldKey(input.code),
    label: input.label,
    description:
      input.description?.trim() ||
      'Describe your readiness for this entry competency. Select “None / no experience” if it does not apply yet.',
    allowNone: true,
    requiresTextUnlessNone: true,
    input: 'textarea',
  }
}

export type ResponseInput = {
  fieldKey: string
  answerKind: ApplicationAnswerKind
  answerText?: string | null
  answerChoice?: string | null
  competencyId?: string | null
}

export function validateResponseInput(
  field: ApplicationFieldDefinition,
  input: Pick<ResponseInput, 'answerKind' | 'answerText' | 'answerChoice'>
): { ok: true } | { ok: false; error: string } {
  const kind = input.answerKind
  if (!APPLICATION_ANSWER_KINDS.includes(kind)) {
    return { ok: false, error: `Invalid answer kind for ${field.label}.` }
  }

  if (kind === 'none' || kind === 'not_applicable') {
    if (!field.allowNone) {
      return { ok: false, error: `${field.label} cannot be marked as none.` }
    }
    return { ok: true }
  }

  if (field.input === 'yes_no') {
    const choice = String(input.answerChoice ?? '').trim().toLowerCase()
    if (choice !== 'yes' && choice !== 'no') {
      return { ok: false, error: `Please answer yes or no for ${field.label}.` }
    }
    return { ok: true }
  }

  if (field.input === 'select') {
    const choice = String(input.answerChoice ?? input.answerText ?? '').trim()
    const allowed = new Set((field.choices ?? []).map((c) => c.value))
    if (!choice || !allowed.has(choice)) {
      return { ok: false, error: `Please select an option for ${field.label}.` }
    }
    return { ok: true }
  }

  const text = String(input.answerText ?? '').trim()
  if (field.requiresTextUnlessNone && text.length < 8) {
    return {
      ok: false,
      error: `Please provide more detail for ${field.label}, or select “None” if allowed.`,
    }
  }
  return { ok: true }
}
