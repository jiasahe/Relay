import { useState, type FormEvent } from 'react';
import { ZONES } from '../data/seed';
import { errorText } from './errors';
import { useT } from './i18n';
import { api, ApiError } from './live';
import { useStore } from './store';

/** Sign in / create an account for the live community. Shown in live mode when no session exists. */
export function AuthPage() {
  const { t, lang } = useT();
  const { signedIn, setMode, health } = useStore();
  const [tab, setTab] = useState<'in' | 'up'>('up');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const zones = health?.zones ?? ZONES.map((z) => ({ id: z.id, name: z.name }));
  const [zone, setZone] = useState(zones[0]?.id ?? '');
  const [kind, setKind] = useState<'individual' | 'family'>('individual');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      const v = tab === 'in' ? await api.login(email, password) : await api.signup({ email, password, name, zone, kind, languages: [lang] });
      signedIn(v);
    } catch (x) { setErr(x instanceof ApiError ? errorText(t, x.code) : t('err.offline')); } finally { setBusy(false); }
  };

  return (
    <div className="auth">
      <h1>{health?.community ?? t('mode.live')}</h1>
      <p className="muted">{t('mode.live.d')}</p>
      <div className="seg" role="tablist" aria-label={t('auth.signin')}>
        <button role="tab" aria-selected={tab === 'up'} onClick={() => { setTab('up'); setErr(''); }}>{t('auth.signup')}</button>
        <button role="tab" aria-selected={tab === 'in'} onClick={() => { setTab('in'); setErr(''); }}>{t('auth.signin')}</button>
      </div>
      <form className="panel stack" onSubmit={submit} noValidate>
        <div><label htmlFor="au-email">{t('auth.email')}</label><input id="au-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div><label htmlFor="au-pw">{t('auth.password')}</label><input id="au-pw" type="password" autoComplete={tab === 'in' ? 'current-password' : 'new-password'} minLength={10} required value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby="au-pw-h" />
          {tab === 'up' && <p className="hint" id="au-pw-h">{t('auth.password.help')}</p>}</div>
        {tab === 'up' && <>
          <div><label htmlFor="au-name">{t('auth.name')}</label><input id="au-name" autoComplete="nickname" maxLength={60} required value={name} onChange={(e) => setName(e.target.value)} aria-describedby="au-name-h" /><p className="hint" id="au-name-h">{t('auth.name.help')}</p></div>
          <div><label htmlFor="au-zone">{t('auth.zone')}</label><select id="au-zone" value={zone} onChange={(e) => setZone(e.target.value)} aria-describedby="au-zone-h">{zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select><p className="hint" id="au-zone-h">{t('auth.zone.help')}</p></div>
          <fieldset><legend>{t('auth.kind')}</legend>
            <label className="check"><input type="radio" name="au-kind" checked={kind === 'individual'} onChange={() => setKind('individual')} />{t('auth.kind.individual')}</label>
            <label className="check"><input type="radio" name="au-kind" checked={kind === 'family'} onChange={() => setKind('family')} />{t('auth.kind.family')}</label>
          </fieldset>
          <p className="small muted">{t('auth.privacy')}</p>
        </>}
        {err && <p className="field-error" role="alert">{err}</p>}
        <button className="primary" type="submit" disabled={busy}>{busy ? t('auth.working') : tab === 'in' ? t('auth.signin') : t('auth.signup')}</button>
      </form>
      <p style={{ marginTop: '1rem' }}><button className="linklike" onClick={() => setMode('demo')}>{t('mode.switchDemo')}</button></p>
    </div>
  );
}

/** Compact mode switch shown in the banner and settings. */
export function ModeSwitch() {
  const { t } = useT();
  const { mode, setMode, liveAvailable, me, signOut } = useStore();
  if (mode === 'demo') {
    return liveAvailable ? <button className="linklike" onClick={() => setMode('live')}>{t('mode.switchLive')}</button> : null;
  }
  return (
    <span className="row" style={{ gap: '.6rem', display: 'inline-flex' }}>
      {me && <span>{t('auth.signedInAs', { name: me.name })}</span>}
      {me && <button className="linklike" onClick={() => void signOut()}>{t('auth.signout')}</button>}
      <button className="linklike" onClick={() => setMode('demo')}>{t('mode.switchDemo')}</button>
    </span>
  );
}
