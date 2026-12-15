import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/app/actions/auth-service'
import { uploadApplicationEvidence } from '@/lib/admissions/evidence'
import {
  ADMISSION_EVIDENCE_DOCUMENT_TYPES,
  type AdmissionEvidenceDocumentType,
} from '@/lib/admissions/constants'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser()
    if (!user?.id) {
      return NextResponse.json({ error: 'Please sign in to upload evidence.' }, { status: 401 })
    }
    if (user.role !== 'student' && user.role !== 'registered') {
      return NextResponse.json({ error: 'Student account required.' }, { status: 403 })
    }

    const form = await request.formData()
    const applicationId = String(form.get('applicationId') ?? '').trim()
    const documentType = String(form.get('documentType') ?? '').trim() as AdmissionEvidenceDocumentType
    const evidenceRequirementId = String(form.get('evidenceRequirementId') ?? '').trim() || null
    const competencyId = String(form.get('competencyId') ?? '').trim() || null
    const file = form.get('file')

    if (!applicationId || !file || !(file instanceof File)) {
      return NextResponse.json({ error: 'applicationId and file are required.' }, { status: 400 })
    }
    if (!ADMISSION_EVIDENCE_DOCUMENT_TYPES.includes(documentType)) {
      return NextResponse.json({ error: 'Invalid document type.' }, { status: 400 })
    }

    const buffer = Buffer.from(await file.arrayBuffer())
    const result = await uploadApplicationEvidence({
      applicationId,
      userId: user.id,
      filename: file.name || 'evidence.bin',
      mimeType: file.type || 'application/octet-stream',
      buffer,
      documentType,
      evidenceRequirementId,
      competencyId,
    })

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 })
    }

    return NextResponse.json({ ok: true, evidence: result.evidence })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Upload failed' },
      { status: 500 }
    )
  }
}
