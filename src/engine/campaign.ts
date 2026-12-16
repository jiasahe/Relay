/**
 * Campaign (drive) progress, computed from the live plan — never stored or typed in by hand.
 *  - needed: units asked for by requests that belong to the campaign
 *  - proposed: units the planner currently matches (not yet agreed by anyone)
 *  - agreed: reserved / confirmed / collected / delivered / completed
 *  - done: delivered or completed
 * "If every proposal is confirmed" is a projection of the current plan, labelled as such in the UI.
 */
import { plan as runPlan, type PlanOptions } from './allocate';
import { FN_BY_ID } from './catalog';
import { candidateInterventions } from './bottleneck';
import { LOCKED_STATES, type Allocation, type Campaign, type Community, type PlanResult, type UnmetReason } from './types';

export interface CampaignLine { fn: string; label: string; needed: number; proposed: number; agreed: number; done: number; reasons: UnmetReason[] }
export interface CampaignProgress {
  campaign: Campaign;
  goals: number;
  requesters: number;
  donors: number;
  pledgedUnits: number;
  units: { needed: number; proposed: number; agreed: number; done: number };
  lines: CampaignLine[];
  transport: { byVolunteer: number; byDonor: number; byPickup: number; blockedByTransport: number };
  daysLeft: number;
}

const DONE = new Set(['delivered', 'completed']);

export function campaignProgress(c: Community, r: PlanResult, campaignId: string, now = Date.now()): CampaignProgress | null {
  const campaign = (c.campaigns ?? []).find((x) => x.id === campaignId);
  if (!campaign) return null;
  const goals = c.goals.filter((g) => g.campaignId === campaignId);
  const goalIds = new Set(goals.map((g) => g.id));
  const allocs = r.allocations.filter((a) => goalIds.has(a.goalId));
  const byNeed = new Map<string, Allocation[]>();
  for (const a of allocs) byNeed.set(a.needId, [...(byNeed.get(a.needId) ?? []), a]);
  const lines = new Map<string, CampaignLine>();
  for (const g of goals) for (const need of g.needs) {
    const line = lines.get(need.fn) ?? { fn: need.fn, label: FN_BY_ID[need.fn]?.label.en ?? need.fn, needed: 0, proposed: 0, agreed: 0, done: 0, reasons: [] };
    const as = byNeed.get(need.id) ?? [];
    line.needed += need.quantity;
    line.proposed += Math.min(need.quantity, as.reduce((s, a) => s + a.quantity, 0));
    line.agreed += Math.min(need.quantity, as.filter((a) => LOCKED_STATES.includes(a.state)).reduce((s, a) => s + a.quantity, 0));
    line.done += Math.min(need.quantity, as.filter((a) => DONE.has(a.state)).reduce((s, a) => s + a.quantity, 0));
    for (const u of r.unmet.filter((x) => x.needId === need.id)) if (!line.reasons.includes(u.reason)) line.reasons.push(u.reason);
    lines.set(need.fn, line);
  }
  const ls = [...lines.values()];
  const sum = (k: 'needed' | 'proposed' | 'agreed' | 'done') => ls.reduce((s, l) => s + l[k], 0);
  const pledges = c.listings.filter((l) => l.campaignId === campaignId && l.status === 'active');
  const donorIds = new Set([...pledges.map((l) => l.ownerId), ...allocs.map((a) => c.listings.find((l) => l.id === a.listingId)?.ownerId ?? '')].filter(Boolean));
  return {
    campaign, goals: goals.length, requesters: new Set(goals.map((g) => g.requesterId)).size, donors: donorIds.size,
    pledgedUnits: pledges.reduce((s, l) => s + l.quantity, 0),
    units: { needed: sum('needed'), proposed: sum('proposed'), agreed: sum('agreed'), done: sum('done') },
    lines: ls.sort((a, b) => (b.needed - b.proposed) - (a.needed - a.proposed)),
    transport: {
      byVolunteer: allocs.filter((a) => a.route === 'volunteer').length,
      byDonor: allocs.filter((a) => a.route === 'delivery').length,
      byPickup: allocs.filter((a) => a.route === 'pickup').length,
      blockedByTransport: r.unmet.filter((u) => goalIds.has(u.goalId) && u.reason === 'transport-unavailable').reduce((s, u) => s + u.missing, 0),
    },
    daysLeft: Math.max(0, Math.ceil((campaign.endsAt - now) / 864e5)),
  };
}

export interface CampaignWhatIf { id: string; code: string; p: Record<string, string | number>; unitsGain: number; needsGain: number }

/**
 * Counterfactual: re-run the REAL planner with one extra resource at a time (a volunteer driver, a few more units of
 * the scarcest item, a longer pickup window) and measure how many more of this campaign's units would be matched.
 */
export function campaignWhatIfs(c: Community, base: PlanResult, campaignId: string, opts: PlanOptions = {}): CampaignWhatIf[] {
  const goalIds = new Set(c.goals.filter((g) => g.campaignId === campaignId).map((g) => g.id));
  const units = (r: PlanResult) => r.allocations.filter((a) => goalIds.has(a.goalId)).reduce((s, a) => s + a.quantity, 0);
  const needsMet = (cc: Community, r: PlanResult) => cc.goals.filter((g) => goalIds.has(g.id)).flatMap((g) => g.needs).filter((need) => r.allocations.filter((a) => a.needId === need.id).reduce((s, a) => s + a.quantity, 0) >= need.quantity).length;
  const before = units(base), metBefore = needsMet(c, base);
  // candidates that touch this campaign: its unmet functions first
  const ivs = candidateInterventions({ ...c, goals: c.goals.filter((g) => goalIds.has(g.id)) }, { ...base, unmet: base.unmet.filter((u) => goalIds.has(u.goalId)) });
  return ivs.map((iv) => {
    const c2 = iv.apply(c);
    const r = runPlan(c2, opts);
    return { id: iv.id, code: iv.code, p: iv.p, unitsGain: units(r) - before, needsGain: needsMet(c2, r) - metBefore };
  }).filter((x) => x.unitsGain > 0).sort((a, b) => b.unitsGain - a.unitsGain || b.needsGain - a.needsGain);
}
