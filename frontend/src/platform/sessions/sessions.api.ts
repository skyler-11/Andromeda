import { api, expectMessage, unwrap, unwrapWithMessage } from '@/platform/api/client'
import type { components } from '@/platform/api/schema.gen'

export type SessionInfo = components['schemas']['SessionInfo']
export type RevokeResult = { count: number; message: string }

async function revoked(call: Parameters<typeof unwrapWithMessage<components['schemas']['RevokedSessions']>>[0]): Promise<RevokeResult> {
  const { data, message } = await unwrapWithMessage(call)
  return { count: data.count, message }
}

/** The signed-in user's active sessions, most recently used first. */
export function listMySessions(signal: AbortSignal): Promise<SessionInfo[]> {
  return unwrap(api.GET('/api/v1/auth/sessions', { signal }))
}

/** Signs out one of the user's other sessions; 400 CURRENT_SESSION for the one in use. */
export function revokeMySession(sessionId: string): Promise<string> {
  return expectMessage(api.DELETE('/api/v1/auth/sessions/{session_id}', { params: { path: { session_id: sessionId } } }))
}

export function revokeMyOtherSessions(): Promise<RevokeResult> {
  return revoked(api.POST('/api/v1/auth/sessions/revoke-others'))
}

/** An administrator's view of one user's sessions (same scope rules as other user actions). */
export function listUserSessions(userId: number, signal: AbortSignal): Promise<SessionInfo[]> {
  return unwrap(api.GET('/api/v1/admin/users/{user_id}/sessions', { params: { path: { user_id: userId } }, signal }))
}

export function revokeUserSessions(userId: number): Promise<RevokeResult> {
  return revoked(api.POST('/api/v1/admin/users/{user_id}/sessions/revoke', { params: { path: { user_id: userId } } }))
}
