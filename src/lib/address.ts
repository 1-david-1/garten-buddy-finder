import {
  KEYS_DU,
  KEYS_SIE,
  MESSAGES_DU,
  MESSAGES_SIE,
} from "@/lib/i18n-address";
import { fillText } from "@/lib/i18n-messages";

/*
 * Die Anrede wählt jede Person selbst, bei der Registrierung und später im Profil. Gespeichert ist sie im Konto
 * (user_metadata.address), damit sie auf jedem Gerät und in E-Mails gilt.
 *
 * Ohne Wahl (null) gelten die Ausgangstexte: Auftraggeber und Helfer werden geduzt, Eltern gesiezt. i18n-address.ts enthält je
 * Anrede nur die Texte, die davon abweichen. src/lib/__tests__/i18n-address.test.ts prüft, dass keiner fehlt.
 */
export type Address = "du" | "sie";
export const ADDRESSES = ["du", "sie"] as const;

export const isAddress = (v: unknown): v is Address =>
  v === "du" || v === "sie";

export function addressOf(metadata: unknown): Address | null {
  const v = (metadata as { address?: unknown } | null | undefined)?.address;
  return isAddress(v) ? v : null;
}

type Variant = {
  keys: Record<string, string>;
  messages: Record<string, string>;
};
export type AddressTexts = Record<Address, Variant>;

const TEXTS: AddressTexts = {
  du: { keys: KEYS_DU, messages: MESSAGES_DU },
  sie: { keys: KEYS_SIE, messages: MESSAGES_SIE },
};

/** Text der Oberfläche in der gewählten Anrede */
export const addressText = (
  key: string,
  base: string,
  address: Address | null,
  texts = TEXTS,
): string => (address && texts[address].keys[key]) || base;

type Template = { re: RegExp; names: string[]; text: string; size: number };
type Index = { exact: Map<string, string>; templates: Template[] };
const indexes = new WeakMap<Variant, Index>();

function indexOf(variant: Variant): Index {
  const known = indexes.get(variant);
  if (known) return known;
  const exact = new Map<string, string>();
  const templates: Template[] = [];
  for (const [from, text] of Object.entries(variant.messages)) {
    if (!/\{\w+\}/.test(from)) {
      exact.set(from, text);
      continue;
    }
    const names: string[] = [];
    const source = from
      .split(/(\{\w+\})/)
      .map((part) => {
        const name = /^\{(\w+)\}$/.exec(part)?.[1];
        if (!name) return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        names.push(name);
        return "([\\s\\S]+?)";
      })
      .join("");
    templates.push({
      re: new RegExp(`^${source}$`),
      names,
      text,
      size: from.replace(/\{\w+\}/g, "").length,
    });
  }
  // Die genaueste Vorlage zuerst
  templates.sort((a, b) => b.size - a.size);
  const index = { exact, templates };
  indexes.set(variant, index);
  return index;
}

function find(text: string, { exact, templates }: Index): string | null {
  const hit = exact.get(text);
  if (hit !== undefined) return hit;
  for (const { re, names, text: to } of templates) {
    const m = re.exec(text);
    // Eingesetztes (Namen, Titel, Nachrichten) stammt von Menschen und bleibt, wie es ist.
    if (m)
      return fillText(
        to,
        Object.fromEntries(names.map((n, i) => [n, m[i + 1]])),
      );
  }
  return null;
}

/** Fertige deutsche Meldung (Server, Datenbank, src/lib) in der gewählten Anrede. Unbekanntes bleibt unverändert. */
export function addressMessage(
  message: string,
  address: Address | null,
  texts = TEXTS,
): string {
  if (!address || !message) return message;
  const index = indexOf(texts[address]);
  const whole = find(message, index);
  if (whole !== null) return whole;
  // Der Server fasst mehrere Meldungen zusammen: Satz für Satz, längste bekannte Folge zuerst.
  const parts = message.split(/((?<=[.!?“])\s+)/);
  for (let i = 0; i < parts.length; i += 2) {
    for (let j = parts.length; j > i; j -= 2) {
      const hit = find(parts.slice(i, j).join(""), index);
      if (hit === null) continue;
      parts.splice(i, j - i, hit);
      break;
    }
  }
  return parts.join("");
}

const unescape = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
const escape = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/** E-Mail in der gewählten Anrede: nur der Text zwischen den Tags, nie Links oder Gestaltung */
export function addressEmail(
  html: string,
  address: Address | null,
  texts = TEXTS,
): string {
  if (!address) return html;
  return html
    .split(/(<style[\s\S]*?<\/style>|<!--[\s\S]*?-->|<[^>]+>)/i)
    .map((part, i) => {
      if (i % 2 || !part.trim()) return part;
      const [, before, text, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(part)!;
      const plain = unescape(text).replace(/\s+/g, " ");
      const said = addressMessage(plain, address, texts);
      return said === plain ? part : before + escape(said) + after;
    })
    .join("");
}
