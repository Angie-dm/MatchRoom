import { describe, expect, it } from "vitest";
import { mergeMessage, mergeMessages, sortMessages } from "./chatMessages";

const base = {
  conversationId: "conversation-a",
  senderId: "user-a",
  clientMessageId: "client-a",
  createdAt: "2026-11-28T12:00:00.000Z",
};

describe("chat message state", () => {
  it("keeps chronological ascending order with a stable id tie-breaker", () => {
    const messages = sortMessages([
      { ...base, id: "b", createdAt: "2026-11-28T12:01:00.000Z" },
      { ...base, id: "c", clientMessageId: "client-c" },
      { ...base, id: "a", clientMessageId: "client-b" },
    ]);
    expect(messages.map((message) => message.id)).toEqual(["a", "c", "b"]);
  });

  it("merges the HTTP response and Socket.IO event for one persisted message", () => {
    const fromSocket = { ...base, id: "server-a", deliveredAt: null };
    const fromHttp = { ...base, id: "server-a", deliveredAt: "2026-11-28T12:00:01.000Z" };
    const messages = mergeMessages([], [fromSocket, fromHttp]);
    expect(messages).toHaveLength(1);
    expect(messages[0].deliveredAt).toBe("2026-11-28T12:00:01.000Z");
  });

  it("does not collapse intentional repeated text with distinct client ids", () => {
    const first = { ...base, id: "server-a", body: "Hola" };
    const second = { ...base, id: "server-b", clientMessageId: "client-b", body: "Hola" };
    expect(mergeMessage([first], second)).toHaveLength(2);
  });
});
