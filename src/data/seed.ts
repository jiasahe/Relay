/**
 * SYNTHETIC DEMONSTRATION COMMUNITY — "Riverbend" is a fictional town.
 * Every person, organisation, listing and request below is invented for the demo and is
 * flagged `synthetic: true`. Nothing here describes real people, donations or partnerships.
 *
 * Deterministic: hand-authored scenario data + filler generated from a fixed seed.
 */
import { KIND_BY_ID } from '../engine/catalog';
import type { Community, Goal, Listing, Need, Participant, TransportOffer, Window, Zone } from '../engine/types';

export const SEED = 20261216;

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const W = (day: number, start: number, end: number): Window => ({ day, start, end });
const days = (ds: number[], start: number, end: number): Window[] => ds.map((d) => W(d, start, end));
const WEEKDAYS = [0, 1, 2, 3, 4];
const T0 = Date.UTC(2026, 11, 1, 14); // Dec 1 2026
const hours = (h: number) => T0 + h * 3_600_000;

export const ZONES: Zone[] = [
  { id: 'oldtown', name: 'Old Town', x: 7, y: 7 },
  { id: 'north', name: 'Northgate', x: 7, y: 13 },
  { id: 'mill', name: 'Millbrook', x: 2, y: 11 },
  { id: 'east', name: 'Eastside', x: 12, y: 8 },
  { id: 'harbor', name: 'Harbor', x: 11, y: 2 },
  { id: 'cedar', name: 'Cedar Park', x: 3, y: 4 },
  { id: 'south', name: 'Southfield', x: 7, y: 1 },
  { id: 'lake', name: 'Lakeview', x: 13, y: 13 },
  { id: 'west', name: 'Westend', x: 0, y: 7 },
  { id: 'uni', name: 'University Hill', x: 4, y: 9 },
];

const P = (id: string, name: string, kind: Participant['kind'], zone: string, verified = false, languages = ['en']): Participant =>
  ({ id, name, kind, zone, verified, languages });

const ORGS: Participant[] = [
  P('lib', 'Old Town Public Library', 'library', 'oldtown', true, ['en', 'es']),
  P('cc', 'Eastside Community Center', 'community-center', 'east', true, ['en', 'es']),
  P('pantry', 'Harbor Food Pantry', 'food-pantry', 'harbor', true, ['en', 'es']),
  P('shelter', 'Southfield Family Shelter', 'shelter', 'south', true, ['en', 'es']),
  P('newcomer', 'Riverbend Newcomer Network', 'nonprofit', 'oldtown', true, ['en', 'es', 'ar']),
  P('corps', 'Riverbend Neighbors Volunteer Corps', 'volunteer-org', 'oldtown', true),
  P('mutual', 'Westend Mutual Aid', 'nonprofit', 'west', true, ['en', 'es']),
  P('uni', 'Riverbend State University — Biology', 'university', 'uni', true),
  P('lincoln', 'Lincoln Middle School', 'school', 'cedar', true, ['en', 'es']),
  P('eastelem', 'Eastside Elementary', 'school', 'east', true, ['en', 'es']),
  P('millhigh', 'Millbrook High School', 'school', 'mill', true),
  P('harbormid', 'Harbor Middle School', 'school', 'harbor', true, ['en', 'es']),
  P('northwind', 'Northwind Office Partners', 'business', 'harbor', true),
  P('brightline', 'Brightline Software', 'business', 'north', true),
  P('hardware', 'Millbrook Hardware', 'business', 'mill', true),
  P('market', 'Lakeview Market', 'business', 'lake', true),
  P('hotel', 'Riverside Hotel', 'business', 'oldtown', true),
  P('city', 'Riverbend Parks & Recreation', 'public-service', 'oldtown', true),
];

const PEOPLE_NAMES = [
  'Maya R.', 'Daniel K.', 'Ruth A.', 'Omar S.', 'Lena P.', 'Chris W.', 'Fatima H.', 'Jae L.', 'Hannah M.', 'Luis G.',
  'Ivy T.', 'Noah B.', 'Zara Q.', 'Peter V.', 'Amara O.', 'Tess F.', 'Ravi N.', 'Carmen D.', 'Owen J.', 'Mei C.',
  'Sam E.', 'Priya I.', 'Marcus Y.', 'Elena U.', 'Jordan X.', 'Aisha Z.', 'Tom R.', 'Grace L.', 'Leo F.', 'Nadia K.',
  'Ben T.', 'Rosa M.', 'Kenji A.', 'Dev P.',
];
const PEOPLE: Participant[] = PEOPLE_NAMES.map((n, i) => P(`u${i + 1}`, n, 'individual', ZONES[i % ZONES.length]!.id, i % 3 === 0, i % 4 === 1 ? ['en', 'es'] : ['en']));

// Households that make requests. Names are deliberately non-identifying.
const HOUSEHOLDS: Participant[] = [
  P('famA', 'Household E-17', 'family', 'east', false, ['es']),
  P('famB', 'Household S-04', 'family', 'south', false, ['en']),
  P('famC', 'Household W-22', 'family', 'west', false, ['en', 'es']),
  P('famD', 'Household N-09', 'family', 'north', false, ['en']),
  P('famE', 'Household H-31', 'family', 'harbor', false, ['es']),
  P('famF', 'Household L-12', 'family', 'lake', false, ['en']),
  P('famG', 'Household C-08', 'family', 'cedar', false, ['en', 'ar']),
  P('famH', 'Household M-15', 'family', 'mill', false, ['en']),
  P('stu1', 'Student, Univ. Hill', 'individual', 'uni', false, ['en']),
  P('stu2', 'Adult learner, Old Town', 'individual', 'oldtown', false, ['es']),
  P('job1', 'Job seeker, Eastside', 'individual', 'east', false, ['en']),
  P('sen1', 'Senior resident, Lakeview', 'individual', 'lake', false, ['en']),
];

export const PARTICIPANTS: Participant[] = [...ORGS, ...PEOPLE, ...HOUSEHOLDS];

// ---------------------------------------------------------------- listings
let lseq = 0;
function L(owner: string, kind: string, quantity: number, o: Partial<Listing> = {}): Listing {
  const k = KIND_BY_ID[kind]!;
  const ownerP = PARTICIPANTS.find((p) => p.id === owner)!;
  lseq++;
  return {
    id: o.id ?? `l${String(lseq).padStart(3, '0')}`, ownerId: owner, title: o.title ?? k.label.en,
    description: o.description ?? '', kind, attributes: o.attributes ?? {}, quantity, condition: o.condition ?? 'good',
    mode: o.mode ?? (k.volume === 0 ? 'service' : 'donate'), lendDays: o.lendDays, zone: o.zone ?? ownerP.zone,
    windows: o.windows ?? [...days([1, 3], 17, 20), W(5, 9, 13)], canDeliver: o.canDeliver ?? false,
    deliveryRangeKm: o.deliveryRangeKm ?? 0, restrictions: o.restrictions ?? [], status: 'active',
    createdAt: o.createdAt ?? hours(lseq * 3), synthetic: true,
  };
}

const SCENARIO_LISTINGS: Listing[] = [
  // --- Scenario B: lab equipment from several donors
  L('uni', 'microscope-compound', 6, { id: 'lab-uni-scopes', title: 'Compound microscopes (40–1000×), surplus teaching set', description: 'Working, recently cleaned. University teaching lab upgrade.', windows: days(WEEKDAYS, 9, 17), condition: 'good', restrictions: ['schools-only'] }),
  L('uni', 'slides-kit', 4, { id: 'lab-uni-slides', title: 'Prepared slide sets + glassware', windows: days(WEEKDAYS, 9, 17) }),
  L('u3', 'microscope-digital', 2, { id: 'lab-ruth-digital', title: 'Two USB digital microscopes (up to 1000×)', description: 'From a retired science teacher.', zone: 'lake', canDeliver: true, deliveryRangeKm: 14, windows: [...days(WEEKDAYS, 10, 15), W(5, 10, 14)], condition: 'like-new' }),
  L('u4', 'microscope-stereo', 4, { id: 'lab-omar-stereo', title: 'Stereo dissecting microscopes (20×)', description: 'Great microscopes for looking at insects and leaves.', zone: 'harbor', windows: [...days(WEEKDAYS, 9, 15)], canDeliver: true, deliveryRangeKm: 12 }),
  L('millhigh', 'microscope-compound', 3, { id: 'lab-mill-loan', title: 'Compound microscopes — semester loan', mode: 'lend', lendDays: 90, windows: days(WEEKDAYS, 8, 15), canDeliver: true, deliveryRangeKm: 12 }),
  L('hardware', 'goggles', 30, { id: 'lab-hw-goggles', title: 'Safety goggles, ANSI Z87.1, new in box', condition: 'new', windows: days([0, 1, 2, 3, 4, 5], 9, 18), canDeliver: true, deliveryRangeKm: 10 }),
  L('u5', 'slides-kit', 2, { id: 'lab-lena-slides', title: 'Blank slides and cover slips', zone: 'cedar', canDeliver: true, deliveryRangeKm: 5, windows: days(WEEKDAYS, 15, 18) }),

  // --- Scenario C: business furniture, no transport
  L('northwind', 'desk', 10, { id: 'furn-nw-desks', title: 'Office desks (60×30 in), office move surplus', description: 'Heavy. Must be gone by month end. We cannot deliver.', windows: days(WEEKDAYS, 10, 16), condition: 'good', restrictions: ['organizations-only'] }),
  L('northwind', 'chair', 24, { id: 'furn-nw-chairs', title: 'Task chairs with wheels', windows: days(WEEKDAYS, 10, 16) }),
  L('northwind', 'shelf', 4, { id: 'furn-nw-shelves', title: 'Metal bookshelves', windows: days(WEEKDAYS, 10, 16) }),

  // --- Scenario D: computers (scarce)
  L('brightline', 'laptop', 10, { id: 'pc-bl-laptops', title: 'Business laptops, wiped, with chargers', description: '14" laptops, 8 GB RAM, refurbished by our IT team.', windows: days(WEEKDAYS, 12, 17), canDeliver: true, deliveryRangeKm: 14, condition: 'good' }),
  L('brightline', 'chromebook', 4, { id: 'pc-bl-chromebooks', title: 'Chromebooks (need Wi-Fi)', windows: days(WEEKDAYS, 12, 17), canDeliver: true, deliveryRangeKm: 14 }),
  L('lib', 'library-computer', 20, { id: 'pc-lib-access', title: 'Reserved computer-lab hours at the library', description: 'Weekday afternoons and Saturdays. Printing included.', windows: [...days(WEEKDAYS, 12, 20), W(5, 10, 16)], mode: 'service' }),
  L('u6', 'laptop', 1, { id: 'pc-chris-laptop', title: 'Older laptop, works fine', zone: 'oldtown', condition: 'fair' }),
  L('u7', 'desktop', 2, { id: 'pc-fatima-desktop', title: 'Desktop PC + monitor + keyboard', zone: 'north', windows: [W(5, 9, 15)] }),
  L('u8', 'tablet', 3, { id: 'pc-jae-tablet', title: 'Tablets (no keyboard)', zone: 'mill' }),
  L('u9', 'charger', 2, { id: 'pc-hannah-charger', title: 'USB-C laptop chargers (65 W)', attributes: { connector: 'usb-c' }, zone: 'uni', canDeliver: true, deliveryRangeKm: 10 }),
  L('city', 'hotspot', 3, { id: 'pc-city-hotspot', title: 'Mobile hotspots — 6-month lending program', mode: 'lend', lendDays: 180, windows: [...days(WEEKDAYS, 9, 17)], zone: 'oldtown' }),

  // --- Scenario A: newcomer family
  L('hotel', 'twin-bed', 4, { id: 'home-hotel-beds', title: 'Twin beds with mattresses (hotel refresh)', description: 'Frames and mattresses, sanitized. Pickup from loading dock.', windows: [...days(WEEKDAYS, 9, 15), W(5, 9, 12)], condition: 'like-new' }),
  L('hotel', 'bedding-set', 12, { id: 'home-hotel-bedding', title: 'Bedding sets + towels', windows: [...days(WEEKDAYS, 9, 15), W(5, 9, 12)], canDeliver: true, deliveryRangeKm: 10, condition: 'like-new' }),
  L('u10', 'full-bed', 1, { id: 'home-luis-bed', title: 'Full bed and mattress', zone: 'mill', windows: [W(6, 12, 17)] }),
  L('u11', 'cot', 4, { id: 'home-ivy-cots', title: 'Folding cots', zone: 'west', canDeliver: true, deliveryRangeKm: 14, windows: days([0, 2, 4], 17, 20) }),
  L('cc', 'school-kit', 8, { id: 'sch-cc-kit3', title: 'School supply kits — grades 1–3', attributes: { grade: 3 }, windows: [...days(WEEKDAYS, 15, 19), W(5, 10, 14)], condition: 'new' }),
  L('cc', 'school-kit', 6, { id: 'sch-cc-kit7', title: 'School supply kits — grade 7', attributes: { grade: 7 }, windows: [...days(WEEKDAYS, 15, 19), W(5, 10, 14)], condition: 'new' }),
  L('u12', 'backpack', 5, { id: 'sch-noah-backpacks', title: 'Backpacks, kids sizes', zone: 'east', canDeliver: true, deliveryRangeKm: 6, condition: 'like-new' }),
  L('mutual', 'winter-coat', 6, { id: 'clo-mutual-coats-ys', title: 'Kids winter coats — youth S', attributes: { size: 'youth-S' }, canDeliver: true, deliveryRangeKm: 15, windows: [W(5, 10, 16), W(6, 12, 16)] }),
  L('mutual', 'winter-coat', 2, { id: 'clo-mutual-coats-yl', title: 'Kids winter coats — youth L', attributes: { size: 'youth-L' }, canDeliver: true, deliveryRangeKm: 15, windows: [W(5, 10, 16), W(6, 12, 16)] }),
  L('mutual', 'winter-coat', 5, { id: 'clo-mutual-coats-am', title: 'Adult winter coats — M', attributes: { size: 'adult-M' }, canDeliver: true, deliveryRangeKm: 15, windows: [W(5, 10, 16), W(6, 12, 16)] }),
  L('u13', 'interpreter', 6, { id: 'svc-zara-interp-es', title: 'Spanish–English interpreting (hours)', description: 'Bilingual volunteer. School meetings, appointments.', attributes: { language: 'es' }, zone: 'oldtown', windows: [...days(WEEKDAYS, 16, 20), W(5, 9, 12)], deliveryRangeKm: 14 }),
  L('u14', 'phone-interpreter', 10, { id: 'svc-peter-phone-ar', title: 'Arabic interpreting by phone (hours)', attributes: { language: 'ar' }, zone: 'north', windows: days(WEEKDAYS, 18, 21) }),
  L('newcomer', 'esl-class', 12, { id: 'svc-nn-esl', title: 'Seats in Tuesday/Thursday evening English class', zone: 'oldtown', windows: days([1, 3], 18, 20), deliveryRangeKm: 15 }),
  L('u15', 'kitchen-kit', 3, { id: 'home-amara-kitchen', title: 'Kitchen starter kits (pots, pans, dishes)', zone: 'cedar', canDeliver: true, deliveryRangeKm: 12, windows: [W(5, 9, 17)] }),
];

// Filler listings: generated deterministically from SEED.
function fillerListings(): Listing[] {
  const rnd = mulberry32(SEED);
  const pick = <T,>(a: T[]): T => a[Math.floor(rnd() * a.length)]!;
  const donors = PEOPLE.slice(0, 20).map((p) => p.id).concat(['market', 'hardware', 'hotel', 'brightline']);
  const templates: Array<{ kind: string; qty: [number, number]; attrs?: () => Record<string, string | number>; title: () => string; owners?: string[] }> = [
    { kind: 'winter-coat', qty: [1, 3], attrs: () => ({ size: pick(['youth-S', 'youth-M', 'adult-S', 'adult-M', 'adult-L']) }), title: () => 'Winter coat' },
    { kind: 'shoes', qty: [1, 2], attrs: () => ({ size: pick(['kids-12', 'kids-2', 'adult-7', 'adult-9', 'adult-10']) }), title: () => 'Shoes' },
    { kind: 'textbook', qty: [1, 6], attrs: () => ({ subject: pick(['algebra', 'biology', 'chemistry', 'english', 'history']) }), title: () => 'Textbooks' },
    { kind: 'school-kit', qty: [2, 6], attrs: () => ({ grade: pick([1, 2, 3, 4, 5, 6, 7, 8]) }), title: () => 'School supply kits' },
    { kind: 'backpack', qty: [1, 4], title: () => 'Backpack' },
    { kind: 'bedding-set', qty: [1, 3], title: () => 'Bedding set' },
    { kind: 'kitchen-kit', qty: [1, 2], title: () => 'Kitchen items' },
    { kind: 'chair', qty: [1, 4], title: () => 'Chairs' },
    { kind: 'table', qty: [1, 1], title: () => 'Dining table' },
    { kind: 'dresser', qty: [1, 1], title: () => 'Dresser' },
    { kind: 'mattress', qty: [1, 1], title: () => 'Mattress (twin)' },
    { kind: 'tool-kit', qty: [1, 2], title: () => 'Hand tools' },
    { kind: 'office-box', qty: [1, 5], title: () => 'Office supplies' },
    { kind: 'food-box', qty: [5, 20], attrs: () => ({ diet: pick(['general', 'general', 'vegetarian', 'halal']) }), title: () => 'Grocery boxes', owners: ['market', 'pantry'] },
    { kind: 'tutor', qty: [2, 8], attrs: () => ({ subject: pick(['math', 'reading', 'science', 'english']) }), title: () => 'Tutoring sessions' },
    { kind: 'moving-help', qty: [2, 6], title: () => 'Help moving or assembling furniture (hours)' },
    { kind: 'lumber-bundle', qty: [1, 3], title: () => 'Leftover lumber', owners: ['hardware', 'u2', 'u17'] },
  ];
  const out: Listing[] = [];
  for (let i = 0; i < 69; i++) {
    const t = templates[i % templates.length]!;
    const owner = t.owners ? pick(t.owners) : pick(donors);
    const ownerP = PARTICIPANTS.find((p) => p.id === owner)!;
    const qty = t.qty[0] + Math.floor(rnd() * (t.qty[1] - t.qty[0] + 1));
    const attrs = t.attrs?.() ?? {};
    const k = KIND_BY_ID[t.kind]!;
    const service = k.volume === 0;
    const winSets: Window[][] = [[...days([1, 3], 17, 20)], [W(5, 9, 13)], [W(6, 12, 17)], [...days(WEEKDAYS, 18, 20)], [W(5, 12, 17), W(6, 10, 14)]];
    const suffix = Object.values(attrs).length ? ` — ${Object.values(attrs).join(', ')}` : '';
    out.push(L(owner, t.kind, qty, {
      id: `f${String(i + 1).padStart(3, '0')}`,
      title: `${t.title()}${suffix}`,
      attributes: attrs,
      zone: rnd() < 0.8 ? ownerP.zone : pick(ZONES).id,
      condition: pick(['new', 'like-new', 'good', 'good', 'fair']),
      windows: pick(winSets),
      canDeliver: !service && rnd() < 0.35,
      deliveryRangeKm: service ? 6 + Math.floor(rnd() * 8) : 4 + Math.floor(rnd() * 8),
      createdAt: hours(30 + i * 5),
    }));
  }
  return out;
}

// ---------------------------------------------------------------- transport
const V = (id: string, owner: string, vehicle: TransportOffer['vehicle'], zone: string, rangeKm: number, windows: Window[], maxTrips: number): TransportOffer => ({
  id, ownerId: owner, name: PARTICIPANTS.find((p) => p.id === owner)!.name, vehicle,
  capacity: { car: 8, suv: 14, van: 30, truck: 80 }[vehicle], zone, rangeKm, windows, maxTrips, status: 'active', synthetic: true,
});

export const TRANSPORT: TransportOffer[] = [
  V('v-sam', 'u21', 'van', 'east', 12, [W(5, 9, 14)], 3),
  V('v-priya', 'u22', 'car', 'uni', 10, days([0, 1, 2, 3], 17, 20), 4),
  V('v-marcus', 'u23', 'truck', 'south', 15, [W(5, 10, 16)], 2),
  V('v-elena', 'u24', 'suv', 'oldtown', 9, [W(6, 12, 17)], 3),
  V('v-jordan', 'u25', 'car', 'north', 10, [W(2, 17, 20), W(5, 9, 12)], 2),
  V('v-aisha', 'u26', 'van', 'harbor', 10, [W(1, 10, 14)], 1),
  V('v-tom', 'u27', 'car', 'west', 9, [W(5, 13, 17)], 2),
  V('v-grace', 'u28', 'suv', 'lake', 10, [W(6, 10, 14)], 2),
  V('v-leo', 'u29', 'car', 'mill', 10, days([0, 4], 17, 20), 3),
  V('v-nadia', 'u30', 'car', 'cedar', 8, [W(3, 16, 19)], 2),
  V('v-ben', 'u31', 'suv', 'east', 9, [W(5, 9, 13)], 2),
  V('v-rosa', 'u32', 'car', 'south', 9, [W(6, 13, 17)], 2),
  V('v-kenji', 'u33', 'car', 'uni', 9, [W(4, 15, 19)], 2),
  V('v-corps', 'corps', 'truck', 'oldtown', 14, [W(5, 8, 12)], 2),
  V('v-dev', 'u34', 'car', 'harbor', 9, days([1, 3], 18, 20), 2),
];

// ---------------------------------------------------------------- goals
let nseq = 0;
function N(goalId: string, fn: string, quantity: number, o: Partial<Need> = {}): Need {
  nseq++;
  return {
    id: o.id ?? `${goalId}-n${nseq}`, goalId, fn, kind: o.kind, label: o.label ?? fn, quantity, urgency: o.urgency ?? 2,
    requires: o.requires ?? {}, prefers: o.prefers ?? {}, acceptSubstitutes: o.acceptSubstitutes ?? true,
    dependsOn: o.dependsOn ?? [], essential: o.essential ?? true,
  };
}
function G(id: string, requesterId: string, title: string, text: string, createdH: number, o: Partial<Goal>, needs: (gid: string) => Need[]): Goal {
  const p = PARTICIPANTS.find((x) => x.id === requesterId)!;
  return {
    id, requesterId, title, text, zone: o.zone ?? p.zone, windows: o.windows ?? [...days([1, 3], 17, 20), W(5, 9, 15)],
    canPickUp: o.canPickUp ?? false, pickupRangeKm: o.pickupRangeKm ?? 0, needs: needs(id), createdAt: hours(createdH), synthetic: true,
  };
}

const SCHOOL_HOURS = days(WEEKDAYS, 8, 16);
const EVENINGS_SAT = [...days(WEEKDAYS, 17, 20), W(5, 9, 15)];

export const GOALS: Goal[] = [
  // Scenario A — family preparing children for school (request written in Spanish)
  G('goal-famA', 'famA', 'Get two children ready for school',
    'Acabamos de llegar a Riverbend. Tenemos dos hijos, de 3er y 7º grado, que empiezan la escuela el lunes. Necesitamos camas, útiles, mochilas, abrigos de invierno y una computadora para hacer la tarea en casa. No tenemos carro. Hablamos español.',
    120, { windows: EVENINGS_SAT }, (g) => [
      N(g, 'sleeping', 2, { id: 'famA-beds', label: 'Beds for two children', kind: 'twin-bed', urgency: 3, requires: { permanent: true } }),
      N(g, 'school-kit', 1, { id: 'famA-kit3', label: 'School supplies, grade 3', urgency: 3, requires: { grade: 3 } }),
      N(g, 'school-kit', 1, { id: 'famA-kit7', label: 'School supplies, grade 7', urgency: 3, requires: { grade: 7 } }),
      N(g, 'backpack', 2, { id: 'famA-bags', label: 'Backpacks', urgency: 2, essential: false }),
      N(g, 'coat', 1, { id: 'famA-coatS', label: 'Winter coat, youth S', urgency: 3, requires: { size: 'youth-S' } }),
      N(g, 'coat', 1, { id: 'famA-coatL', label: 'Winter coat, youth L', urgency: 3, requires: { size: 'youth-L' } }),
      N(g, 'computing', 1, { id: 'famA-pc', label: 'Computer for homework at home', kind: 'laptop', urgency: 2, requires: { home: true, keyboard: true, permanent: true } }),
      N(g, 'language-help', 2, { id: 'famA-interp', label: 'Spanish interpreter for school enrollment', urgency: 3, requires: { language: 'es', inPerson: true } }),
      N(g, 'bedding', 2, { id: 'famA-bedding', label: 'Bedding', urgency: 2, essential: false }),
    ]),

  // Scenario B — science department lab equipment, multiple donors
  G('goal-lincoln-lab', 'lincoln', 'Microscopes for 7th-grade life science',
    'Our science department needs microscopes for 25 students working in pairs (12 scopes, at least 400× for cells), plus slides and safety goggles for everyone.',
    60, { windows: SCHOOL_HOURS, canPickUp: true, pickupRangeKm: 7 }, (g) => [
      N(g, 'microscopy', 12, { id: 'lincoln-scopes', label: 'Microscopes, 400× or better', kind: 'microscope-compound', urgency: 2, requires: { magnification400: true } }),
      N(g, 'lab-glass', 6, { id: 'lincoln-slides', label: 'Slide kits', urgency: 2, dependsOn: ['lincoln-scopes'] }),
      N(g, 'lab-safety', 25, { id: 'lincoln-goggles', label: 'Safety goggles', urgency: 2 }),
    ]),

  // Scenario C — two organisations want the business's furniture; nobody can move it
  G('goal-shelter-room', 'shelter', 'Furnish the shelter study room',
    'We are opening a study room for kids staying at the shelter: 4 desks, 8 chairs and a bookshelf. We have no vehicle.',
    90, { windows: days(WEEKDAYS, 9, 17) }, (g) => [
      N(g, 'desk', 4, { id: 'shelter-desks', label: 'Desks', urgency: 2 }),
      N(g, 'seating', 8, { id: 'shelter-chairs', label: 'Chairs', urgency: 2 }),
      N(g, 'storage', 1, { id: 'shelter-shelf', label: 'Bookshelf', urgency: 1, essential: false }),
    ]),
  G('goal-cc-homework', 'cc', 'Homework club tables and chairs',
    'Homework club is growing — we need 3 desks or tables and 10 chairs before January.',
    100, { windows: days(WEEKDAYS, 12, 18) }, (g) => [
      N(g, 'desk', 3, { id: 'cc-desks', label: 'Desks or tables', urgency: 1 }),
      N(g, 'seating', 10, { id: 'cc-chairs', label: 'Chairs', urgency: 1 }),
    ]),

  // Scenario D — schools compete for limited computers
  G('goal-eastelem-pcs', 'eastelem', 'Take-home computers for 3rd–5th grade',
    'Families without a home computer: we need 12 computers students can take home.', 20,
    { windows: SCHOOL_HOURS, canPickUp: true, pickupRangeKm: 5 }, (g) => [
      N(g, 'computing', 12, { id: 'eastelem-pcs', label: 'Take-home computers', urgency: 2, requires: { home: true, keyboard: true } }),
    ]),
  G('goal-millhigh-pcs', 'millhigh', 'Laptops for students without devices',
    'Ten seniors are applying to college without a computer at home.', 40,
    { windows: SCHOOL_HOURS }, (g) => [
      N(g, 'computing', 10, { id: 'millhigh-pcs', label: 'Laptops for seniors', kind: 'laptop', urgency: 3, requires: { home: true, keyboard: true, portable: true } }),
    ]),
  G('goal-harbormid-pcs', 'harbormid', 'Computers for the newcomer class',
    '8 students in our newcomer class have no device at home.', 70,
    { windows: SCHOOL_HOURS }, (g) => [
      N(g, 'computing', 8, { id: 'harbormid-pcs', label: 'Home computers', urgency: 2, requires: { home: true, keyboard: true } }),
    ]),
  G('goal-stu1', 'stu1', 'Laptop and charger for online classes',
    'Community college student. My laptop died, classes are online and I study at home. USB-C charger too.', 150,
    { windows: [...days(WEEKDAYS, 17, 21), W(5, 9, 17)], canPickUp: true, pickupRangeKm: 6 }, (g) => [
      N(g, 'computing', 1, { id: 'stu1-pc', label: 'Laptop for online classes', kind: 'laptop', urgency: 3, requires: { home: true, offline: false, keyboard: true } }),
      N(g, 'charging', 1, { id: 'stu1-charger', label: 'USB-C charger', urgency: 2, requires: { connector: 'usb-c' }, dependsOn: ['stu1-pc'] }),
      N(g, 'connectivity', 1, { id: 'stu1-hotspot', label: 'Home internet', urgency: 2, essential: false, requires: { home: true } }),
    ]),
  G('goal-job1', 'job1', 'Computer access for job applications',
    'I need a computer to apply for jobs and print my resume. Any computer access works.', 160,
    { windows: [...days(WEEKDAYS, 10, 16)], canPickUp: true, pickupRangeKm: 8 }, (g) => [
      N(g, 'computing', 1, { id: 'job1-pc', label: 'Computer access', urgency: 2, requires: { keyboard: true } }),
      N(g, 'coat', 1, { id: 'job1-coat', label: 'Winter coat, adult M', urgency: 2, requires: { size: 'adult-M' }, essential: false }),
    ]),

  // Households / individuals (filler but realistic, each exercises the engine)
  G('goal-famB', 'famB', 'Moving into an apartment after the shelter', 'Moving out of the shelter next week with my son. We need a bed, a dresser, kitchen basics and bedding.', 130,
    { windows: [W(5, 9, 15), W(6, 12, 17)] }, (g) => [
      N(g, 'sleeping', 2, { id: 'famB-beds', label: 'Beds', urgency: 3, requires: { permanent: true } }),
      N(g, 'storage', 1, { id: 'famB-dresser', label: 'Dresser', kind: 'dresser', urgency: 1, essential: false }),
      N(g, 'kitchen', 1, { id: 'famB-kitchen', label: 'Kitchen basics', urgency: 2 }),
      N(g, 'bedding', 2, { id: 'famB-bedding', label: 'Bedding', urgency: 2 }),
      N(g, 'labor', 3, { id: 'famB-labor', label: 'Help carrying and assembling', urgency: 2, essential: false }),
    ]),
  G('goal-famC', 'famC', 'Winter coats for three kids', 'Three kids need winter coats: youth S, youth M and adult S.', 140, {}, (g) => [
    N(g, 'coat', 1, { label: 'Coat youth S', urgency: 3, requires: { size: 'youth-S' } }),
    N(g, 'coat', 1, { label: 'Coat youth M', urgency: 3, requires: { size: 'youth-M' } }),
    N(g, 'coat', 1, { label: 'Coat adult S', urgency: 3, requires: { size: 'adult-S' } }),
  ]),
  G('goal-famD', 'famD', 'Tutoring and school supplies', 'My daughter (grade 5) is behind in math. We need tutoring and a supply kit.', 170, { canPickUp: true, pickupRangeKm: 4 }, (g) => [
    N(g, 'tutoring', 4, { label: 'Math tutoring sessions', urgency: 2, requires: { subject: 'math' } }),
    N(g, 'school-kit', 1, { label: 'Supply kit, grade 5', urgency: 1, requires: { grade: 5 } }),
  ]),
  G('goal-famE', 'famE', 'Groceries and kitchen items', 'Necesitamos comida y cosas de cocina. Somos cinco.', 175, { canPickUp: false }, (g) => [
    N(g, 'food-box', 3, { label: 'Grocery boxes', urgency: 3 }),
    N(g, 'kitchen', 1, { label: 'Kitchen basics', urgency: 2, essential: false }),
  ]),
  G('goal-famF', 'famF', 'Shoes and backpacks', 'Two kids need shoes (kids 12 and kids 2) and backpacks.', 180, { canPickUp: true, pickupRangeKm: 5 }, (g) => [
    N(g, 'shoes', 1, { label: 'Shoes kids 12', urgency: 2, requires: { size: 'kids-12' } }),
    N(g, 'shoes', 1, { label: 'Shoes kids 2', urgency: 2, requires: { size: 'kids-2' } }),
    N(g, 'backpack', 2, { label: 'Backpacks', urgency: 1, essential: false }),
  ]),
  G('goal-famG', 'famG', 'Settling in: interpreter and English classes', 'Arabic-speaking family. Need help at a school meeting (phone is fine) and English classes for two adults.', 185, { canPickUp: false }, (g) => [
    N(g, 'language-help', 2, { label: 'Arabic interpreting', urgency: 2, requires: { language: 'ar' } }),
    N(g, 'english-classes', 2, { label: 'English classes', urgency: 1 }),
  ]),
  G('goal-famH', 'famH', 'A bed for grandma', 'Grandmother moving in with us, needs a bed. A cot is not ok long-term.', 190, { windows: [W(6, 10, 17)] }, (g) => [
    N(g, 'sleeping', 1, { label: 'Long-term bed', urgency: 2, requires: { permanent: true } }),
  ]),
  G('goal-stu2', 'stu2', 'Clases de inglés', 'Quiero tomar clases de inglés por la noche.', 195, {}, (g) => [
    N(g, 'english-classes', 1, { label: 'English class', urgency: 1 }),
  ]),
  G('goal-sen1', 'sen1', 'Help moving furniture', 'I am moving to a smaller apartment and need two hours of help.', 200, { windows: [W(5, 9, 15)] }, (g) => [
    N(g, 'labor', 2, { label: 'Moving help (hours)', urgency: 1 }),
  ]),
  G('goal-pantry', 'pantry', 'Storage shelving for the pantry', 'We need shelving and office supplies for our volunteer desk.', 80, { windows: days(WEEKDAYS, 9, 17), canPickUp: true, pickupRangeKm: 6 }, (g) => [
    N(g, 'storage', 3, { label: 'Shelves', kind: 'shelf', urgency: 2 }),
    N(g, 'office-supplies', 2, { label: 'Office supplies', urgency: 1, essential: false }),
  ]),
  G('goal-mutual-garden', 'mutual', 'Community garden beds', 'Building raised garden beds at Westend park: lumber and tools.', 110, { windows: [W(5, 9, 15)], canPickUp: true, pickupRangeKm: 6 }, (g) => [
    N(g, 'lumber', 3, { label: 'Lumber bundles', urgency: 1 }),
    N(g, 'tools-hand', 2, { label: 'Hand tools', urgency: 1 }),
  ]),
  G('goal-newcomer-coats', 'newcomer', 'Coats for newly arrived adults', 'Six adults arriving this month need winter coats (adult M).', 115, { windows: [...days(WEEKDAYS, 10, 17), W(5, 9, 13)], canPickUp: true, pickupRangeKm: 6 }, (g) => [
    N(g, 'coat', 6, { label: 'Adult M coats', urgency: 3, requires: { size: 'adult-M' } }),
  ]),
  G('goal-lib-tutors', 'lib', 'Tutors for the reading program', 'Volunteer reading tutors for Saturday program.', 125, { windows: [W(5, 9, 15)] }, (g) => [
    N(g, 'tutoring', 6, { label: 'Reading tutor sessions', urgency: 1, requires: { subject: 'reading' } }),
  ]),
  G('goal-harbormid-books', 'harbormid', 'Biology and algebra textbooks', 'Class sets for students to take home.', 135, { windows: SCHOOL_HOURS, canPickUp: true, pickupRangeKm: 6 }, (g) => [
    N(g, 'textbook', 6, { label: 'Biology textbooks', urgency: 1, requires: { subject: 'biology' } }),
    N(g, 'textbook', 6, { label: 'Algebra textbooks', urgency: 1, requires: { subject: 'algebra' } }),
  ]),
  G('goal-eastelem-kits', 'eastelem', 'Supply kits for families', 'Grade 2 and grade 4 supply kits for families who could not buy them.', 145, { windows: SCHOOL_HOURS, canPickUp: true, pickupRangeKm: 5 }, (g) => [
    N(g, 'school-kit', 5, { label: 'Kits grade 2', urgency: 2, requires: { grade: 2 } }),
    N(g, 'school-kit', 5, { label: 'Kits grade 4', urgency: 2, requires: { grade: 4 } }),
  ]),
  G('goal-shelter-food', 'shelter', 'Groceries for the shelter kitchen', 'Weekly grocery boxes. Vegetarian boxes welcome.', 155, { windows: days(WEEKDAYS, 9, 17), canPickUp: false }, (g) => [
    N(g, 'food-box', 10, { label: 'Grocery boxes', urgency: 3 }),
  ]),
  G('goal-cc-tutors', 'cc', 'Science tutors', 'After-school science tutoring.', 165, { windows: days(WEEKDAYS, 15, 18) }, (g) => [
    N(g, 'tutoring', 4, { label: 'Science tutor sessions', urgency: 1, requires: { subject: 'science' } }),
  ]),
  G('goal-city-storage', 'city', 'Storage for donated winter gear', 'Parks dept. needs pallet space to stage the winter drive.', 205, { windows: days(WEEKDAYS, 9, 17) }, (g) => [
    N(g, 'space', 4, { label: 'Pallet spaces', urgency: 1 }),
  ]),
  G('goal-millhigh-chem', 'millhigh', 'Chemistry textbooks', 'Students share books in class; we want take-home copies.', 210, { windows: SCHOOL_HOURS, canPickUp: true, pickupRangeKm: 6 }, (g) => [
    N(g, 'textbook', 8, { label: 'Chemistry textbooks', urgency: 1, requires: { subject: 'chemistry' } }),
  ]),
  G('goal-famC-tutor', 'famC', 'English homework help', 'Homework help in English for my son.', 215, { canPickUp: true, pickupRangeKm: 5 }, (g) => [
    N(g, 'tutoring', 3, { label: 'English tutoring', urgency: 1, requires: { subject: 'english' } }),
  ]),
];

export function createCommunity(): Community {
  // fresh deep copy each time so callers can mutate freely
  lseq = 0;
  const listings = [...SCENARIO_LISTINGS, ...fillerListings()];
  return structuredClone({ zones: ZONES, participants: PARTICIPANTS, listings, transport: TRANSPORT, goals: GOALS });
}
