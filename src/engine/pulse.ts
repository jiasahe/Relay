import { plan, type PlanOptions } from './allocate';
import { goalProgress, metrics } from './analytics';
import { candidateInterventions, mkListing } from './bottleneck';
import type { Community, PlanResult } from './types';

export type Trial = { id: string; apply: (c:Community)=>Community };

// Hold policy, agreements and the preference for pre-existing proposals constant in every arm.
export function experiment(source: Community, opts: PlanOptions) {
  const base = plan(source, opts);
  const before = metrics(source,base);
  const original = new Map(goalProgress(source, base).map(g=>[g.goalId,g]));
  const blocked = (r:PlanResult)=>r.unmet.reduce((n,u)=>n+(u.reason==='transport-unavailable'?u.missing:0),0);
  const test = (changes:Trial[])=>{
    const community = changes.reduce((c,x)=>x.apply(c),source);
    const result = changes.length ? plan(community,opts) : base;
    const after = metrics(community,result);
    const rows = goalProgress(community,result).map(g=>{
      const prior = original.get(g.goalId)!;
      return {...g, prior:prior.unitsMatched, delta:g.unitsMatched-prior.unitsMatched,
        full:g.needs===g.needsMet, wasFull:prior.needs===prior.needsMet};
    }).sort((a,b)=>Number(b.full&&!b.wasFull)-Number(a.full&&!a.wasFull)||b.delta-a.delta);
    const completed = rows.filter(g=>g.full&&!g.wasFull).length;
    const lost = rows.filter(g=>g.wasFull&&!g.full).length;
    return {community,result,after,rows,completed,lost,net:completed-lost,
      gain:after.unitsMatched-before.unitsMatched, blockedBefore:blocked(base),blockedAfter:blocked(result)};
  };
  const ranked = candidateInterventions(source,base).map(action=>{
    const {net,gain,rows} = test([action]);
    const fills = rows.filter(r=>r.full&&!r.wasFull).map(r=>r.goalId);
    return {action,net,gain,fills,byGoal:new Map(rows.map(g=>[g.goalId,g.delta]))};
  }).sort((a,b)=>b.net-a.net||b.gain-a.gain);
  return {before,base,test,ranked};
}

export function surplus(stock:Record<string,number>,zone:string,delivery:boolean):Trial {
  return {id:'surplus',apply:c=>({...c,listings:[...c.listings,...Object.entries(stock)
    .filter(([,n])=>Number.isInteger(n)&&n>0&&n<=500)
    .map(([kind,n])=>({...mkListing('pulse-stock-'+kind,zone,kind,n,{}),canDeliver:delivery}))]})};
}
