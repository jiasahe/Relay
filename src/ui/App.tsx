import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { Dialog, go, Logo, setNameLang, ToastHost, useRoute } from './common';
import { LangCtx, translate, type Lang } from './i18n';
import { AccountSwitcher } from './AccountSwitcher';
import { AuthPage, ModeSwitch } from './Account';
import { Notifications } from './Notifications';
import { StoreProvider, useStore, type AppState } from './store';
import { Community as CommunityPage } from './pages/Community';
import { Discover } from './pages/Discover';
import { Give } from './pages/Give';
import { Impact } from './pages/Impact';
import { Landing } from './pages/Landing';
import { Messages } from './pages/Messages';
import { Network } from './pages/Network';
import { Org } from './pages/Org';
import { PlanPage, Plans } from './pages/Plans';
import { RequestPage } from './pages/Request';
import { Scenarios } from './pages/Scenarios';
import { Settings } from './pages/Settings';
import { Simulator } from './pages/Simulator';
import { Volunteer } from './pages/Volunteer';
import { Tradeoffs } from './pages/Tradeoffs';
import { MapPage } from './pages/MapPage';
import { Business } from './pages/Business';
import { Passport } from './pages/Passport';
import { SharedRequest } from './pages/SharedRequest';
import { Insights } from './pages/Insights';
import { CampaignPage, Campaigns } from './pages/Campaigns';

const PRIMARY = [
  ['discover', 'nav.discover'], ['give', 'nav.give'], ['request', 'nav.request'], ['plans', 'nav.plans'], ['campaigns', 'nav.campaigns'], ['map', 'nav.map'], ['community', 'nav.community'],
] as const;
const SECONDARY = [
  ['volunteer', 'nav.volunteer'], ['network', 'nav.network'], ['business', 'nav.business'], ['insights', 'nav.insights'], ['tradeoffs', 'nav.tradeoffs'], ['simulator', 'nav.simulator'], ['scenarios', 'nav.scenarios'], ['messages', 'nav.messages'],
  ['org', 'nav.org'], ['impact', 'nav.impact'], ['settings', 'nav.settings'],
] as const;

function Shell() {
  const { state, dispatch, mode, me, online } = useStore();
  const lang = state.settings.lang;
  const t = (k: string, p?: Record<string, string | number>) => translate(lang, k, p);
  const route = useRoute();
  const page = route[0] ?? '';
  const [moreOpen, setMoreOpen] = useState(false);
  const [netOnline, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.style.setProperty('--scale', String(state.settings.textScale)); }, [lang, state.settings.textScale]);
  const firstRoute = useRef(true);
  useEffect(() => {
    setMoreOpen(false);
    window.scrollTo(0, 0);
    const label = [...PRIMARY, ...SECONDARY].find(([p]) => p === page)?.[1];
    document.title = label ? `${t(label)} · Relay` : `Relay — ${t('app.tagline')}`;
    // move focus to the new page for screen readers — but not on first load, so Tab still reaches the skip link
    if (!firstRoute.current) mainRef.current?.focus({ preventScroll: true });
    firstRoute.current = false;
  }, [page, route.join('/')]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!moreOpen) return;
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setMoreOpen(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [moreOpen]);

  const needsAuth = mode === 'live' && !me && page !== 's';
  const secondary = SECONDARY.filter(([p]) => mode === 'demo' || p !== 'scenarios');

  let content;
  if (needsAuth) content = <AuthPage />;
  else switch (page) {
    case '': content = <Landing />; break;
    case 'discover': content = <Discover />; break;
    case 'give': content = <Give />; break;
    case 'request': content = <RequestPage />; break;
    case 'plans': content = route[1] ? <PlanPage goalId={route[1]} /> : <Plans />; break;
    case 'network': content = <Network />; break;
    case 'volunteer': content = <Volunteer />; break;
    case 'campaigns': content = route[1] ? <CampaignPage id={route[1]} /> : <Campaigns />; break;
    case 'community': content = <CommunityPage />; break;
    case 'simulator': content = <Simulator />; break;
    case 'tradeoffs': content = <Tradeoffs />; break;
    case 'map': content = <MapPage />; break;
    case 'business': content = <Business />; break;
    case 'passport': content = <Passport id={route[1] ?? ''} />; break;
    case 's': content = <SharedRequest token={route[1] ?? ''} />; break;
    case 'insights': content = <Insights />; break;
    case 'scenarios': content = mode === 'demo' ? <Scenarios /> : <div className="empty"><p>{t('err.not-allowed-in-live-mode')}</p></div>; break;
    case 'messages': content = <Messages />; break;
    case 'org': content = <Org />; break;
    case 'impact': content = <Impact />; break;
    case 'settings': content = <Settings />; break;
    default: content = <div className="empty"><p>{t('c.empty')}</p><a href="#/">{t('nav.home')}</a></div>;
  }

  return (
    <LangCtx.Provider value={(setNameLang(lang), lang)}>
      <div className={state.settings.reduceMotion ? 'reduce-motion' : ''}>
        <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); mainRef.current?.focus(); }}>{t('app.skip')}</a>
        <div className={`banner ${mode}`} role="note">{mode === 'demo' ? t('app.demoBanner') : t('mode.banner.live')} <ModeSwitch /></div>
        {(!netOnline || !online) && <div className="banner offline" role="status">{t('app.offline')}</div>}
        <header className="topbar">
          <div className="topbar-in">
            <a className="brand" href="#/" aria-label="Relay — home"><Logo />Relay</a>
            <nav className="mainnav" aria-label={t('nav.main')}>
              {PRIMARY.map(([p, k]) => <a key={p} href={`#/${p}`} aria-current={page === p ? 'page' : undefined}>{t(k)}</a>)}
            </nav>
            <div className="topbar-tools">
              {!needsAuth && <AccountSwitcher />}
              {!needsAuth && <Notifications />}
              <div className="langtoggle" role="group" aria-label="Language / Idioma">
                {(['en', 'es'] as Lang[]).map((l) => <button key={l} aria-pressed={lang === l} onClick={() => void dispatch({ type: 'settings', patch: { lang: l } })} lang={l}>{l.toUpperCase()}</button>)}
              </div>
              <div className="more">
                <button aria-expanded={moreOpen} aria-haspopup="true" onClick={() => setMoreOpen((x) => !x)} aria-controls="more-menu">{t('nav.more')} ▾</button>
                {moreOpen && (
                  <nav id="more-menu" className="more-menu" aria-label={t('nav.more')}>
                    {[...PRIMARY, ...secondary].map(([p, k]) => <a key={p} href={`#/${p}`} aria-current={page === p ? 'page' : undefined}>{t(k)}</a>)}
                  </nav>
                )}
              </div>
            </div>
          </div>
        </header>
        <main id="main" ref={mainRef} tabIndex={-1}><PageBoundary key={route.join('/')} lang={lang}>{content}</PageBoundary></main>
        <nav className="bottomnav" aria-label={t('nav.menu')}>
          {([['discover', 'nav.discover', '⌕'], ['give', 'nav.give', '＋'], ['request', 'nav.request', '✋'], ['plans', 'nav.plans', '☰']] as const).map(([p, k, icon]) => (
            <a key={p} href={`#/${p}`} aria-current={page === p ? 'page' : undefined}><span aria-hidden="true" style={{ fontSize: '1.2rem' }}>{icon}</span>{t(k)}</a>
          ))}
          <button onClick={() => { setMoreOpen(true); window.scrollTo(0, 0); }} aria-label={t('nav.more')}><span aria-hidden="true" style={{ fontSize: '1.2rem' }}>⋯</span>{t('nav.more')}</button>
        </nav>
        {mode === 'demo' && <Onboarding />}
        <ToastHost />
      </div>
    </LangCtx.Provider>
  );
}

function Onboarding() {
  const { state, dispatch } = useStore();
  const t = (k: string) => translate(state.settings.lang, k);
  const done = () => void dispatch({ type: 'settings', patch: { onboarded: true } });
  return (
    <Dialog open={!state.settings.onboarded} onClose={done} title={t('on.title')}>
      <ol style={{ paddingLeft: '1.2rem' }}>
        <li>{t('on.1')}</li><li>{t('on.2')}</li><li>{t('on.3')}</li>
      </ol>
      <div className="btn-row">
        <button className="primary" onClick={done}>{t('on.go')}</button>
        <button onClick={() => { done(); go('/scenarios'); }}>{t('on.scenarios')}</button>
      </div>
    </Dialog>
  );
}

export default function App({ initial }: { initial?: AppState }) {
  return <StoreProvider initial={initial}><Shell /></StoreProvider>;
}

/** Catches a crash in one page so the rest of the app (navigation, data) keeps working. */
class PageBoundary extends Component<{ children: ReactNode; lang: Lang }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error('Relay page error:', error); }
  render() {
    if (!this.state.error) return this.props.children;
    const t = (k: string) => translate(this.props.lang, k);
    return (
      <div className="callout bad" role="alert" style={{ marginTop: '1rem' }}>
        <h1 style={{ fontSize: '1.3rem' }}>{t('c.error')}</h1>
        <p className="small mono">{this.state.error.message}</p>
        <div className="btn-row"><button onClick={() => this.setState({ error: null })}>{t('c.retry')}</button><a className="btn" href="#/">{t('nav.home')}</a></div>
      </div>
    );
  }
}
