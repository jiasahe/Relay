import { useState } from 'react';
import type { TransportOffer, Vehicle } from '../../engine/types';
import { plan as allocate } from '../../engine/allocate';
import { proposalsOf } from '../../shared/state';
import { goalProgress } from '../../engine/analytics';
import { participant, toast } from '../common';
import { errorText } from '../errors';
import { fmtWindows, useT } from '../i18n';
import { uid, useStore } from '../store';
import { groupsToWindows, WindowsEditor, type WindowGroup } from './WindowsEditor';

const CAPACITY: Record<Vehicle, number> = { car: 8, suv: 14, van: 30, truck: 80 };

/** Offer to drive: the planner can then route items between donors and people who cannot pick up. */
export function Volunteer() {
  const { t, lang } = useT();
  const { state, dispatch, plan, disrupt } = useStore();
  const c = state.community;
  const meId = state.settings.actingAs;
  const me = participant(c, meId);
  const mine = c.transport.filter((v) => v.ownerId === meId);
  const [vehicle, setVehicle] = useState<Vehicle>('car');
  const [zone, setZone] = useState(me?.zone ?? c.zones[0]!.id);
  const [range, setRange] = useState(10);
  const [trips, setTrips] = useState(2);
  const [groups, setGroups] = useState<WindowGroup[]>([{ days: [5], start: 9, end: 13 }]);
  const [busy, setBusy] = useState(false);

  const buildOffer = ():TransportOffer => ({ id: uid('v'), ownerId: meId, name: me?.name ?? 'Volunteer', vehicle, capacity: CAPACITY[vehicle], zone, rangeKm: range, windows: groupsToWindows(groups), maxTrips: trips, status: 'active' });
  const [preview,setPreview]=useState<{key:string;original:typeof plan;gain:number;carried:number;requests:number}|null>(null);
  const key=JSON.stringify([vehicle,zone,range,trips,groups]);
  const previewShift=()=>{
    const offer=buildOffer();
    if(!offer.windows.length){toast(t('err.windows-missing'));return}
    const options={policy:state.settings.policy,locked:state.locked,previous:proposalsOf(plan)};
    const before=goalProgress(c,allocate(c,options));
    const copy={...c,transport:[...c.transport,offer]};
    const result=allocate(copy,options);
    const after=goalProgress(copy,result);
    setPreview({key,original:plan,gain:after.reduce((s,g,i)=>s+g.unitsMatched-before[i]!.unitsMatched,0),
      requests:after.filter((g,i)=>g.unitsMatched>before[i]!.unitsMatched).length,
      carried:result.allocations.filter(a=>a.transportId===offer.id).reduce((sum,a)=>sum+a.quantity,0)});
  };
  const submit = async () => {
    const offer=buildOffer();
    if (!offer.windows.length) { toast(t('err.windows-missing')); return; }
    setBusy(true);
    const r = await dispatch({ type: 'add-transport', offer });
    setBusy(false);
    toast(r.ok ? t('vol.added') : errorText(t, r.error));
  };

  return (
    <>
      <div className="page-head"><div><h1>{t('vol.title')}</h1><p className="muted">{t('vol.lede')}</p></div></div>
      <div className="split">
        <form className="panel" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <fieldset className="chips"><legend>{t('vol.vehicle')}</legend>
            {(['car', 'suv', 'van', 'truck'] as Vehicle[]).map((v) => <label key={v} className="chip"><input type="radio" name="vol-veh" checked={vehicle === v} onChange={() => setVehicle(v)} />{t(`veh.${v}`)}</label>)}
          </fieldset>
          <div className="grid3">
            <div className="field"><label htmlFor="vol-zone">{t('vol.from')}</label><select id="vol-zone" value={zone} onChange={(e) => setZone(e.target.value)}>{c.zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select></div>
            <div className="field"><label htmlFor="vol-range">{t('vol.range')}</label><input id="vol-range" type="number" min={1} max={100} value={range} onChange={(e) => setRange(Number(e.target.value))} /></div>
            <div className="field"><label htmlFor="vol-trips">{t('vol.trips')}</label><input id="vol-trips" type="number" min={1} max={20} value={trips} onChange={(e) => setTrips(Number(e.target.value))} /></div>
          </div>
          <fieldset><legend>{t('vol.when')}</legend><WindowsEditor groups={groups} onChange={setGroups} idPrefix="vol" /></fieldset>
          <p className="hint">{t('vol.safety')}</p>
          {preview && preview.key===key && preview.original===plan && <div role="status" className="preview-offer">
            <b>{lang==='es'?'Unidades en tu vehículo':'Units on your vehicle'} · {preview.carried}</b>
            <div>{lang==='es'?'Cambio neto de unidades':'Net change in matched units'} {preview.gain>0?'+':''}{preview.gain} · {lang==='es'?'Solicitudes que mejoran':'Requests gaining items'} {preview.requests}</div>
            <small>{lang==='es'?'Proyección sin compromiso.':'Preview only. No shift booked.'}</small>
          </div>}
          <button type="button" onClick={e=>{if(e.currentTarget.form?.reportValidity())previewShift()}}>{lang==='es'?'Simular turno':'Preview shift'}</button>{' '}
          <button className="primary big" type="submit"  disabled={busy}>{t('vol.submit')}</button>
        </form>
        <section className="panel" aria-labelledby="vol-mine">
          <h2 id="vol-mine" className="h3">{t('vol.mine')}</h2>
          {!mine.length && <p className="muted">{t('vol.none')}</p>}
          <ul className="list">
            {mine.map((v) => {
              const jobs = plan.allocations.filter((a) => a.transportId === v.id);
              return (
                <li key={v.id}>
                  <b>{t(`veh.${v.vehicle}`)}</b> · {c.zones.find((z) => z.id === v.zone)?.name} · {t('c.km', { n: v.rangeKm })} · {fmtWindows(lang, v.windows)}
                  <div className="small muted">{v.status === 'active' ? t('vol.jobs', { n: jobs.length }) : t('vol.cancelled')}</div>
                  {v.status === 'active' && <button className="small-btn ghost danger" onClick={() => void disrupt({ type: 'cancel-transport', transportId: v.id }, t('ev.cancel', { name: v.name }))}>{t('vol.cancel')}</button>}
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </>
  );
}
