import type { MessageItem } from "@/lib/messaging.functions";

const time = (m: MessageItem) => new Date(m.createdAt).getTime();

/** Zwei Stände desselben Chats zusammenführen: jede Nachricht einmal, älteste zuerst. */
export function mergeMessages(a: MessageItem[], b: MessageItem[]): MessageItem[] {
  const byId = new Map([...a, ...b].map((m) => [m.id, m]));
  return [...byId.values()].sort((x, y) => time(x) - time(y));
}
