export interface ActiveSessionLike {
  sessionId: string
  lastActivity?: number
}

export interface ResolvedActiveSession<T extends ActiveSessionLike> {
  key: string
  state: T
  isSubagent: boolean
}

/**
 * Tracks OpenCode subagent (child) sessions via `info.parentID` so that events
 * emitted for child sessions can be mapped back to their active root session
 * (keeping `lastActivity` fresh and avoiding false "No active session" / timeout errors).
 */
export class SubagentSessionTracker {
  private readonly childToParent = new Map<string, string>()

  registerChildSession(childId?: string, parentId?: string): void {
    if (!childId || !parentId || childId === parentId) return
    this.childToParent.set(childId, parentId)
  }

  unregisterSession(sessionId?: string): void {
    if (!sessionId) return
    this.childToParent.delete(sessionId)
  }

  cleanupForParent(rootSessionId?: string): void {
    if (!rootSessionId) return
    // Remove all descendants whose ancestor chain reaches rootSessionId
    const toDelete: string[] = []
    for (const childId of this.childToParent.keys()) {
      const visited = new Set<string>([childId])
      let cursor = this.childToParent.get(childId)
      while (cursor) {
        if (cursor === rootSessionId) {
          toDelete.push(childId)
          break
        }
        if (visited.has(cursor)) break
        visited.add(cursor)
        cursor = this.childToParent.get(cursor)
      }
    }
    for (const id of toDelete) {
      this.childToParent.delete(id)
    }
  }

  resolveActiveSession<T extends ActiveSessionLike>(
    activeSessions: Map<string, T>,
    sessionId?: string,
  ): ResolvedActiveSession<T> | undefined {
    if (!sessionId) return undefined

    // Direct match first
    for (const [key, state] of Array.from(activeSessions.entries())) {
      if (state.sessionId === sessionId) {
        return { key, state, isSubagent: false }
      }
    }

    // Walk up parentID chain (supports nested subagents, guards against cycles)
    const visited = new Set<string>([sessionId])
    let cursor = this.childToParent.get(sessionId)
    while (cursor) {
      if (visited.has(cursor)) return undefined
      visited.add(cursor)
      for (const [key, state] of Array.from(activeSessions.entries())) {
        if (state.sessionId === cursor) {
          return { key, state, isSubagent: true }
        }
      }
      cursor = this.childToParent.get(cursor)
    }

    return undefined
  }

  touchParentActivity<T extends ActiveSessionLike>(
    activeSessions: Map<string, T>,
    sessionId?: string,
    now: number = Date.now(),
  ): ResolvedActiveSession<T> | undefined {
    const resolved = this.resolveActiveSession(activeSessions, sessionId)
    if (resolved) {
      resolved.state.lastActivity = now
    }
    return resolved
  }
}
