import { afterEach, expect, it } from 'vitest'
import { setStructuredAgentSessionHost } from '../../native-chat/agent-session-wire/host/structured-agent-session-registry'
import {
  assertLegacyAiVaultResumeCommandAllowed,
  OPENS_EVERY_STRUCTURED_CHAT,
  projectStructuredAiVaultSessions
} from './structured-session-ownership'
import {
  codexChatHolding,
  historySession,
  installChats,
  installOwnership,
  listResult,
  PROVIDER_SESSION
} from './structured-session-ownership.test-support'

// The host is process-wide: a shared test runner must not hand this partial one to the next file.
afterEach(() => setStructuredAgentSessionHost(null))

it.each([
  // The line Session History copies for a real-home Codex session.
  `cd '/repo' && env -u CODEX_HOME -u ORCA_CODEX_HOME codex 'resume' '${PROVIDER_SESSION}'`,
  `sudo -u dev codex resume ${PROVIDER_SESSION}`
])('refuses an owned resume behind launcher options: %s', async (command) => {
  installOwnership()

  await expect(
    assertLegacyAiVaultResumeCommandAllowed(command, async () => undefined)
  ).rejects.toThrow('agent_session_conflict')
})

it('hides retired local Cursor ACP rows while preserving a remote host’s projected chat', () => {
  const owned = '6f1c2a54-0d4e-4c55-9a7e-2b8f0c1d3e4a'
  installOwnership({
    handle: { transport: 'acp', agent: 'cursor', nativeId: owned },
    providerSessionId: owned
  })
  const acpRow = (sessionId: string) =>
    historySession({
      id: `local:cursor:${sessionId}`,
      agent: 'cursor',
      sessionId,
      filePath: `/home/ada/.cursor/acp-sessions/${sessionId}/store.db`,
      messageCount: 0,
      resumeCommand: ''
    })
  const result = projectStructuredAiVaultSessions(
    {
      ...listResult(),
      sessions: [
        acpRow(owned),
        // Forgotten since the scan.
        acpRow('aaaaaaaa-0000-4000-8000-000000000000'),
        // A runtime host projected its own chat's row before this one restamped it.
        {
          ...acpRow('bbbbbbbb-0000-4000-8000-000000000000'),
          executionHostId: 'runtime:remote',
          structuredSession: { sessionId: 'remote-chat', workspaceId: 'remote-workspace' }
        }
      ]
    },
    OPENS_EVERY_STRUCTURED_CHAT
  )

  expect(result.sessions).toEqual([
    expect.objectContaining({
      sessionId: 'bbbbbbbb-0000-4000-8000-000000000000',
      executionHostId: 'runtime:remote',
      structuredSession: { sessionId: 'remote-chat', workspaceId: 'remote-workspace' }
    })
  ])
  expect(result.hiddenRowCount).toBe(2)
})

it('lists a chat that holds a rewound-away conversation once, as its head', () => {
  const original = '019fd532-7c11-7a90-b6de-4e1a2c3d5f61'
  const rewound = '019fd532-7c11-7a90-b6de-4e1a2c3d5f62'
  installChats([codexChatHolding('chat-1', [original, rewound])])
  const row = (sessionId: string) =>
    historySession({
      id: `local:codex:${sessionId}`,
      sessionId,
      filePath: `/sessions/rollout-${sessionId}.jsonl`
    })

  const result = projectStructuredAiVaultSessions(
    { ...listResult(), sessions: [row(original), row(rewound)] },
    OPENS_EVERY_STRUCTURED_CHAT
  )

  expect(result.sessions).toEqual([
    expect.objectContaining({
      sessionId: rewound,
      structuredSession: { sessionId: 'chat-1', workspaceId: 'workspace-1' }
    })
  ])
  // Show more still sees a full scan.
  expect(result.hiddenRowCount).toBe(1)
})
