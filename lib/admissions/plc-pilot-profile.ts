import {
  ACADEMIC_ADMISSION_OUTCOMES,
  PLC_PILOT_COURSE_ID,
  type AcademicAdmissionOutcome,
  type AdmissionCourseLevel,
  type AdmissionEvidenceDocumentType,
  type DiagnosticAssessmentMode,
} from '@/lib/admissions/constants'

export type PilotCompetencySeed = {
  code: string
  label: string
  description: string
  sortOrder: number
  isRequired: boolean
  essentialSafetyOrFoundation: boolean
}

export type PilotEvidenceSeed = {
  documentType: AdmissionEvidenceDocumentType
  label: string
  guidance: string
  isRequired: boolean
  sortOrder: number
}

export type PilotOutcomeGuidanceSeed = {
  outcome: AcademicAdmissionOutcome
  guidance: string
  sortOrder: number
}

export type PilotProfileSeed = {
  courseId: string
  title: string
  courseLevel: AdmissionCourseLevel
  targetLearners: string
  entryPrerequisites: string
  acceptableAlternatives: string
  reviewerGuidance: string
  diagnosticAssessmentMode: DiagnosticAssessmentMode
  availableOutcomes: AcademicAdmissionOutcome[]
  notes: string
  competencies: PilotCompetencySeed[]
  evidenceRequirements: PilotEvidenceSeed[]
  outcomeGuidance: PilotOutcomeGuidanceSeed[]
}

/** Canonical draft content for the PLC pilot (status always applied as draft by callers). */
export const PLC_PILOT_PROFILE_SEED: PilotProfileSeed = {
  courseId: PLC_PILOT_COURSE_ID,
  title: 'PLC Programming Fundamentals — Intermediate entry profile',
  courseLevel: 'intermediate',
  targetLearners:
    'Technicians, engineering graduates, and practitioners seeking intermediate Siemens S7-1200/S7-1500 and TIA Portal competence. Not intended as a first introduction to electricity.',
  entryPrerequisites:
    'Demonstrable readiness in basic electrical principles and safety, common electrical components, basic control circuits, reading basic electrical diagrams, and computer literacy. Formal academic qualifications are not universally mandatory.',
  acceptableAlternatives:
    'Relevant employment, internship, workshop practice, or demonstrated competence may satisfy entry readiness in place of formal certificates where the reviewer is satisfied.',
  reviewerGuidance:
    'Assess the five entry competencies only. Do not treat PLC programming, Ladder Logic, Siemens TIA Portal, PLC hardware configuration, HMI/SCADA, or advanced automation as admission prerequisites — those are programme learning outcomes. Essential safety and foundational competencies must not be waived. Allow applicants to report no formal qualification or experience in a given area.',
  diagnosticAssessmentMode: 'none',
  availableOutcomes: [...ACADEMIC_ADMISSION_OUTCOMES],
  notes:
    'P1 draft. Must remain draft until management authorises publication. Publishing activates the new admission workflow for new applicants only.',
  competencies: [
    {
      code: 'elec_principles_safety',
      label: 'Basic electrical principles and safety',
      description:
        'Understands fundamental electrical concepts and safe working practice around electrical systems.',
      sortOrder: 1,
      isRequired: true,
      essentialSafetyOrFoundation: true,
    },
    {
      code: 'elec_components',
      label: 'Recognition of common electrical components',
      description: 'Can identify common devices used in electrical and control installations.',
      sortOrder: 2,
      isRequired: true,
      essentialSafetyOrFoundation: true,
    },
    {
      code: 'elec_control_circuits',
      label: 'Basic electrical control circuits',
      description:
        'Understands simple control circuit behaviour (for example start/stop and interlocking concepts at a basic level).',
      sortOrder: 3,
      isRequired: true,
      essentialSafetyOrFoundation: true,
    },
    {
      code: 'elec_diagrams',
      label: 'Reading basic electrical diagrams',
      description:
        'Can interpret basic electrical and control diagrams sufficiently to follow supervised practical work.',
      sortOrder: 4,
      isRequired: true,
      essentialSafetyOrFoundation: true,
    },
    {
      code: 'computer_literacy',
      label: 'Computer literacy',
      description:
        'Can use a personal computer for study, file handling, and engineering software at a basic level.',
      sortOrder: 5,
      isRequired: true,
      essentialSafetyOrFoundation: false,
    },
  ],
  evidenceRequirements: [
    {
      documentType: 'technical_training_certificate',
      label: 'Technical training certificate (optional)',
      guidance: 'Upload only if available. Formal certificates are not universally mandatory.',
      isRequired: false,
      sortOrder: 1,
    },
    {
      documentType: 'employment_or_internship_record',
      label: 'Employment or internship record (optional)',
      guidance: 'Evidence of relevant practical exposure where it supports readiness.',
      isRequired: false,
      sortOrder: 2,
    },
    {
      documentType: 'other_evidence',
      label: 'Other evidence of practical competence (optional)',
      guidance: 'Project notes, photographs, or portfolios may be attached when helpful.',
      isRequired: false,
      sortOrder: 3,
    },
  ],
  outcomeGuidance: [
    {
      outcome: 'direct_admission',
      guidance:
        'Sufficient readiness demonstrated across the five entry competencies. Proceed to payment only after this academic decision; classroom access still requires verified payment.',
      sortOrder: 1,
    },
    {
      outcome: 'conditional_admission',
      guidance:
        'Limited gaps that can be addressed through specified, measurable preparation activities. Document conditions and verification criteria. Do not waive essential safety or foundational competencies.',
      sortOrder: 2,
    },
    {
      outcome: 'foundation_route',
      guidance:
        'Substantial gaps requiring foundational learning before intermediate entry. Create a foundation plan covering only identified gaps. Foundation completion does not automatically grant intermediate admission.',
      sortOrder: 3,
    },
    {
      outcome: 'not_suitable',
      guidance:
        'Preparation or learning needs do not match this programme even with reasonable preparation. Record a clear rationale. Do not auto-reject solely for lacking a formal academic qualification.',
      sortOrder: 4,
    },
  ],
}

/** Taught programme outcomes that must not appear as entry competencies. */
export const PLC_PROGRAMME_LEARNING_OUTCOMES_NOT_ENTRY = [
  'PLC programming',
  'Ladder Logic',
  'Siemens TIA Portal',
  'PLC hardware configuration',
  'HMI/SCADA',
  'advanced automation',
] as const
