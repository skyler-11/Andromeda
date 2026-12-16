import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

// The motion system is plain CSS, so these tests read it as text, like contrast.test.ts.
const css = readFileSync(resolve('src/platform/ui/theme/motion.css'), 'utf8')
// The global reduced-motion block is the last one (the press utility has its own, earlier).
const reducedStart = css.lastIndexOf('@media (prefers-reduced-motion: reduce)')
const motion = css.slice(0, reducedStart)
const reduced = css.slice(reducedStart)

/** `--animate-name: keyframe duration easing … iterations` → { name, keyframe, value }. */
const animations = [...motion.matchAll(/--animate-([\w-]+):\s*([\w-]+)([^;]*);/g)].map(([, name, keyframe, rest]) => ({
  name: name!,
  keyframe: keyframe!,
  value: `${keyframe!}${rest!}`,
}))

/** Each @keyframes block's body, by name. */
function keyframeBodies(source: string): Map<string, string> {
  const bodies = new Map<string, string>()
  for (const match of source.matchAll(/@keyframes ([\w-]+)\s*\{/g)) {
    let depth = 1
    let index = match.index + match[0].length
    while (depth > 0 && index < source.length) {
      if (source[index] === '{') depth += 1
      if (source[index] === '}') depth -= 1
      index += 1
    }
    bodies.set(match[1]!, source.slice(match.index + match[0].length, index - 1))
  }
  return bodies
}
const keyframes = keyframeBodies(motion)

/** The class names listed in the reduced-motion rule whose declarations contain `marker`. */
function reducedGroup(marker: string): Set<string> {
  const rule = [...reduced.matchAll(/((?:\s*\.animate-[\w-]+,?)+)\s*\{([^}]*)\}/g)].find(([, , body]) => body!.includes(marker))
  return new Set([...(rule?.[1] ?? '').matchAll(/\.animate-([\w-]+)/g)].map(([, name]) => name!))
}

// Loaders and the slow hero and error-scene decorations may repeat; nothing else does.
const MAY_REPEAT = new Set(['spin-slow', 'dot-bounce', 'dot-pulse', 'shimmer', 'indeterminate', 'float-sm', 'float-md', 'float-lg', 'aurora', 'gradient-shift', 'orbit', 'twinkle', 'sway', 'beacon', 'revolve'])
// Compositor-friendly properties, plus the documented exceptions (shimmer/aurora backgrounds, stroke drawing, accordion height).
const ALLOWED_PROPERTIES = new Set(['opacity', 'transform', 'background-position', 'stroke-dasharray', 'stroke-dashoffset', 'height'])

describe('motion tokens', () => {
  it('defines the duration scale and the easings', () => {
    for (const name of ['instant', 'fast', 'standard', 'base', 'enter', 'exit', 'slow', 'slower']) {
      expect(css).toMatch(new RegExp(`--motion-${name}:`))
    }
    for (const name of ['standard', 'enter', 'exit', 'spring']) expect(css).toMatch(new RegExp(`--ease-${name}:`))
  })

  it('covers every category of the motion system', () => {
    const names = new Set(animations.map((animation) => animation.name))
    const expected = [
      ['fade-in', 'fade-out', 'fade-up', 'fade-down', 'fade-left', 'fade-right', 'scale-in', 'scale-out', 'page-in', 'page-out'],
      ['slide-in-top', 'slide-in-bottom', 'slide-in-left', 'slide-in-right'],
      ['list-item-in', 'row-enter'],
      ['shake', 'headshake', 'wobble', 'soft-pulse', 'soft-ping', 'heartbeat', 'attention'],
      ['spin-slow', 'dot-bounce', 'dot-pulse', 'shimmer', 'indeterminate', 'progress-fill'],
      ['bar-grow', 'draw-in', 'check-draw'],
      ['dialog-in', 'dialog-out', 'toast-in', 'toast-out', 'toast-in-right', 'toast-in-left', 'toast-in-down', 'accordion-down', 'accordion-up'],
      ['float-sm', 'float-md', 'float-lg', 'aurora', 'gradient-shift', 'orbit'],
    ].flat()
    expect(expected.filter((name) => !names.has(name))).toEqual([])
  })

  it('gives every --animate-* utility a keyframe', () => {
    expect(animations.length).toBeGreaterThan(40)
    expect(animations.filter((animation) => !keyframes.has(animation.keyframe)).map((animation) => animation.name)).toEqual([])
  })

  it('animates only transform and opacity, apart from the documented exceptions', () => {
    const offending = [...keyframes].flatMap(([name, body]) =>
      [...body.matchAll(/([\w-]+)\s*:/g)].map(([, property]) => property!).filter((property) => !ALLOWED_PROPERTIES.has(property)).map((property) => `${name}: ${property}`),
    )
    expect(offending).toEqual([])
    const heights = [...keyframes].filter(([, body]) => /\bheight\s*:/.test(body)).map(([name]) => name)
    expect(heights.sort()).toEqual(['accordion-down', 'accordion-up'])
  })

  it('repeats only loaders and hero decorations', () => {
    const repeating = animations.filter((animation) => /\binfinite\b/.test(animation.value)).map((animation) => animation.name)
    expect(repeating.filter((name) => !MAY_REPEAT.has(name))).toEqual([])
  })

  it('staggers per item, capped at 12 steps', () => {
    // A var() inside an --animate-* token resolves once on :root, so the index must not appear there.
    expect(animations.filter((animation) => animation.value.includes('--stagger-index')).map((animation) => animation.name)).toEqual([])
    expect(css).toMatch(
      /\[style\*='--stagger-index'\]\s*\{\s*animation-delay: calc\(min\(var\(--stagger-index, 0\), 12\) \* var\(--stagger-step\)\);/,
    )
  })

  it('pauses every animation while the tab is hidden', () => {
    expect(css).toMatch(/html\[data-page-hidden\] \*[^{]*\{\s*animation-play-state: paused !important;/)
  })
})

describe('reduced motion', () => {
  it('finishes transitions at once and stops repeats for everything', () => {
    expect(reduced).toMatch(/\*,\s*::before,\s*::after\s*\{[^}]*transition-duration: 0\.01ms !important/)
    expect(reduced).toMatch(/animation-iteration-count: 1 !important/)
  })

  it('turns every animation into a short fade or switches it off', () => {
    const fadeIn = reducedGroup('animation-name: fade-in')
    const fadeOut = reducedGroup('animation-name: fade-out')
    const off = reducedGroup('animation: none')
    const unhandled = animations.map((animation) => animation.name).filter((name) => !fadeIn.has(name) && !fadeOut.has(name) && !off.has(name))
    expect(unhandled).toEqual([])
    // Each animation is in exactly one group.
    expect(fadeIn.size + fadeOut.size + off.size).toBe(animations.length)
  })

  it('turns entrances into fades in and exits into fades out', () => {
    const fadeIn = reducedGroup('animation-name: fade-in')
    const fadeOut = reducedGroup('animation-name: fade-out')
    for (const name of ['page-in', 'row-enter', 'list-item-in', 'dialog-in', 'toast-in', 'scale-in']) expect(fadeIn.has(name)).toBe(true)
    for (const name of ['page-out', 'dialog-out', 'toast-out', 'scale-out']) expect(fadeOut.has(name)).toBe(true)
  })

  it('stops loaders, feedback and decorations', () => {
    const off = reducedGroup('animation: none')
    for (const name of ['shimmer', 'shake', 'aurora', 'float-md', 'orbit', 'spin-slow']) expect(off.has(name)).toBe(true)
  })

  it('keeps the press feedback still', () => {
    expect(css).toMatch(/@utility press \{[\s\S]*?prefers-reduced-motion: reduce[\s\S]*?transform: none/)
  })
})

describe('stylesheet wiring', () => {
  it('is imported after the tokens', () => {
    const index = readFileSync(resolve('src/index.css'), 'utf8')
    expect(index.indexOf("theme/motion.css'")).toBeGreaterThan(index.indexOf("theme/tokens.css'"))
  })
})
