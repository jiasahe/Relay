import { useMemo } from 'react';
import { metrics } from '../../engine/analytics';
import { useT } from '../i18n';
import { useStore } from '../store';
import { SeasonBanner } from './Campaigns';

export function Landing() {
  const { t } = useT();
  const { state, plan } = useStore();
  const m = useMemo(() => metrics(state.community, plan), [state.community, plan]);
  const c = state.community;
  const active = c.listings.filter((l) => l.status === 'active');
  return (
    <>
      <SeasonBanner />
      <section className="hero">
        <div>
          <h1>{t('land.title')}</h1>
          <p className="lede">{t('land.lede')}</p>
          <div className="btn-row" style={{ marginTop: '1.25rem' }}>
            <a className="btn primary" href="#/give">{t('land.cta.give')}</a>
            <a className="btn primary" href="#/request">{t('land.cta.request')}</a>
            <a className="btn" href="#/scenarios">{t('land.cta.demo')} →</a>
          </div>
          <p className="muted small" style={{ marginTop: '1rem' }}>{t('land.free')}</p>
        </div>
        <HeroGraphic />
      </section>

      <section className="section" aria-labelledby="live">
        <h2 id="live">{t('land.live')}</h2>
        <div className="stats">
          <div className="stat"><b>{active.length}</b><span>{t('land.stat.listings')}</span></div>
          <div className="stat"><b>{c.goals.length}</b><span>{t('land.stat.requests')}</span></div>
          <div className="stat"><b>{Math.round(m.pctUnits * 100)}%</b><span>{t('land.stat.matched')}</span></div>
          <div className="stat"><b>{m.volunteerTrips}</b><span>{t('land.stat.trips')}</span></div>
        </div>
        <p className="muted small" style={{ marginTop: '.5rem' }}>{t('land.live.note')} <span className="tag">{t('c.synthetic')}</span></p>
      </section>

      <section className="section" aria-labelledby="how">
        <h2 id="how">{t('land.how')}</h2>
        <div className="steps">
          {[1, 2, 3, 4].map((i) => <div key={i}><h3>{t(`land.step${i}.t`)}</h3><p className="muted">{t(`land.step${i}.d`)}</p></div>)}
        </div>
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

/** A small, static illustration of a multi-party chain (not decorative AI art; it is the product's own diagram). */
function HeroGraphic() {
  const { t } = useT();
  return (
    <svg viewBox="0 0 420 260" className="graph" role="img" aria-label={t('plan.chain')} style={{ background: 'var(--surface)' }}>
      <text x="20" y="26" className="col-title">{t('net.donors')}</text>
      <text x="170" y="26" className="col-title">{t('net.drivers')}</text>
      <text x="310" y="26" className="col-title">{t('net.recipients')}</text>
      {[['hero.g.hotel', 60, 'hero.g.beds'], ['hero.g.library', 120, 'hero.g.hours'], ['hero.g.neighbour', 180, 'hero.g.laptop'], ['hero.g.school', 230, 'hero.g.kits']].map(([n, y, s]) => (
        <g key={String(n)}>
          <rect x="16" y={Number(y) - 22} width="118" height="38" rx="8" fill="#fff" stroke="#b9b3a5" />
          <text x="26" y={Number(y) - 6} fontWeight="600">{t(String(n))}</text>
          <text x="26" y={Number(y) + 9} fill="#565e5a" fontSize="11">{t(String(s))}</text>
        </g>
      ))}
      <rect x="166" y="98" width="100" height="38" rx="8" fill="#fff" stroke="#b9b3a5" />
      <text x="176" y="122" fontWeight="600">{t('hero.g.van')}</text>
      <rect x="300" y="110" width="104" height="44" rx="8" fill="#e1efe8" stroke="#1e5e47" />
      <text x="310" y="129" fontWeight="700">{t('hero.g.household')}</text>
      <text x="310" y="145" fill="#565e5a" fontSize="11">{t('hero.g.needs')}</text>
      <path d="M134 56 C 150 60, 150 110, 166 114" stroke="#1e5e47" strokeWidth="2.4" fill="none" />
      <path d="M266 117 C 282 117, 284 126, 300 128" stroke="#1e5e47" strokeWidth="2.4" fill="none" />
      <path d="M134 118 C 220 118, 240 136, 300 136" stroke="#c79a2c" strokeWidth="2.4" strokeDasharray="6 5" fill="none" />
      <path d="M134 178 C 220 178, 240 142, 300 142" stroke="#1e5e47" strokeWidth="2.4" fill="none" />
      <path d="M134 228 C 220 228, 240 148, 300 148" stroke="#c79a2c" strokeWidth="2.4" strokeDasharray="6 5" fill="none" />
    </svg>
  );
}
