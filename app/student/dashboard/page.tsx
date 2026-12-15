'use client'

import { Suspense } from 'react'
import { StudentPortalShell } from '@/components/student/student-portal-shell'
import StudentDashboardInner from './dashboard-inner'

export default function StudentDashboardPage() {
  return (
    <Suspense
      fallback={
        <StudentPortalShell userName="Learner">
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center space-y-2">
            <p className="text-lg font-semibold text-slate-900">Opening My learning</p>
            <p className="text-sm text-slate-600">Loading your programmes and progress…</p>
          </div>
        </StudentPortalShell>
      }
    >
      <StudentDashboardInner />
    </Suspense>
  )
}
