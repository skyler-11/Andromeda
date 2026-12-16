import { ArrowPathIcon } from '@heroicons/react/20/solid'
import { useState } from 'react'

import { Button } from '@/platform/ui/core/Button.view'
import { Card } from '@/platform/ui/core/Card.view'
import { staggerStyle } from '@/platform/ui/motion'
import { useCountUp } from '@/platform/ui/motion.hook'

import { GallerySection } from './samples.view'

// Full class names, so Tailwind finds them in the source.
const GROUPS: { title: string; note: string; items: { name: string; className: string }[] }[] = [
  {
    title: 'Enter and exit',
    note: 'Things appearing use enter (decelerate); leaving uses exit (accelerate) and is quicker.',
    items: [
      { name: 'fade-in', className: 'animate-fade-in' },
      { name: 'fade-up', className: 'animate-fade-up' },
      { name: 'fade-down', className: 'animate-fade-down' },
      { name: 'fade-left', className: 'animate-fade-left' },
      { name: 'fade-right', className: 'animate-fade-right' },
      { name: 'scale-in', className: 'animate-scale-in' },
      { name: 'scale-out', className: 'animate-scale-out' },
      { name: 'fade-out', className: 'animate-fade-out' },
      { name: 'page-in', className: 'animate-page-in' },
      { name: 'page-out', className: 'animate-page-out' },
      { name: 'rise', className: 'animate-rise' },
      { name: 'slide-in-top', className: 'animate-slide-in-top' },
      { name: 'slide-in-bottom', className: 'animate-slide-in-bottom' },
      { name: 'slide-in-left', className: 'animate-slide-in-left' },
      { name: 'slide-in-right', className: 'animate-slide-in-right' },
    ],
  },
  {
    title: 'Feedback',
    note: 'Once per event: an error shakes, something new asks for attention.',
    items: [
      { name: 'shake', className: 'animate-shake' },
      { name: 'headshake', className: 'animate-headshake' },
      { name: 'wobble', className: 'animate-wobble' },
      { name: 'heartbeat', className: 'animate-heartbeat' },
      { name: 'attention', className: 'animate-attention' },
      { name: 'soft-pulse', className: 'animate-soft-pulse' },
    ],
  },
  {
    title: 'Overlays',
    note: 'Dialogs and menus spring in and leave quickly (motion-pop); toasts slide from their edge.',
    items: [
      { name: 'dialog-in', className: 'animate-dialog-in' },
      { name: 'dialog-out', className: 'animate-dialog-out' },
      { name: 'toast-in', className: 'animate-toast-in' },
      { name: 'toast-in-right', className: 'animate-toast-in-right' },
      { name: 'toast-in-left', className: 'animate-toast-in-left' },
      { name: 'toast-in-down', className: 'animate-toast-in-down' },
    ],
  },
]

const BOX = 'flex h-16 items-center justify-center overflow-hidden rounded-md border border-border bg-surface-muted'
const SHAPE = 'rounded-sm border border-accent-hairline bg-accent-quiet px-2 py-1 font-mono text-xs text-accent'

function CountUpDemo() {
  const value = useCountUp(1280)
  return <span className="font-display text-2xl font-bold text-fg tabular-nums">{value.toLocaleString()}</span>
}

function Samples() {
  return (
    <div className="space-y-section">
      {GROUPS.map((group) => (
        <GallerySection key={group.title} title={group.title}>
          <p className="text-sm text-fg-muted">{group.note}</p>
          <div className="grid grid-cols-2 gap-item sm:grid-cols-3 lg:grid-cols-5">
            {group.items.map((item) => (
              <div key={item.name} className={BOX}>
                <span className={`${SHAPE} ${item.className}`}>{item.name}</span>
              </div>
            ))}
          </div>
        </GallerySection>
      ))}

      <GallerySection title="Lists">
        <p className="text-sm text-fg-muted">Items set --stagger-index; the delay stops growing after 12. Tables stagger their first rows once.</p>
        <ul className="grid gap-1 sm:max-w-sm">
          {['First', 'Second', 'Third', 'Fourth', 'Fifth'].map((label, index) => (
            <li key={label} style={staggerStyle(index)} className="animate-list-item-in rounded-sm border border-border bg-surface px-3 py-1.5 text-sm text-fg">
              {label}
            </li>
          ))}
        </ul>
      </GallerySection>

      <GallerySection title="Loading">
        <p className="text-sm text-fg-muted">Only loaders repeat; all animations pause in hidden tabs.</p>
        <div className="grid grid-cols-2 gap-item sm:grid-cols-3 lg:grid-cols-5">
          <div className={BOX}>
            <span className="h-3 w-3/4 rounded-sm skeleton-shimmer animate-shimmer" />
          </div>
          <div className={BOX}>
            <span className="flex gap-1">
              {[0, 1, 2].map((index) => (
                <span key={index} className="size-2 animate-dot-bounce rounded-full bg-accent" style={{ animationDelay: `${index * 150}ms` }} />
              ))}
            </span>
          </div>
          <div className={BOX}>
            <span className="flex gap-1">
              {[0, 1, 2].map((index) => (
                <span key={index} className="size-2 animate-dot-pulse rounded-full bg-accent" style={{ animationDelay: `${index * 150}ms` }} />
              ))}
            </span>
          </div>
          <div className={BOX}>
            <span className="relative h-1.5 w-3/4 overflow-hidden rounded-full bg-border">
              <span className="absolute inset-y-0 left-0 w-2/5 animate-indeterminate rounded-full bg-accent" />
            </span>
          </div>
          <div className={BOX}>
            <span className="h-1.5 w-3/4 overflow-hidden rounded-full bg-border">
              <span className="block h-full w-3/5 origin-left animate-progress-fill rounded-full bg-accent" />
            </span>
          </div>
          <div className={BOX}>
            <span className="size-6 animate-spin-slow rounded-full border-2 border-border border-t-accent" />
          </div>
        </div>
      </GallerySection>

      <GallerySection title="Data">
        <p className="text-sm text-fg-muted">Bars grow from their baseline, strokes draw (pathLength=&quot;1&quot;), numbers count up once.</p>
        <div className="grid grid-cols-2 gap-item sm:grid-cols-4">
          <div className={`${BOX} items-end gap-1.5 pb-2`}>
            {[40, 70, 55, 90, 65].map((height, index) => (
              <span key={index} style={{ ...staggerStyle(index), height: `${height}%` }} className="w-3 origin-bottom animate-bar-grow rounded-t-sm bg-accent" />
            ))}
          </div>
          <div className={BOX}>
            <svg viewBox="0 0 60 24" className="h-8 w-24 text-accent" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path pathLength={1} className="animate-draw-in" d="M2 20 L14 10 L26 14 L38 4 L50 9 L58 2" />
            </svg>
          </div>
          <div className={BOX}>
            <svg viewBox="0 0 24 24" className="size-8 text-success-soft-fg" fill="none" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
              <path pathLength={1} className="animate-check-draw" strokeLinecap="round" strokeLinejoin="round" d="M5 12.5 L10 17.5 L19 7" />
            </svg>
          </div>
          <div className={BOX}>
            <CountUpDemo />
          </div>
        </div>
      </GallerySection>

      <GallerySection title="Decorative">
        <p className="text-sm text-fg-muted">Hero backgrounds and error-page scenes only: slow, faint, off under reduced motion.</p>
        <div className="grid grid-cols-2 gap-item sm:grid-cols-3 lg:grid-cols-6">
          {['animate-float-sm', 'animate-float-md', 'animate-float-lg', 'animate-twinkle', 'animate-sway', 'animate-revolve'].map((className) => (
            <div key={className} className={BOX}>
              <span className={`${SHAPE} ${className}`}>{className.replace('animate-', '')}</span>
            </div>
          ))}
          <div className={BOX}>
            <span className="relative flex size-8 items-center justify-center">
              <span className="absolute inset-0 animate-beacon rounded-full border-2 border-accent" />
              <span className="text-xs text-fg">beacon</span>
            </span>
          </div>
          <div className={`${BOX} relative isolate hero-glow`}>
            <span className="hero-aurora animate-aurora" />
            <span className="text-xs text-fg">aurora</span>
          </div>
          <div className={`${BOX} bg-[linear-gradient(90deg,var(--app-glow),transparent,var(--app-glow))] bg-[length:200%_100%] animate-gradient-shift`}>
            <span className="text-xs text-fg">gradient-shift</span>
          </div>
          <div className={BOX}>
            <span className="relative flex size-2 items-center justify-center">
              <span className="absolute size-2 animate-orbit rounded-full bg-gold [--orbit-radius:1.25rem]" />
            </span>
          </div>
        </div>
      </GallerySection>
    </div>
  )
}

/** Every animation utility of motion.css, with a button to play them again. */
export function MotionSamples() {
  const [round, setRound] = useState(0)
  return (
    <Card className="space-y-section p-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-section text-fg">Motion</h2>
          <p className="text-sm text-fg-muted">The animate-* utilities of motion.css. Under reduced motion they fade or stand still.</p>
        </div>
        <Button variant="outline" size="sm" icon={ArrowPathIcon} onClick={() => setRound((value) => value + 1)}>
          Replay
        </Button>
      </div>
      <Samples key={round} />
    </Card>
  )
}
