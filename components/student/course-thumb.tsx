'use client'

import { useState } from 'react'
import Image from 'next/image'
import { BookOpen } from 'lucide-react'
import { cn } from '@/lib/utils'

export function CourseThumb({
  src,
  title,
  className,
}: {
  src: string | null | undefined
  title: string
  className?: string
}) {
  const [failed, setFailed] = useState(false)
  const showImage = Boolean(src) && !failed

  if (!showImage) {
    return (
      <div
        className={cn(
          'flex flex-col items-center justify-center gap-2 bg-[#1e3a5f]/8 px-4 text-center',
          className
        )}
      >
        <BookOpen className="h-10 w-10 text-[#1e3a5f]/35" />
        <p className="text-sm font-semibold leading-snug text-[var(--brand-navy)]">{title}</p>
      </div>
    )
  }

  return (
    <div className={cn('relative bg-slate-100', className)}>
      <Image
        src={src as string}
        alt={title}
        fill
        className="object-cover"
        unoptimized
        onError={() => setFailed(true)}
      />
    </div>
  )
}
