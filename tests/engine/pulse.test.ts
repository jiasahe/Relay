import { expect, it } from 'vitest';
import { createCommunity } from '../../src/data/seed';
import { withSeasonalDrives } from '../../src/data/seasonal';
import { plan } from '../../src/engine/allocate';
import { experiment, surplus } from '../../src/engine/pulse';
import { proposalsOf } from '../../src/shared/state';

const c=withSeasonalDrives(createCommunity());
const previous=proposalsOf(plan(c));
const lab=experiment(c,{previous});
it('the same control scores zero and individual changes reconcile by request',()=>{
  expect(lab.test([]).gain).toBe(0);
  for (const x of lab.ranked) {
    const trial=lab.test([x.action]);
    expect([...x.byGoal.values()].reduce((a,b)=>a+b,0)).toEqual(x.gain);
    expect(x.net).toBe(trial.completed-trial.lost);
  }
});
it('measures overlap and identifies a request matched in full only by combining changes',()=>{
  const hours=lab.ranked.find(x=>x.action.id==='window-saturday')!;
  const van=lab.ranked.find(x=>x.action.id==='vol-weekday-van')!;
  const combo=lab.test([hours.action,van.action]);
  expect(combo.gain).toBeLessThan(hours.gain+van.gain);
  const id='goal-cc-homework';
  expect(hours.fills).not.toContain(id);
  expect(van.fills).not.toContain(id);
  expect(combo.rows.find(r=>r.goalId===id)).toMatchObject({full:true,wasFull:false});
});
it('respects real reservations and never writes simulated inventory into the source',()=>{
  const snap=structuredClone(c);
  const a={...previous.find(a=>!a.substitute)!,state:'reserved' as const};
  const other=experiment(c,{locked:[a]});
  const run=other.test([surplus({desk:50,chair:80,'twin-bed':100},c.zones[0]!.id,true)]);
  expect(run.result.allocations.find(x=>x.id===a.id)).toMatchObject({state:'reserved',quantity:a.quantity});
  expect(c).toEqual(snap);
  expect(run.community.listings.length).toBe(c.listings.length+3);
});
