import { fireEvent, render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { BRAND_MARK_SRC, BrandMark } from './BrandMark.view'

describe('BrandMark', () => {
  it('shows the app icon, falling back to the monogram when the file is missing', () => {
    const { container } = render(<BrandMark name="Sample App" />)
    const icon = container.querySelector('img')
    expect(icon).toHaveAttribute('src', BRAND_MARK_SRC)

    fireEvent.error(icon as HTMLImageElement)

    expect(container.querySelector('img')).toBeNull()
    expect(container).toHaveTextContent('SA')
  })
})
