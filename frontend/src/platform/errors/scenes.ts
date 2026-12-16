/** The decorative scenes of ErrorScene.view.tsx, one per kind of trouble. */
export const SCENE_KINDS = ['lost', 'locked', 'broken', 'offline', 'maintenance'] as const

export type SceneKind = (typeof SCENE_KINDS)[number]
