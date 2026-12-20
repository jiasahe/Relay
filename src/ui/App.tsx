import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Logo, setNameLang, ToastHost, useRoute } from './common';
import { LangCtx, translate, type Lang } from './i18n';
import { Icon } from './icons';
import { AccountSwitcher } from './AccountSwitcher';
import { AuthPage, ModeSwitch } from './Account';
import { Notifications } from './Notifications';
import { StoreProvider, useStore, type AppState } from './store';

import { Give } from './pages/Give';
import { Landing } from './pages/Landing';
import { PlanPage, Plans } from './pages/Plans';
import { RequestPage } from './pages/Request';
import { CampaignPage, Campaigns } from './pages/Campaigns';

// Less-used pages load on demand to keep the first download small on phones. Once the app is idle they are all
// fetched in the background, so the service worker has them for offline use.
const LOADERS = {
  Pulse: () => import('./pages/Pulse').then(m=>({default:m.Pulse})),
  Education: () => import('./pages/Education').then((m) => ({ default: m.Education })),
  Winter: () => import('./pages/Winter').then((m) => ({ default: m.Winter })),
  Discover: () => import('./pages/Discover').then(m=>({default:m.Discover})),
  ItemPage: () => import('./pages/Discover').then(m=>({default:m.ItemPage})),
  CommunityPage: () => import('./pages/Community').then((m) => ({ default: m.Community })),
  Impact: () => import('./pages/Impact').then((m) => ({ default: m.Impact })),
  Messages: () => import('./pages/Messages').then((m) => ({ default: m.Messages })),
  Network: () => import('./pages/Network').then((m) => ({ default: m.Network })),
  Org: () => import('./pages/Org').then((m) => ({ default: m.Org })),
  Scenarios: () => import('./pages/Scenarios').then((m) => ({ default: m.Scenarios })),
  Settings: () => import('./pages/Settings').then((m) => ({ default: m.Settings })),
  Simulator: () => import('./pages/Simulator').then((m) => ({ default: m.Simulator })),
  Volunteer: () => import('./pages/Volunteer').then((m) => ({ default: m.Volunteer })),
  Tradeoffs: () => import('./pages/Tradeoffs').then((m) => ({ default: m.Tradeoffs })),
  MapPage: () => import('./pages/MapPage').then((m) => ({ default: m.MapPage })),
  Business: () => import('./pages/Business').then((m) => ({ default: m.Business })),
  Passport: () => import('./pages/Passport').then((m) => ({ default: m.Passport })),
  SharedRequest: () => import('./pages/SharedRequest').then((m) => ({ default: m.SharedRequest })),
  Insights: () => import('./pages/Insights').then((m) => ({ default: m.Insights })),
};
const Pulse = lazy(LOADERS.Pulse);
const Education = lazy(LOADERS.Education);
const Winter = lazy(LOADERS.Winter);
const Discover = lazy(LOADERS.Discover);
const ItemPage = lazy(LOADERS.ItemPage);
const CommunityPage = lazy(LOADERS.CommunityPage);
const Impact = lazy(LOADERS.Impact);
const Messages = lazy(LOADERS.Messages);
const Network = lazy(LOADERS.Network);
const Org = lazy(LOADERS.Org);
const Scenarios = lazy(LOADERS.Scenarios);
const Settings = lazy(LOADERS.Settings);
const Simulator = lazy(LOADERS.Simulator);
const Volunteer = lazy(LOADERS.Volunteer);
const Tradeoffs = lazy(LOADERS.Tradeoffs);
const MapPage = lazy(LOADERS.MapPage);
const Business = lazy(LOADERS.Business);
const Passport = lazy(LOADERS.Passport);
const SharedRequest = lazy(LOADERS.SharedRequest);
const Insights = lazy(LOADERS.Insights);
let warmed = false;
function warmPages() {
  if (warmed) return;
  warmed = true;
  const run = () => { for (const load of [...Object.values(LOADERS), () => import('qrcode')]) void load().catch(() => undefined); };
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 4000 }); else setTimeout(run, 2000);
}

const PRIMARY = [
  ['discover', 'nav.discover'], ['winter', 'nav.winter'], ['education', 'nav.education'], ['give', 'nav.give'], ['request', 'nav.request'], ['plans', 'nav.plans'], ['campaigns', 'nav.campaigns'], ['map', 'nav.map'], ['community', 'nav.community'],
] as const;
const SECONDARY = [
  ['pulse','nav.pulse'],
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
  useEffect(() => { warmPages(); }, []);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4);
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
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
    case 'pulse': content = <Pulse />; break;
    case 'discover': content = <Discover />; break;
    case 'education': content = <Education />; break;
    case 'winter': content = <Winter />; break;
    case 'item': content = <ItemPage id={route[1] ?? ''} />; break;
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
        <header className={`topbar ${scrolled ? 'scrolled' : ''}`}>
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
                  <nav id="more-menu" className="more-menu" aria-label={t('nav.more')} onClick={() => setMoreOpen(false)}>
                    {[...PRIMARY, ...secondary].map(([p, k]) => <a key={p} href={`#/${p}`} aria-current={page === p ? 'page' : undefined}>{t(k)}</a>)}
                  </nav>
                )}
              </div>
            </div>
          </div>
        </header>
        <main id="main" ref={mainRef} tabIndex={-1}><PageBoundary key={route.join('/')} lang={lang}><Suspense fallback={<p className="muted" role="status">{t('app.loading')}</p>}>{content}</Suspense></PageBoundary></main>
        <nav className="bottomnav" aria-label={t('nav.menu')}>
          {([['discover', 'nav.discover', 'search'], ['give', 'nav.give', 'gift'], ['request', 'nav.request', 'hand'], ['plans', 'nav.plans', 'list']] as const).map(([p, k, icon]) => (
            <a key={p} href={`#/${p}`} aria-current={page === p ? 'page' : undefined}><Icon name={icon} />{t(k)}</a>
          ))}
          <button onClick={() => { setMoreOpen(true); window.scrollTo(0, 0); }} aria-label={t('nav.more')}><span aria-hidden="true" style={{ fontSize: '1.2rem' }}>⋯</span>{t('nav.more')}</button>
        </nav>

        <ToastHost />
      </div>
    </LangCtx.Provider>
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
