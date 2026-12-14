export const MAX_COURSE_SEATS = 2_147_483_647

export const COHORT_FULL_MESSAGE =
  'This course cohort is full. Contact us to join the waitlist.'

/**
 * Parse admin input for courses.max_seats.
 * Empty/null clears the cap (unlimited seats).
 */
export function parseMaxSeatsInput(
  value: unknown
): { ok: true; seats: number | null } | { ok: false; error: string } {
  if (value === undefined || value === null) {
    return { ok: true, seats: null }
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value) || !Number.isInteger(value)) {
      return { ok: false, error: 'Maximum seats must be a whole number.' }
    }
    if (value <= 0) {
      return { ok: false, error: 'Maximum seats must be a positive number, or left blank for no limit.' }
    }
    if (value > MAX_COURSE_SEATS) {
      return {
        ok: false,
        error: `Maximum seats cannot exceed ${MAX_COURSE_SEATS.toLocaleString()}.`,
      }
    }
    return { ok: true, seats: value }
  }

  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (trimmed === '') return { ok: true, seats: null }
    if (!/^\d+$/.test(trimmed)) {
      return { ok: false, error: 'Maximum seats must be a whole number.' }
    }
    const parsed = Number(trimmed)
    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
      return { ok: false, error: 'Maximum seats must be a positive number, or left blank for no limit.' }
    }
    if (parsed > MAX_COURSE_SEATS) {
      return {
        ok: false,
        error: `Maximum seats cannot exceed ${MAX_COURSE_SEATS.toLocaleString()}.`,
      }
    }
    return { ok: true, seats: parsed }
  }

  return { ok: false, error: 'Maximum seats must be a whole number.' }
}

export function isCohortFull(
  maxSeats: number | null | undefined,
  admittedCount: number
): boolean {
  const cap = Number(maxSeats ?? 0)
  if (!Number.isFinite(cap) || cap <= 0) return false
  return admittedCount >= cap
}
