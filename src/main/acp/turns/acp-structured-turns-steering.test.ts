import { expect, it, vi } from 'vitest'
import { createStructuredAgentSessionLogger } from '../../native-chat/agent-session-wire/host/structured-agent-session-logger'
import type { ProviderTimelineEvent } from '../../native-chat/agent-session-timeline/provider-timeline-event'
import { ANTIGRAVITY_ACP_DIALECT } from '../acp-dialects/antigravity-dialect'
import { AcpStructuredLane } from '../journal/acp-structured-lane'
import { AcpStructuredTurns } from './acp-structured-turns'

const antigravityLane = (onInputAccepted = (_id: string) => {}, onAgentTurnEnded?: () => void) =>
  new AcpStructuredLane({
    sink: { tryAppendTransition: () => ({ accepted: true }) },
    sessionId: 'chat',
    providerSessionId: 'agy-session',
    agent: 'antigravity',
    agentName: 'Antigravity',
    generation: 'generation',
    dialect: ANTIGRAVITY_ACP_DIALECT,
    logger: createStructuredAgentSessionLogger(),
    onInputAccepted,
    onAgentTurnEnded,
    onFailed: expect.unreachable
  })

it('keeps held steers off a recycling child even on a late reply and withdraws them as notDelivered', async () => {
  vi.useFakeTimers()
  const lane = antigravityLane((id) => turns.accept(id))
  const first = Promise.withResolvers<{ stopReason: 'end_turn' }>()
  const prompt = vi.fn(() => first.promise)
  const settle = vi.fn()
  const onCancelTimeout = vi.fn()
  const turns = new AcpStructuredTurns({
    connection: {
      prompt,
      cancel: () => Promise.reject(new Error('broken pipe')),
      requestExtension: async () => ({})
    },
    lane,
    withdrawRequests: () => {},
    agentName: 'Antigravity',
    now: () => 10,
    settle,
    sessionLost: () => expect.unreachable(),
    cancelGraceMs: 4_000,
    onCancelTimeout
  })
  try {
    turns.dispatch({ clientMessageId: 'turn-1', requestedAt: 1, prompt: [] }, 'cancel')
    turns.dispatch({ clientMessageId: 'steer-1', requestedAt: 2, prompt: [] }, 'cancel')
    await vi.advanceTimersByTimeAsync(3_999)
    expect(onCancelTimeout).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(onCancelTimeout).toHaveBeenCalledTimes(1)
    // A late reply during recycle must not dispatch held steers onto the dying child.
    first.resolve({ stopReason: 'end_turn' })
    await Promise.resolve()
    expect(prompt).toHaveBeenCalledTimes(1)
    expect(settle).not.toHaveBeenCalledWith(expect.objectContaining({ clientMessageId: 'steer-1' }))
    turns.end('closed after cancel timeout')
    expect(settle).toHaveBeenCalledWith(
      expect.objectContaining({
        clientMessageId: 'steer-1',
        state: 'rejected',
        rejection: expect.objectContaining({ kind: 'notDelivered', neverReachedAgent: true })
      })
    )
  } finally {
    vi.useRealTimers()
    first.resolve({ stopReason: 'end_turn' })
    lane.dispose()
  }
})

it('does not reset an unprompted agent turn quiet timer on usage_update or empty metadata frames', async () => {
  vi.useFakeTimers()
  const ended = vi.fn()
  const lane = antigravityLane(undefined, ended)
  const notify = (update: Record<string, unknown>, at: number) =>
    lane.apply(
      lane.translator.notification('session/update', { sessionId: 'agy-session', update }, at)
    )
  try {
    notify({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Done' } }, 1_000)
    expect(lane.translator.agentTurnCalls()).not.toBeNull()
    await vi.advanceTimersByTimeAsync(15_000)
    notify({ sessionUpdate: 'usage_update', used: 50, size: 1000 }, 16_000)
    notify({ sessionUpdate: 'session_info_update', title: 'Updated' }, 17_000)
    await vi.advanceTimersByTimeAsync(5_000)
    expect(ended).toHaveBeenCalledTimes(1)
    expect(lane.translator.agentTurnCalls()).toBeNull()
  } finally {
    vi.useRealTimers()
    lane.dispose()
  }
})

/** The turn ends the lane applied, as the journal row would read them. */
const turnEnds = (lane: AcpStructuredLane) => {
  const ends: Extract<ProviderTimelineEvent, { type: 'turn.end' }>[] = []
  const apply = lane.apply.bind(lane)
  vi.spyOn(lane, 'apply').mockImplementation((events) => {
    ends.push(...events.flatMap((event) => (event.type === 'turn.end' ? [event] : [])))
    apply(events)
  })
  return ends
}

it('never marks a steer-cancel whose session the agent lost as steered', async () => {
  const lane = antigravityLane((id) => turns.accept(id))
  const ends = turnEnds(lane)
  const first = Promise.withResolvers<{ stopReason: 'cancelled' }>()
  const sessionLost = vi.fn()
  const turns = new AcpStructuredTurns({
    connection: {
      prompt: () => first.promise,
      cancel: async () => {},
      requestExtension: async () => ({})
    },
    lane,
    withdrawRequests: () => {},
    agentName: 'Antigravity',
    now: () => 10,
    settle: () => {},
    sessionLost
  })
  try {
    turns.dispatch({ clientMessageId: 'turn-1', requestedAt: 1, prompt: [] }, 'cancel')
    turns.dispatch({ clientMessageId: 'steer-1', requestedAt: 2, prompt: [] }, 'cancel')
    const text =
      'Agent connection was lost and could not be re-established: Failed to rebuild agent: gone'
    lane.apply(
      lane.translator.notification(
        'session/update',
        {
          sessionId: 'agy-session',
          update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } }
        },
        5
      )
    )
    first.resolve({ stopReason: 'cancelled' })
    await vi.waitFor(() => expect(sessionLost).toHaveBeenCalledTimes(1))
    expect(ends.at(-1)).toMatchObject({ outcome: 'cancellation' })
    expect(ends.at(-1)).not.toHaveProperty('steered')
  } finally {
    lane.dispose()
  }
})
