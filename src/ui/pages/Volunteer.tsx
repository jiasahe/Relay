import { useState } from 'react';
import type { TransportOffer, Vehicle } from '../../engine/types';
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

  const submit = async () => {
    const offer: TransportOffer = { id: uid('v'), ownerId: meId, name: me?.name ?? 'Volunteer', vehicle, capacity: CAPACITY[vehicle], zone, rangeKm: range, windows: groupsToWindows(groups), maxTrips: trips, status: 'active' };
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
          <button className="primary big" type="submit" disabled={busy}>{t('vol.submit')}</button>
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
