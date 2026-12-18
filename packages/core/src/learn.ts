// OWNER: Yash (packages/core). Learning from corrections: "Ramesh Patel nahi, Ramesh Shah" -> new alias.
import type { ShopMemory } from './memory';
import { fold } from './normalize';

/** Adds `heard` as an alias of the party or item named `correctName`. Returns true if added. */
export function learnAlias(memory: ShopMemory, heard: string, correctName: string): boolean {
  const target = [...memory.parties, ...memory.items].find(x => fold(x.name) === fold(correctName));
  if (!target) return false;
  target.aliases = [...new Set([...(target.aliases ?? []), heard.toLowerCase()])];
  return true;
}
