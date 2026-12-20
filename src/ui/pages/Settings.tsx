import { useState } from 'react';
import { Dialog } from '../common';
import { useT, type Lang } from '../i18n';
import { useStore } from '../store';

export function Settings() {
  const { t,lang } = useT();
  const [showGuide,setShowGuide] = useState(false);
  const { state, dispatch, mode, health } = useStore();
  const s = state.settings;
  return (
    <>
      <div className="page-head"><div><h1>{t('set.title')}</h1></div></div>
      <div className="panel" style={{ maxWidth: '44rem' }}>
        <div className="field"><label htmlFor="set-lang">{t('set.lang')}</label>
          <select id="set-lang" value={s.lang} onChange={(e) => dispatch({ type: 'settings', patch: { lang: e.target.value as Lang } })}><option value="en">English</option><option value="es">Español</option></select></div>
        <div className="field"><label htmlFor="set-text">{t('set.text')}: {Math.round(s.textScale * 100)}%</label>
          <input id="set-text" type="range" min={0.9} max={1.5} step={0.05} value={s.textScale} onChange={(e) => dispatch({ type: 'settings', patch: { textScale: Number(e.target.value) } })} /></div>
        <label className="check"><input type="checkbox" checked={s.reduceMotion} onChange={(e) => dispatch({ type: 'settings', patch: { reduceMotion: e.target.checked } })} />{t('set.motion')}</label>
        <hr className="rule" />
        <h2>{t('set.privacy')}</h2><p className="muted">{mode==='live'?t('mode.banner.live'):t('set.privacy.d')}</p>
        <h2>{t('set.offline')}</h2><p className="muted">{mode==='demo'?t('set.offline.d'):lang==='es'?'Sin conexión, la copia local es de solo lectura.':'When offline, the local copy is read-only.'}</p>
        <h2>{t('set.adaption')}</h2><p className="muted">{t('set.adaption.d')}</p>
        <p className="small"><span className="tag reader-status">{mode==='live' && health?.adaption ? t('set.adaption.liveOn') : lang==='es'?'Adaption sin conectar · reglas locales':'Adaption disconnected · local rules'}</span></p>
        {mode==='demo' && <div className="btn-row">
          <button onClick={()=>setShowGuide(true)}>{t('set.onboarding')}</button>
          <Dialog open={showGuide} onClose={()=>setShowGuide(false)} title={t('on.title')}>
            <p>{t('on.1')}</p><p>{t('on.2')}</p><a href="#/scenarios">{t('on.scenarios')}</a>
          </Dialog>
          <button className="danger" onClick={() => { if (window.confirm(t('set.reset.confirm'))) dispatch({ type: 'reset' }); }}>{t('set.reset')}</button>
        </div>}
      </div>
    </>
  );
}
