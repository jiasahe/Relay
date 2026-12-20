import { useMemo, useState } from 'react';
import { experiment, surplus } from '../../engine/pulse';
import { proposalsOf } from '../../shared/state';
import { bnText, kindLabel, useT, fmtWindows, unmetLabel } from '../i18n';
import { participantName, useQuery, zoneName } from '../common';
import { ChainGraph } from '../ChainGraph';
import { graphFor } from '../graphData';
import { Icon } from '../icons';
import { useStore } from '../store';
import './pulse.css';

const delta = (n:number)=>n>0?'+'+n:String(n);
const emptyStock = {'twin-bed':0,desk:0,chair:0,laptop:0};
const bounded = (v:string)=>Math.min(500, Math.max(0,Math.floor(Number(v)||0)));

export function Pulse(){
  const {lang,t}=useT();
  const es=lang==='es';
  const {state,plan,mode}=useStore();
  const c=state.community;
  const query=useQuery();
  const [target,setTarget]=useState(query.get('goal')??'');
  const [question,setQuestion]=useState('');
  const [stockView,setStockView]=useState(query.has('stock'));
  const [stock,setStock]=useState<Record<string,number>>(emptyStock);
  const homeZone=c.participants.find(p=>p.id===state.settings.actingAs)?.zone??c.zones[0]?.id??'';
  const [zone,setZone]=useState(homeZone);
  const [delivery,setDelivery]=useState(false);
  const [cost,setCost]=useState('');
  const [space,setSpace]=useState('');
  const [nearest,setNearest]=useState(false);
  const [picked,setPicked]=useState<string[]>([]);
  const [node,setNode]=useState<string|null>(null);
  const [focus,setFocus]=useState('');
  const [group,setGroup]=useState('all');
  const lab=useMemo(()=>experiment(c,{locked:state.locked,policy:state.settings.policy,
    previous:proposalsOf(plan),method:nearest?'nearest':'relay'}),[c,state.locked,state.settings.policy,plan,nearest]);
  const selected=lab.ranked.filter(r=>picked.includes(r.action.id));
  const units=Object.values(stock).reduce((n,x)=>n+x,0);
  const trial=useMemo(()=>lab.test([
    ...lab.ranked.filter(r=>picked.includes(r.action.id)).map(r=>r.action),
    ...(stockView && units?[surplus(stock,zone,delivery)]:[])
  ]),[lab,picked,stockView,stock,zone,delivery,units]);
  const {rows,after,result,community}=trial;
  const batch=result.allocations.filter(a=>a.listingId.startsWith('pulse-stock-'));
  const placed=batch.reduce((n,a)=>n+a.quantity,0);
  const recipients=new Set(batch.map(a=>a.goalId));
  const touched=rows.filter(r=>r.delta||r.full!==r.wasFull||recipients.has(r.goalId));
  const changed=selected.length>0||(stockView&&units>0);
  const display=changed?touched:rows.filter(r=>!r.full).sort((a,b)=>(b.unitsNeeded-b.prior)-(a.unitsNeeded-a.prior));
  const together = selected.length<2 ? [] : rows.filter(g=>g.full&&!g.wasFull&&!selected.some(x=>x.fills.includes(g.goalId)));
  const active=display.find(g=>g.goalId===focus)??rows.find(g=>g.goalId===target)??together[0]??display[0];
  const routes=result.allocations.filter(a=>a.goalId===active?.goalId);
  const graph=graphFor(community,result,routes,lang);
  for (const n of graph.nodes) {
    if(n.id==='d:what-if') n.label=es?'Tu oferta':'Your offer';
    if(n.col===1 && community.transport.some(v=>v.ownerId==='what-if' && n.id==='v:'+v.id))
      n.label=es?'Voluntario simulado':'Simulated driver';
  }
  const selectedNode=graph.nodes.find(n=>n.id===node);
  const related=routes.filter(a=>node==='v:'+a.transportId||node==='r:'+a.goalId||node==='d:'+community.listings.find(l=>l.id===a.listingId)?.ownerId);
  const nextStep=selected.length===0 ? lab.ranked[0] :
    lab.ranked.find(x=>!picked.includes(x.action.id)&&x.action.kind==='volunteer')??lab.ranked.find(x=>!picked.includes(x.action.id));
  const goal=c.goals.find(g=>g.id===active?.goalId);
  const title=(id:string)=>c.goals.find(g=>g.id===id)?.title ?? '';
  const reset=()=>{
    setQuestion('');setTarget('');setNode(null);setPicked([]);setGroup('all');setFocus('');setStock(emptyStock);
    setDelivery(false);setNearest(false);setCost('');setSpace('');setZone(homeZone);
  };
  const toggle=(id:string)=>{
    setNode(null);setFocus('');setPicked(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id]);
  };
  const solo=selected.reduce((sum,r)=>sum+r.gain,0);
  const labels=es?['Unidades asignadas','Planes al 100%','Sin transporte','Viajes voluntarios']:['Units matched','Fully matched plans','Blocked by transport','Volunteer trips'];
  const stats=[[lab.before.unitsMatched,after.unitsMatched],[rows.filter(r=>r.wasFull).length,rows.filter(r=>r.full).length],[trial.blockedBefore,trial.blockedAfter],[lab.before.volunteerTrips,after.volunteerTrips]] as const;
  const options=lab.ranked.filter(({action})=>group==='all'||group===action.kind);
  const bestForTarget=target ? [...lab.ranked].sort((a,b)=>(b.byGoal.get(target)??0)-(a.byGoal.get(target)??0))[0] : undefined;
  const questions=[
    ['all',es?'¿Qué completa más planes?':'What would complete the most plans?'],
    ['volunteer',es?'¿Qué vehículo ayudaría más?':'Which driving shift would help most?'],
    ['supply',es?'¿Qué puedo donar?':'What could I donate?'],
    ['target',es?'¿Qué le falta a una solicitud?':'What would help a specific request?']
  ];
  const answer=(target||question==='target')?bestForTarget:lab.ranked.find(x=>question==='all'||x.action.kind===question);
  const preset=(stockMode:boolean)=>{setStockView(stockMode);reset()};
  return <div className="pulse">
    <header className="pulse-head">
      <div><p className="eyebrow">{mode==='demo'?(es?'Riverbend · Simulación guiada':'Riverbend · Guided simulation'):(es?'Simulación privada':'Private simulation')}</p>
      <h1>Relay Pulse</h1></div>
      <div className="btn-row">
        <button aria-pressed={!stockView} onClick={()=>preset(false)}>{es?'Comunidad':'Community'}</button>
        <button aria-pressed={stockView} onClick={()=>preset(true)}>{es?'Excedentes':'Business surplus'}</button>
        <button onClick={reset}><Icon name="reset" size={16}/>{es?'Reiniciar':'Reset'}</button>
      </div>
    </header>
    <div className="pulse-shell">
      <section className="pulse-controls">
        <h2>{stockView?(es?'¿Qué vas a retirar?':'What’s leaving storage?'):(es?'¿Qué puedes aportar?':'What could you offer?')}</h2>
        {!stockView ? <>
          <details className="copilot" open={!!target||undefined}>
            <summary>Relay Copilot · {es?'Preguntas guiadas':'Guided questions'}</summary>
            <small>{es?'Reglas locales y cálculos del planificador.':'Local rules and planner calculations.'}</small>
            <select aria-label={es?'Pregunta':'Question'} value={target?'target':question} onChange={e=>{
              const v=e.target.value;reset();setQuestion(v);if(v!=='target')setGroup(v||'all');
            }}>
              <option value="">{es?'Elige una pregunta':'Choose a question'}</option>
              {questions.map(([id,text])=><option key={id} value={id}>{text}</option>)}
            </select>
            {(question==='target'||target)&&<select aria-label={es?'Solicitud':'Request to help'} value={target} onChange={e=>{setTarget(e.target.value);setQuestion('target');setFocus('');setPicked([]);setNode(null)}}>
              <option value="">{es?'Elige una solicitud':'Choose a request'}</option>
              {rows.filter(r=>!r.wasFull).map(r=><option key={r.goalId} value={r.goalId}>{title(r.goalId)}</option>)}
            </select>}
            {(target||question&&question!=='target')&&<div aria-live="polite">
              {answer && (!target||(answer.byGoal.get(target)??0)>0) ? <>
                <p>{bnText(lang,answer.action,'t')} · {delta(target?answer.byGoal.get(target)??0:answer.gain)} {target?(es?'unidades para esta solicitud':'units for this request'):(es?'unidades en la comunidad':'community units')}</p>
                <button onClick={()=>{setPicked([answer.action.id]);setFocus('');setNode(null)}}>{es?'Ver resultado':'Show projection'} →</button>
              </>:<p>{es?'Ninguna opción individual mejora este resultado. Prueba una combinación.':'No individual option improves this result. Try a combination.'}</p>}
            </div>}
          </details>
          <p>{es?'Elige una opción. Combina dos y compara el efecto.':'Pick one change. Then combine two and compare their effects.'}</p>
          <div className="pulse-tabs">{[['all',es?'Todo':'All'],['volunteer',es?'Transporte':'Drive'],['supply',es?'Donar':'Give'],['window',es?'Horarios':'Hours']].map(([id,label])=>
            <button key={id} aria-pressed={group===id} onClick={()=>setGroup(id!)}>{label}</button>)}</div>
          <div className="pulse-choices" key={group}>
          {options.map(({action,net,gain})=><button key={action.id} aria-pressed={picked.includes(action.id)} onClick={()=>toggle(action.id)}>
            <Icon name={picked.includes(action.id)?'check':action.kind==='window'?'clock':action.kind==='supply'?'gift':'truck'} size={21}/>
            <span>{bnText(lang,action,'t')}<small>{delta(net)} {es?(Math.abs(net)===1?'plan completo':'planes completos'):(Math.abs(net)===1?'full plan':'full plans')}</small></span>
            <b>{delta(gain)}<small>{es?'unidades':'units'}</small></b>
          </button>)}
          {!options.length&&<p>{es?'Sin oportunidades de este tipo.':'No current opportunities of this kind.'}</p>}
          </div>
          <small>{es?'Efecto individual. Orden por planes completos y luego unidades.':'Each option tested alone. Ranked by net full plans, then units.'}</small>
        </> : <>
          <p>{es?'Calcula antes de publicar.':'Preview a batch before listing it.'}</p>
          <button onClick={()=>setStock({'twin-bed':100,desk:50,chair:80,laptop:0})}>{es?'Ejemplo de hotel':'Try a hotel renovation'}</button>
          <div className="stock-input">{Object.keys(stock).map(k=><label key={k}>{kindLabel(lang,k)}
            <input type="number" min="0" max="500" value={stock[k]||''} placeholder="0" onChange={e=>setStock({...stock,[k]:bounded(e.target.value)})}/></label>)}</div>
          <label>{t('c.area')}<select value={zone} onChange={e=>setZone(e.target.value)}>{c.zones.map(z=><option key={z.id} value={z.id}>{z.name}</option>)}</select></label>
          <label className="check"><input type="checkbox" checked={delivery} onChange={e=>setDelivery(e.target.checked)}/>{es?'Entrego hasta 12 km':'I can deliver within 12 km'}</label>
          <small>{es?'L–V 9–17 y sáb 9–13. Artículos en buen estado.':'Mon–Fri 9–17 and Sat 9–13. Good condition.'}</small>
          <div className="stock-input">{[es?'Desecho $/unidad':'Disposal $/unit',es?'Espacio m²/unidad':'Floor m²/unit'].map((l,i)=><label key={l}>{l}
            <input type="number" step="0.01" min="0" value={i?space:cost} onChange={e=>(i?setSpace:setCost)(e.target.value)}/></label>)}</div>
          <label className="check"><input type="checkbox" checked={nearest} onChange={e=>setNearest(e.target.checked)}/>{es?'Priorizar cercanía':'Use nearest-first policy'}</label>
        </>}
      </section>
      <section className="pulse-stage">
        <p className="pulse-kicker">{es?'Impacto proyectado':'Impact multiplier'} · {es?'Vista previa sin guardar':'Unsaved preview'}</p>
        <h2 aria-live="polite">{changed ? (es?`${delta(trial.gain)} unidades · ${trial.completed} ${trial.completed===1?'plan nuevo':'planes nuevos'} al 100%`:`${delta(trial.gain)} units · ${trial.completed} newly covered ${trial.completed===1?'plan':'plans'}`):(es?`${lab.before.unitsNeeded-lab.before.unitsMatched} unidades sin cubrir`:`${lab.before.unitsNeeded-lab.before.unitsMatched} units still needed`)}</h2>
        <div className="pulse-stats">{stats.map(([a,b],i)=><div key={i}><small>{labels[i]}</small><b>{a}{changed&&<> → <strong>{b}</strong></>}</b></div>)}</div>
        {stockView && <div className="pulse-batch">
          <b>{placed}/{units} {es?'asignadas':'from this batch matched'} · {units-placed} {es?'restantes':'remaining'} · {recipients.size} {es?'solicitudes':recipients.size===1?'request':'requests'}</b>
          <div>{es?'Viajes voluntarios':'Volunteer trips'} {new Set(batch.map(a=>a.tripId).filter(Boolean)).size} · {es?'Posible ahorro':'Potential savings'} {cost&&+cost>=0?'$'+(placed*+cost).toFixed(2):'—'} · {space&&+space>=0?(placed*+space).toFixed(2):'—'} m²</div>
          <small>{es?'Si todas las entregas se realizan. Supone un coste y espacio medio por unidad.':'If all matched units leave storage, using your average cost and area per unit.'}</small>
        </div>}
        {changed && <p className="pulse-note">{es?'Planes que pierden cobertura total':'Plans losing full coverage'} · {trial.lost}. {selected.length>1 && (es?`Por separado sumarían ${delta(solo)}. En conjunto: ${delta(trial.gain)}. Diferencia: ${delta(trial.gain-solo)}.`:`Individual gains sum to ${delta(solo)}. Together they yield ${delta(trial.gain)}. Difference: ${delta(trial.gain-solo)}.`)}</p>}
        {!stockView && !target && selected.length<2 && nextStep && <button className="pulse-step" onClick={()=>toggle(nextStep.action.id)}>
          <Icon name="plus" size={17}/> {es?'Paso':'Step'} {selected.length+1} · {bnText(lang,nextStep.action,'t')}
        </button>}
        {!!together.length && <div className="pulse-together">
          <Icon name="spark" size={24}/><div><b>{es?'Solo al combinar aportes':'Fully matched only together'}</b>
          {together.map(g=><button key={g.goalId} onClick={()=>{setNode(null);setFocus(g.goalId);document.getElementById('pulse-path')?.scrollIntoView({block:'center'})}}>{title(g.goalId)} ↘</button>)}
          <small>{es?'Ninguna opción elegida por sí sola cubre todo.':'Each selected change alone leaves a gap in this request.'}</small></div>
        </div>}
        <h3>{changed?(es?'Qué solicitudes cambian':'Which requests change'):(es?'Mayores brechas':'Largest gaps')}</h3>
        <div className="pulse-rows" key={picked.join('|')+String(stockView)}>
          {display.map(g=><button key={g.goalId} aria-pressed={g===active} onClick={()=>{setFocus(g.goalId);setNode(null)}}>
            <span>{title(g.goalId)}</span>
            <span className="pulse-track"><i style={{width:100*Math.min(g.prior,g.unitsMatched)/g.unitsNeeded+'%'}}/><i className={g.delta<0?'loss':'gain'} style={{width:100*Math.abs(g.delta)/g.unitsNeeded+'%'}}/></span>
            <span>{changed&&g.prior+' → '}{g.unitsMatched}/{g.unitsNeeded}</span>
          </button>)}
          {!display.length&&<p>{es?'Sin cambios en las cantidades.':'No quantity changes to display.'}</p>}
        </div>
        {goal && <div id="pulse-path" className="pulse-inspect">
          <h3>{goal.title} · {zoneName(c,goal.zone)}</h3>
          {active && selected.length>1 && <div className="pulse-compare">
            {selected.map(x=><div key={x.action.id}><span>{bnText(lang,x.action,'t')}</span><b>{active.prior+(x.byGoal.get(active.goalId)??0)}/{active.unitsNeeded}</b></div>)}
            <div><span>{es?'En conjunto':'Combined'}</span><b>{active.unitsMatched}/{active.unitsNeeded}</b></div>
          </div>}
          {routes.length>0 && <>
            <div className="pulse-map">
              <ChainGraph key={goal.id+routes.map(a=>a.id+a.transportId).join()} nodes={graph.nodes} edges={graph.edges} titles={[t('net.donors'),t('net.drivers'),t('net.recipients')]} onSelect={setNode}/>
            </div>
            <p aria-live="polite">{selectedNode ? selectedNode.label+' · '+related.map(a=>a.quantity+' × '+kindLabel(lang,community.listings.find(l=>l.id===a.listingId)?.kind??'')).join(' · ') : es?'Selecciona un participante para explorar sus aportes.':'Select a participant to inspect their handoffs.'}</p>
          </>}
          {goal.needs.map(n=>{
            const u=result.unmet.find(x=>x.needId===n.id);
            return <div key={n.id} className="pulse-need">
              <b>{n.label} × {n.quantity}</b>
              {result.allocations.filter(a=>a.needId===n.id).map(a=>{
                const l=community.listings.find(x=>x.id===a.listingId);
                const v=community.transport.find(x=>x.id===a.transportId);
                const simulated=l?.ownerId==='what-if';
                const name=l&&!simulated?participantName(c,l.ownerId):es?'Tu oferta':'Your offer';
                return <details key={a.id}><summary>{a.quantity} × {l?kindLabel(lang,l.kind):n.label} · {name} → {t(`route.${a.route}`)}</summary>
                  <p>{v&&(v.ownerId==='what-if'?(es?'Voluntario simulado':'Simulated volunteer'):v.name)} {a.window&&fmtWindows(lang,[a.window])} · {t(`state.${a.state}`)} {l&&!simulated&&<a href={`#/item/${l.id}`}>{l.title} ↗</a>}</p>
                </details>
              })}
              {u&&<small>{u.missing} · {unmetLabel(lang,u.reason)}</small>}
            </div>
          })}
          <a href={`#/plans/${goal.id}`}>{es?'Abrir plan original':'Open original plan'} →</a>
        </div>}
      </section>
    </div>
    {selected.map(({action})=><p className="pulse-assumption" key={action.id}>{bnText(lang,action,'d')} <a href={action.kind==='volunteer'?'#/volunteer':action.kind==='window'?'#/org':'#/give?kind='+action.p.kind}>{es?'Participar':'Take action'} →</a></p>)}
    <details className="panel pulse-proof"><summary>{es?'Cómo se calculó':'How the engine calculated this'} · {result.ms.toFixed(1)} ms</summary>
      <p>{es?'Oferta + solicitud → compatibilidad → flujo de coste mínimo → comprobación de rutas. Comparamos dos planes con la misma política y las mismas reservas. Solo cambia tu selección.':'Offer + request → compatibility → allocation → route checks. Both runs use the same policy, prior proposals and locked commitments. Only the selected changes differ.'}</p>
      <p>{es?'Cada unidad cuenta una vez. Un plan completo cubre todos los requisitos, incluso los opcionales. La disponibilidad de un vehículo puede cambiar varios planes. No se reservan artículos.':'One unit counts once. A full plan covers every need, including optional items. Combined gains can overlap or reinforce one another. All results are proposals and no items are reserved.'}</p>
      <p>{es?'Equidad de Jain entre solicitudes viables (1 = cobertura igual)':'Jain fairness across eligible requests (1 = equal coverage)'} · {lab.before.jain.toFixed(3)} → {after.jain.toFixed(3)} · {after.volunteerKm.toFixed(1)} km</p>
      <p>{es?'El método equilibrado usa flujo de coste mínimo y luego ajusta rutas por capacidad, distancia y horario. En el banco de pruebas sintético sin campañas, cubrió todos los requisitos esenciales de 13 solicitudes frente a 14 por orden de llegada. La primera estrategia ayudó a 22 solicitudes frente a 21.':'Balanced allocation uses min-cost flow, then checks capacity, distance and time windows. On the fixed synthetic benchmark without campaigns, it covered all essentials for 13 requests versus 14 for first come. It helped 22 requests versus 21.'}</p>
      <div className="btn-row">{['map','network','simulator','tradeoffs','community'].map(p=><a className="btn" key={p} href={'#/'+p}>{t(`nav.${p}`)}</a>)}</div>
    </details>
  </div>;
}
