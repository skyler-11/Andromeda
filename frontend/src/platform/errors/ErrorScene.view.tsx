import { useId, type CSSProperties, type ReactNode } from 'react'

import { cn } from '@/platform/ui'

import type { SceneKind } from './scenes'

/**
 * Decorative space scenes for the error, maintenance and startup pages. Pure inline SVG painted
 * with the theme's semantic colours, so they follow light/dark mode and the personal accent, need
 * no assets (CSP) and stand still under reduced motion (motion.css). Hidden from assistive
 * technology: the page heading says the same in words.
 */

const C = {
  accent: 'var(--app-accent)',
  gold: 'var(--app-gold)',
  muted: 'var(--app-fg-muted)',
  line: 'var(--app-border-strong)',
  body: 'var(--app-surface-raised)',
  danger: 'var(--app-danger-soft-fg)',
  warning: 'var(--app-warning-soft-fg)',
} as const

// SVG children rotate and scale around their own centre, or around a point of the drawing.
const ownCentre: CSSProperties = { transformBox: 'fill-box', transformOrigin: 'center' }
const around = (x: number, y: number): CSSProperties => ({ transformBox: 'view-box', transformOrigin: `${x}px ${y}px` })
const delayed = (seconds: number, style?: CSSProperties): CSSProperties => ({ ...style, animationDelay: `${seconds}s` })

const STARS: readonly (readonly [number, number, number])[] = [
  [22, 26, 1.4], [58, 150, 1], [92, 18, 1.1], [276, 22, 1.5], [300, 96, 1], [246, 160, 1.3],
  [18, 96, 1], [128, 170, 0.9], [206, 14, 1], [312, 150, 1.1], [40, 60, 0.8], [284, 58, 0.9],
]

function Sparkle({ x, y, size = 5, delay = 0 }: { x: number; y: number; size?: number; delay?: number }) {
  const s = size
  return (
    <path
      d={`M${x} ${y - s} L${x + s * 0.3} ${y - s * 0.3} L${x + s} ${y} L${x + s * 0.3} ${y + s * 0.3} L${x} ${y + s} L${x - s * 0.3} ${y + s * 0.3} L${x - s} ${y} L${x - s * 0.3} ${y - s * 0.3}Z`}
      fill={C.gold}
      className="motion-safe:animate-twinkle"
      style={delayed(delay, ownCentre)}
    />
  )
}

function Sky({ glowId }: { glowId: string }) {
  return (
    <>
      <defs>
        <radialGradient id={glowId}>
          <stop offset="0" stopColor="var(--app-glow)" stopOpacity="1" />
          <stop offset="1" stopColor="var(--app-glow)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="160" cy="92" rx="150" ry="92" fill={`url(#${glowId})`} />
      <g fill={C.muted} opacity="0.7">
        {STARS.map(([x, y, r], index) => (
          <circle key={index} cx={x} cy={y} r={r} className="motion-safe:animate-twinkle" style={delayed((index * 0.7) % 4)} />
        ))}
      </g>
      <Sparkle x={262} y={40} delay={1.2} />
      <Sparkle x={48} y={128} size={4} delay={2.6} />
    </>
  )
}

// Craters as [dx, dy, radius] in planet radii; each stays inside the disc.
const CRATERS: readonly (readonly [number, number, number])[] = [
  [-0.41, -0.29, 0.21], [0.35, 0.35, 0.26], [0.41, -0.47, 0.12], [-0.47, 0.47, 0.1], [0.78, -0.06, 0.09],
]

/** A cratered moon, lit from the upper left so it reads as a sphere at any size. */
function Planet({ x, y, r, gradientId }: { x: number; y: number; r: number; gradientId: string }) {
  const shadeId = `${gradientId}-shade`
  return (
    <>
      <defs>
        <radialGradient id={gradientId} cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor={C.accent} stopOpacity="0.1" />
          <stop offset="0.4" stopColor={C.accent} stopOpacity="0.35" />
          <stop offset="1" stopColor={C.accent} stopOpacity="0.7" />
        </radialGradient>
        <radialGradient id={shadeId} cx="0.3" cy="0.25" r="0.95">
          <stop offset="0.55" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.35" />
        </radialGradient>
      </defs>
      <circle cx={x} cy={y} r={r} fill={C.body} />
      <circle cx={x} cy={y} r={r} fill={`url(#${gradientId})`} />
      <g fill={C.accent} fillOpacity="0.3" stroke={C.line} strokeOpacity="0.45">
        {CRATERS.map(([dx, dy, size], index) => (
          <circle key={index} cx={x + dx * r} cy={y + dy * r} r={size * r} />
        ))}
      </g>
      <circle cx={x} cy={y} r={r} fill={`url(#${shadeId})`} stroke={C.line} strokeOpacity="0.5" />
    </>
  )
}

function Satellite({ tilt = 0, panelColor = C.accent, broken = false }: { tilt?: number; panelColor?: string; broken?: boolean }) {
  return (
    <g transform={`rotate(${tilt})`}>
      <rect x="-28" y="-7" width="20" height="14" rx="1.5" fill={panelColor} fillOpacity="0.75" stroke={C.line} />
      <path d="M-24 -7 v14 M-18 -7 v14 M-12 -7 v14" stroke={C.body} strokeOpacity="0.6" />
      {!broken && (
        <>
          <rect x="8" y="-7" width="20" height="14" rx="1.5" fill={panelColor} fillOpacity="0.75" stroke={C.line} />
          <path d="M12 -7 v14 M18 -7 v14 M24 -7 v14" stroke={C.body} strokeOpacity="0.6" />
        </>
      )}
      <rect x="-8" y="-10" width="16" height="20" rx="3" fill={C.body} stroke={C.line} />
      <circle cx="0" cy="-2" r="3" fill={C.gold} />
      <path d="M0 -10 v-8" stroke={C.line} />
      <circle cx="0" cy="-19" r="2" fill={C.gold} />
    </g>
  )
}

function Lost({ ids }: { ids: SceneIds }) {
  return (
    <>
      <ellipse cx="160" cy="96" rx="104" ry="34" fill="none" stroke={C.line} strokeOpacity="0.6" strokeDasharray="3 7" transform="rotate(-10 160 96)" />
      <Planet x={160} y={96} r={30} gradientId={ids.planet} />
      {/* The empty spot on the orbit where the page should have been. */}
      <circle cx="66" cy="112" r="11" fill="none" stroke={C.accent} strokeDasharray="3 4" className="motion-safe:animate-twinkle" />
      <text x="66" y="117" textAnchor="middle" fontSize="13" fontWeight="600" fill={C.accent}>?</text>
      {/* A star drifting off course, trailing light. */}
      <g className="motion-safe:animate-sway" style={around(250, 70)}>
        <path d="M206 98 Q228 82 246 72" stroke={C.gold} strokeOpacity="0.45" strokeWidth="3" strokeLinecap="round" fill="none" />
        <Sparkle x={250} y={70} size={9} />
      </g>
    </>
  )
}

function Locked({ ids }: { ids: SceneIds }) {
  return (
    <>
      <Planet x={64} y={140} r={18} gradientId={ids.planet} />
      {[0, 1].map((ring) => (
        <circle key={ring} cx="160" cy="88" r="58" fill="none" stroke={C.accent} strokeOpacity="0.5" className="motion-safe:animate-beacon" style={delayed(ring * 1.5, around(160, 88))} />
      ))}
      <circle cx="160" cy="88" r="46" fill="none" stroke={C.line} strokeOpacity="0.5" strokeDasharray="2 6" />
      {/* A sealed gate: an arch with a keyhole. */}
      <path d="M132 124 V82 a28 28 0 0 1 56 0 V124 Z" fill={C.body} stroke={C.line} strokeWidth="1.5" />
      <path d="M140 124 V84 a20 20 0 0 1 40 0 V124" fill="none" stroke={C.accent} strokeOpacity="0.4" />
      <circle cx="160" cy="92" r="6" fill={C.gold} />
      <path d="M157 96 h6 l2 14 h-10 Z" fill={C.gold} />
      <path d="M124 124 h72" stroke={C.line} strokeWidth="2" strokeLinecap="round" />
    </>
  )
}

function Broken({ ids }: { ids: SceneIds }) {
  return (
    <>
      <Planet x={258} y={140} r={22} gradientId={ids.planet} />
      <g transform="translate(150 86)">
        <g className="motion-safe:animate-sway" style={ownCentre}>
          <Satellite tilt={-14} broken />
        </g>
      </g>
      {/* The panel that came off, drifting away. */}
      <g transform="translate(214 58) rotate(28)">
        <g className="motion-safe:animate-float-md" style={ownCentre}>
          <rect x="-10" y="-7" width="20" height="14" rx="1.5" fill={C.accent} fillOpacity="0.75" stroke={C.line} />
          <path d="M-6 -7 v14 M0 -7 v14 M6 -7 v14" stroke={C.body} strokeOpacity="0.6" />
        </g>
      </g>
      {(
        [
          [178, 74, 0],
          [186, 92, 0.9],
          [172, 104, 1.8],
        ] as const
      ).map(([x, y, delay]) => (
        <path key={delay} d={`M${x} ${y} l4 -4 M${x} ${y} l5 1 M${x} ${y} l2 5`} stroke={C.danger} strokeWidth="1.5" strokeLinecap="round" className="motion-safe:animate-twinkle" style={delayed(delay)} />
      ))}
    </>
  )
}

function Offline({ ids }: { ids: SceneIds }) {
  return (
    <>
      <Planet x={160} y={210} r={92} gradientId={ids.planet} />
      {/* A ground station calling, and a satellite that has not answered yet. */}
      <g transform="translate(118 118) scale(1.7)">
        <path d="M-4 0 L0 -10 L4 0 Z" fill={C.line} />
        <path d="M-14 -16 a16 16 0 0 0 24 10 Z" fill={C.body} stroke={C.line} transform="rotate(-30)" />
        <circle cx="-2" cy="-18" r="2" fill={C.gold} />
      </g>
      {[0, 1, 2].map((wave) => (
        <path
          key={wave}
          d="M128 96 a24 24 0 0 1 24 -24"
          fill="none"
          stroke={C.warning}
          strokeWidth="2"
          strokeLinecap="round"
          className="motion-safe:animate-beacon"
          style={delayed(wave, around(118, 100))}
        />
      ))}
      <g transform="translate(222 52)">
        <g className="motion-safe:animate-float-sm" style={ownCentre}>
          <Satellite tilt={12} panelColor={C.muted} />
        </g>
      </g>
    </>
  )
}

function Maintenance({ ids }: { ids: SceneIds }) {
  return (
    <>
      <Planet x={160} y={92} r={28} gradientId={ids.planet} />
      <ellipse cx="160" cy="92" rx="70" ry="70" fill="none" stroke={C.line} strokeOpacity="0.45" strokeDasharray="2 7" />
      {/* A service drone circling the planet, with its tool. */}
      <g className="motion-safe:animate-revolve" style={around(160, 92)}>
        <g transform="translate(160 22)">
          <circle r="9" fill={C.body} stroke={C.line} />
          <circle r="3" fill={C.gold} />
          <path d="M9 0 h8 m0 -4 v8" stroke={C.warning} strokeWidth="2" strokeLinecap="round" />
        </g>
      </g>
      {/* Scaffolding on the planet. */}
      <path d="M140 118 V100 h40 V118 M150 100 V118 M160 100 V118 M170 100 V118 M140 109 h40" stroke={C.gold} strokeOpacity="0.85" strokeWidth="1.5" fill="none" />
    </>
  )
}

type SceneIds = { planet: string }

const SCENES: Record<SceneKind, (props: { ids: SceneIds }) => ReactNode> = {
  lost: Lost,
  locked: Locked,
  broken: Broken,
  offline: Offline,
  maintenance: Maintenance,
}

export function ErrorScene({ kind, className }: { kind: SceneKind; className?: string }) {
  // Gradient ids must be unique on the page (the gallery shows several scenes) and safe in url(#…).
  const id = `scene-${useId().replace(/[^\w-]/g, '')}`
  const Scene = SCENES[kind]
  return (
    <svg
      viewBox="0 0 320 184"
      aria-hidden="true"
      focusable="false"
      data-scene={kind}
      className={cn('h-auto w-full max-w-xs', className)}
    >
      <Sky glowId={`${id}-glow`} />
      <Scene ids={{ planet: `${id}-planet` }} />
    </svg>
  )
}
