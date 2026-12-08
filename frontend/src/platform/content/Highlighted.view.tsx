import { Fragment } from 'react'

import { termsPattern } from './highlight'

/** Plain text with every match of `terms` in <mark>; for search result titles and snippets. */
export function Highlighted({ text, terms }: { text: string; terms: readonly string[] }) {
  const pattern = termsPattern(terms)
  if (!pattern) return <>{text}</>
  // split() with a capturing group puts the matches at odd indexes.
  return (
    <>
      {text.split(pattern).map((part, index) =>
        index % 2 === 1 ? (
          <mark key={index} className="rounded bg-warning-200 px-0.5 text-neutral-950">
            {part}
          </mark>
        ) : (
          <Fragment key={index}>{part}</Fragment>
        ),
      )}
    </>
  )
}
