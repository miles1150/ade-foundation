import { describe, expect, it } from 'vitest'
import { AcpAgentError } from '../../transport/acp-errors'
import { acpReopenTakeover } from './acp-session-reopen-failure'
import { acpStartFailure } from './acp-startup-outcome'

const BUSY = 'Mode changes apply when the session is idle; try again after this turn.'

/** Opens a chat whose session reports `running` as its mode and answers mode writes with `reply`,
 *  ending with OPENED once it gets past the mode write. */

describe('a chat open while the agent runs a turn', () => {
  it('treats Hermes busy-session refusals as temporary rather than permanent or session-replacing', async () => {
    const busy = new AcpAgentError(-32603, BUSY)
    expect(acpStartFailure(busy).retry).toBe('safe')
    const sessionBusy = new AcpAgentError(-32603, 'session_busy')
    expect(acpStartFailure(sessionBusy).retry).toBe('safe')
    await expect(
      acpReopenTakeover(
        sessionBusy,
        { sessionId: 'hermes-1', key: 'k', mayBeUnsaved: async () => false, lossKeys: [] },
        { over: false, now: 1, warn: () => {} }
      )
    ).rejects.toThrow('session_busy')
  })
})
