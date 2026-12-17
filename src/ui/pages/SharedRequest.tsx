import { useEffect, useState } from 'react';
import { api } from '../live';
import { fnLabel, useT } from '../i18n';

type Shared = Awaited<ReturnType<typeof api.shared>>;

/** Public, read-only page for a request someone chose to share. No names, no private text, no sign-in. */
export function SharedRequest({ token }: { token: string }) {
  const { t, lang } = useT();
  const [data, setData] = useState<Shared | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => { api.shared(token).then(setData).catch(() => setErr(true)); }, [token]);
  if (err) return <div className="empty"><p>{t('sh.gone')}</p></div>;
  if (!data) return <p aria-busy="true">{t('c.loading')}</p>;
  return (
    <>
      <div className="page-head"><div><p className="eyebrow">{t('sh.eyebrow')}</p><h1>{data.title}</h1>{data.zone && <div className="meta"><span>{data.zone}</span></div>}</div></div>
      <section className="panel">
        <ul className="list">{data.needs.map((n, i) => {
          const fn = (n as { fn?: string }).fn;
          return <li key={i} className="row"><span className="grow">{fn ? fnLabel(lang, fn) : n.label} × {n.quantity}{n.urgency === 3 && <span className="tag warn" style={{ marginLeft: '.4rem' }}>{t('sh.urgent')}</span>}</span>
            <span className="small">{n.agreed >= n.quantity ? t('sh.agreed') : n.matched >= n.quantity ? t('sh.matched') : t('sh.still', { n: n.quantity - Math.max(n.matched, n.agreed) })}</span></li>;
        })}</ul>
        <p className="small muted">{t('sh.privacy')}</p>
        <div className="btn-row"><a className="btn primary" href="#/give">{t('sh.give')}</a></div>
      </section>
    </>
  );
}
