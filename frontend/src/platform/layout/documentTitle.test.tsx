import { act, render } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { formatDocumentTitle, setDocumentAppName, useDocumentTitle } from './documentTitle.hook'

function Titled({ title, fallback = false }: { title: string | readonly string[] | null; fallback?: boolean }) {
  useDocumentTitle(title, { fallback })
  return null
}

describe('formatDocumentTitle', () => {
  it('puts the page before the app name, most specific first', () => {
    expect(formatDocumentTitle('Users', 'Andromeda')).toBe('Users · Andromeda')
    expect(formatDocumentTitle(['Personalize', 'Help'], 'Andromeda')).toBe('Personalize · Help · Andromeda')
  })

  it('falls back to the app name and skips empty parts', () => {
    expect(formatDocumentTitle(null, 'Andromeda')).toBe('Andromeda')
    expect(formatDocumentTitle(['', '  ', 'Help'], 'Andromeda')).toBe('Help · Andromeda')
  })
})

describe('useDocumentTitle', () => {
  beforeEach(() => setDocumentAppName('Andromeda'))
  afterEach(() => {
    document.title = ''
  })

  it('titles the tab while mounted and restores the app name on unmount', () => {
    const { unmount } = render(<Titled title="Sign in" />)
    expect(document.title).toBe('Sign in · Andromeda')
    unmount()
    expect(document.title).toBe('Andromeda')
  })

  it('lets a page title win over the shell fallback, whatever the mount order', () => {
    const { unmount } = render(
      <>
        <Titled title="Article" />
        <Titled title="Reports" fallback />
      </>,
    )
    expect(document.title).toBe('Article · Andromeda')
    unmount()
    render(<Titled title="Reports" fallback />)
    expect(document.title).toBe('Reports · Andromeda')
  })

  it('follows title changes and nested titles', () => {
    function Changing() {
      const [title, setTitle] = useState<readonly string[]>(['First', 'Help'])
      return (
        <>
          <Titled title={title} />
          <button type="button" onClick={() => setTitle(['Second', 'Help'])}>
            change
          </button>
        </>
      )
    }
    const { getByRole } = render(<Changing />)
    expect(document.title).toBe('First · Help · Andromeda')
    act(() => getByRole('button').click())
    expect(document.title).toBe('Second · Help · Andromeda')
  })

  it('updates when the app name arrives later', () => {
    setDocumentAppName('')
    render(<Titled title="Welcome" />)
    expect(document.title).toBe('Welcome')
    act(() => setDocumentAppName('Andromeda'))
    expect(document.title).toBe('Welcome · Andromeda')
  })
})
