import { io } from "socket.io-client";
import { API_URL } from "./apiClient";

let socket;
const listeners = new Set();

function publish(event, payload) {
  listeners.forEach((listener) => listener(event, payload));
}

function socketOrigin() {
  return API_URL.replace(/\/api\/v1$/, "");
}

export function connectChatSocket() {
  if (!socket) {
    socket = io(`${socketOrigin()}/chat`, {
      withCredentials: true,
      autoConnect: false,
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1_000,
      reconnectionDelayMax: 8_000,
    });
    ["message:new", "message:read", "message:delivered", "conversation:closed"].forEach((event) => {
      socket.on(event, (payload) => publish(event, payload));
    });
  }
  if (!socket.connected) socket.connect();
  return socket;
}

export function subscribeChatEvents(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function joinConversation(conversationId) {
  const current = connectChatSocket();
  if (current.connected) {
    current.emit("conversation:join", { conversationId });
    return () => {};
  }
  const join = () => current.emit("conversation:join", { conversationId });
  current.once("connect", join);
  return () => current.off("connect", join);
}

export function disconnectChatSocket() {
  if (!socket) return;
  socket.removeAllListeners();
  listeners.clear();
  socket.disconnect();
  socket = undefined;
}
