/** Private object-storage keys for admission evidence (signed GET only). */

function safeFilename(filename: string): string {
  return filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120)
}

export function admissionEvidenceObjectKey(
  applicationId: string,
  filename: string
): string {
  return `admissions/applications/${applicationId}/evidence/${Date.now()}-${safeFilename(filename)}`
}

export function isAdmissionEvidenceStorageKey(
  storageKey: string,
  applicationId: string
): boolean {
  const prefix = `admissions/applications/${applicationId}/evidence/`
  return storageKey.startsWith(prefix) && !storageKey.includes('..')
}
