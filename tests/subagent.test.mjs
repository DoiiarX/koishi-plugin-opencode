import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { SubagentSessionTracker } from '../src/subagent.ts'

describe('SubagentSessionTracker (#14)', () => {
  it('resolves direct active session with isSubagent=false', () => {
    const tracker = new SubagentSessionTracker()
    const active = new Map([
      ['ch-1', { sessionId: 'sess-root', lastActivity: 1000, status: 'busy' }],
    ])
    const found = tracker.resolveActiveSession(active, 'sess-root')
    assert.ok(found)
    assert.equal(found.key, 'ch-1')
    assert.equal(found.isSubagent, false)
  })

  it('resolves direct and nested subagent sessions to parent active session with isSubagent=true', () => {
    const tracker = new SubagentSessionTracker()
    const active = new Map([
      ['ch-1', { sessionId: 'sess-root', lastActivity: 1000, status: 'busy' }],
    ])
    tracker.registerChildSession('sess-sub-1', 'sess-root')
    tracker.registerChildSession('sess-sub-2', 'sess-sub-1')

    const sub1 = tracker.resolveActiveSession(active, 'sess-sub-1')
    assert.ok(sub1)
    assert.equal(sub1.key, 'ch-1')
    assert.equal(sub1.isSubagent, true)

    const sub2 = tracker.resolveActiveSession(active, 'sess-sub-2')
    assert.ok(sub2)
    assert.equal(sub2.key, 'ch-1')
    assert.equal(sub2.isSubagent, true)
  })

  it('guards against cycles and cleans up when parent or child is unregistered', () => {
    const tracker = new SubagentSessionTracker()
    const active = new Map([
      ['ch-1', { sessionId: 'sess-root', lastActivity: 1000, status: 'busy' }],
    ])
    tracker.registerChildSession('sess-a', 'sess-b')
    tracker.registerChildSession('sess-b', 'sess-a')
    assert.equal(tracker.resolveActiveSession(active, 'sess-a'), undefined)

    tracker.registerChildSession('sess-child', 'sess-root')
    tracker.cleanupForParent('sess-root')
    assert.equal(tracker.resolveActiveSession(active, 'sess-child'), undefined)
  })

  it('subagent activity refreshes parent lastActivity without marking parent idle', () => {
    const tracker = new SubagentSessionTracker()
    const parentState = { sessionId: 'sess-root', lastActivity: 1000, status: 'busy' }
    const active = new Map([['ch-1', parentState]])
    tracker.registerChildSession('sess-sub', 'sess-root')

    const touched = tracker.touchParentActivity(active, 'sess-sub', 5000)
    assert.ok(touched)
    assert.equal(touched.isSubagent, true)
    assert.equal(parentState.lastActivity, 5000)
    assert.equal(parentState.status, 'busy')
  })
})
