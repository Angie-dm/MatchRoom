function sameServerMessage(first, second) {
  return Boolean(first?.id && second?.id && first.id === second.id);
}

function sameClientMessage(first, second) {
  return Boolean(
    first?.conversationId === second?.conversationId &&
      first?.senderId === second?.senderId &&
      first?.clientMessageId &&
      first.clientMessageId === second.clientMessageId,
  );
}

export function sortMessages(messages) {
  return [...messages].sort((first, second) => {
    const byDate = Date.parse(first.createdAt) - Date.parse(second.createdAt);
    if (byDate !== 0) return byDate;
    return String(first.id ?? first.clientMessageId).localeCompare(
      String(second.id ?? second.clientMessageId),
    );
  });
}

export function mergeMessage(messages, incoming) {
  const index = messages.findIndex(
    (message) =>
      sameServerMessage(message, incoming) || sameClientMessage(message, incoming),
  );
  if (index < 0) return sortMessages([...messages, incoming]);

  const next = [...messages];
  next[index] = { ...next[index], ...incoming };
  return sortMessages(next);
}

export function mergeMessages(messages, incoming) {
  return incoming.reduce(mergeMessage, messages);
}
