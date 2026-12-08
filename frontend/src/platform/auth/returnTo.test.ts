import { describe, expect, it } from 'vitest'

import { safeReturnTo } from './returnTo'

const ORIGIN = 'https://app.example.test'

describe('safe return-to after sign-in', () => {
  it.each([
    ['/admin/users', '/admin/users'],
    ['/admin/users?page=2&search=al', '/admin/users?page=2&search=al'],
    ['/help#sessions', '/help#sessions'],
    ['/', '/'],
    ['/a/../b', '/b'],
  ])('keeps the same-origin path %s', (value, expected) => {
    expect(safeReturnTo(value, ORIGIN)).toBe(expected)
  })

  it.each([
    '//evil.example',
    '//evil.example/path',
    '/\\evil.example',
    '\\\\evil.example',
    '/\t/evil.example',
    '/\n/evil.example',
    '/\r\n/evil.example',
    ' /admin',
    '/admin users',
    'https://evil.example',
    'http://evil.example/admin',
    'javascript:alert(1)',
    'data:text/html,hi',
    'evil.example',
    'admin/users',
    '',
    `/${'a'.repeat(3000)}`,
  ])('rejects %j', (value) => {
    expect(safeReturnTo(value, ORIGIN)).toBe('/')
  })

  it('rejects anything that is not a string', () => {
    for (const value of [undefined, null, 42, { pathname: '//evil.example' }, ['/admin']]) {
      expect(safeReturnTo(value, ORIGIN)).toBe('/')
    }
  })
})
