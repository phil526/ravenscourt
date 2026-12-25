// Day One: everything the first day remembers about you. Who you hugged at the car, how the Latin went, where
// you sat at lunch, how you got your bag back and what you left by the dorm door all come back at lights-out.
//
// Saved only when you write a letter home (in the dorm), under its own key, so starting again never touches it
// until the next letter.

export type Clique = 'toffs' | 'rugby' | 'swots' | 'day' | 'scholars';
export const CLIQUES: { id: Clique; name: string; table: string; colour: string }[] = [
  { id: 'toffs', name: 'Toffs', table: 'The Toffs\' table', colour: '#c9a24a' },
  { id: 'rugby', name: 'Rugby lot', table: 'The Rugby lot', colour: '#7a1f2b' },
  { id: 'swots', name: 'Swots', table: 'The Swots', colour: '#2f5a8a' },
  { id: 'day', name: 'Day-kids', table: 'The Day-kids', colour: '#4f7a3a' },
  { id: 'scholars', name: 'Scholarship lot', table: 'The Scholarship table', colour: '#8a6a9a' },
];

export type Chapter = 'drive' | 'door' | 'office' | 'corridor' | 'bully' | 'dorm' | 'latin' | 'lunch' | 'roam' | 'night';
export const ORDER: Chapter[] = ['drive', 'door', 'office', 'corridor', 'bully', 'dorm', 'latin', 'lunch', 'roam', 'night'];

/** The clock on screen for each part of the day (24 h, minutes past midnight) and where you are. */
export const TIMES: Record<Chapter, [number, string]> = {
  drive: [8 * 60 + 20, 'Arrival'], door: [8 * 60 + 40, 'Front quad'], office: [8 * 60 + 50, 'The Headmaster'],
  corridor: [9 * 60 + 10, 'Upper Corridor'], bully: [9 * 60 + 15, 'Upper Corridor'], dorm: [9 * 60 + 40, 'Raven House'],
  latin: [10 * 60 + 30, 'Latin, Room 4'], lunch: [12 * 60 + 45, 'Lunch, Great Hall'], roam: [14 * 60, 'Free time'], night: [22 * 60, 'Lights out'],
};

export interface DayState {
  kid: number;
  goodbye: 'hug' | 'wave' | 'cool' | '';
  office: number;
  stoodUp: boolean;
  conduct: number;          // conduct marks (5 puts the scholarship under review; it never ends the game)
  goodwill: number;         // what the staff think of you
  rep: Record<Clique, number>;
  latin: number;            // 0..1 score from the chanting
  table: Clique | '';
  wins: number;             // wit duels won
  bag: 'minty' | 'sneak' | 'trade' | 'photo';
  photo: boolean;           // you have Minty on camera
  tuck: boolean;            // still have Mum's tuck tin
  phone: boolean;           // false while confiscated
  traps: { bucket: boolean; wire: boolean; stink: boolean };
  items: { bucket: boolean; rope: boolean; stink: boolean };
  detentions: number;
  chat: { who: string; text: string; me?: boolean }[];
  saved: Chapter | '';
  minutes: number;          // the clock
}

export function freshDay(kid: number): DayState {
  return {
    kid, goodbye: '', office: 0, stoodUp: false, conduct: 0, goodwill: 0,
    rep: { toffs: 0, rugby: 0, swots: 0, day: 0, scholars: 0 },
    latin: 0, table: '', wins: 0, bag: 'minty', photo: false, tuck: true, phone: true,
    traps: { bucket: false, wire: false, stink: false }, items: { bucket: false, rope: false, stink: false },
    detentions: 0, chat: [], saved: '', minutes: TIMES.drive[0],
  };
}

const KEY = 'ravenscourt.day1';
export function saveDay(d: DayState, resumeAt: Chapter): void {
  try { localStorage.setItem(KEY, JSON.stringify({ ...d, saved: resumeAt })); } catch { /* private mode: no save */ }
}
export function loadDay(): DayState | null {
  try { const s = localStorage.getItem(KEY); if (!s) return null; const d = JSON.parse(s) as DayState; return d && d.saved ? { ...freshDay(d.kid), ...d } : null; } catch { return null; }
}

export function clock(min: number): string {
  const h = Math.floor(min / 60) % 24, m = Math.floor(min % 60);
  return `${h < 10 ? '0' : ''}${h}:${m < 10 ? '0' : ''}${m}`;
}

/** Overall standing with the whole house, -10..10 */
export function standing(d: DayState): number {
  return Object.values(d.rep).reduce((a, b) => a + b, 0);
}
