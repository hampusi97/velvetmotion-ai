/**
 * Synchronous turn lock shared by companion chat, dual chat, and group chat.
 * A second submit supersedes the open turn: invalidateInFlight() bumps the
 * generation so the older reply cannot render, then tryStart() opens the new
 * one. Switching conversations does the same for the thread that was left,
 * and thinking is cleared on success, error, timeout, and abort.
 */

export type ChatTurnOutcome = "success" | "error" | "timeout" | "abort";

export type ChatTurnSnapshot = {
  thinking: boolean;
  locked: boolean;
  generation: number;
  conversationId: string;
  lastOutcome: ChatTurnOutcome | null;
};

export function createChatTurnGuard(conversationId: string) {
  let state: ChatTurnSnapshot = {
    thinking: false,
    locked: false,
    generation: 0,
    conversationId,
    lastOutcome: null,
  };

  return {
    snapshot(): ChatTurnSnapshot {
      return { ...state };
    },
    /** Returns the turn generation, or null when a send is already in flight. */
    tryStart(): number | null {
      if (state.locked) return null;
      state = {
        ...state,
        locked: true,
        thinking: true,
        generation: state.generation + 1,
        lastOutcome: null,
      };
      return state.generation;
    },
    clearThinking(generation: number): boolean {
      if (generation !== state.generation) return false;
      state = { ...state, thinking: false };
      return true;
    },
    settle(generation: number, outcome: ChatTurnOutcome): boolean {
      if (generation !== state.generation) return false;
      state = { ...state, locked: false, thinking: false, lastOutcome: outcome };
      return true;
    },
    /** Drop an in-flight reply without changing which conversation is open. */
    invalidateInFlight(): void {
      if (!state.locked && !state.thinking) return;
      state = {
        thinking: false,
        locked: false,
        generation: state.generation + 1,
        conversationId: state.conversationId,
        lastOutcome: "abort",
      };
    },
    switchConversation(nextConversationId: string): void {
      state = {
        thinking: false,
        locked: false,
        generation: state.generation + 1,
        conversationId: nextConversationId,
        lastOutcome: "abort",
      };
    },
    isCurrent(generation: number, conversationId: string): boolean {
      return state.generation === generation && state.conversationId === conversationId;
    },
  };
}

export type ChatTurnGuard = ReturnType<typeof createChatTurnGuard>;

/** View updates apply only to the conversation that started the turn. */
/** Monotonic per-conversation write token. A late turn must not replace a newer transcript. */
export function createTranscriptRevision() {
  const latest = new Map<string, number>();
  return {
    start(conversationId: string): number {
      const next = (latest.get(conversationId) || 0) + 1;
      latest.set(conversationId, next);
      return next;
    },
    owns(conversationId: string, revision: number): boolean {
      return latest.get(conversationId) === revision;
    },
  };
}

export function shouldCommitTurnToActiveView(args: {
  activeConversationId: string;
  originConversationId: string;
  generation: number;
  currentGeneration: number;
}): boolean {
  return (
    args.activeConversationId === args.originConversationId &&
    args.generation === args.currentGeneration
  );
}

/**
 * A reply may render only for the turn that still owns the transcript and only
 * when that turn's user text is still the latest user message on screen.
 */
export function canCommitAssistantReply(args: {
  revisionOwns: boolean;
  turnUserText: string;
  liveMessages: Array<{ role: string; text?: string; content?: string }>;
}): boolean {
  if (!args.revisionOwns) return false;
  const expected = args.turnUserText.trim();
  if (!expected) return false;
  const lastUser = [...args.liveMessages].reverse().find((message) => message.role === "user");
  const live = (lastUser?.text ?? lastUser?.content ?? "").trim();
  return live === expected;
}
