import type { ReactNode } from 'react'

// The link and its target sit together, so the id they share is written once (UI-263).
const CONTENT_ID = 'content'

export function SkipLink() {
  return (
    <a href={`#${CONTENT_ID}`} className="sr-only font-medium underline focus:not-sr-only focus:basis-full">
      Skip to content
    </a>
  )
}

export function MainContent({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <main id={CONTENT_ID} tabIndex={-1} className={className}>
      {children}
    </main>
  )
}
