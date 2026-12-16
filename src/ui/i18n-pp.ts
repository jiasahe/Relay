/** Strings for resource passports and shared request pages. */
export const PP_EN: Record<string, string> = {
  'set.adaption.liveOn': 'This server has an Adaption proxy configured. Requests try it first (redacted text only) and fall back to the rules reader. Not evaluated in this build.',
  'set.adaption.liveOff': 'This server has no Adaption credentials. Requests are read by the rules reader (rules-v1).',
  'pp.open': 'Item passport', 'pp.eyebrow': 'Item passport', 'pp.notFound': 'Item not found.', 'pp.item': 'About this item',
  'pp.from': 'From', 'pp.neighbour': 'A neighbour in {zone}', 'pp.mode': 'Offered as', 'pp.mode.donate': 'A gift', 'pp.mode.lend': 'A loan ({days} days)', 'pp.mode.service': 'Time or a service',
  'pp.listed': 'Listed', 'pp.bestBefore': 'Best before', 'pp.sealed': 'Sealed', 'pp.allergens': 'Allergens', 'pp.restrictions': 'Conditions',
  'pp.selfReported': 'Condition and details are as described by the donor. Relay does not inspect items.',
  'pp.qr': 'Label', 'pp.qr.aria': 'QR code linking to this passport', 'pp.qr.help': 'Print and stick it on the item or box. Scanning opens this page; it contains no personal details.', 'pp.print': 'Print',
  'pp.chain': 'Where it has been', 'pp.chain.none': 'Not matched yet.', 'pp.someone': 'Someone', 'pp.household': 'A household in {zone}',
  'pp.verified': 'handoff code checked', 'pp.loanBack': 'Loan finished — back with the owner.',
  'plan.sharePreview': 'Preview the share page', 'plan.shareUrl': 'Share link',
  'sh.eyebrow': 'Shared request', 'sh.gone': 'This link is not valid any more.', 'sh.urgent': 'urgent', 'sh.agreed': 'Agreed — on its way', 'sh.matched': 'A donor has been found', 'sh.still': 'Still needed: {n}',
  'sh.privacy': 'Shared by the person who asked. It shows only what is needed and the neighbourhood — no names, addresses or personal story.', 'sh.give': 'I can help with something',
};
export const PP_ES: Record<string, string> = {
  'set.adaption.liveOn': 'Este servidor tiene un proxy de Adaption configurado. Las solicitudes lo prueban primero (solo texto sin datos personales) y si falla se usa el lector de reglas. No evaluado en esta versión.',
  'set.adaption.liveOff': 'Este servidor no tiene credenciales de Adaption. Las solicitudes las lee el lector de reglas (rules-v1).',
  'pp.open': 'Pasaporte del artículo', 'pp.eyebrow': 'Pasaporte del artículo', 'pp.notFound': 'No se encontró el artículo.', 'pp.item': 'Sobre este artículo',
  'pp.from': 'De', 'pp.neighbour': 'Un vecino de {zone}', 'pp.mode': 'Ofrecido como', 'pp.mode.donate': 'Regalo', 'pp.mode.lend': 'Préstamo ({days} días)', 'pp.mode.service': 'Tiempo o servicio',
  'pp.listed': 'Publicado', 'pp.bestBefore': 'Consumir antes de', 'pp.sealed': 'Sellado', 'pp.allergens': 'Alérgenos', 'pp.restrictions': 'Condiciones',
  'pp.selfReported': 'El estado y los detalles son los que indica el donante. Relay no inspecciona artículos.',
  'pp.qr': 'Etiqueta', 'pp.qr.aria': 'Código QR que enlaza a este pasaporte', 'pp.qr.help': 'Imprímala y péguela en el artículo o la caja. Al escanearla se abre esta página; no contiene datos personales.', 'pp.print': 'Imprimir',
  'pp.chain': 'Por dónde ha pasado', 'pp.chain.none': 'Aún sin emparejar.', 'pp.someone': 'Alguien', 'pp.household': 'Un hogar de {zone}',
  'pp.verified': 'código de entrega verificado', 'pp.loanBack': 'Préstamo terminado: de vuelta con su dueño.',
  'plan.sharePreview': 'Ver la página para compartir', 'plan.shareUrl': 'Enlace para compartir',
  'sh.eyebrow': 'Solicitud compartida', 'sh.gone': 'Este enlace ya no es válido.', 'sh.urgent': 'urgente', 'sh.agreed': 'Acordado: en camino', 'sh.matched': 'Se encontró un donante', 'sh.still': 'Aún falta: {n}',
  'sh.privacy': 'Lo compartió quien lo pidió. Muestra solo lo que se necesita y el barrio: sin nombres, direcciones ni historia personal.', 'sh.give': 'Puedo ayudar con algo',
};
