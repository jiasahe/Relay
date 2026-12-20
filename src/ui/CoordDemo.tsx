import { useMemo, useState } from 'react';
import { plan } from '../engine/allocate';
import { applyFixes as apply, type Fix } from './demoScenario';
import { fmtWindows, kindLabel, useT } from './i18n';
import { Icon } from './icons';

/**
 * A tiny, clearly-labelled practice scenario: one household needs three things that no single listing site can
 * coordinate. Every toggle edits the scenario and calls the same planner the app uses (`plan()`); nothing here is scripted.
 */
const NEEDS = [
  { id: 'n-laptop', fn: 'laptop', y: 46 },
  { id: 'n-desk', fn: 'desk', y: 120 },
  { id: 'n-chair', fn: 'chair', y: 194 },
] as const;
const SOURCES: Record<string, { y: number; key: string }> = { 'demo-laptop': { y: 46, key: 'demo.src.laptop' }, 'demo-desk': { y: 120, key: 'demo.src.desk' }, 'demo-chair': { y: 194, key: 'demo.src.chair' } };

const CHIP: Record<string, string> = { 'schedule-conflict': 'demo.chip.time', 'transport-unavailable': 'demo.chip.driver', 'no-compatible-supply': 'demo.chip.none' };

export function CoordDemo() {
  const { t, lang } = useT();
  const [fixes, setFixes] = useState<Set<Fix>>(new Set());
  const [last, setLast] = useState<{ before: number; after: number; fix: Fix; on: boolean } | null>(null);
  const run = useMemo(() => { const c = apply(fixes); const r = plan(c); return { c, r }; }, [fixes]);
  const met = (id: string) => run.r.allocations.find((a) => a.needId === id);
  const nMet = NEEDS.filter((n) => met(n.id)).length;
  const toggle = (f: Fix) => {
    const next = new Set(fixes); const on = !next.has(f); if (on) next.add(f); else next.delete(f);
    const after = plan(apply(next)).allocations.length;
    setLast({ before: nMet, after, fix: f, on });
    setFixes(next);
  };
  const es = lang === 'es';
  const actions = ['window','driver','donation'] as const;
  return (
    <section className="studio" aria-label={t('demo.title')}>
      <div className="studio-top">
        <div>
          <p className="eyebrow">{es ? 'Prueba el plan · Simulación' : 'Try the planner · Simulation'}</p>
          <h2>{es ? 'Un rincón para estudiar' : 'A place to study'}</h2>
          <p>{es ? 'Una familia sin coche puede recibir entregas el sábado. Resuelve cada obstáculo.' : 'A family without a car is home on Saturday. Can you get all three items there?'}</p>
        </div>
        <svg className="room" viewBox="0 0 220 165" role="img" aria-label={t('demo.aria',{n:nMet})}>
          <ellipse cx="116" cy="144" rx="99" ry="13" fill="#bad5c5"/>
          <path fill="#fffdf0" d="M30 96V52a43 43 0 0 1 86 0v44Z"/>
          <circle cx="60" cy="41" r="15" fill="#ffbe58"/>
          <path d="M30 79q35-47 86-14v31H30" fill="#98c9c2"/>
          <path d="M30 80q45 9 86-25v41H30" fill="#62a797"/>
          <path d="M73 9v87M30 55h86" stroke="#fffdf0" strokeWidth="5"/>
          <path d="M184 117q-32-35-15-43 12 2 15 43M185 112q-6-52 9-54 11 12-9 54M187 114q17-42 25-31 3 12-25 31" fill="#24765c"/>
          <path d="M171 109h30l-5 32h-20Z" fill="#cf6241"/>
          <g className={met('n-desk')?'placed':'outline'}>
            <path d="M48 81l-5 61m109-61 6 61" stroke="#583f36" strokeWidth="7"/>
            <rect x="34" y="74" width="130" height="10" rx="3" fill="#cb753b"/>
            <path d="M41 84h42v18H41Z" fill="#eba550"/><path d="M58 91h9" stroke="#634633" strokeWidth="3"/>
          </g>
          <g className={met('n-laptop')?'placed':'outline'}>
            <path d="M83 72l-6-34h52l6 34Z" fill="#244449"/>
            <path d="M86 67l-4-25h43l5 25Z" fill="#68b8bc"/>
            <path d="M86 67l39-25 5 25Z" fill="#8cdad7"/>
            <path d="M82 72h65" stroke="#244449" strokeWidth="5"/>
          </g>
          <g className={met('n-chair')?'placed':'outline'}>
            <path d="M104 114l-7 36m39-36 9 36m-5-47 4-22" stroke="#303d49" strokeWidth="5"/>
            <rect x="118" y="79" width="42" height="26" rx="9" fill="#e25c35"/>
            <rect x="91" y="107" width="52" height="11" rx="5" fill="#ee7947"/>
          </g>
        </svg>
      </div>
      <div className="connections">
        {NEEDS.map((n,i) => {
          const a = met(n.id);
          const fix = actions[i]!;
          const reason = run.r.unmet.find(u=>u.needId===n.id)?.reason;
          return <button type="button" key={n.id} aria-pressed={fixes.has(fix)} onClick={()=>toggle(fix)}>
            <span><b>{kindLabel(lang,n.fn)}</b><small>{a || i!==2 ? t(SOURCES['demo-'+n.fn]!.key).split(' · ').pop() : t('demo.src.none')}</small></span>
            <span className="wire"><small>{a ? t(`route.${a.route}`) : t(CHIP[reason ?? ''] ?? 'demo.chip.blocked')}</small></span>
            <span className="solve"><Icon name={a?'check':'plus'} size={17}/><span>{t(`demo.fix.${fix}`)}{a?.window && <small>{fmtWindows(lang,[a.window])}</small>}</span></span>
          </button>
        })}
      </div>
      <div className="outcome" aria-live="polite">
        <div className="demo-score"><b>{nMet}</b> / 3</div>
        <div>{last ? t('demo.delta.up',{a:last.before,b:last.after}) : t('demo.met')}
          <small>{nMet===3 ? (es?'Falta la confirmación de los participantes.':'Everyone still needs to confirm.') : t('demo.ran',{ms:run.r.ms.toFixed(1),km:run.r.volunteerKm.toFixed(1)})}</small>
        </div>
        {!!fixes.size && <button aria-label={t('demo.reset')} title={t('demo.reset')} onClick={()=>{setFixes(new Set());setLast(null)}}><Icon name="reset"/></button>}
      </div>
    </section>
  );
}
