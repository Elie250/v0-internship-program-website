import {
  createSignedGetUrl,
  storageConfigured,
  uploadObject,
} from '@/lib/storage/object-storage'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import {
  ADMISSION_EVIDENCE_DOCUMENT_TYPES,
  isApplicationEditable,
  isMissingAdmissionSchemaError,
  type AdmissionEvidenceDocumentType,
} from '@/lib/admissions/constants'
import { getCourseApplication, type ApplicationEvidenceFile } from '@/lib/admissions/applications'
import {
  admissionEvidenceObjectKey,
  isAdmissionEvidenceStorageKey,
} from '@/lib/admissions/storage-paths'

export const ADMISSION_EVIDENCE_MAX_BYTES = 10 * 1024 * 1024 // 10 MB

const ALLOWED_MIME = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/jpeg',
  'image/png',
  'image/webp',
])

const ALLOWED_EXT = new Set(['pdf', 'doc', 'docx', 'jpg', 'jpeg', 'png', 'webp'])

export function validateAdmissionEvidenceUpload(input: {
  filename: string
  mimeType: string
  sizeBytes: number
  buffer: Buffer
}): { ok: true } | { ok: false; error: string } {
  if (input.sizeBytes <= 0 || input.sizeBytes > ADMISSION_EVIDENCE_MAX_BYTES) {
    return { ok: false, error: 'Evidence files must be between 1 byte and 10 MB.' }
  }

  const ext = input.filename.split('.').pop()?.toLowerCase() ?? ''
  if (!ALLOWED_EXT.has(ext)) {
    return { ok: false, error: 'Upload PDF, Word, JPEG, PNG, or WebP only.' }
  }

  if (!ALLOWED_MIME.has(input.mimeType)) {
    return { ok: false, error: 'Unsupported file type for admission evidence.' }
  }

  if (ext === 'pdf' && !input.buffer.subarray(0, 4).equals(Buffer.from('%PDF'))) {
    return { ok: false, error: 'File does not appear to be a valid PDF.' }
  }
  if (ext === 'docx' && !input.buffer.subarray(0, 2).equals(Buffer.from('PK'))) {
    return { ok: false, error: 'File does not appear to be a valid DOCX.' }
  }

  return { ok: true }
}

function mapEvidence(row: Record<string, unknown>): ApplicationEvidenceFile {
  return {
    id: String(row.id),
    evidenceRequirementId:
      row.evidence_requirement_id != null ? String(row.evidence_requirement_id) : null,
    documentType: String(row.document_type),
    storageKey: String(row.storage_key),
    originalFilename: String(row.original_filename),
    mimeType: String(row.mime_type),
    sizeBytes: Number(row.size_bytes ?? 0),
    competencyId: row.competency_id != null ? String(row.competency_id) : null,
    createdAt: String(row.created_at),
  }
}

export async function uploadApplicationEvidence(input: {
  applicationId: string
  userId: string
  filename: string
  mimeType: string
  buffer: Buffer
  documentType: AdmissionEvidenceDocumentType
  evidenceRequirementId?: string | null
  competencyId?: string | null
}): Promise<{ ok: true; evidence: ApplicationEvidenceFile } | { ok: false; error: string }> {
  if (!supabaseAdmin) return { ok: false, error: 'Database not configured' }
  if (!storageConfigured()) return { ok: false, error: 'Document storage is not configured.' }

  const loaded = await getCourseApplication(input.applicationId)
  if (!loaded.ok) return loaded
  if (loaded.application.userId !== input.userId) {
    return { ok: false, error: 'You can only upload evidence to your own application.' }
  }
  if (!isApplicationEditable(loaded.application.status)) {
    return { ok: false, error: 'Evidence can only be uploaded while the application is editable.' }
  }

  if (!ADMISSION_EVIDENCE_DOCUMENT_TYPES.includes(input.documentType)) {
    return { ok: false, error: 'Invalid evidence document type.' }
  }

  if (input.evidenceRequirementId && loaded.application.profile) {
    const req = loaded.application.profile.evidenceRequirements.find(
      (r) => r.id === input.evidenceRequirementId
    )
    if (!req) return { ok: false, error: 'Evidence requirement not found on this profile.' }
  }

  const validation = validateAdmissionEvidenceUpload({
    filename: input.filename,
    mimeType: input.mimeType,
    sizeBytes: input.buffer.length,
    buffer: input.buffer,
  })
  if (!validation.ok) return validation

  const storageKey = admissionEvidenceObjectKey(input.applicationId, input.filename)
  await uploadObject(storageKey, input.buffer, input.mimeType)

  const { data, error } = await supabaseAdmin
    .from('course_application_evidence')
    .insert([
      {
        application_id: input.applicationId,
        evidence_requirement_id: input.evidenceRequirementId ?? null,
        document_type: input.documentType,
        storage_key: storageKey,
        original_filename: input.filename.slice(0, 255),
        mime_type: input.mimeType,
        size_bytes: input.buffer.length,
        competency_id: input.competencyId ?? null,
        uploaded_by: input.userId,
      },
    ])
    .select('*')
    .single()

  if (error) {
    if (isMissingAdmissionSchemaError(error.message)) {
      return { ok: false, error: error.message }
    }
    return { ok: false, error: error.message }
  }

  return { ok: true, evidence: mapEvidence(data as Record<string, unknown>) }
}

export async function softDeleteApplicationEvidence(input: {
  evidenceId: string
  applicationId: string
  userId: string
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!supabaseAdmin) return { ok: false, error: 'Database not configured' }

  const loaded = await getCourseApplication(input.applicationId)
  if (!loaded.ok) return loaded
  if (loaded.application.userId !== input.userId) {
    return { ok: false, error: 'You can only remove evidence from your own application.' }
  }
  if (!isApplicationEditable(loaded.application.status)) {
    return { ok: false, error: 'Evidence can only be removed while the application is editable.' }
  }

  const { data, error } = await supabaseAdmin
    .from('course_application_evidence')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', input.evidenceId)
    .eq('application_id', input.applicationId)
    .is('deleted_at', null)
    .select('id')
    .maybeSingle()

  if (error) return { ok: false, error: error.message }
  if (!data) return { ok: false, error: 'Evidence file not found' }
  return { ok: true }
}

export async function createApplicationEvidenceDownloadUrl(input: {
  evidenceId: string
  /** Applicant may download own files; staff path passes staffUserId + allowStaff. */
  userId: string
  allowStaff?: boolean
}): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  if (!supabaseAdmin) return { ok: false, error: 'Database not configured' }

  const { data, error } = await supabaseAdmin
    .from('course_application_evidence')
    .select('id, application_id, storage_key, deleted_at')
    .eq('id', input.evidenceId)
    .is('deleted_at', null)
    .maybeSingle()

  if (error) return { ok: false, error: error.message }
  if (!data) return { ok: false, error: 'Evidence file not found' }

  const application = await getCourseApplication(String(data.application_id))
  if (!application.ok) return application

  const isOwner = application.application.userId === input.userId
  if (!isOwner && !input.allowStaff) {
    return { ok: false, error: 'Not authorised to download this file.' }
  }

  const storageKey = String(data.storage_key)
  if (!isAdmissionEvidenceStorageKey(storageKey, String(data.application_id))) {
    return { ok: false, error: 'Invalid evidence storage reference.' }
  }

  try {
    const url = await createSignedGetUrl(storageKey, 900)
    return { ok: true, url }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not create download link' }
  }
}
