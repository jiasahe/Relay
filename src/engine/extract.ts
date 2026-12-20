/**
 * Request understanding: informal English/Spanish text → structured, EDITABLE needs.
 * Deterministic rule-based extractor (works offline, no API key). The person always reviews
 * the result before anything is saved. Sensitive details are removed, never stored.
 */
import { FN_BY_ID } from './catalog';
import type { Urgency } from './types';

export interface DraftNeed {
  fn: string;
  kind?: string;
  label: string;
  quantity: number;
  requires: Record<string, string | number | boolean>;
  urgency: Urgency;
  evidence: string;
  /** 0..1 — how sure the extractor is (shown to the user). */
  confidence: number;
}

export interface Extraction {
  language: 'en' | 'es';
  needs: DraftNeed[];
  canPickUp: boolean | null;
  urgency: Urgency;
  people: number | null;
  /** Text with sensitive details removed — the only version that is stored. */
  cleanText: string;
  removed: Array<{ type: SensitiveType; text: string }>;
  questions: string[];
  extractor: string;
}

export type SensitiveType = 'id-number' | 'phone' | 'email' | 'street-address' | 'immigration' | 'health';

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

const SENSITIVE: Array<{ type: SensitiveType; re: RegExp }> = [
  { type: 'id-number', re: /\b\d{3}-\d{2}-\d{4}\b/g },
  { type: 'email', re: /\b[\w.+-]+@[\w-]+\.[\w.]+\b/g },
  { type: 'phone', re: /(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/g },
  { type: 'street-address', re: /\b\d{1,5}\s+(?:[A-Za-zÁÉÍÓÚáéíóúñÑ]+\s){0,3}(?:st|street|ave|avenue|rd|road|blvd|boulevard|ln|lane|dr|drive|ct|court|way|calle|avenida)\b\.?(?:\s+(?!Apt\b|Apartment\b|Unit\b|Apto\b)[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)?(?:\s*(?:apartment|apt|unit|#)\s*\w+)?/gi },
  { type: 'street-address', re: /\b(?:calle|avenida|av\.|carrera|camino|paseo)\s+(?:[A-Za-zÁÉÍÓÚáéíóúñÑ]+\s?){1,3}(?:#?\s?\d{1,5})?(?:,?\s*(?:apto|apt|depto|int|#)\.?\s*\w+)?/gi },
  { type: 'immigration', re: /\b(?:undocumented|illegal(?:ly)?|green card|visa status|asylum (?:case|seeker)|deport\w*|sin papeles|indocumentad[oa]s?|mi estatus|estatus migratorio)\b/gi },
  { type: 'health', re: /\b(?:diagnos\w+|hiv|cancer|chemo\w*|pregnan\w+|embarazada|diabet\w+|depression|depresion|medication|medicamentos?)\b/gi },
];

interface Lex { fn: string; kind?: string; terms: string[]; perPerson?: boolean }

// Longest terms first within each entry; matched on accent-stripped lowercase text.
const LEXICON: Lex[] = [
  { fn: 'computing', kind: 'chromebook', terms: ['chromebooks', 'chromebook'], perPerson: true },
  { fn: 'computing', kind: 'desktop', terms: ['desktop computer', 'desktop', 'computadora de escritorio'], perPerson: true },
  { fn: 'computing', kind: 'tablet', terms: ['tablets', 'tablet', 'ipad', 'tableta'], perPerson: true },
  { fn: 'computing', kind: 'laptop', terms: ['laptops', 'laptop', 'portatil', 'portatiles', 'notebook computer'], perPerson: true },
  { fn: 'computing', terms: ['computers', 'computer', 'computadoras', 'computadora', 'ordenador', 'pc', 'devices', 'device', 'dispositivos', 'dispositivo'], perPerson: true },
  { fn: 'power', kind: 'power-bank', terms: ['portable chargers', 'portable charger', 'power banks', 'power bank', 'cargadores portatiles', 'cargador portatil', 'baterias portatiles', 'bateria portatil'] },
  { fn: 'water', kind: 'water-case', terms: ['drinking water', 'bottled water', 'agua potable', 'agua embotellada', 'water', 'agua'] },
  { fn: 'charging', terms: ['chargers', 'charger', 'cargador', 'cargadores', 'power adapter'] },
  { fn: 'connectivity', terms: ['hotspot', 'wifi at home', 'internet at home', 'internet en casa', 'home internet'] },
  { fn: 'sleeping', kind: 'cot', terms: ['cots', 'cot', 'catre', 'catres'], perPerson: true },
  { fn: 'sleeping', kind: 'mattress', terms: ['mattresses', 'mattress', 'colchones', 'colchon'], perPerson: true },
  { fn: 'sleeping', terms: ['beds', 'bed', 'camas', 'cama'], perPerson: true },
  { fn: 'desk', terms: ['desks', 'desk', 'escritorios', 'escritorio', 'tables', 'table', 'mesas', 'mesa'] },
  { fn: 'seating', terms: ['chairs', 'chair', 'sillas', 'silla'] },
  { fn: 'storage', kind: 'dresser', terms: ['dressers', 'dresser', 'comoda', 'comodas'] },
  { fn: 'storage', kind: 'shelf', terms: ['bookshelves', 'bookshelf', 'shelves', 'shelving', 'shelf', 'estantes', 'estante', 'librero'] },
  { fn: 'coat', terms: ['winter coats', 'winter coat', 'coats', 'coat', 'jackets', 'jacket', 'abrigos de invierno', 'abrigos', 'abrigo', 'chamarras', 'chamarra', 'chaquetas'], perPerson: true },
  { fn: 'shoes', terms: ['shoes', 'sneakers', 'boots', 'zapatos', 'tenis', 'botas'], perPerson: true },
  { fn: 'school-kit', terms: ['school supplies', 'supply kits', 'supply kit', 'supplies for school', 'utiles escolares', 'utiles', 'material escolar'], perPerson: true },
  { fn: 'backpack', terms: ['backpacks', 'backpack', 'mochilas', 'mochila', 'book bag'], perPerson: true },
  { fn: 'textbook', terms: ['textbooks', 'textbook', 'libros de texto', 'libro de texto'] },
  { fn: 'bedding', terms: ['bedding', 'sheets', 'blankets', 'towels', 'sabanas', 'cobijas', 'mantas', 'toallas', 'ropa de cama'] },
  { fn: 'kitchen', terms: ['kitchen basics', 'kitchen items', 'kitchen stuff', 'pots and pans', 'pots', 'pans', 'dishes', 'cosas de cocina', 'utensilios de cocina', 'ollas', 'platos'] },
  { fn: 'meal', terms: ['holiday meals', 'holiday meal', 'holiday dinner', 'meal kits', 'meal kit', 'family meal', 'cena de fiestas', 'comida de fiestas', 'cena navidena', 'cena de accion de gracias', 'kit de comida'] },
  { fn: 'toys', terms: ['toys', 'toy', 'board games', 'juguetes', 'juguete', 'juegos de mesa', 'regalos para ninos'], perPerson: true },
  { fn: 'books', terms: ['childrens books', "children's books", 'kids books', 'picture books', 'books to read', 'story books', 'storybooks', 'libros infantiles', 'libros para ninos', 'cuentos', 'libros para leer'], perPerson: true },
  { fn: 'hygiene', terms: ['hygiene kits', 'hygiene kit', 'hygiene items', 'hygiene', 'toiletries', 'diapers', 'personal care', 'articulos de higiene', 'kit de higiene', 'higiene', 'panales'] },
  { fn: 'warm-layers', terms: ['hats and gloves', 'gloves', 'mittens', 'scarves', 'winter hats', 'guantes', 'gorros', 'bufandas'], perPerson: true },
  { fn: 'event-help', terms: ['volunteers for the drive', 'event volunteers', 'help sorting', 'help wrapping', 'voluntarios para la campana', 'ayuda para clasificar'] },
  { fn: 'food-box', terms: ['groceries', 'grocery', 'food boxes', 'food', 'comida', 'despensa', 'alimentos', 'viveres'] },
  { fn: 'microscopy', terms: ['microscopes', 'microscope', 'microscopios', 'microscopio', 'scopes'] },
  { fn: 'lab-glass', terms: ['slides', 'glassware', 'beakers', 'portaobjetos'] },
  { fn: 'lab-safety', terms: ['safety goggles', 'goggles', 'safety glasses', 'gafas de seguridad', 'lentes de seguridad'], perPerson: true },
  { fn: 'tools-hand', terms: ['hand tools', 'tools', 'herramientas'] },
  { fn: 'office-supplies', terms: ['office supplies', 'material de oficina', 'printer paper'] },
  { fn: 'lumber', terms: ['lumber', 'plywood', 'wood', 'madera'] },
  { fn: 'language-help', terms: ['interpreter', 'interpreting', 'translator', 'translation', 'translate', 'interprete', 'traductor', 'traduccion'] },
  { fn: 'english-classes', terms: ['english classes', 'english class', 'esl', 'learn english', 'clases de ingles', 'aprender ingles'] },
  { fn: 'tutoring', terms: ['tutoring', 'tutors', 'tutor', 'homework help', 'help with homework', 'tutoria', 'ayuda con la tarea', 'clases particulares'] },
  { fn: 'labor', terms: ['help moving', 'moving help', 'help carrying', 'help assembling', 'ayuda con la mudanza', 'ayuda para mudarme', 'cargar muebles'] },
  { fn: 'space', terms: ['storage space', 'pallet space', 'warehouse space', 'espacio de almacenamiento'] },
];

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, twenty: 20, thirty: 30, couple: 2, pair: 2,
  un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, veinte: 20, treinta: 30,
};
const ORDINAL_WORDS: Record<string, number> = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12,
  primer: 1, primero: 1, segundo: 2, tercer: 3, tercero: 3, cuarto: 4, quinto: 5, sexto: 6, septimo: 7, octavo: 8, noveno: 9,
};

const ES_HINTS = ['necesitamos', 'necesito', 'tenemos', 'para', 'hijos', 'que', 'una', 'los', 'las', 'escuela', 'gracias', 'por favor', 'hola', 'somos', 'casa', 'carro', 'quiero'];

function detectLanguage(t: string): 'en' | 'es' {
  const words = ` ${t} `;
  const es = ES_HINTS.filter((w) => words.includes(` ${w} `)).length;
  return es >= 2 ? 'es' : 'en';
}

function parseNumber(tok: string | undefined): number | null {
  if (!tok) return null;
  if (/^\d{1,4}$/.test(tok)) return Number(tok);
  return NUMBER_WORDS[tok] ?? null;
}

function grades(t: string): number[] {
  const out = new Set<number>();
  for (const m of t.matchAll(/\b(\d{1,2})\s*(?:st|nd|rd|th|er|o|º|°|a)?\s*(?:grade|grado)\b/g)) out.add(Number(m[1]));
  for (const m of t.matchAll(/\b(?:grade|grado)\s*(\d{1,2})\b/g)) out.add(Number(m[1]));
  for (const m of t.matchAll(/\b(\w+)\s+(?:grade|grado)\b/g)) if (ORDINAL_WORDS[m[1]!]) out.add(ORDINAL_WORDS[m[1]!]!);
  // "de 3er y 7º grado" / "3rd and 7th grade"
  for (const m of t.matchAll(/\b(\d{1,2})\s*(?:st|nd|rd|th|er|o|º|°)?\s+(?:and|y|&)\s+(\d{1,2})\s*(?:st|nd|rd|th|er|o|º|°)?\s*(?:grade|grado)s?\b/g)) { out.add(Number(m[1])); out.add(Number(m[2])); }
  return [...out].filter((g) => g >= 1 && g <= 12).sort((a, b) => a - b);
}

/** Clothing size like "youth M", "talla juvenil L", "adult XL", "kids 10" → catalog form "youth-M". Only when the age group is stated. */
export function sizeOf(t: string): string | null {
  const m = t.match(/\b(youth|juvenil|adulto|adulta|adult|kids|kid|ninos|ninas|nino|nina|infantil)[\s-]+(xxl|xl|xs|s|m|l|\d{1,2})\b/);
  if (!m) return null;
  const group = /^(youth|juvenil)$/.test(m[1]!) ? 'youth' : /^adult/.test(m[1]!) ? 'adult' : 'kids';
  return `${group}-${m[2]!.toUpperCase()}`;
}

function peopleCount(t: string): number | null {
  const m = t.match(/\b(\d{1,3}|\w+)\s+(?:kids|children|students|seniors|sons|daughters|people|adults|families|residents|hijos|hijas|ninos|ninas|estudiantes|alumnos|personas|adultos|familias)\b/);
  const n = parseNumber(m?.[1]);
  if (n) return n;
  const somos = t.match(/\bsomos\s+(\d{1,2}|\w+)\b/);
  return parseNumber(somos?.[1]) ?? null;
}

function urgencyOf(t: string): Urgency {
  if (/\b(urgent|urgently|asap|right away|immediately|tonight|tomorrow|this week|on monday|by monday|el lunes|urgente|lo antes posible|manana|esta semana|ya mismo)\b/.test(t)) return 3;
  if (/\b(soon|next week|before january|this month|pronto|la proxima semana|este mes)\b/.test(t)) return 2;
  return 2;
}

export function redact(text: string): { clean: string; removed: Extraction['removed'] } {
  const removed: Extraction['removed'] = [];
  let clean = text;
  for (const { type, re } of SENSITIVE) {
    clean = clean.replace(re, (m) => { removed.push({ type, text: m }); return '[removed]'; });
  }
  return { clean, removed };
}

export function extractRequest(text: string): Extraction {
  const { clean, removed } = redact(text);
  const t = ` ${norm(clean).replace(/[^\p{L}\p{N}º°#&\s-]/gu, ' ').replace(/\s+/g, ' ')} `;
  const language = detectLanguage(t);
  const urgency = urgencyOf(t);
  const people = peopleCount(t);
  const gs = grades(t);
  const pairs = /\b(in pairs|working in pairs|en parejas|por parejas)\b/.test(t);
  const noCar = /\b(no car|don ?t have a (?:car|vehicle|truck|van)|do not have a (?:car|vehicle)|no vehicle|no transportation|no transport|can ?t pick up|cannot pick up|no ride|no tenemos (?:carro|coche|auto)|no tengo (?:carro|coche|auto)|sin carro|sin transporte|no puedo recoger)\b/.test(t);
  const hasCar = /\b(can pick up|i can pick|we can pick|have a car|have a truck|have a van|puedo recoger|podemos recoger|tengo carro|tenemos carro)\b/.test(t);
  const home = /\b(at home|take home|take-home|homework|en casa|para la casa|la tarea|tareas)\b/.test(t);
  const offline = /\b(no internet|without internet|sin internet|no wifi|sin wifi)\b/.test(t);
  const lang = /\b(arabic|arabe)\b/.test(t) ? 'ar' : /\b(spanish|espanol|castellano)\b/.test(t) || language === 'es' ? 'es' : /\b(french|frances)\b/.test(t) ? 'fr' : null;

  const needs: DraftNeed[] = [];
  const taken: Array<[number, number]> = [];
  const seenFn = new Set<string>();
  for (const lex of LEXICON) {
    for (const term of lex.terms) {
      const re = new RegExp(`(?<![\\p{L}])${term.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'gu');
      const m = re.exec(t);
      if (!m) continue;
      const start = m.index;
      const end = start + m[0].length;
      if (taken.some(([a, b]) => start < b && end > a)) continue; // a longer term already claimed this span
      taken.push([start, end]);
      // negation: "not a cot", "no internet", "a cot won't work", "sin internet"
      const pre = t.slice(Math.max(0, start - 8), start);
      const post = t.slice(end, end + 18);
      if (/\b(?:not an?|no|sin|ni)\s+$/.test(pre) || /^\s*(?:won ?t work|will not work|is not ok|isn ?t ok|not ok|doesn ?t work|no sirve|no funciona)/.test(post)) break;
      if (seenFn.has(lex.fn)) break; // one need per function
      // quantity: a number within the 3 words before the term
      // (stop at "and"/"y"/commas so "a laptop and coats" does not give the coats the laptop's "a")
      const before = t.slice(0, start).split(/,|;|\.|\b(?:and|y|e|plus|also|tambien)\b/).pop()!.trim().split(/\s+/).filter(Boolean).slice(-3);
      let qty: number | null = null;
      for (let i = before.length - 1; i >= 0; i--) { const n = parseNumber(before[i]); if (n) { qty = n; break; } }
      let confidence = qty ? 0.9 : 0.7;
      if (!qty && lex.perPerson && people) { qty = pairs && lex.fn === 'microscopy' ? Math.ceil(people / 2) : people; confidence = 0.75; }
      if (!qty && lex.fn === 'microscopy' && people) qty = pairs ? Math.ceil(people / 2) : people;
      if (lex.fn === 'microscopy' && pairs && people && qty === people) qty = Math.ceil(people / 2);
      qty = qty ?? 1;
      const requires: DraftNeed['requires'] = {};
      if (lex.fn === 'computing') { if (home) requires.home = true; if (offline) requires.offline = true; requires.keyboard = true; }
      if (lex.fn === 'sleeping' && lex.kind !== 'cot') requires.permanent = true;
      if (lex.fn === 'language-help' && lang) requires.language = lang;
      if (lex.fn === 'microscopy' && /\b(400|cells|celulas|1000)\b/.test(t)) requires.magnification400 = true;
      if (lex.fn === 'charging' && /\busb-?c\b/.test(t)) requires.connector = 'usb-c';
      if (lex.fn === 'coat' || lex.fn === 'shoes') { const sz = sizeOf(t); if (sz) requires.size = sz; }
      const label = FN_BY_ID[lex.fn]?.label[language] ?? lex.fn;
      if (lex.fn === 'school-kit' && gs.length > 1) {
        for (const g of gs) needs.push({ fn: lex.fn, label: `${label} — ${language === 'es' ? 'grado' : 'grade'} ${g}`, quantity: 1, requires: { grade: g }, urgency, evidence: m[0].trim(), confidence: 0.85 });
      } else {
        if (lex.fn === 'school-kit' && gs.length === 1) requires.grade = gs[0]!;
        needs.push({ fn: lex.fn, kind: lex.kind, label, quantity: qty, requires, urgency, evidence: m[0].trim(), confidence });
      }
      seenFn.add(lex.fn);
      break;
    }
  }
  const questions: string[] = [];
  for (const n of needs) {
    if ((n.fn === 'coat' || n.fn === 'shoes') && !n.requires.size) questions.push(language === 'es' ? `¿Qué talla para: ${n.label}?` : `What size for: ${n.label}?`);
    if (n.fn === 'school-kit' && !n.requires.grade) questions.push(language === 'es' ? '¿Para qué grado son los útiles?' : 'Which grade are the school supplies for?');
    if (n.fn === 'language-help' && !n.requires.language) questions.push(language === 'es' ? '¿Qué idioma?' : 'Which language?');
  }
  if (!needs.length) questions.push(language === 'es' ? 'No encontramos artículos específicos. ¿Qué necesita?' : 'We could not find specific items. What do you need?');
  return {
    language, needs, canPickUp: noCar ? false : hasCar ? true : null, urgency, people, cleanText: clean, removed, questions, extractor: 'rules-v1',
  };
}

/** Naive baseline for the evaluation: first keyword hit per function, quantity 1, no flags. */
export function extractBaseline(text: string): Extraction {
  const t = ` ${norm(text)} `;
  const needs: DraftNeed[] = [];
  const seen = new Set<string>();
  for (const lex of LEXICON) for (const term of lex.terms) {
    if (!seen.has(lex.fn) && t.includes(term)) { seen.add(lex.fn); needs.push({ fn: lex.fn, label: lex.fn, quantity: 1, requires: {}, urgency: 2, evidence: term, confidence: 0.5 }); }
  }
  return { language: 'en', needs, canPickUp: null, urgency: 2, people: null, cleanText: text, removed: [], questions: [], extractor: 'keyword-baseline' };
}
