export type CombatEvent =
  | { kind: 'hit'; x: number; y: number; amount: number; crit: boolean }
  | { kind: 'kill'; x: number; y: number; family: string; name: string; tier: string; boss: boolean }
  | { kind: 'pickup'; x: number; y: number; bits: number }
  | { kind: 'levelup'; level: number; x: number; y: number }
  | { kind: 'damaged'; x: number; y: number; amount: number }
  | { kind: 'skill'; name: string; x: number; y: number };

export const MAX_EVENTS = 200;

export function pushEvent(list: CombatEvent[], ev: CombatEvent): void {
  list.push(ev);
  if (list.length > MAX_EVENTS) list.splice(0, list.length - MAX_EVENTS);
}
