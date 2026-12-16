/**
 * Relay domain model. Pure data shapes — no logic.
 * Locations are approximate ZONES (neighbourhood centroids), never street addresses.
 */

export type ParticipantKind =
  | 'individual' | 'family' | 'business' | 'school' | 'university' | 'nonprofit' | 'charity'
  | 'library' | 'community-center' | 'food-pantry' | 'shelter' | 'volunteer-org' | 'public-service';

export interface Participant {
  id: string;
  name: string;
  kind: ParticipantKind;
  zone: string;
  languages: string[];
  verified: boolean;
}

export interface Zone {
  id: string;
  name: string;
  /** Approximate centroid, km on a local grid. */
  x: number;
  y: number;
}

/** A recurring weekly window. day 0 = Monday … 6 = Sunday; hours 0–24. */
export interface Window {
  day: number;
  start: number;
  end: number;
}

export type Condition = 'new' | 'like-new' | 'good' | 'fair';
export type ListingMode = 'donate' | 'lend' | 'service';
export type ListingStatus = 'active' | 'paused' | 'removed';

export interface Listing {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  /** Item kind from the catalog (e.g. 'laptop', 'twin-bed', 'microscope-compound'). */
  kind: string;
  /** Category-specific attributes (size, connector, language, subject …). */
  attributes: Record<string, string | number | boolean>;
  quantity: number;
  condition: Condition;
  mode: ListingMode;
  /** For lending: maximum loan length in days. */
  lendDays?: number;
  zone: string;
  windows: Window[];
  canDeliver: boolean;
  deliveryRangeKm: number;
  restrictions: string[];
  status: ListingStatus;
  createdAt: number;
  /** Demo data flag — always true for the seeded community. */
  synthetic?: boolean;
  /** Donated toward a campaign. With the 'campaign-only' restriction it can only go to that campaign's requests. */
  campaignId?: string;
  /** First photo (thumbnail, compressed data URL). */
  photo?: string;
  /** Up to 4 compressed photos. */
  photos?: string[];
  /** A custom item not in the catalog: matched by the chosen resource function. */
  custom?: { label: string; fn: string; bulky: boolean };
  recurring?: 'weekly' | 'monthly';
  /** Business site this stock is held at (Relay for Business). */
  site?: string;
  /** Optional details shown to recipients; never inferred from photos. */
  details?: { dimensions?: string; weightKg?: number; bestBefore?: string; storage?: 'shelf' | 'fridge' | 'frozen'; sealed?: boolean; allergens?: string };
  /** Optional business accounting inputs (Relay for Business), per unit, in the owner's currency. */
  costs?: { disposalPerUnit?: number; storagePerUnitMonth?: number; spaceM2PerUnit?: number };
}

export type Vehicle = 'car' | 'suv' | 'van' | 'truck';

export interface TransportOffer {
  id: string;
  ownerId: string;
  name: string;
  vehicle: Vehicle;
  /** Capacity in volume units per trip (see catalog volume). */
  capacity: number;
  zone: string;
  rangeKm: number;
  windows: Window[];
  /** Max trips this volunteer will make in the planning horizon. */
  maxTrips: number;
  status: 'active' | 'cancelled';
  synthetic?: boolean;
}

export type Urgency = 1 | 2 | 3;

export interface Need {
  id: string;
  goalId: string;
  /** Underlying function (e.g. 'computing', 'sleeping'). */
  fn: string;
  /** Preferred exact kind, if any. */
  kind?: string;
  label: string;
  quantity: number;
  urgency: Urgency;
  /** Hard requirements: property flags (e.g. { home: true }) and attribute equality (e.g. { size: 'M' }). */
  requires: Record<string, string | number | boolean>;
  /** Soft preferences (same keys). */
  prefers: Record<string, string | number | boolean>;
  acceptSubstitutes: boolean;
  /** Ids of needs that must be fulfilled for this one to be useful (a charger depends on a laptop). */
  dependsOn: string[];
  /** Required for the goal to count as complete. */
  essential: boolean;
  /** Kinds the requester has declined as substitutes. */
  declinedKinds?: string[];
}

export interface Goal {
  id: string;
  requesterId: string;
  title: string;
  /** Original words of the request (kept private to requester + matched providers). */
  text: string;
  zone: string;
  windows: Window[];
  canPickUp: boolean;
  pickupRangeKm: number;
  needs: Need[];
  createdAt: number;
  synthetic?: boolean;
  /** Part of a campaign (see Campaign). */
  campaignId?: string;
  /** Whether the person chose to keep their original words (off by default; data minimisation). */
  keepText?: boolean;
}

/** Reusable campaign themes (seasonal drives, back to school, disaster relief, events…). */
export type CampaignTheme = 'winter' | 'school' | 'relief' | 'event' | 'general';

/**
 * A campaign groups several requests (goals) toward one shared outcome, e.g. "Winter warmth drive"
 * or "Equip the Room 12 science lab". Progress is always computed from the plan, never stored.
 */
export interface Campaign {
  id: string;
  organizerId: string;
  title: string;
  description: string;
  theme: CampaignTheme;
  zone: string;
  /** ms timestamps */
  startsAt: number;
  endsAt: number;
  status: 'active' | 'closed';
  createdAt: number;
  /** Families or groups may attach their own requests to an open campaign. */
  openToRequests: boolean;
  synthetic?: boolean;
}

export interface Community {
  zones: Zone[];
  participants: Participant[];
  listings: Listing[];
  transport: TransportOffer[];
  goals: Goal[];
  campaigns?: Campaign[];
}

/** Lifecycle of an allocation. Only `proposed` is computed; the rest are human actions. */
export type AllocationState = 'proposed' | 'reserved' | 'confirmed' | 'collected' | 'delivered' | 'completed';

export const LOCKED_STATES: AllocationState[] = ['reserved', 'confirmed', 'collected', 'delivered', 'completed'];

export interface Allocation {
  id: string;
  listingId: string;
  needId: string;
  goalId: string;
  quantity: number;
  score: number;
  substitute: boolean;
  /** Substitutes need recipient approval before reservation. */
  approved: boolean;
  state: AllocationState;
  /** How the item gets there. */
  route: 'pickup' | 'delivery' | 'volunteer' | 'none';
  transportId?: string;
  tripId?: string;
  window?: Window;
  distanceKm: number;
}

export interface Trip {
  id: string;
  transportId: string;
  window: Window;
  /** Volume units used. */
  load: number;
  allocationIds: string[];
  /** Donor-owner|zone|goal grouping key. */
  key: string;
  /** Volunteer driving distance: home zone → donor → requester. */
  km: number;
}

export type UnmetReason =
  | 'no-compatible-supply'
  | 'all-compatible-taken'
  | 'transport-unavailable'
  | 'schedule-conflict'
  | 'out-of-range'
  | 'dependency-unmet'
  | 'substitute-declined';

export interface UnmetNeed {
  needId: string;
  goalId: string;
  missing: number;
  reason: UnmetReason;
  detail: string;
}

export interface Policy {
  id: string;
  /** Value per unit by urgency (index 1..3). */
  urgencyWeight: [number, number, number, number];
  /** Weight of match quality (0..1 score) in unit value. */
  qualityWeight: number;
  /** Extra value for the FIRST unit delivered to each need (spreads help across needs). */
  coverageBonus: number;
  /** Extra value for essential needs. */
  essentialBonus: number;
  /** Cost per km of distance. */
  distanceCost: number;
  /** Extra cost when a volunteer trip is required (scarce resource). */
  volunteerCost: number;
  /** Bonus for keeping a previous assignment during replanning (stability). */
  stabilityBonus: number;
}

export type Method = 'relay' | 'fcfs' | 'nearest' | 'manual';

export interface PlanResult {
  method: Method;
  policyId: string;
  allocations: Allocation[];
  trips: Trip[];
  unmet: UnmetNeed[];
  /** Locked allocations whose item is still reserved but which lost their transport. */
  atRisk: string[];
  /** Locked allocations that can no longer happen (item withdrawn). */
  broken: Allocation[];
  volunteerKm: number;
  /** Repair rounds of the optimiser (flow → transport → dependencies). */
  iterations: number;
  ms: number;
}
