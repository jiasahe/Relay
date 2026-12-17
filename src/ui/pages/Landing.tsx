import { useMemo } from 'react';
import { CoordDemo } from '../CoordDemo';
import { Icon } from '../icons';
import { metrics } from '../../engine/analytics';
import { useT } from '../i18n';
import { useStore } from '../store';
import { SeasonBanner } from './Campaigns';

export function Landing() {
  const { t, lang } = useT();
  const es = lang === "es";
  const { state, plan, mode } = useStore();
  const m = useMemo(() => metrics(state.community, plan), [state.community, plan]);
  const c = state.community;
  const active = c.listings.filter((l) => l.status === 'active');
  return (
    <>
      <section className="intro">
        <div className="pitch">
          <p className="eyebrow">{es ? 'Ayuda gratuita entre vecinos' : 'Free community exchange'}</p>
          <h1>{es ? 'Una solicitud.' : 'One request.'}<br/><em>{es ? 'Todo un plan.' : 'One whole plan.'}</em></h1>
          <p>{es ? 'Cuéntanos qué necesitas. Relay reúne las ofertas de varios vecinos y busca quién puede llevarlas y cuándo.' : 'Tell us what you need. Relay finds items from different neighbours, lines up pickup times and connects volunteer drivers.'}</p>
          <div className="btn-row">
            <a className="btn primary big" href="#/request">{t('land.cta.request')} <Icon name="arrow" /></a>
            <a className="btn big" href="#/give">{t('land.cta.give')}</a>
          </div>
          <a href="#/pulse" className="guide-link"><Icon name="route" size={20}/>{es?'Demo guiada · Descubre Relay Pulse':'Guided demo · Explore Relay Pulse'} <Icon name="arrow" size={17}/></a>
        </div>
        <CoordDemo />
      </section>
      <nav className="paths" aria-label={es ? 'Cómo ayudar' : 'Ways to help'}>
        {[
          ['volunteer','truck', es ? 'Quiero ser voluntario' : 'Volunteer my time'],
          ['business','layers', es ? 'Ofrecer excedentes' : 'Share business surplus'],
          ['pulse','route', es ? 'Dónde puedo ayudar más' : 'Where can I help most?'],
        ].map(([path,icon,title]) => <a key={path} href={`#/${path}`}><Icon name={icon!} size={25}/>{title}<Icon name="arrow" size={18}/></a>)}
      </nav>
      <SeasonBanner />
      {mode === 'demo' && <p className="small"><a href="#/scenarios">{t('on.scenarios')} →</a> · {t('on.2')}</p>}

      <section className="section" aria-labelledby="live">
        <h2 id="live">{mode==='demo' ? t('land.live') : t('nav.community')}</h2>
        <div className="stats">
          <div className="stat"><b>{active.length}</b><span>{t('land.stat.listings')}</span></div>
          <div className="stat"><b>{c.goals.length}</b><span>{t('land.stat.requests')}</span></div>
          <div className="stat"><b>{Math.round(m.pctUnits * 100)}%</b><span>{t('land.stat.matched')}</span></div>
          <div className="stat"><b>{m.volunteerTrips}</b><span>{t('land.stat.trips')}</span></div>
        </div>
        <p className="muted small" style={{ marginTop: '.5rem' }}>{mode==='demo' && t('land.live.note')} {mode === 'demo' && <span className="tag">{t('c.synthetic')}</span>} <a href="#/community">{t('land.live.more')}</a></p>
      </section>

      <section className="section" aria-labelledby="how">
        <h2 id="how">{t('land.how')}</h2>
        <ol className="steps">
          {[1, 2, 3, 4].map((i) => <li key={i}><span className="step-n" aria-hidden="true">{i}</span><h3>{t(`land.step${i}.t`)}</h3><p className="muted">{t(`land.step${i}.d`)}</p></li>)}
        </ol>
      </section>

      <section className="section panel" aria-labelledby="orgs">
        <div className="row" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <div className="grow"><h2 id="orgs">{t('land.forOrgs')}</h2><p className="muted" style={{ margin: 0 }}>{t('land.forOrgs.d')}</p></div>
          <div className="btn-row"><a className="btn" href="#/org">{t('nav.org')}</a><a className="btn" href="#/community">{t('nav.community')}</a></div>
        </div>
      </section>
    </>
  );
}
