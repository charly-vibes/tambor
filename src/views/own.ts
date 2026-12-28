/**
 * Purpose: lookup in the tables keyed by a node's type.
 * Responsibilities: own answers only for the table's own keys.
 * Rationale: a received view names its node types, and "constructor" or
 *   "toString" must be as unknown as any other foreign type, not find
 *   what every object inherits.
 */

export function own<T>(table: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.hasOwn(table, key) ? table[key] : undefined;
}
