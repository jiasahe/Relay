/**
 * Education overlay — SYNTHETIC records for the fictional town of Riverbend. No real students, schools or families.
 * It is added on top of the demo community only inside the Education pages, so the rest of Relay is unchanged.
 */
import type { Community, Goal, Listing, Need, Participant, Window } from '../engine/types';

export const EDU_FNS = ['computing', 'connectivity', 'calculator', 'textbook', 'school-kit', 'tutoring', 'microscopy', 'lab-glass', 'charging', 'backpack'];
const WEEKDAY = (s: number, e: number): Window[] => [0, 1, 2, 3, 4].map((day) => ({ day, start: s, end: e }));
const SAT: Window[] = [{ day: 5, start: 9, end: 13 }];

const people: Participant[] = [
  { id: 'edu-tech', name: 'Riverbend Refurb Co-op', kind: 'nonprofit', zone: 'oldtown', languages: ['en', 'es'], verified: true },
  { id: 'edu-teacher', name: 'Retired math teacher', kind: 'individual', zone: 'north', languages: ['en'], verified: true },
  { id: 'edu-fam-1', name: 'Household H-31', kind: 'family', zone: 'harbor', languages: ['es'], verified: false },
  { id: 'edu-tutors', name: 'Riverbend Homework Club', kind: 'volunteer-org', zone: 'oldtown', languages: ['en', 'es'], verified: true },
];

const L = (id: string, ownerId: string, title: string, kind: string, quantity: number, zone: string, canDeliver: boolean, windows: Window[], mode: Listing['mode'] = 'donate'): Listing => ({
  id, ownerId, title, description: '', kind, attributes: {}, quantity, condition: 'good', mode, zone, windows, canDeliver, deliveryRangeKm: canDeliver ? 7 : 0,
  restrictions: [], status: 'active', createdAt: Date.UTC(2026, 11, 10), synthetic: true,
});
const N = (goalId: string, i: number, fn: string, kind: string | undefined, label: string, quantity: number, urgency: 1 | 2 | 3 = 2): Need => ({
  id: `${goalId}-n${i}`, goalId, fn, kind, label, quantity, urgency, requires: {}, prefers: {}, acceptSubstitutes: true, dependsOn: [], essential: true,
});
const G = (id: string, requesterId: string, title: string, zone: string, windows: Window[], canPickUp: boolean, needs: (goalId: string) => Need[]): Goal => ({
  id, requesterId, title, text: '', zone, windows, canPickUp, pickupRangeKm: canPickUp ? 5 : 0, needs: needs(id), createdAt: Date.UTC(2026, 11, 12), synthetic: true,
});

export const EDU_LISTINGS: Listing[] = [
  L('edu-l-laptops', 'edu-tech', 'Refurbished laptops, wiped and charged', 'laptop', 4, 'oldtown', false, [...WEEKDAY(9, 17), ...SAT]),
  L('edu-l-calcs', 'edu-teacher', 'Graphing calculators (TI-84 type)', 'graphing-calculator', 2, 'north', true, WEEKDAY(15, 19)),
  L('edu-l-hotspots', 'lib', 'Lendable internet hotspots', 'hotspot', 2, 'oldtown', false, WEEKDAY(10, 18), 'lend'),
  L('edu-l-tutor', 'edu-tutors', 'Free homework help, math and reading (English/Spanish)', 'tutor', 6, 'oldtown', false, WEEKDAY(15, 18), 'service'),
];

export const EDU_GOALS: Goal[] = [
  G('edu-g-alg2', 'lincoln', 'Graphing calculators for Algebra II', 'cedar', WEEKDAY(8, 16), true, (g) => [N(g, 1, 'calculator', 'graphing-calculator', 'Graphing calculator', 6, 3)]),
  G('edu-g-hotspot', 'harbormid', 'Home internet for students without Wi-Fi', 'harbor', WEEKDAY(8, 16), false, (g) => [N(g, 1, 'connectivity', 'hotspot', 'Internet hotspot', 4, 3)]),
  G('edu-g-laptops', 'millhigh', 'Laptops for students with no computer at home', 'mill', WEEKDAY(8, 16), false, (g) => [N(g, 1, 'computing', 'laptop', 'Laptop', 3, 3)]),
  G('edu-g-fam', 'edu-fam-1', 'Laptop and homework help for a 6th grader', 'harbor', [{ day: 5, start: 10, end: 12 }], false, (g) => [N(g, 1, 'computing', 'laptop', 'Laptop', 1, 3), N(g, 2, 'tutoring', 'tutor', 'Math tutoring', 1, 2)]),
];

export function withEducation(c: Community): Community {
  return { ...c, participants: [...c.participants, ...people], listings: [...c.listings, ...EDU_LISTINGS], goals: [...c.goals, ...EDU_GOALS] };
}

export const isEduGoal = (g: Goal) => g.needs.some((n) => EDU_FNS.includes(n.fn));

/** Curated free learning resources (external sites; they need internet). Relay is not affiliated with them. */
export const FREE_RESOURCES: { id: string; name: string; url: string; subject: string; need: string; es: boolean }[] = [
  { id: 'khan', name: 'Khan Academy', url: 'https://www.khanacademy.org', subject: 'math', need: 'practice', es: true },
  { id: 'desmos', name: 'Desmos Graphing Calculator', url: 'https://www.desmos.com/calculator', subject: 'math', need: 'tool', es: true },
  { id: 'openstax', name: 'OpenStax textbooks', url: 'https://openstax.org', subject: 'science', need: 'textbook', es: false },
  { id: 'phet', name: 'PhET Interactive Simulations', url: 'https://phet.colorado.edu', subject: 'science', need: 'lab', es: true },
  { id: 'gutenberg', name: 'Project Gutenberg', url: 'https://www.gutenberg.org', subject: 'reading', need: 'books', es: true },
  { id: 'gcf', name: 'GCFGlobal', url: 'https://edu.gcfglobal.org', subject: 'digital', need: 'skills', es: true },
];
