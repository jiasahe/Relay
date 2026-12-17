/**
 * Photo and voice capture for Give / Request.
 *  - Photos are re-drawn on a canvas and re-encoded as JPEG: this shrinks them (the server accepts ≤ ~120 KB each)
 *    and drops embedded metadata such as GPS location. Relay does not analyse photo contents (no vision model is connected).
 *  - Voice uses the browser's own speech recognition where it exists (Chrome/Edge/Safari). In Chrome the audio is processed
 *    by the browser's speech service, which can send it to the browser maker — we say so next to the button.
 */
import { useEffect, useRef, useState } from 'react';
import { useT } from './i18n';

const MAX_CHARS = 110_000;

function drawToJpeg(src: CanvasImageSource, w: number, h: number): string {
  let side = 1024, q = 0.78, out = '';
  for (let i = 0; i < 8; i++) {
    const scale = Math.min(1, side / Math.max(w, h));
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(w * scale)); cv.height = Math.max(1, Math.round(h * scale));
    const ctx = cv.getContext('2d');
    if (!ctx) throw new Error('no-canvas');
    ctx.drawImage(src, 0, 0, cv.width, cv.height);
    out = cv.toDataURL('image/jpeg', q);
    if (out.length <= MAX_CHARS) return out;
    if (q > 0.5) q -= 0.12; else side = Math.round(side * 0.75);
  }
  return out.length <= MAX_CHARS ? out : '';
}

export function compressFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) { reject(new Error('not-image')); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { try { const d = drawToJpeg(img, img.naturalWidth, img.naturalHeight); URL.revokeObjectURL(url); d ? resolve(d) : reject(new Error('too-large')); } catch (e) { reject(e); } };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('unreadable')); };
    img.src = url;
  });
}

export const cameraSupported = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

/** Live camera with capture → preview → retake / use. Falls back to the device's file picker (which on phones opens the camera). */
export function CameraCapture({ onPhoto, onClose }: { onPhoto: (dataUrl: string) => void; onClose: () => void }) {
  const { t } = useT();
  const video = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [shot, setShot] = useState('');
  const [err, setErr] = useState('');
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');

  useEffect(() => {
    let s: MediaStream | null = null, cancelled = false;
    setErr('');
    navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 } }, audio: false })
      .then((m) => { if (cancelled) { m.getTracks().forEach((x) => x.stop()); return; } s = m; setStream(m); if (video.current) { video.current.srcObject = m; void video.current.play().catch(() => undefined); } })
      .catch((e: DOMException) => setErr(e.name === 'NotAllowedError' ? t('cam.blocked') : e.name === 'NotFoundError' ? t('cam.none') : t('cam.denied')));
    return () => { cancelled = true; s?.getTracks().forEach((x) => x.stop()); };
  }, [facing]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (video.current && stream && !shot) { video.current.srcObject = stream; void video.current.play().catch(() => undefined); } }, [shot, stream]);

  const capture = () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const d = drawToJpeg(v, v.videoWidth, v.videoHeight);
    if (d) setShot(d); else setErr(t('err.too-large'));
  };

  return (
    <div className="camera panel" role="group" aria-label={t('give.m.camera')}>
      {err ? (
        <div>
          <p className="callout warn" role="alert">{err}</p>
          <FilePick label={t('cam.fallback')} capture onFiles={(urls) => { urls.forEach(onPhoto); onClose(); }} />
        </div>
      ) : shot ? (
        <>
          <img src={shot} alt={t('cam.preview')} className="camera-view" />
          <div className="btn-row">
            <button type="button" className="primary" onClick={() => { onPhoto(shot); onClose(); }}>{t('cam.use')}</button>
            <button type="button" onClick={() => setShot('')}>{t('cam.retake')}</button>
          </div>
        </>
      ) : (
        <>
          <video ref={video} className="camera-view" muted playsInline aria-label={t('cam.live')} />
          <div className="btn-row">
            <button type="button" className="primary" onClick={capture} disabled={!stream}>{stream ? t('cam.take') : t('cam.starting')}</button>
            <button type="button" onClick={() => setFacing((f) => (f === 'environment' ? 'user' : 'environment'))}>{t('cam.flip')}</button>
            <button type="button" className="ghost" onClick={onClose}>{t('c.cancel')}</button>
          </div>
        </>
      )}
      <p className="hint">{t('give.photo.privacy')}</p>
    </div>
  );
}

/** File picker for one or more photos; compresses each. `capture` asks phones to open the camera. */
export function FilePick({ label, onFiles, capture, multiple }: { label: string; onFiles: (dataUrls: string[]) => void; capture?: boolean; multiple?: boolean }) {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const id = useRef(`fp-${Math.random().toString(36).slice(2, 8)}`).current;
  return (
    <span className="filepick">
      <label htmlFor={id} className="btn">{busy ? t('c.working') : label}</label>
      <input id={id} className="sr-only" type="file" accept="image/*" multiple={multiple} {...(capture ? { capture: 'environment' as const } : {})}
        onChange={async (e) => {
          const files = [...(e.target.files ?? [])].slice(0, 4);
          e.target.value = '';
          if (!files.length) return;
          setBusy(true); setErr('');
          const out: string[] = [];
          for (const f of files) { try { out.push(await compressFile(f)); } catch { setErr(t('err.photo-invalid')); } }
          setBusy(false);
          if (out.length) onFiles(out);
        }} />
      {err && <span className="field-error" role="alert">{err}</span>}
    </span>
  );
}

// ---- voice ----
interface SR { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; abort(): void; onresult: ((e: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null }
const SRClass = (): (new () => SR) | undefined => (typeof window === 'undefined' ? undefined : ((window as unknown as Record<string, unknown>).SpeechRecognition ?? (window as unknown as Record<string, unknown>).webkitSpeechRecognition) as (new () => SR) | undefined);
export const voiceSupported = () => !!SRClass();

/** Speech-to-text into a text box. Hidden where the browser has no speech recognition. */
export function VoiceButton({ lang, onText }: { lang: 'en' | 'es'; onText: (text: string, final: boolean) => void }) {
  const { t } = useT();
  const [on, setOn] = useState(false);
  const [err, setErr] = useState('');
  const rec = useRef<SR | null>(null);
  useEffect(() => () => rec.current?.abort(), []);
  if (!voiceSupported()) return null;
  const start = () => {
    const C = SRClass()!;
    const r = new C();
    r.lang = lang === 'es' ? 'es-US' : 'en-US';
    r.interimResults = true; r.continuous = false;
    r.onresult = (e) => {
      const parts = Array.from(e.results);
      onText(parts.map((x) => x[0].transcript).join(' ').trim(), parts.every((x) => x.isFinal));
    };
    r.onerror = (e) => { setErr(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? t('voice.blocked') : e.error === 'no-speech' ? t('voice.none') : t('voice.failed')); setOn(false); };
    r.onend = () => setOn(false);
    rec.current = r;
    setErr(''); setOn(true);
    try { r.start(); } catch { setOn(false); setErr(t('voice.failed')); }
  };
  return (
    <span className="voice">
      <button type="button" className={on ? 'recording' : ''} aria-pressed={on} onClick={() => (on ? rec.current?.stop() : start())}>
        <span aria-hidden="true">●</span> {on ? t('voice.stop') : t('voice.start')}
      </button>
      {on && <span className="small muted" role="status">{t('voice.listening')}</span>}
      {err && <span className="field-error" role="alert">{err}</span>}
    </span>
  );
}
