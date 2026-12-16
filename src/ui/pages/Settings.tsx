import { adaption } from '../../engine/adapters/adaption';
import { useT, type Lang } from '../i18n';
import { useStore } from '../store';

export function Settings() {
  const { t } = useT();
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
        <h2>{t('set.privacy')}</h2><p className="muted">{t('set.privacy.d')}</p>
        <h2>{t('set.offline')}</h2><p className="muted">{t('set.offline.d')}</p>
        <h2>{t('set.adaption')}</h2><p className="muted">{t('set.adaption.d')}</p>
        <p className="small"><span className={adaption.isConfigured() || (mode === 'live' && health?.adaption) ? 'tag brand' : 'tag'}>{mode === 'live' ? (health?.adaption ? t('set.adaption.liveOn') : t('set.adaption.liveOff')) : adaption.status()}</span></p>
        <hr className="rule" />
        <div className="btn-row">
          <button onClick={() => dispatch({ type: 'settings', patch: { onboarded: false } })}>{t('set.onboarding')}</button>
          <button className="danger" onClick={() => { if (window.confirm(t('set.reset.confirm'))) dispatch({ type: 'reset' }); }}>{t('set.reset')}</button>
        </div>
      </div>
    </>
  );
}
