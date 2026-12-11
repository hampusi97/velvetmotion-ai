import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { freeChat } from "./chatProviders";

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
});

describe("freeChat", () => {
  it("returns trimmed content from choices", async () => {
    let sent: { messages?: Array<{ role: string; content: string }>; seed?: number } | null = null;
    global.fetch = (async (_url: string, init?: RequestInit) => {
      sent = JSON.parse(String(init?.body || "{}"));
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: "   Sit down and tell me about your week.   " } }],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }) as typeof fetch;

    const reply = await freeChat([
      { role: "user", content: "What's your favorite kind of weather, and why?" },
      { role: "assistant", content: "Golden hour." },
      { role: "user", content: "Think about it and tell me your ideal date." },
    ]);
    assert.equal(reply, "Sit down and tell me about your week.");
    const body = sent as { messages?: Array<{ role: string; content: string }>; seed?: number } | null;
    assert.equal(body?.seed, -1);
    assert.equal(body?.messages?.at(-1)?.content, "Think about it and tell me your ideal date.");
  });

  it("throws on an empty choices array", async () => {
    global.fetch = (async () =>
      new Response(JSON.stringify({ choices: [] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })) as typeof fetch;

    await assert.rejects(
      freeChat([{ role: "user", content: "Hello" }]),
      /Empty reply from free chat/,
    );
  });
});
