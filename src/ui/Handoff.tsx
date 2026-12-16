import { useEffect, useRef, useState } from 'react';
import { useT } from './i18n';

/** The recipient shows this at handoff: big digits plus a QR code of the same digits. */
export function HandoffCode({ code }: { code: string }) {
  const { t } = useT();
  const [svg, setSvg] = useState('');
  useEffect(() => { import('qrcode').then((m) => m.default.toString(code, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })).then(setSvg).catch(() => setSvg('')); }, [code]);
  return (
    <div className="handoff" role="group" aria-label={t('act.code')}>
      {svg && <span className="qr" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />}
      <span><span className="small">{t('act.code')}</span><br /><span className="code big">{code}</span><br /><span className="small muted">{t('act.codeHelp')}</span></span>
    </div>
  );
}

interface Detector { detect: (src: CanvasImageSource) => Promise<Array<{ rawValue: string }>> }
const hasDetector = () => typeof window !== 'undefined' && 'BarcodeDetector' in window && !!navigator.mediaDevices?.getUserMedia;

/** Scan the recipient's QR with the camera (only offered where the browser supports it; typing always works). */
export function ScanCode({ onCode }: { onCode: (code: string) => void }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState('');
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (!open) return;
    let stream: MediaStream | null = null, stop = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (!video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        const det = new (window as unknown as { BarcodeDetector: new (o: object) => Detector }).BarcodeDetector({ formats: ['qr_code'] });
        while (!stop) {
          const found = await det.detect(video.current).catch(() => []);
          const v = found[0]?.rawValue?.trim();
          if (v && /^\d{6}$/.test(v)) { onCode(v); setOpen(false); break; }
          await new Promise((r) => setTimeout(r, 250));
        }
      } catch { setErr(t('cam.denied')); }
    })();
    return () => { stop = true; stream?.getTracks().forEach((x) => x.stop()); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!hasDetector()) return null;
  return (
    <>
      <button type="button" className="small-btn" onClick={() => { setErr(''); setOpen((x) => !x); }}>{open ? t('c.close') : t('act.scan')}</button>
      {open && <video ref={video} className="scanner" muted playsInline aria-label={t('act.scan')} />}
      {err && <span className="field-error" role="alert">{err}</span>}
    </>
  );
}
