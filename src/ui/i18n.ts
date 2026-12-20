/** English + Spanish UI strings. Every visible string goes through t(). */
import { createContext, useContext } from 'react';
import { CATEGORIES, FN_BY_ID, FUNCTIONS, KIND_BY_ID } from '../engine/catalog';
import type { Reason } from '../engine/compat';
import { CAMP_EN, CAMP_ES } from './i18n-camp';
import { OBJ_EN, OBJ_ES } from './i18n-obj';
import { MAP_EN, MAP_ES } from './i18n-map';
import { BIZ_EN, BIZ_ES } from './i18n-biz';
import { PP_EN, PP_ES } from './i18n-pp';
import { UX_EN, UX_ES } from './i18n-ux';
import { EDU_EN, EDU_ES } from './i18n-edu';
import { WIN_EN, WIN_ES } from './i18n-winter';
import { GIVE_EN, GIVE_ES, REQ_EN, REQ_ES } from './i18n-give';
import { LIVE_EN, LIVE_ES } from './i18n-live';
import { ORG_EN, ORG_ES } from './i18n-org';
import type { AllocationState, ParticipantKind, UnmetReason, Window } from '../engine/types';

export type Lang = 'en' | 'es';

type Dict = Record<string, string>;

const en: Dict = {
  'app.tagline': 'Turn what we have into what we need.',
  'app.skip': 'Skip to main content',
  'app.demoBanner': 'Riverbend demo · All people, offers and requests are fictional.',
  'app.offline': 'You are offline. Saved plans still work; changes stay on this device.',
  'nav.home': 'Home', 'nav.discover': 'Discover', 'nav.give': 'Give', 'nav.request': 'Request', 'nav.plans': 'My plans', 'nav.community': 'Community',
  'nav.messages': 'Messages', 'nav.org': 'Organization', 'nav.impact': 'Impact', 'nav.settings': 'Settings', 'nav.network': 'Network', 'nav.simulator': 'Allocation lab', 'nav.scenarios': 'Demo scenarios',
  'nav.more': 'More', 'nav.menu': 'Menu', 'nav.main': 'Main',
  'acting.label': 'Viewing as', 'acting.coordinator': 'Community coordinator', 'acting.help': 'Demo accounts. Switch to see Relay as a family, a school, a business or a volunteer.',
  // landing
  'land.title': 'Turn what we have into what we need.',
  'land.lede': 'Relay is a free coordination platform for neighbours, schools, businesses and community groups. Tell it what you have or what you need — it builds a complete plan: which items, from whom, how they get there, and what is still missing.',
  'land.cta.give': 'I have something to give', 'land.cta.request': 'I need something', 'land.cta.demo': 'See a plan come together',
  'land.how': 'How Relay works',
  'land.step1.t': 'Say it your way', 'land.step1.d': 'Describe a need in plain English or Spanish. Relay turns it into a checklist you can edit. Private details are removed.',
  'land.step2.t': 'Relay builds the whole plan', 'land.step2.d': 'Items from several donors, a volunteer driver, a time that works for everyone — matched together, not one search at a time.',
  'land.step3.t': 'Fair when things are scarce', 'land.step3.d': 'When there is not enough to go around, Relay spreads help so no request is left with nothing, and shows exactly why.',
  'land.step4.t': 'Plans that survive change', 'land.step4.d': 'If a volunteer cancels, Relay rebuilds the plan around what people already confirmed.',
  'land.live': 'Right now in the demo community', 'land.live.note': 'Computed live from synthetic data by the allocation engine.',
  'land.stat.listings': 'things offered', 'land.stat.requests': 'requests', 'land.stat.matched': 'of needed items matched', 'land.stat.trips': 'volunteer trips planned',
  'land.free': 'Free for individuals, schools, nonprofits, volunteers and everyone receiving help.',
  'land.forOrgs': 'For organizations', 'land.forOrgs.d': 'Bulk-import surplus, manage members, see where help is stuck, and export impact reports.',
  // common
  'c.save': 'Save', 'c.cancel': 'Cancel', 'c.close': 'Close', 'c.edit': 'Edit', 'c.remove': 'Remove', 'c.add': 'Add', 'c.back': 'Back', 'c.next': 'Next', 'c.yes': 'Yes', 'c.no': 'No',
  'c.search': 'Search', 'c.all': 'All', 'c.any': 'Any', 'c.none': 'None', 'c.km': '{n} km', 'c.units': '{n} units', 'c.of': '{a} of {b}', 'c.qty': 'Quantity', 'c.area': 'Area',
  'c.synthetic': 'Synthetic', 'c.verified': 'Verified', 'c.unverified': 'Not verified', 'c.report': 'Report', 'c.why': 'Why this match?', 'c.details': 'Details', 'c.view': 'View',
  'c.loading': 'Working…', 'c.empty': 'Nothing here yet.', 'c.error': 'Something went wrong.', 'c.retry': 'Try again', 'c.optional': 'optional', 'c.required': 'required', 'c.export': 'Export', 'c.import': 'Import',
  'c.newest': 'Newest', 'c.nearest': 'Nearest', 'c.mostNeeded': 'Most needed', 'c.sort': 'Sort', 'c.filter': 'Filter', 'c.reset': 'Reset', 'c.apply': 'Apply', 'c.run': 'Run',
  'c.donate': 'Give away', 'c.lend': 'Lend', 'c.service': 'Service', 'c.delivers': 'Can deliver', 'c.lending': 'Lending · {n} days', 'c.available': 'Available', 'c.left': '{n} left',
  'c.condition': 'Condition', 'c.when': 'When', 'c.who': 'Who', 'c.what': 'What', 'c.status': 'Status', 'c.urgency': 'Urgency', 'c.essential': 'Essential', 'c.languages': 'Languages',
  'cond.new': 'New', 'cond.like-new': 'Like new', 'cond.good': 'Good', 'cond.fair': 'Fair',
  'urg.1': 'Flexible', 'urg.2': 'Soon', 'urg.3': 'Urgent',
  'day.0': 'Mon', 'day.1': 'Tue', 'day.2': 'Wed', 'day.3': 'Thu', 'day.4': 'Fri', 'day.5': 'Sat', 'day.6': 'Sun',
  // states
  'state.proposed': 'Proposed', 'state.reserved': 'Reserved', 'state.confirmed': 'Confirmed', 'state.collected': 'Collected', 'state.delivered': 'Delivered', 'state.completed': 'Completed',
  'state.released': 'Released', 'state.declined': 'Declined',
  'state.proposed.help': 'Relay suggests this. Nobody has agreed yet.',
  'act.reserve': 'Reserve', 'act.confirm': 'Donor confirms', 'act.collect': 'Mark collected', 'act.deliver': 'Confirm delivery', 'act.complete': 'Mark complete', 'act.release': 'Release',
  'act.approve': 'Accept substitute', 'act.decline': 'Decline substitute', 'act.code': 'Handoff code', 'act.codePrompt': 'Enter the 6-digit code the recipient shows you', 'act.codeWrong': 'That code does not match.',
  'act.needsApproval': 'Accept or decline this substitute first.',
  // routes
  'route.pickup': 'You pick up', 'route.delivery': 'Donor delivers', 'route.volunteer': 'Volunteer driver', 'route.none': 'No transport needed',
  'route.driver': '{name} ({vehicle})', 'route.at': '{day} {start}–{end}',
  'veh.car': 'car', 'veh.suv': 'SUV', 'veh.van': 'van', 'veh.truck': 'truck',
  // reasons
  'r.exact': 'Exactly what was asked for: {kind}', 'r.substitute': 'Substitute: {kind} does the same job', 'r.meets': 'Meets requirement: {key}',
  'r.on-site-or-remote': 'Provided on site or remotely — no transport needed', 'r.service-nearby': 'Provider is {km} km away', 'r.donor-delivers': 'Donor delivers ({km} km)',
  'r.requester-picks-up': 'You can pick up ({km} km)', 'r.volunteer-needed': 'Needs a volunteer driver — {n} could help', 'r.preferences': 'Preferences met: {met} of {total}',
  'r.unavailable': 'No longer available', 'r.wrong-function': 'Does a different job', 'r.declined': 'You declined {kind}', 'r.exact-only': 'You asked for {kind} only',
  'r.missing-requirement': 'Does not meet: {key}', 'r.attribute-mismatch': '{key} is {have}, needs {want}', 'r.orgs-only': 'Donor gives only to organizations', 'r.schools-only': 'Donor gives only to schools', 'r.campaign-only': 'Donated only for a specific campaign',
  'r.no-shared-time': 'No time when both are available', 'r.too-far': 'Too far ({km} km)', 'r.never-free-together': 'Donor and you are never free at the same time, and no driver bridges it', 'r.no-driver': 'Needs transport and no volunteer can do it',
  'req.home': 'usable at home', 'req.offline': 'works without internet', 'req.portable': 'portable', 'req.keyboard': 'has a keyboard', 'req.permanent': 'yours to keep',
  'req.magnification400': '400× or better', 'req.inPerson': 'in person', 'req.size': 'size', 'req.grade': 'grade', 'req.language': 'language', 'req.subject': 'subject', 'req.connector': 'connector', 'req.diet': 'diet',
  // unmet
  'un.no-compatible-supply': 'Nothing suitable has been offered yet', 'un.all-compatible-taken': 'Everything suitable is already going to other requests',
  'un.transport-unavailable': 'Available, but nobody can move it', 'un.schedule-conflict': 'Available, but no time works for everyone', 'un.out-of-range': 'Available, but too far away',
  'un.dependency-unmet': 'Waiting on another item it depends on', 'un.substitute-declined': 'Only substitutes you declined are available',
  'un.missing': '{n} still needed',
  // discover
  'disc.title': 'Discover', 'disc.offered': 'Offered', 'disc.needed': 'Needed', 'disc.placeholder': 'Search: desk, laptop, abrigo…', 'disc.category': 'Category', 'disc.mode': 'Type',
  'disc.results': '{n} results', 'disc.save': 'Save this search', 'disc.saved': 'Saved searches', 'disc.savedName': 'Name for this search', 'disc.noResults': 'No results. Try fewer filters — or post a request so donors can find you.',
  'disc.goingTo': 'In the current plan', 'disc.couldHelp': 'Could also help', 'disc.noneYet': 'Not in any plan yet.', 'disc.needs': '{n} needs', 'disc.matched': '{a} of {b} matched',
  'disc.privacy': 'Requests show what is needed and the area only. Personal details are shared only with confirmed matches.',
  // give
  'give.title': 'Offer something', 'give.lede': 'Items, loans, time or skills. You can edit or remove it any time.',
  'give.describe': 'Describe it in your own words', 'give.describe.ph': 'e.g. Two kids winter coats, size youth S, good condition. I can drop off in Eastside on Saturday.', 'give.suggest': 'Fill the form from my description',
  'give.suggested': 'Suggested from your description — please check every field.', 'give.noSuggest': 'Could not recognise the item — please choose a category.',
  'give.photo': 'Photo', 'give.photo.note': 'Shown on your listing. Relay does not analyse photos — choose the category yourself.',
  'give.what': 'What is it?', 'give.kind': 'Item or service', 'give.titleF': 'Title', 'give.desc': 'Description', 'give.mode': 'How are you offering it?', 'give.lendDays': 'Lend for how many days?',
  'give.where': 'Approximate area', 'give.where.note': 'Only the neighbourhood is shown. Exact pickup details are shared after you confirm a match.',
  'give.when': 'When can it be picked up or provided?', 'give.from': 'From', 'give.to': 'To', 'give.deliver': 'I can deliver', 'give.range': 'Delivery distance (km)',
  'give.restrict': 'Restrictions', 'give.restrict.orgs': 'Organizations only', 'give.restrict.schools': 'Schools only', 'give.recurring': 'I can offer this again every week',
  'give.submit': 'Publish listing', 'give.done': 'Listed! Here is who it could help right now:', 'give.doneNone': 'Listed. Nobody needs this right now — Relay will match it when someone does.',
  'give.bulk': 'Bulk import (CSV)', 'give.bulk.help': 'Columns: title, kind, quantity, condition, zone, mode, can_deliver, delivery_km, days, start, end, attributes (key=value;key=value)',
  'give.bulk.paste': 'Paste CSV', 'give.bulk.preview': 'Check {n} rows', 'give.bulk.valid': '{n} valid', 'give.bulk.invalid': '{n} with problems', 'give.bulk.import': 'Import {n} valid rows', 'give.bulk.done': 'Imported {n} listings.',
  'give.bulk.sample': 'Load an example', 'give.attr.size': 'Size', 'give.attr.grade': 'Grade', 'give.attr.subject': 'Subject', 'give.attr.language': 'Language', 'give.attr.connector': 'Connector', 'give.attr.diet': 'Diet',
  'give.dup': 'You already have a similar listing: “{title}”. Publish anyway?', 'give.duplicateOk': 'Publish anyway',
  // request
  'req.title': 'Ask for help', 'req.lede': 'Describe what you need — a single item or a whole goal like “get my kids ready for school”. Write in English or Spanish.',
  'req.text.ph': 'e.g. We just moved here with two kids in 3rd and 7th grade. We need beds, school supplies and a computer for homework. We don’t have a car.',
  'req.understand': 'Turn this into a checklist', 'req.review': 'Check the checklist', 'req.review.help': 'Relay read your words and made this list. Change anything that is wrong. Nothing is shared until you save.',
  'req.removed': 'We removed private details you do not need to share: {types}.', 'req.never': 'Relay never asks for immigration status, ID numbers, or health information.',
  'req.goalTitle': 'Name this request', 'req.add': 'Add an item', 'req.substitutes': 'Similar items are OK', 'req.depends': 'Only useful together with', 'req.questions': 'A few questions',
  'req.pickup': 'I can pick things up', 'req.pickupRange': 'How far can you travel? (km)', 'req.availability': 'When are you available?', 'req.submit': 'Save and build my plan',
  'req.extractor': 'Read by: {name} (works offline, on this device)', 'req.confidence': 'confidence', 'req.noNeeds': 'Add at least one item.',
  'type.sizeHint': 'e.g. youth-S, adult-M, kids-12', 'type.gradeHint': '1–12', 'type.langHint': 'es, ar, en…', 'type.subjectHint': 'math, reading…',
  // plans
  'plans.title': 'My plans', 'plans.allTitle': 'All requests', 'plans.none': 'No requests yet.', 'plans.new': 'New request', 'plans.progress': '{a} of {b} items matched',
  'plan.needs': 'What is needed', 'plan.chain': 'How it comes together', 'plan.next': 'Next steps', 'plan.unmet': 'Still missing', 'plan.alternatives': 'Other options', 'plan.noAlternatives': 'No other compatible options right now.',
  'plan.from': 'From {name}', 'plan.privateText': 'Original request (visible to you and confirmed matches only)', 'plan.summary': '{met} of {total} needs fully matched · {proposed} proposed · {locked} agreed',
  'plan.complete': 'Every essential need is matched.', 'plan.incomplete': '{n} essential needs are not fully matched yet.', 'plan.dependsOn': 'Depends on: {label}',
  'plan.step.approve': 'Decide on the substitute for “{label}”', 'plan.step.reserve': 'Reserve “{label}” from {name}', 'plan.step.confirm': 'Wait for {name} to confirm “{label}”',
  'plan.step.collect': 'Hand off “{label}” — {route}', 'plan.step.deliver': 'Confirm “{label}” arrived (code {code})', 'plan.step.unmet': 'Find “{label}” — {reason}',
  'plan.reserveAll': 'Reserve all proposed', 'plan.history': 'History', 'plan.whatHelps': 'What would help', 'plan.notFound': 'Request not found.', 'plan.shareLink': 'Copy share link',
  'plan.shared': 'Link copied. It shows the needs and area only — no names or personal details.', 'plan.legend': 'Legend',
  'plan.atRisk': 'Agreed, but the driver cancelled — looking for another', 'plan.qty': '×{n}',
  'plan.changed': 'What changed and why', 'plan.changed.why': '{label}. Relay kept every reserved and confirmed item and rebuilt only what it had to.',
  'plan.changed.rerouted': '{item}: driver {from} → {to}', 'plan.changed.added': 'New: {item}', 'plan.changed.removed': 'No longer in this plan: {item}', 'plan.changed.qty': '{item}: {from} → {to}',
  'plan.changed.atRisk': 'Still needs a driver: {item}', 'plan.changed.broken': 'Withdrawn by the donor: {item}', 'plan.changed.units': 'Items matched across the whole community: {a} → {b}', 'plan.changed.none': 'Nothing in this plan had to change.',
  'act.driverCancel': 'Driver can’t make it', 'act.withdraw': 'Donor withdraws item', 'ev.cancel': '{name} cancelled their volunteer trips', 'ev.withdraw': '“{title}” was withdrawn',
  'sens.id-number': 'ID number', 'sens.phone': 'phone number', 'sens.email': 'email address', 'sens.street-address': 'street address', 'sens.immigration': 'immigration status', 'sens.health': 'health information',
  // network
  'net.title': 'Resource network', 'net.lede': 'Every proposed and agreed transfer in the community: donors on the left, volunteer drivers in the middle, people and groups receiving on the right.',
  'net.filter': 'Show category', 'net.donors': 'Donors', 'net.drivers': 'Drivers', 'net.recipients': 'Receiving', 'net.select': 'Select a node to see its connections.', 'net.direct': 'Direct (pickup, delivery or service)',
  // community
  'com.title': 'Community dashboard', 'com.synthetic': 'All figures are computed from the synthetic demo community and the actions taken in this browser.',
  'com.fulfilled': 'Items matched', 'com.needsMet': 'Needs fully met', 'com.helped': 'Requests helped', 'com.complete': 'Requests complete', 'com.fairness': 'Fairness (Jain index)', 'com.minCov': 'Least-served request',
  'com.unmetBy': 'Unmet demand by kind', 'com.idle': 'Offered but not needed (yet)', 'com.transport': 'Volunteer transport', 'com.trips': '{n} trips, {km} km', 'com.capacity': '{used} of {max} possible trips booked',
  'com.bottlenecks': 'Bottlenecks: what would unlock the most help', 'com.bottlenecks.help': 'Each option is tested by re-running the allocation engine with that one change.',
  'com.bn.goals': '+{n} complete requests', 'com.bn.needs': '+{n} needs met', 'com.bn.units': '+{n} items', 'com.bn.helped': 'helps {n} requests', 'com.bn.none': 'No single change tested here improves the plan.',
  'com.map': 'Where needs and offers are', 'com.map.supply': 'offers', 'com.map.demand': 'unmet needs', 'com.stale': 'Listings that may be stale', 'com.dups': 'Possible duplicate listings',
  'com.events': 'Recent changes and replans', 'com.noEvents': 'No disruptions yet.', 'com.byZone': 'By area', 'com.recurring': 'Recurring shortages',
  'com.recurring.help': 'Kinds that are short across several requests — the most useful things to donate next.',
  'bn.vol-weekday.t': 'One more {vehicle} driver, weekday daytime', 'bn.vol-weekday.d': 'A volunteer {vehicle} (capacity {cap}) based in {hub}, Mon–Fri 9–17, up to 4 trips.',
  'bn.vol-weekend.t': 'One more van driver, Saturday', 'bn.vol-weekend.d': 'A volunteer van (capacity 30) based in {hub}, Saturday 9–17, up to 4 trips.',
  'bn.supply.t': '{units} more: {kind}{attrs}', 'bn.supply.d': '{units} units dropped off at a hub in {hub}, deliverable within 12 km on weekdays 9–17 and Saturday 9–13.',
  'bn.window-sat.t': 'Donors add a Saturday-morning pickup window', 'bn.window-sat.d': 'Every donor listing with only weekday windows also allows Saturday 9–12.',
  // simulator
  'sim.title': 'Allocation lab', 'sim.lede': 'Compare Relay’s fair allocation with simple approaches on the same community. Every number is computed now, in your browser.',
  'sim.method.relay': 'Relay (fair min-cost flow)', 'sim.method.fcfs': 'First come, first served', 'sim.method.nearest': 'Nearest compatible', 'sim.method.manual': 'Manual search (model)',
  'sim.manual.help': 'Models one person searching alone: exact item only, newest listing first, no volunteer driver coordination.',
  'sim.policy': 'Relay policy', 'sim.pol.balanced': 'Balanced (default)', 'sim.pol.urgent': 'Most urgent first', 'sim.pol.volume': 'Most items moved', 'sim.pol.closest': 'Shortest distance',
  'sim.w.urgency': 'Weight of urgency', 'sim.w.coverage': 'Spread help (first items to each need)', 'sim.w.distance': 'Cost of distance', 'sim.w.volunteer': 'Cost of using a volunteer', 'sim.w.quality': 'Weight of match quality',
  'sim.metric': 'Metric', 'sim.better': 'Best', 'sim.worse': 'Relay does worse here', 'sim.coverage': 'Coverage of each request (sorted)', 'sim.scarce': 'Who got the scarce items?', 'sim.scarce.fn': 'Resource', 'sim.scarce.request': 'Request', 'sim.scarce.asked': 'Asked for', 'sim.disrupt': 'Disruption test',
  'sim.disrupt.help': 'Cancel each volunteer the plan uses, one at a time, and compare: replanning that keeps agreements and prefers the old plan vs. replanning from scratch.',
  'sim.disrupt.run': 'Cancel each of the {n} drivers in turn', 'sim.disrupt.changes': 'Allocations changed per cancellation', 'sim.stable': 'Relay replan (stable)', 'sim.naive': 'From scratch',
  'sim.ms': 'Compute time', 'sim.useInApp': 'Use this policy in the app',
  'm.unitsMatched': 'Items matched', 'm.needsFullyMet': 'Needs fully met', 'm.recipientsHelped': 'Requests helped', 'm.goalsComplete': 'Requests complete', 'm.minCoverage': 'Least-served request',
  'm.jain': 'Fairness (Jain)', 'm.goalsWithNothing': 'Requests with nothing', 'm.volunteerTrips': 'Volunteer trips', 'm.volunteerKm': 'Volunteer km', 'm.substitutes': 'Substitutes used', 'm.utilization': 'Offered items used',
  'm.unresolvedDependencies': 'Blocked by a dependency', 'm.ms': 'Compute time (ms)',
  // scenarios
  'sc.title': 'Demo scenarios', 'sc.lede': 'Each scenario uses the real engine on the synthetic community. Run one, then follow the hint.', 'sc.run': 'Run scenario', 'sc.resetFirst': 'Resets the demo data first.',
  'sc.A': 'A newly arrived family gets two children ready for school', 'sc.A.d': 'A request written in Spanish becomes nine needs, filled by six donors, an interpreter and a volunteer driver.',
  'sc.B': 'A school gathers lab equipment from several donors', 'sc.B.d': 'Microscopes come from a university, a retired teacher and a loan from another school. Stereo microscopes are rejected: they cannot show cells.',
  'sc.C': 'A business has furniture but no way to move it', 'sc.C.d': 'Office desks and chairs reach a shelter study room through a volunteer van — and the plan shows what is still stuck.',
  'sc.D': 'Three schools compete for a limited number of computers', 'sc.D.d': 'Compare fair allocation with first-come-first-served in the Allocation lab.',
  'sc.E': 'A volunteer cancels and the plan is rebuilt', 'sc.E.d': 'The family’s plan is confirmed, then their driver cancels. Relay keeps every agreement and finds another driver.',
  'sc.F': 'One missing resource would unlock several requests', 'sc.F.d': 'The bottleneck finder tests possible additions with the real engine and ranks them by how much help they unlock.',
  // messages
  'msg.title': 'Messages', 'msg.none': 'No conversations yet. A conversation starts when an item is reserved.', 'msg.ph': 'Write a message…', 'msg.send': 'Send', 'msg.local': 'Messages are stored on this device for the demo. No SMS or email is sent.',
  'msg.sys.reserved': 'Reserved by {by}.', 'msg.sys.confirmed': 'The donor confirmed. The recipient will show a one-time code at handoff.', 'msg.sys.collected': 'Picked up.', 'msg.sys.delivered': 'Delivered — code checked.', 'msg.sys.completed': 'Marked complete.',
  'msg.sys.transport': 'The driver changed: {from} → {to}.', 'msg.sys.withdrawn': 'This item was withdrawn by the donor. Relay is looking for a replacement.', 'msg.thread': '{item} → {who}',
  // org
  'org.title': 'Organization', 'org.notOrg': 'You are viewing as an individual. Switch to an organization account to manage members, inventory and reports.',
  'org.profile': 'Profile', 'org.members': 'Members and permissions', 'org.addMember': 'Add member', 'org.role.admin': 'Admin', 'org.role.editor': 'Editor', 'org.role.viewer': 'Viewer', 'org.memberName': 'Name',
  'org.inventory': 'Inventory', 'org.history': 'Inventory history', 'org.surplus': 'Surplus to review', 'org.moderation': 'Community reports', 'org.noReports': 'No open reports.', 'org.dismiss': 'Dismiss', 'org.takeDown': 'Remove listing',
  'org.export': 'Export impact report (CSV)', 'org.exportJson': 'Export all demo data (JSON)', 'org.importJson': 'Import demo data (JSON)', 'org.pause': 'Pause', 'org.resume': 'Resume', 'org.withdraw': 'Withdraw',
  'org.allocated': '{n} allocated', 'org.verifiedHow': 'Verified organizations were checked by a coordinator (demo: preset).', 'org.wishlist': 'Wishlist', 'org.wishlist.help': 'Things your organization regularly needs. Donors see these as suggestions.',
  // impact
  'imp.title': 'Impact', 'imp.lede': 'Counted only from handoffs marked complete in this browser, plus the current plan. Nothing is estimated unless labelled.',
  'imp.given': 'Items given', 'imp.received': 'Items received', 'imp.completed': 'Completed handoffs', 'imp.inPlan': 'Items in the current plan', 'imp.kg': 'Estimated weight kept in use',
  'imp.kg.note': 'Estimate = completed items × typical weight per kind (assumptions below). Not measured.', 'imp.assumptions': 'Weight assumptions', 'imp.none': 'Nothing completed yet. Complete a handoff in a plan to see it here.',
  'imp.strategic': 'Most useful things to donate now', 'imp.strategic.help': 'From the bottleneck analysis: kinds whose addition would help the most requests.',
  // settings
  'set.title': 'Settings', 'set.lang': 'Language', 'set.text': 'Text size', 'set.motion': 'Reduce motion', 'set.reset': 'Reset demo data', 'set.reset.confirm': 'This clears everything you changed in this browser and reloads the synthetic community. Continue?',
  'set.privacy': 'Privacy', 'set.privacy.d': 'Everything is stored only in this browser. Only approximate areas are used — never street addresses. Relay never asks for immigration status.',
  'set.adaption': 'AI request understanding', 'set.adaption.d': 'Requests are read by Relay’s built-in rule-based reader on this device. An Adaption Labs connector is prepared in the code but not connected in this build.',
  'set.offline': 'Offline', 'set.offline.d': 'After the first visit, Relay loads without a connection. Your saved plans and changes are kept on this device.',
  'set.onboarding': 'Show the welcome tour again',
  // onboarding
  'on.title': 'Welcome to Relay', 'on.1': 'This is a demo with a fictional community, so you can try everything safely.', 'on.2': 'Use “Viewing as” at the top to switch between a family, a school, a business and a coordinator.',
  'on.3': 'Start with Demo scenarios to see the six key situations, or just explore.', 'on.go': 'Start', 'on.scenarios': 'Open demo scenarios',
  // report
  'rep.title': 'Report this', 'rep.reason': 'What is wrong?', 'rep.unsafe': 'Unsafe or prohibited item', 'rep.scam': 'Looks like a scam', 'rep.private': 'Shares private information', 'rep.other': 'Something else',
  'rep.note': 'Anything else? (optional)', 'rep.send': 'Send report', 'rep.thanks': 'Thanks — a coordinator will review it.',
  // kinds of participant
  'pk.individual': 'Individual', 'pk.family': 'Household', 'pk.business': 'Business', 'pk.school': 'School', 'pk.university': 'University', 'pk.nonprofit': 'Nonprofit', 'pk.charity': 'Charity',
  'pk.library': 'Library', 'pk.community-center': 'Community center', 'pk.food-pantry': 'Food pantry', 'pk.shelter': 'Shelter', 'pk.volunteer-org': 'Volunteer organization', 'pk.public-service': 'Public service',
};

const es: Dict = {
  'app.tagline': 'Convertir lo que tenemos en lo que necesitamos.',
  'app.skip': 'Saltar al contenido principal',
  'app.demoBanner': 'Demo de Riverbend · Personas, ofertas y solicitudes ficticias.',
  'app.offline': 'Sin conexión. Los planes guardados siguen funcionando; los cambios se quedan en este dispositivo.',
  'nav.home': 'Inicio', 'nav.discover': 'Explorar', 'nav.give': 'Dar', 'nav.request': 'Pedir', 'nav.plans': 'Mis planes', 'nav.community': 'Comunidad',
  'nav.messages': 'Mensajes', 'nav.org': 'Organización', 'nav.impact': 'Impacto', 'nav.settings': 'Ajustes', 'nav.network': 'Red', 'nav.simulator': 'Laboratorio de asignación', 'nav.scenarios': 'Escenarios de demostración',
  'nav.more': 'Más', 'nav.menu': 'Menú', 'nav.main': 'Principal',
  'acting.label': 'Viendo como', 'acting.coordinator': 'Coordinación comunitaria', 'acting.help': 'Cuentas de demostración. Cambie para ver Relay como familia, escuela, negocio o voluntario.',
  'land.title': 'Convertir lo que tenemos en lo que necesitamos.',
  'land.lede': 'Relay es una plataforma gratuita de coordinación para vecinos, escuelas, negocios y grupos comunitarios. Diga lo que tiene o lo que necesita y Relay arma un plan completo: qué artículos, de quién, cómo llegan y qué falta todavía.',
  'land.cta.give': 'Tengo algo para dar', 'land.cta.request': 'Necesito algo', 'land.cta.demo': 'Ver cómo se arma un plan',
  'land.how': 'Cómo funciona Relay',
  'land.step1.t': 'Dígalo a su manera', 'land.step1.d': 'Describa lo que necesita en español o inglés. Relay lo convierte en una lista que puede editar. Se eliminan los datos privados.',
  'land.step2.t': 'Relay arma el plan completo', 'land.step2.d': 'Artículos de varios donantes, un conductor voluntario y un horario que sirve a todos, coordinados juntos y no búsqueda por búsqueda.',
  'land.step3.t': 'Justo cuando algo escasea', 'land.step3.d': 'Cuando no alcanza para todos, Relay reparte la ayuda para que ninguna solicitud se quede sin nada, y explica por qué.',
  'land.step4.t': 'Planes que resisten cambios', 'land.step4.d': 'Si un voluntario cancela, Relay rehace el plan respetando lo que la gente ya confirmó.',
  'land.live': 'Ahora mismo en la comunidad de demostración', 'land.live.note': 'Calculado en vivo con datos ficticios por el motor de asignación.',
  'land.stat.listings': 'cosas ofrecidas', 'land.stat.requests': 'solicitudes', 'land.stat.matched': 'de los artículos necesarios asignados', 'land.stat.trips': 'viajes de voluntarios planeados',
  'land.free': 'Gratis para personas, escuelas, organizaciones sin fines de lucro, voluntarios y para quien recibe ayuda.',
  'land.forOrgs': 'Para organizaciones', 'land.forOrgs.d': 'Importe excedentes en bloque, gestione miembros, vea dónde se atora la ayuda y exporte informes de impacto.',
  'c.save': 'Guardar', 'c.cancel': 'Cancelar', 'c.close': 'Cerrar', 'c.edit': 'Editar', 'c.remove': 'Quitar', 'c.add': 'Agregar', 'c.back': 'Atrás', 'c.next': 'Siguiente', 'c.yes': 'Sí', 'c.no': 'No',
  'c.search': 'Buscar', 'c.all': 'Todo', 'c.any': 'Cualquiera', 'c.none': 'Ninguno', 'c.km': '{n} km', 'c.units': '{n} unidades', 'c.of': '{a} de {b}', 'c.qty': 'Cantidad', 'c.area': 'Zona',
  'c.synthetic': 'Ficticio', 'c.verified': 'Verificada', 'c.unverified': 'Sin verificar', 'c.report': 'Reportar', 'c.why': '¿Por qué esta opción?', 'c.details': 'Detalles', 'c.view': 'Ver',
  'c.loading': 'Trabajando…', 'c.empty': 'Todavía no hay nada.', 'c.error': 'Algo salió mal.', 'c.retry': 'Intentar de nuevo', 'c.optional': 'opcional', 'c.required': 'obligatorio', 'c.export': 'Exportar', 'c.import': 'Importar',
  'c.newest': 'Más recientes', 'c.nearest': 'Más cerca', 'c.mostNeeded': 'Más necesitado', 'c.sort': 'Ordenar', 'c.filter': 'Filtrar', 'c.reset': 'Restablecer', 'c.apply': 'Aplicar', 'c.run': 'Ejecutar',
  'c.donate': 'Regalar', 'c.lend': 'Prestar', 'c.service': 'Servicio', 'c.delivers': 'Puede entregar', 'c.lending': 'Préstamo · {n} días', 'c.available': 'Disponible', 'c.left': 'quedan {n}',
  'c.condition': 'Estado', 'c.when': 'Cuándo', 'c.who': 'Quién', 'c.what': 'Qué', 'c.status': 'Estado', 'c.urgency': 'Urgencia', 'c.essential': 'Esencial', 'c.languages': 'Idiomas',
  'cond.new': 'Nuevo', 'cond.like-new': 'Como nuevo', 'cond.good': 'Bueno', 'cond.fair': 'Usado',
  'urg.1': 'Sin prisa', 'urg.2': 'Pronto', 'urg.3': 'Urgente',
  'day.0': 'lun', 'day.1': 'mar', 'day.2': 'mié', 'day.3': 'jue', 'day.4': 'vie', 'day.5': 'sáb', 'day.6': 'dom',
  'state.proposed': 'Propuesto', 'state.reserved': 'Reservado', 'state.confirmed': 'Confirmado', 'state.collected': 'Recogido', 'state.delivered': 'Entregado', 'state.completed': 'Completado',
  'state.released': 'Liberado', 'state.declined': 'Rechazado',
  'state.proposed.help': 'Relay lo sugiere. Nadie lo ha aceptado todavía.',
  'act.reserve': 'Reservar', 'act.confirm': 'El donante confirma', 'act.collect': 'Marcar como recogido', 'act.deliver': 'Confirmar entrega', 'act.complete': 'Marcar como completado', 'act.release': 'Liberar',
  'act.approve': 'Aceptar sustituto', 'act.decline': 'Rechazar sustituto', 'act.code': 'Código de entrega', 'act.codePrompt': 'Escriba el código de 6 dígitos que le muestra quien recibe', 'act.codeWrong': 'Ese código no coincide.',
  'act.needsApproval': 'Primero acepte o rechace este sustituto.',
  'route.pickup': 'Usted recoge', 'route.delivery': 'El donante entrega', 'route.volunteer': 'Conductor voluntario', 'route.none': 'No necesita transporte',
  'route.driver': '{name} ({vehicle})', 'route.at': '{day} {start}–{end}',
  'veh.car': 'auto', 'veh.suv': 'camioneta', 'veh.van': 'furgoneta', 'veh.truck': 'camión',
  'r.exact': 'Justo lo que se pidió: {kind}', 'r.substitute': 'Sustituto: {kind} cumple la misma función', 'r.meets': 'Cumple el requisito: {key}',
  'r.on-site-or-remote': 'Se ofrece en el lugar o a distancia: no necesita transporte', 'r.service-nearby': 'Quien lo ofrece está a {km} km', 'r.donor-delivers': 'El donante entrega ({km} km)',
  'r.requester-picks-up': 'Usted puede recogerlo ({km} km)', 'r.volunteer-needed': 'Necesita un conductor voluntario: {n} podrían ayudar', 'r.preferences': 'Preferencias cumplidas: {met} de {total}',
  'r.unavailable': 'Ya no está disponible', 'r.wrong-function': 'Sirve para otra cosa', 'r.declined': 'Usted rechazó {kind}', 'r.exact-only': 'Usted pidió solo {kind}',
  'r.missing-requirement': 'No cumple: {key}', 'r.attribute-mismatch': '{key} es {have}, se necesita {want}', 'r.orgs-only': 'El donante solo da a organizaciones', 'r.schools-only': 'El donante solo da a escuelas', 'r.campaign-only': 'Donado solo para una campaña específica',
  'r.no-shared-time': 'No hay un horario en que ambos estén disponibles', 'r.too-far': 'Demasiado lejos ({km} km)', 'r.never-free-together': 'El donante y usted nunca coinciden y ningún conductor puede unirlos', 'r.no-driver': 'Necesita transporte y ningún voluntario puede hacerlo',
  'req.home': 'se puede usar en casa', 'req.offline': 'funciona sin internet', 'req.portable': 'portátil', 'req.keyboard': 'tiene teclado', 'req.permanent': 'para quedárselo',
  'req.magnification400': '400× o más', 'req.inPerson': 'en persona', 'req.size': 'talla', 'req.grade': 'grado', 'req.language': 'idioma', 'req.subject': 'materia', 'req.connector': 'conector', 'req.diet': 'dieta',
  'un.no-compatible-supply': 'Todavía nadie ha ofrecido algo adecuado', 'un.all-compatible-taken': 'Todo lo adecuado ya va para otras solicitudes',
  'un.transport-unavailable': 'Está disponible, pero nadie puede llevarlo', 'un.schedule-conflict': 'Está disponible, pero ningún horario sirve a todos', 'un.out-of-range': 'Está disponible, pero demasiado lejos',
  'un.dependency-unmet': 'Espera otro artículo del que depende', 'un.substitute-declined': 'Solo hay sustitutos que usted rechazó',
  'un.missing': 'faltan {n}',
  'disc.title': 'Explorar', 'disc.offered': 'Se ofrece', 'disc.needed': 'Se necesita', 'disc.placeholder': 'Buscar: escritorio, laptop, abrigo…', 'disc.category': 'Categoría', 'disc.mode': 'Tipo',
  'disc.results': '{n} resultados', 'disc.save': 'Guardar esta búsqueda', 'disc.saved': 'Búsquedas guardadas', 'disc.savedName': 'Nombre de la búsqueda', 'disc.noResults': 'Sin resultados. Pruebe con menos filtros o publique una solicitud para que los donantes le encuentren.',
  'disc.goingTo': 'En el plan actual', 'disc.couldHelp': 'También podría ayudar a', 'disc.noneYet': 'Todavía no está en ningún plan.', 'disc.needs': '{n} necesidades', 'disc.matched': '{a} de {b} asignadas',
  'disc.privacy': 'Las solicitudes muestran solo lo que se necesita y la zona. Los datos personales se comparten solo con coincidencias confirmadas.',
  'give.title': 'Ofrecer algo', 'give.lede': 'Artículos, préstamos, tiempo o habilidades. Puede editarlo o quitarlo cuando quiera.',
  'give.describe': 'Descríbalo con sus palabras', 'give.describe.ph': 'p. ej. Dos abrigos de invierno para niños, talla youth S, buen estado. Puedo entregar en Eastside el sábado.', 'give.suggest': 'Llenar el formulario con mi descripción',
  'give.suggested': 'Sugerido a partir de su descripción. Revise cada campo.', 'give.noSuggest': 'No reconocimos el artículo. Elija una categoría.',
  'give.photo': 'Foto', 'give.photo.note': 'Se muestra en su oferta. Relay no analiza fotos: elija la categoría usted.',
  'give.what': '¿Qué es?', 'give.kind': 'Artículo o servicio', 'give.titleF': 'Título', 'give.desc': 'Descripción', 'give.mode': '¿Cómo lo ofrece?', 'give.lendDays': '¿Por cuántos días lo presta?',
  'give.where': 'Zona aproximada', 'give.where.note': 'Solo se muestra el barrio. Los detalles exactos se comparten cuando usted confirma.',
  'give.when': '¿Cuándo se puede recoger o dar?', 'give.from': 'De', 'give.to': 'A', 'give.deliver': 'Puedo entregar', 'give.range': 'Distancia de entrega (km)',
  'give.restrict': 'Restricciones', 'give.restrict.orgs': 'Solo organizaciones', 'give.restrict.schools': 'Solo escuelas', 'give.recurring': 'Puedo ofrecer esto cada semana',
  'give.submit': 'Publicar oferta', 'give.done': '¡Publicado! A quién podría ayudar ahora mismo:', 'give.doneNone': 'Publicado. Nadie lo necesita ahora; Relay lo asignará cuando alguien lo necesite.',
  'give.bulk': 'Importar en bloque (CSV)', 'give.bulk.help': 'Columnas: title, kind, quantity, condition, zone, mode, can_deliver, delivery_km, days, start, end, attributes (clave=valor;clave=valor)',
  'give.bulk.paste': 'Pegar CSV', 'give.bulk.preview': 'Revisar {n} filas', 'give.bulk.valid': '{n} válidas', 'give.bulk.invalid': '{n} con problemas', 'give.bulk.import': 'Importar {n} filas válidas', 'give.bulk.done': 'Se importaron {n} ofertas.',
  'give.bulk.sample': 'Cargar un ejemplo', 'give.attr.size': 'Talla', 'give.attr.grade': 'Grado', 'give.attr.subject': 'Materia', 'give.attr.language': 'Idioma', 'give.attr.connector': 'Conector', 'give.attr.diet': 'Dieta',
  'give.dup': 'Ya tiene una oferta parecida: «{title}». ¿Publicar de todos modos?', 'give.duplicateOk': 'Publicar de todos modos',
  'req.title': 'Pedir ayuda', 'req.lede': 'Describa lo que necesita: un artículo o una meta completa como «preparar a mis hijos para la escuela». Escriba en español o en inglés.',
  'req.text.ph': 'p. ej. Acabamos de llegar con dos hijos de 3er y 7º grado. Necesitamos camas, útiles y una computadora para la tarea. No tenemos carro.',
  'req.understand': 'Convertir en una lista', 'req.review': 'Revise la lista', 'req.review.help': 'Relay leyó sus palabras e hizo esta lista. Cambie lo que esté mal. No se comparte nada hasta que guarde.',
  'req.removed': 'Quitamos datos privados que no necesita compartir: {types}.', 'req.never': 'Relay nunca pide estatus migratorio, números de identificación ni información de salud.',
  'req.goalTitle': 'Nombre de la solicitud', 'req.add': 'Agregar un artículo', 'req.substitutes': 'Acepto artículos parecidos', 'req.depends': 'Solo sirve junto con', 'req.questions': 'Algunas preguntas',
  'req.pickup': 'Puedo recoger cosas', 'req.pickupRange': '¿Hasta qué distancia puede ir? (km)', 'req.availability': '¿Cuándo está disponible?', 'req.submit': 'Guardar y armar mi plan',
  'req.extractor': 'Leído por: {name} (funciona sin conexión, en este dispositivo)', 'req.confidence': 'confianza', 'req.noNeeds': 'Agregue al menos un artículo.',
  'type.sizeHint': 'p. ej. youth-S, adult-M, kids-12', 'type.gradeHint': '1–12', 'type.langHint': 'es, ar, en…', 'type.subjectHint': 'math, reading…',
  'plans.title': 'Mis planes', 'plans.allTitle': 'Todas las solicitudes', 'plans.none': 'Todavía no hay solicitudes.', 'plans.new': 'Nueva solicitud', 'plans.progress': '{a} de {b} artículos asignados',
  'plan.needs': 'Lo que se necesita', 'plan.chain': 'Cómo se arma', 'plan.next': 'Próximos pasos', 'plan.unmet': 'Todavía falta', 'plan.alternatives': 'Otras opciones', 'plan.noAlternatives': 'Ahora no hay otras opciones compatibles.',
  'plan.from': 'De {name}', 'plan.privateText': 'Solicitud original (solo la ven usted y las coincidencias confirmadas)', 'plan.summary': '{met} de {total} necesidades cubiertas · {proposed} propuestas · {locked} acordadas',
  'plan.complete': 'Todas las necesidades esenciales tienen asignación.', 'plan.incomplete': 'Faltan {n} necesidades esenciales por cubrir.', 'plan.dependsOn': 'Depende de: {label}',
  'plan.step.approve': 'Decida sobre el sustituto de «{label}»', 'plan.step.reserve': 'Reserve «{label}» de {name}', 'plan.step.confirm': 'Espere a que {name} confirme «{label}»',
  'plan.step.collect': 'Entrega de «{label}»: {route}', 'plan.step.deliver': 'Confirme que llegó «{label}» (código {code})', 'plan.step.unmet': 'Buscar «{label}»: {reason}',
  'plan.reserveAll': 'Reservar todo lo propuesto', 'plan.history': 'Historial', 'plan.whatHelps': 'Qué ayudaría', 'plan.notFound': 'No se encontró la solicitud.', 'plan.shareLink': 'Copiar enlace',
  'plan.shared': 'Enlace copiado. Muestra solo las necesidades y la zona, sin nombres ni datos personales.', 'plan.legend': 'Leyenda',
  'plan.atRisk': 'Acordado, pero el conductor canceló: buscando otro', 'plan.qty': '×{n}',
  'plan.changed': 'Qué cambió y por qué', 'plan.changed.why': '{label}. Relay respetó todo lo reservado y confirmado y rehízo solo lo necesario.',
  'plan.changed.rerouted': '{item}: conductor {from} → {to}', 'plan.changed.added': 'Nuevo: {item}', 'plan.changed.removed': 'Ya no está en este plan: {item}', 'plan.changed.qty': '{item}: {from} → {to}',
  'plan.changed.atRisk': 'Todavía necesita conductor: {item}', 'plan.changed.broken': 'El donante lo retiró: {item}', 'plan.changed.units': 'Artículos asignados en toda la comunidad: {a} → {b}', 'plan.changed.none': 'Nada de este plan tuvo que cambiar.',
  'act.driverCancel': 'El conductor no puede ir', 'act.withdraw': 'El donante retira el artículo', 'ev.cancel': '{name} canceló sus viajes de voluntariado', 'ev.withdraw': 'Se retiró «{title}»',
  'sens.id-number': 'número de identificación', 'sens.phone': 'teléfono', 'sens.email': 'correo electrónico', 'sens.street-address': 'dirección', 'sens.immigration': 'estatus migratorio', 'sens.health': 'información de salud',
  'net.title': 'Red de recursos', 'net.lede': 'Todas las transferencias propuestas y acordadas: donantes a la izquierda, conductores voluntarios en el centro y quienes reciben a la derecha.',
  'net.filter': 'Mostrar categoría', 'net.donors': 'Donantes', 'net.drivers': 'Conductores', 'net.recipients': 'Reciben', 'net.select': 'Seleccione un nodo para ver sus conexiones.', 'net.direct': 'Directo (recoger, entregar o servicio)',
  'com.title': 'Panel de la comunidad', 'com.synthetic': 'Todas las cifras se calculan con la comunidad ficticia y las acciones hechas en este navegador.',
  'com.fulfilled': 'Artículos asignados', 'com.needsMet': 'Necesidades cubiertas', 'com.helped': 'Solicitudes con ayuda', 'com.complete': 'Solicitudes completas', 'com.fairness': 'Equidad (índice de Jain)', 'com.minCov': 'Solicitud menos atendida',
  'com.unmetBy': 'Demanda sin cubrir por tipo', 'com.idle': 'Ofrecido pero sin necesidad (por ahora)', 'com.transport': 'Transporte voluntario', 'com.trips': '{n} viajes, {km} km', 'com.capacity': '{used} de {max} viajes posibles reservados',
  'com.bottlenecks': 'Cuellos de botella: qué desbloquearía más ayuda', 'com.bottlenecks.help': 'Cada opción se prueba volviendo a ejecutar el motor de asignación con ese único cambio.',
  'com.bn.goals': '+{n} solicitudes completas', 'com.bn.needs': '+{n} necesidades cubiertas', 'com.bn.units': '+{n} artículos', 'com.bn.helped': 'ayuda a {n} solicitudes', 'com.bn.none': 'Ningún cambio probado aquí mejora el plan.',
  'com.map': 'Dónde están las necesidades y las ofertas', 'com.map.supply': 'ofertas', 'com.map.demand': 'necesidades sin cubrir', 'com.stale': 'Ofertas posiblemente vencidas', 'com.dups': 'Posibles ofertas duplicadas',
  'com.events': 'Cambios y replanificaciones recientes', 'com.noEvents': 'Todavía no hay interrupciones.', 'com.byZone': 'Por zona', 'com.recurring': 'Faltantes recurrentes',
  'com.recurring.help': 'Tipos de artículos que faltan en varias solicitudes: lo más útil para donar ahora.',
  'bn.vol-weekday.t': 'Un conductor más con {vehicle}, entre semana de día', 'bn.vol-weekday.d': 'Un voluntario con {vehicle} (capacidad {cap}) en {hub}, lun–vie 9–17, hasta 4 viajes.',
  'bn.vol-weekend.t': 'Un conductor más con furgoneta, sábado', 'bn.vol-weekend.d': 'Un voluntario con furgoneta (capacidad 30) en {hub}, sábado 9–17, hasta 4 viajes.',
  'bn.supply.t': '{units} más: {kind}{attrs}', 'bn.supply.d': '{units} unidades entregadas en un punto de {hub}, con entrega hasta 12 km entre semana de 9 a 17 y sábados de 9 a 13.',
  'bn.window-sat.t': 'Los donantes agregan un horario el sábado por la mañana', 'bn.window-sat.d': 'Cada oferta que solo tiene horarios entre semana también permite el sábado de 9 a 12.',
  'sim.title': 'Laboratorio de asignación', 'sim.lede': 'Compare la asignación justa de Relay con métodos simples en la misma comunidad. Cada cifra se calcula ahora, en su navegador.',
  'sim.method.relay': 'Relay (flujo de costo mínimo justo)', 'sim.method.fcfs': 'Por orden de llegada', 'sim.method.nearest': 'El compatible más cercano', 'sim.method.manual': 'Búsqueda manual (modelo)',
  'sim.manual.help': 'Modela a una persona buscando sola: solo el artículo exacto, primero lo más reciente y sin coordinar conductores voluntarios.',
  'sim.policy': 'Política de Relay', 'sim.pol.balanced': 'Equilibrada (predeterminada)', 'sim.pol.urgent': 'Lo más urgente primero', 'sim.pol.volume': 'Mover más artículos', 'sim.pol.closest': 'Menor distancia',
  'sim.w.urgency': 'Peso de la urgencia', 'sim.w.coverage': 'Repartir la ayuda (primeros artículos a cada necesidad)', 'sim.w.distance': 'Costo de la distancia', 'sim.w.volunteer': 'Costo de usar un voluntario', 'sim.w.quality': 'Peso de la calidad de la coincidencia',
  'sim.metric': 'Métrica', 'sim.better': 'Mejor', 'sim.worse': 'Aquí Relay es peor', 'sim.coverage': 'Cobertura de cada solicitud (ordenada)', 'sim.scarce': '¿Quién recibió lo que escasea?', 'sim.scarce.fn': 'Recurso', 'sim.scarce.request': 'Solicitud', 'sim.scarce.asked': 'Pidió', 'sim.disrupt': 'Prueba de interrupciones',
  'sim.disrupt.help': 'Cancela uno por uno a cada voluntario que usa el plan y compara: replanificar respetando acuerdos y prefiriendo el plan anterior frente a replanificar desde cero.',
  'sim.disrupt.run': 'Cancelar uno por uno a los {n} conductores', 'sim.disrupt.changes': 'Asignaciones cambiadas por cancelación', 'sim.stable': 'Replanificación de Relay (estable)', 'sim.naive': 'Desde cero',
  'sim.ms': 'Tiempo de cálculo', 'sim.useInApp': 'Usar esta política en la app',
  'm.unitsMatched': 'Artículos asignados', 'm.needsFullyMet': 'Necesidades cubiertas', 'm.recipientsHelped': 'Solicitudes con ayuda', 'm.goalsComplete': 'Solicitudes completas', 'm.minCoverage': 'Solicitud menos atendida',
  'm.jain': 'Equidad (Jain)', 'm.goalsWithNothing': 'Solicitudes sin nada', 'm.volunteerTrips': 'Viajes de voluntarios', 'm.volunteerKm': 'Km de voluntarios', 'm.substitutes': 'Sustitutos usados', 'm.utilization': 'Artículos ofrecidos usados',
  'm.unresolvedDependencies': 'Bloqueadas por dependencia', 'm.ms': 'Tiempo de cálculo (ms)',
  'sc.title': 'Escenarios de demostración', 'sc.lede': 'Cada escenario usa el motor real con la comunidad ficticia. Ejecute uno y siga la pista.', 'sc.run': 'Ejecutar escenario', 'sc.resetFirst': 'Primero restablece los datos de demostración.',
  'sc.A': 'Una familia recién llegada prepara a dos hijos para la escuela', 'sc.A.d': 'Una solicitud escrita en español se vuelve nueve necesidades, cubiertas por seis donantes, una intérprete y un conductor voluntario.',
  'sc.B': 'Una escuela reúne equipo de laboratorio de varios donantes', 'sc.B.d': 'Los microscopios vienen de una universidad, una maestra jubilada y un préstamo de otra escuela. Se rechazan los estereoscópicos: no permiten ver células.',
  'sc.C': 'Un negocio tiene muebles pero no puede moverlos', 'sc.C.d': 'Escritorios y sillas llegan a la sala de estudio de un albergue en una furgoneta voluntaria, y el plan muestra lo que sigue atorado.',
  'sc.D': 'Tres escuelas compiten por pocas computadoras', 'sc.D.d': 'Compare la asignación justa con el orden de llegada en el laboratorio de asignación.',
  'sc.E': 'Un voluntario cancela y el plan se rehace', 'sc.E.d': 'Se confirma el plan de la familia y luego su conductor cancela. Relay respeta cada acuerdo y busca otro conductor.',
  'sc.F': 'Un recurso que falta desbloquearía varias solicitudes', 'sc.F.d': 'El buscador de cuellos de botella prueba posibles adiciones con el motor real y las ordena según cuánta ayuda desbloquean.',
  'msg.title': 'Mensajes', 'msg.none': 'Todavía no hay conversaciones. Una conversación empieza cuando se reserva un artículo.', 'msg.ph': 'Escriba un mensaje…', 'msg.send': 'Enviar', 'msg.local': 'Los mensajes se guardan en este dispositivo para la demostración. No se envían SMS ni correos.',
  'msg.sys.reserved': 'Reservado por {by}.', 'msg.sys.confirmed': 'El donante confirmó. Quien recibe mostrará un código de un solo uso en la entrega.', 'msg.sys.collected': 'Recogido.', 'msg.sys.delivered': 'Entregado: código verificado.', 'msg.sys.completed': 'Marcado como completado.',
  'msg.sys.transport': 'Cambió el conductor: {from} → {to}.', 'msg.sys.withdrawn': 'El donante retiró este artículo. Relay está buscando un reemplazo.', 'msg.thread': '{item} → {who}',
  'org.title': 'Organización', 'org.notOrg': 'Está viendo como persona. Cambie a una cuenta de organización para gestionar miembros, inventario e informes.',
  'org.profile': 'Perfil', 'org.members': 'Miembros y permisos', 'org.addMember': 'Agregar miembro', 'org.role.admin': 'Administración', 'org.role.editor': 'Edición', 'org.role.viewer': 'Lectura', 'org.memberName': 'Nombre',
  'org.inventory': 'Inventario', 'org.history': 'Historial del inventario', 'org.surplus': 'Excedentes por revisar', 'org.moderation': 'Reportes de la comunidad', 'org.noReports': 'No hay reportes abiertos.', 'org.dismiss': 'Descartar', 'org.takeDown': 'Quitar oferta',
  'org.export': 'Exportar informe de impacto (CSV)', 'org.exportJson': 'Exportar todos los datos (JSON)', 'org.importJson': 'Importar datos (JSON)', 'org.pause': 'Pausar', 'org.resume': 'Reanudar', 'org.withdraw': 'Retirar',
  'org.allocated': '{n} asignados', 'org.verifiedHow': 'Las organizaciones verificadas fueron revisadas por coordinación (demo: predefinido).', 'org.wishlist': 'Lista de deseos', 'org.wishlist.help': 'Lo que su organización necesita con frecuencia. Los donantes lo ven como sugerencia.',
  'imp.title': 'Impacto', 'imp.lede': 'Solo se cuentan las entregas marcadas como completadas en este navegador, más el plan actual. Nada es estimado salvo que se indique.',
  'imp.given': 'Artículos dados', 'imp.received': 'Artículos recibidos', 'imp.completed': 'Entregas completadas', 'imp.inPlan': 'Artículos en el plan actual', 'imp.kg': 'Peso estimado que sigue en uso',
  'imp.kg.note': 'Estimación = artículos completados × peso típico por tipo (supuestos abajo). No es una medición.', 'imp.assumptions': 'Supuestos de peso', 'imp.none': 'Todavía no hay nada completado. Complete una entrega en un plan para verla aquí.',
  'imp.strategic': 'Lo más útil para donar ahora', 'imp.strategic.help': 'Del análisis de cuellos de botella: tipos cuya adición ayudaría a más solicitudes.',
  'set.title': 'Ajustes', 'set.lang': 'Idioma', 'set.text': 'Tamaño del texto', 'set.motion': 'Reducir movimiento', 'set.reset': 'Restablecer datos de demostración', 'set.reset.confirm': 'Esto borra todo lo que cambió en este navegador y vuelve a cargar la comunidad ficticia. ¿Continuar?',
  'set.privacy': 'Privacidad', 'set.privacy.d': 'Todo se guarda solo en este navegador. Solo se usan zonas aproximadas, nunca direcciones. Relay nunca pide estatus migratorio.',
  'set.adaption': 'Comprensión de solicitudes con IA', 'set.adaption.d': 'Las solicitudes las lee el lector de reglas integrado de Relay en este dispositivo. Hay un conector de Adaption Labs preparado en el código, pero no está conectado en esta versión.',
  'set.offline': 'Sin conexión', 'set.offline.d': 'Después de la primera visita, Relay carga sin conexión. Sus planes y cambios se guardan en este dispositivo.',
  'set.onboarding': 'Mostrar de nuevo la bienvenida',
  'on.title': 'Bienvenido a Relay', 'on.1': 'Es una demostración con una comunidad ficticia, así que puede probar todo sin riesgo.', 'on.2': 'Use «Viendo como» arriba para cambiar entre una familia, una escuela, un negocio y coordinación.',
  'on.3': 'Empiece con los escenarios de demostración para ver las seis situaciones clave, o explore libremente.', 'on.go': 'Empezar', 'on.scenarios': 'Abrir escenarios',
  'rep.title': 'Reportar', 'rep.reason': '¿Qué está mal?', 'rep.unsafe': 'Artículo peligroso o prohibido', 'rep.scam': 'Parece una estafa', 'rep.private': 'Comparte información privada', 'rep.other': 'Otra cosa',
  'rep.note': '¿Algo más? (opcional)', 'rep.send': 'Enviar reporte', 'rep.thanks': 'Gracias. Coordinación lo revisará.',
  'pk.individual': 'Persona', 'pk.family': 'Hogar', 'pk.business': 'Negocio', 'pk.school': 'Escuela', 'pk.university': 'Universidad', 'pk.nonprofit': 'Sin fines de lucro', 'pk.charity': 'Beneficencia',
  'pk.library': 'Biblioteca', 'pk.community-center': 'Centro comunitario', 'pk.food-pantry': 'Banco de alimentos', 'pk.shelter': 'Albergue', 'pk.volunteer-org': 'Organización de voluntarios', 'pk.public-service': 'Servicio público',
};

export const DICTS: Record<Lang, Dict> = { en: { ...en, ...LIVE_EN, ...GIVE_EN, ...REQ_EN, ...ORG_EN, ...CAMP_EN, ...OBJ_EN, ...MAP_EN, ...BIZ_EN, ...PP_EN, ...UX_EN, ...EDU_EN, ...WIN_EN }, es: { ...es, ...LIVE_ES, ...GIVE_ES, ...REQ_ES, ...ORG_ES, ...CAMP_ES, ...OBJ_ES, ...MAP_ES, ...BIZ_ES, ...PP_ES, ...UX_ES, ...EDU_ES, ...WIN_ES } };

export function translate(lang: Lang, key: string, p?: Record<string, string | number>): string {
  let s = DICTS[lang][key] ?? DICTS.en[key] ?? key;
  if (p) for (const [k, v] of Object.entries(p)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

export const LangCtx = createContext<Lang>('en');
export function useT() {
  const lang = useContext(LangCtx);
  const t = (key: string, p?: Record<string, string | number>) => translate(lang, key, p);
  return { t, lang };
}

// ---- domain formatters ----
export const kindLabel = (lang: Lang, id: string) => KIND_BY_ID[id]?.label[lang] ?? id;
export const fnLabel = (lang: Lang, id: string) => FN_BY_ID[id]?.label[lang] ?? id;
export const catLabel = (lang: Lang, id: string) => CATEGORIES.find((c) => c.id === id)?.[lang] ?? id;
export const stateLabel = (lang: Lang, s: AllocationState | 'released' | 'declined') => translate(lang, `state.${s}`);
export const unmetLabel = (lang: Lang, r: UnmetReason) => translate(lang, `un.${r}`);
export const pkLabel = (lang: Lang, k: ParticipantKind) => translate(lang, `pk.${k}`);
export const fmtHour = (h: number) => `${Math.floor(h)}:${h % 1 ? '30' : '00'}`;
export const fmtWindow = (lang: Lang, w: Window) => translate(lang, 'route.at', { day: translate(lang, `day.${w.day}`), start: fmtHour(w.start), end: fmtHour(w.end) });
export function fmtWindows(lang: Lang, ws: Window[]): string {
  // group days with the same hours: "Mon, Wed 17:00–20:00"
  const groups = new Map<string, number[]>();
  for (const w of ws) { const k = `${w.start}-${w.end}`; groups.set(k, [...(groups.get(k) ?? []), w.day]); }
  return [...groups.entries()].map(([k, ds]) => { const [s, e] = k.split('-').map(Number); return `${ds.sort().map((d) => translate(lang, `day.${d}`)).join(', ')} ${fmtHour(s!)}–${fmtHour(e!)}`; }).join(' · ');
}

export function reqLabel(lang: Lang, key: string): string {
  const flag = FUNCTIONS.flatMap((f) => f.flags).find((f) => f.key === key);
  if (flag) return translate(lang, `req.${key}`) !== `req.${key}` ? translate(lang, `req.${key}`) : flag[lang];
  return translate(lang, `req.${key}`);
}

export function bnText(lang: Lang, iv: { code: string; p: Record<string, string | number> }, part: 't' | 'd'): string {
  const p: Record<string, string | number> = { ...iv.p };
  if (typeof p.kind === 'string') p.kind = kindLabel(lang, p.kind);
  if (typeof p.vehicle === 'string') p.vehicle = translate(lang, `veh.${p.vehicle}`);
  p.attrs = p.attrs ? ` (${p.attrs})` : '';
  return translate(lang, `bn.${iv.code}.${part}`, p);
}

export function reasonText(lang: Lang, r: Reason): string {
  const p: Record<string, string | number> = { ...(r.p ?? {}) };
  if (typeof p.kind === 'string') p.kind = kindLabel(lang, p.kind);
  if (typeof p.key === 'string') p.key = reqLabel(lang, p.key);
  return translate(lang, `r.${r.code}`, p);
}
