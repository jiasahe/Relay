/**
 * Resource catalog: every item kind serves one FUNCTION (the underlying need) and has
 * boolean PROPERTIES used for hard compatibility checks, plus a transport VOLUME.
 * Substitution = another kind with the same function whose properties satisfy the need.
 */

export interface KindDef {
  id: string;
  fn: string;
  label: { en: string; es: string };
  /** Boolean capabilities of this kind. Missing = false. */
  props: Record<string, boolean>;
  /** Volume units per item for transport (car ≈ 8, SUV ≈ 14, van ≈ 30, truck ≈ 80). */
  volume: number;
  /** Attribute keys that must equal the need's attribute when the need specifies them. */
  matchAttrs: string[];
  /** Fit when used as a substitute for another kind of the same function (0..1). */
  substituteFit: number;
  keywords: string[];
}

export interface FunctionDef {
  id: string;
  label: { en: string; es: string };
  category: CategoryId;
  /** Property flags a requester can require, with plain-language labels. */
  flags: Array<{ key: string; en: string; es: string }>;
}

export type CategoryId =
  | 'school' | 'electronics' | 'furniture' | 'clothing' | 'household' | 'food' | 'tools'
  | 'lab' | 'office' | 'building' | 'services' | 'facilities' | 'kids';

export const CATEGORIES: Array<{ id: CategoryId; en: string; es: string; icon: string }> = [
  { id: 'school', en: 'School supplies & books', es: 'Útiles escolares y libros', icon: 'book' },
  { id: 'electronics', en: 'Computers & electronics', es: 'Computadoras y electrónica', icon: 'laptop' },
  { id: 'furniture', en: 'Furniture & beds', es: 'Muebles y camas', icon: 'sofa' },
  { id: 'clothing', en: 'Clothing', es: 'Ropa', icon: 'shirt' },
  { id: 'household', en: 'Household essentials', es: 'Artículos del hogar', icon: 'home' },
  { id: 'kids', en: 'Toys & children’s items', es: 'Juguetes y artículos infantiles', icon: 'gift' },
  { id: 'food', en: 'Food', es: 'Alimentos', icon: 'apple' },
  { id: 'tools', en: 'Tools & equipment', es: 'Herramientas', icon: 'wrench' },
  { id: 'lab', en: 'Laboratory equipment', es: 'Equipo de laboratorio', icon: 'flask' },
  { id: 'office', en: 'Office supplies', es: 'Material de oficina', icon: 'clip' },
  { id: 'building', en: 'Building materials', es: 'Materiales de construcción', icon: 'brick' },
  { id: 'services', en: 'Services & volunteering', es: 'Servicios y voluntariado', icon: 'hand' },
  { id: 'facilities', en: 'Shared spaces & programs', es: 'Espacios y programas', icon: 'door' },
];

export const FUNCTIONS: FunctionDef[] = [
  { id: 'computing', label: { en: 'A computer for school or work', es: 'Una computadora para estudiar o trabajar' }, category: 'electronics',
    flags: [
      { key: 'home', en: 'Must be usable at home', es: 'Debe usarse en casa' },
      { key: 'offline', en: 'Must work without internet', es: 'Debe funcionar sin internet' },
      { key: 'portable', en: 'Must be portable', es: 'Debe ser portátil' },
      { key: 'keyboard', en: 'Needs a keyboard', es: 'Necesita teclado' },
      { key: 'permanent', en: 'Needs to keep it (not a loan)', es: 'Necesita quedárselo (no préstamo)' },
    ] },
  { id: 'charging', label: { en: 'A laptop charger', es: 'Un cargador de computadora' }, category: 'electronics', flags: [] },
  { id: 'connectivity', label: { en: 'Home internet access', es: 'Internet en casa' }, category: 'electronics',
    flags: [{ key: 'home', en: 'At home', es: 'En casa' }] },
  { id: 'sleeping', label: { en: 'A bed', es: 'Una cama' }, category: 'furniture',
    flags: [{ key: 'permanent', en: 'Long-term (not a cot)', es: 'Permanente (no catre)' }] },
  { id: 'desk', label: { en: 'A desk or table to work at', es: 'Un escritorio o mesa' }, category: 'furniture', flags: [] },
  { id: 'seating', label: { en: 'Chairs', es: 'Sillas' }, category: 'furniture', flags: [] },
  { id: 'storage', label: { en: 'Dresser or shelving', es: 'Cómoda o estantes' }, category: 'furniture', flags: [] },
  { id: 'coat', label: { en: 'A winter coat', es: 'Un abrigo de invierno' }, category: 'clothing', flags: [] },
  { id: 'shoes', label: { en: 'Shoes', es: 'Zapatos' }, category: 'clothing', flags: [] },
  { id: 'school-kit', label: { en: 'School supplies', es: 'Útiles escolares' }, category: 'school', flags: [] },
  { id: 'backpack', label: { en: 'A backpack', es: 'Una mochila' }, category: 'school', flags: [] },
  { id: 'textbook', label: { en: 'Textbooks', es: 'Libros de texto' }, category: 'school', flags: [] },
  { id: 'calculator', label: { en: 'A graphing calculator', es: 'Una calculadora gráfica' }, category: 'school', flags: [] },
  { id: 'water', label: { en: 'Drinking water', es: 'Agua potable' }, category: 'food', flags: [] },
  { id: 'power', label: { en: 'A portable charger', es: 'Un cargador portátil' }, category: 'electronics', flags: [] },
  { id: 'warm-space', label: { en: 'A place at a warming center (with a ride)', es: 'Un lugar en un centro de calor (con transporte)' }, category: 'facilities', flags: [] },
  { id: 'bedding', label: { en: 'Bedding and towels', es: 'Ropa de cama y toallas' }, category: 'household', flags: [] },
  { id: 'kitchen', label: { en: 'Kitchen basics', es: 'Utensilios de cocina' }, category: 'household', flags: [] },
  { id: 'food-box', label: { en: 'Groceries', es: 'Despensa' }, category: 'food', flags: [] },
  { id: 'microscopy', label: { en: 'Microscopes', es: 'Microscopios' }, category: 'lab',
    flags: [{ key: 'magnification400', en: 'At least 400× magnification', es: 'Aumento de 400× o más' }] },
  { id: 'lab-glass', label: { en: 'Lab glassware & slides', es: 'Material de vidrio y portaobjetos' }, category: 'lab', flags: [] },
  { id: 'lab-safety', label: { en: 'Safety goggles', es: 'Gafas de seguridad' }, category: 'lab', flags: [] },
  { id: 'tools-hand', label: { en: 'Hand tools', es: 'Herramientas manuales' }, category: 'tools', flags: [] },
  { id: 'office-supplies', label: { en: 'Office supplies', es: 'Material de oficina' }, category: 'office', flags: [] },
  { id: 'lumber', label: { en: 'Lumber', es: 'Madera' }, category: 'building', flags: [] },
  { id: 'language-help', label: { en: 'Interpreting or language help', es: 'Interpretación o ayuda con idiomas' }, category: 'services',
    flags: [{ key: 'inPerson', en: 'In person', es: 'En persona' }] },
  { id: 'english-classes', label: { en: 'English classes', es: 'Clases de inglés' }, category: 'services', flags: [] },
  { id: 'tutoring', label: { en: 'Tutoring', es: 'Tutoría' }, category: 'services', flags: [] },
  { id: 'labor', label: { en: 'Volunteer help (moving, assembly)', es: 'Ayuda voluntaria (mudanza, armado)' }, category: 'services', flags: [] },
  { id: 'space', label: { en: 'Space to store or meet', es: 'Espacio para guardar o reunirse' }, category: 'facilities', flags: [] },
  // seasonal drives (winter, holidays, back-to-school, relief)
  { id: 'toys', label: { en: 'Toys and games', es: 'Juguetes y juegos' }, category: 'kids', flags: [] },
  { id: 'books', label: { en: 'Books to read', es: 'Libros para leer' }, category: 'school', flags: [] },
  { id: 'meal', label: { en: 'A family meal or holiday food', es: 'Una comida familiar o de temporada' }, category: 'food', flags: [] },
  { id: 'hygiene', label: { en: 'Hygiene and personal care', es: 'Higiene y cuidado personal' }, category: 'household', flags: [] },
  { id: 'warm-layers', label: { en: 'Hats, gloves and scarves', es: 'Gorros, guantes y bufandas' }, category: 'clothing', flags: [] },
  { id: 'event-help', label: { en: 'Event and drive volunteers', es: 'Voluntariado para eventos y campañas' }, category: 'services', flags: [] },
];

export const KINDS: KindDef[] = [
  // computing
  { id: 'laptop', fn: 'computing', label: { en: 'Laptop', es: 'Laptop' }, props: { home: true, offline: true, portable: true, keyboard: true, permanent: true }, volume: 1, matchAttrs: [], substituteFit: 1, keywords: ['laptop', 'notebook', 'computer', 'computadora', 'portátil'] },
  { id: 'chromebook', fn: 'computing', label: { en: 'Chromebook', es: 'Chromebook' }, props: { home: true, offline: false, portable: true, keyboard: true, permanent: true }, volume: 1, matchAttrs: [], substituteFit: 0.9, keywords: ['chromebook'] },
  { id: 'desktop', fn: 'computing', label: { en: 'Desktop computer', es: 'Computadora de escritorio' }, props: { home: true, offline: true, portable: false, keyboard: true, permanent: true }, volume: 3, matchAttrs: [], substituteFit: 0.8, keywords: ['desktop', 'pc', 'tower', 'monitor'] },
  { id: 'tablet', fn: 'computing', label: { en: 'Tablet', es: 'Tableta' }, props: { home: true, offline: true, portable: true, keyboard: false, permanent: true }, volume: 1, matchAttrs: [], substituteFit: 0.6, keywords: ['tablet', 'ipad', 'tableta'] },
  { id: 'library-computer', fn: 'computing', label: { en: 'Library computer access', es: 'Acceso a computadoras de la biblioteca' }, props: { home: false, offline: true, portable: false, keyboard: true, permanent: false }, volume: 0, matchAttrs: [], substituteFit: 0.4, keywords: ['library computer', 'computer lab', 'biblioteca'] },
  { id: 'charger', fn: 'charging', label: { en: 'Laptop charger', es: 'Cargador de laptop' }, props: {}, volume: 0, matchAttrs: ['connector'], substituteFit: 1, keywords: ['charger', 'power adapter', 'cargador'] },
  { id: 'hotspot', fn: 'connectivity', label: { en: 'Mobile hotspot', es: 'Punto de acceso móvil' }, props: { home: true }, volume: 0, matchAttrs: [], substituteFit: 1, keywords: ['hotspot', 'wifi', 'internet'] },
  // furniture
  { id: 'twin-bed', fn: 'sleeping', label: { en: 'Twin bed with mattress', es: 'Cama individual con colchón' }, props: { permanent: true }, volume: 10, matchAttrs: [], substituteFit: 1, keywords: ['bed', 'twin', 'cama'] },
  { id: 'full-bed', fn: 'sleeping', label: { en: 'Full bed with mattress', es: 'Cama matrimonial con colchón' }, props: { permanent: true }, volume: 14, matchAttrs: [], substituteFit: 0.95, keywords: ['full bed', 'double bed'] },
  { id: 'mattress', fn: 'sleeping', label: { en: 'Mattress only', es: 'Solo colchón' }, props: { permanent: true }, volume: 6, matchAttrs: [], substituteFit: 0.75, keywords: ['mattress', 'colchón'] },
  { id: 'cot', fn: 'sleeping', label: { en: 'Folding cot', es: 'Catre plegable' }, props: { permanent: false }, volume: 2, matchAttrs: [], substituteFit: 0.5, keywords: ['cot', 'catre'] },
  { id: 'desk', fn: 'desk', label: { en: 'Desk', es: 'Escritorio' }, props: {}, volume: 6, matchAttrs: [], substituteFit: 1, keywords: ['desk', 'escritorio'] },
  { id: 'table', fn: 'desk', label: { en: 'Table', es: 'Mesa' }, props: {}, volume: 8, matchAttrs: [], substituteFit: 0.8, keywords: ['table', 'mesa'] },
  { id: 'chair', fn: 'seating', label: { en: 'Chair', es: 'Silla' }, props: {}, volume: 2, matchAttrs: [], substituteFit: 1, keywords: ['chair', 'silla'] },
  { id: 'dresser', fn: 'storage', label: { en: 'Dresser', es: 'Cómoda' }, props: {}, volume: 8, matchAttrs: [], substituteFit: 1, keywords: ['dresser', 'cómoda'] },
  { id: 'shelf', fn: 'storage', label: { en: 'Bookshelf', es: 'Estante' }, props: {}, volume: 5, matchAttrs: [], substituteFit: 0.8, keywords: ['shelf', 'bookshelf', 'estante'] },
  // clothing
  { id: 'winter-coat', fn: 'coat', label: { en: 'Winter coat', es: 'Abrigo de invierno' }, props: {}, volume: 1, matchAttrs: ['size'], substituteFit: 1, keywords: ['coat', 'jacket', 'abrigo', 'chamarra'] },
  { id: 'shoes', fn: 'shoes', label: { en: 'Shoes', es: 'Zapatos' }, props: {}, volume: 1, matchAttrs: ['size'], substituteFit: 1, keywords: ['shoes', 'sneakers', 'zapatos', 'tenis'] },
  // school
  { id: 'school-kit', fn: 'school-kit', label: { en: 'School supply kit', es: 'Kit de útiles escolares' }, props: {}, volume: 0.5, matchAttrs: ['grade'], substituteFit: 1, keywords: ['school supplies', 'notebooks', 'pencils', 'útiles'] },
  { id: 'backpack', fn: 'backpack', label: { en: 'Backpack', es: 'Mochila' }, props: {}, volume: 0.5, matchAttrs: [], substituteFit: 1, keywords: ['backpack', 'mochila'] },
  { id: 'textbook', fn: 'textbook', label: { en: 'Textbook', es: 'Libro de texto' }, props: {}, volume: 0.3, matchAttrs: ['subject'], substituteFit: 1, keywords: ['textbook', 'book', 'libro'] },
  { id: 'graphing-calculator', fn: 'calculator', label: { en: 'Graphing calculator', es: 'Calculadora gráfica' }, props: {}, volume: 0.3, matchAttrs: [], substituteFit: 1, keywords: ['calculator', 'graphing calculator', 'calculadora', 'ti-84'] },
  { id: 'water-case', fn: 'water', label: { en: 'Case of drinking water', es: 'Caja de agua potable' }, props: {}, volume: 1, matchAttrs: [], substituteFit: 1, keywords: ['water', 'drinking water', 'agua'] },
  { id: 'power-bank', fn: 'power', label: { en: 'Portable power bank', es: 'Batería portátil' }, props: {}, volume: 0.3, matchAttrs: [], substituteFit: 1, keywords: ['power bank', 'portable charger', 'charger', 'batería', 'cargador'] },
  { id: 'warming-seat', fn: 'warm-space', label: { en: 'Warming center place', es: 'Lugar en centro de calor' }, props: {}, volume: 1, matchAttrs: [], substituteFit: 1, keywords: ['warming center', 'heat', 'no heat', 'calefacción', 'centro de calor'] },
  // household
  { id: 'bedding-set', fn: 'bedding', label: { en: 'Bedding set', es: 'Juego de sábanas' }, props: {}, volume: 1, matchAttrs: [], substituteFit: 1, keywords: ['bedding', 'sheets', 'blanket', 'towels', 'sábanas'] },
  { id: 'kitchen-kit', fn: 'kitchen', label: { en: 'Kitchen starter kit', es: 'Kit básico de cocina' }, props: {}, volume: 2, matchAttrs: [], substituteFit: 1, keywords: ['kitchen', 'pots', 'pans', 'dishes', 'cocina'] },
  { id: 'food-box', fn: 'food-box', label: { en: 'Grocery box', es: 'Caja de despensa' }, props: {}, volume: 1, matchAttrs: ['diet'], substituteFit: 1, keywords: ['food', 'groceries', 'comida', 'despensa'] },
  // lab
  { id: 'microscope-compound', fn: 'microscopy', label: { en: 'Compound microscope', es: 'Microscopio compuesto' }, props: { magnification400: true }, volume: 1, matchAttrs: [], substituteFit: 1, keywords: ['microscope', 'microscopio'] },
  { id: 'microscope-digital', fn: 'microscopy', label: { en: 'Digital microscope', es: 'Microscopio digital' }, props: { magnification400: true }, volume: 1, matchAttrs: [], substituteFit: 0.85, keywords: ['digital microscope'] },
  { id: 'microscope-stereo', fn: 'microscopy', label: { en: 'Stereo microscope', es: 'Microscopio estereoscópico' }, props: { magnification400: false }, volume: 1, matchAttrs: [], substituteFit: 0.6, keywords: ['stereo microscope', 'dissecting'] },
  { id: 'slides-kit', fn: 'lab-glass', label: { en: 'Slides & glassware kit', es: 'Kit de portaobjetos y vidrio' }, props: {}, volume: 0.5, matchAttrs: [], substituteFit: 1, keywords: ['slides', 'glassware', 'beakers', 'lab supplies'] },
  { id: 'goggles', fn: 'lab-safety', label: { en: 'Safety goggles', es: 'Gafas de seguridad' }, props: {}, volume: 0.2, matchAttrs: [], substituteFit: 1, keywords: ['goggles', 'safety glasses', 'gafas'] },
  // tools/office/building
  { id: 'tool-kit', fn: 'tools-hand', label: { en: 'Hand tool kit', es: 'Kit de herramientas' }, props: {}, volume: 1, matchAttrs: [], substituteFit: 1, keywords: ['tools', 'drill', 'hammer', 'herramientas'] },
  { id: 'office-box', fn: 'office-supplies', label: { en: 'Box of office supplies', es: 'Caja de material de oficina' }, props: {}, volume: 1, matchAttrs: [], substituteFit: 1, keywords: ['paper', 'office supplies', 'binders'] },
  { id: 'lumber-bundle', fn: 'lumber', label: { en: 'Bundle of lumber', es: 'Paquete de madera' }, props: {}, volume: 12, matchAttrs: [], substituteFit: 1, keywords: ['lumber', 'wood', 'plywood', 'madera'] },
  // services
  { id: 'interpreter', fn: 'language-help', label: { en: 'Interpreter (hours)', es: 'Intérprete (horas)' }, props: { inPerson: true }, volume: 0, matchAttrs: ['language'], substituteFit: 1, keywords: ['interpreter', 'translation', 'translate', 'intérprete', 'traducción'] },
  { id: 'phone-interpreter', fn: 'language-help', label: { en: 'Phone interpreting (hours)', es: 'Interpretación por teléfono (horas)' }, props: { inPerson: false }, volume: 0, matchAttrs: ['language'], substituteFit: 0.7, keywords: ['phone interpreting'] },
  { id: 'esl-class', fn: 'english-classes', label: { en: 'English class seat', es: 'Lugar en clase de inglés' }, props: {}, volume: 0, matchAttrs: [], substituteFit: 1, keywords: ['english class', 'esl', 'clases de inglés'] },
  { id: 'tutor', fn: 'tutoring', label: { en: 'Tutor (sessions)', es: 'Tutor (sesiones)' }, props: {}, volume: 0, matchAttrs: ['subject'], substituteFit: 1, keywords: ['tutor', 'tutoring', 'homework help', 'tutoría'] },
  { id: 'moving-help', fn: 'labor', label: { en: 'Moving/assembly help (hours)', es: 'Ayuda con mudanza/armado (horas)' }, props: {}, volume: 0, matchAttrs: [], substituteFit: 1, keywords: ['moving help', 'assembly', 'labor'] },
  { id: 'toy', fn: 'toys', label: { en: 'Toy or game (new or like new)', es: 'Juguete o juego (nuevo o como nuevo)' }, props: {}, volume: 1, matchAttrs: [], substituteFit: 1, keywords: ['toy', 'toys', 'game', 'board game', 'puzzle', 'lego', 'doll', 'juguete', 'juguetes', 'juego de mesa', 'rompecabezas', 'muñeca'] },
  { id: 'kids-book', fn: 'books', label: { en: 'Children’s or young adult book', es: 'Libro infantil o juvenil' }, props: {}, volume: 0.2, matchAttrs: [], substituteFit: 1, keywords: ['children’s book', 'picture book', 'novel', 'books', 'storybook', 'libro infantil', 'cuento', 'cuentos', 'novela'] },
  { id: 'meal-kit', fn: 'meal', label: { en: 'Holiday meal kit (sealed groceries)', es: 'Kit de comida de temporada (alimentos sellados)' }, props: {}, volume: 2, matchAttrs: [], substituteFit: 1, keywords: ['meal kit', 'holiday meal', 'dinner', 'turkey', 'ham', 'cena', 'comida de fiestas', 'pavo'] },
  { id: 'grocery-card-meal', fn: 'meal', label: { en: 'Shared community meal seat', es: 'Lugar en comida comunitaria' }, props: {}, volume: 0, matchAttrs: [], substituteFit: 0.8, keywords: ['community meal', 'shared meal', 'comida comunitaria'] },
  { id: 'hygiene-kit', fn: 'hygiene', label: { en: 'Hygiene kit', es: 'Kit de higiene' }, props: {}, volume: 0.5, matchAttrs: [], substituteFit: 1, keywords: ['hygiene', 'toiletries', 'soap', 'shampoo', 'toothbrush', 'diapers', 'higiene', 'jabón', 'pañales'] },
  { id: 'warm-set', fn: 'warm-layers', label: { en: 'Hat, gloves and scarf set', es: 'Juego de gorro, guantes y bufanda' }, props: {}, volume: 0.3, matchAttrs: [], substituteFit: 1, keywords: ['hat', 'gloves', 'scarf', 'mittens', 'beanie', 'gorro', 'guantes', 'bufanda'] },
  { id: 'blanket', fn: 'bedding', label: { en: 'Warm blanket', es: 'Cobija gruesa' }, props: {}, volume: 1, matchAttrs: [], substituteFit: 0.9, keywords: ['blanket', 'comforter', 'quilt', 'cobija', 'manta', 'frazada', 'edredón'] },
  { id: 'event-volunteer', fn: 'event-help', label: { en: 'Drive or event volunteer (hours)', es: 'Voluntario para campaña o evento (horas)' }, props: {}, volume: 0, matchAttrs: [], substituteFit: 1, keywords: ['volunteer', 'sorting', 'wrapping', 'serving', 'setup', 'voluntario', 'clasificar', 'servir'] },
  { id: 'storage-space', fn: 'space', label: { en: 'Storage space (pallet spots)', es: 'Espacio de almacenamiento' }, props: {}, volume: 0, matchAttrs: [], substituteFit: 1, keywords: ['storage', 'warehouse', 'space'] },
];

export const KIND_BY_ID: Record<string, KindDef> = Object.fromEntries(KINDS.map((k) => [k.id, k]));
export const FN_BY_ID: Record<string, FunctionDef> = Object.fromEntries(FUNCTIONS.map((f) => [f.id, f]));

/**
 * The kind definition for a listing. Custom items (outside the catalog) get a synthetic definition from the
 * function the donor chose: they can match needs for that function, as a substitute when a specific kind was asked for.
 */
export function kindOf(listing: { kind: string; custom?: { label: string; fn: string; bulky: boolean } }): KindDef | undefined {
  const k = KIND_BY_ID[listing.kind];
  if (k) return k;
  if (!listing.custom || !FN_BY_ID[listing.custom.fn]) return undefined;
  return { id: listing.kind, fn: listing.custom.fn, label: { en: listing.custom.label, es: listing.custom.label }, props: {}, volume: listing.custom.bulky ? 12 : 2, matchAttrs: [], substituteFit: 0.7, keywords: [] };
}

export function kindsForFunction(fn: string): KindDef[] {
  return KINDS.filter((k) => k.fn === fn);
}

/** Services and programs (volume 0, not physical goods) do not need transport. */
export function needsTransport(kindId: string): boolean {
  const k = KIND_BY_ID[kindId];
  return !!k && k.volume > 0;
}

/** Safety: kinds of things Relay will not coordinate. Checked in validation. */
export const PROHIBITED_TERMS = [
  'medication', 'prescription', 'pills', 'medicina', 'weapon', 'gun', 'firearm', 'ammunition', 'arma',
  'alcohol', 'vape', 'cigarette', 'tobacco', 'car seat', 'infant formula', 'breast milk', 'crib bumper',
  'recalled',
];
