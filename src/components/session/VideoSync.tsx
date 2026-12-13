import { useEffect, useRef, useState } from 'react';
import { FileVideo, Link2, PanelRightClose, PanelRightOpen, Play, X } from 'lucide-react';
import { Button, TextInput, Toggle } from '@/components/ui';
import { clamp } from '@/lib/utils';
import { loadYouTubeApi, nearestYouTubeRate, type YTPlayer } from '@/services/video/youtube';

function youtubeId(url: string): string | null {
  const match = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/);
  return match?.[1] ?? null;
}

/**
 * Sincronización opcional de vídeo: la velocidad de reproducción sigue a la
 * velocidad virtual. En vídeo local es continua; en YouTube se usa la IFrame
 * Player API y se ajusta a las tasas que admite (0.25×-2×).
 */
export function VideoSync({ speed }: { speed: number }) {
  const [mode, setMode] = useState<'local' | 'youtube'>('local');
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [ytUrl, setYtUrl] = useState('');
  const [ytError, setYtError] = useState<string | null>(null);
  const [ytAttempt, setYtAttempt] = useState(0);
  const [floating, setFloating] = useState(false);
  const [autoSync, setAutoSync] = useState(true);
  const [fileName, setFileName] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const ytHostRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YTPlayer | null>(null);
  const ytReadyRef = useRef(false);

  const rate = clamp(speed / 25, 0.5, 2);
  const rateRef = useRef(rate);
  rateRef.current = rate;
  const displayRate = mode === 'youtube' ? nearestYouTubeRate(rate) : rate;

  useEffect(() => {
    if (videoRef.current && autoSync) {
      videoRef.current.playbackRate = Number(rate.toFixed(2));
    }
  }, [rate, autoSync]);

  useEffect(
    () => () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    },
    [],
  );

  const ytId = youtubeId(ytUrl);

  // Reproductor de YouTube vía IFrame API (carga bajo demanda).
  useEffect(() => {
    if (mode !== 'youtube' || !ytId) return;
    let cancelled = false;
    let host: HTMLDivElement | null = null;
    setYtError(null);
    void loadYouTubeApi()
      .then(YT => {
        if (cancelled || !ytHostRef.current) return;
        host = document.createElement('div');
        ytHostRef.current.appendChild(host);
        const player = new YT.Player(host, {
          videoId: ytId,
          playerVars: { rel: 0, modestbranding: 1, playsinline: 1, origin: window.location.origin },
          events: {
            onReady: () => {
              ytReadyRef.current = true;
              try {
                player.setPlaybackRate(nearestYouTubeRate(rateRef.current));
              } catch {
                /* tasa no disponible */
              }
            },
          },
        });
        ytPlayerRef.current = player;
      })
      .catch(err => {
        if (!cancelled) setYtError((err as Error).message);
      });
    return () => {
      cancelled = true;
      try {
        ytPlayerRef.current?.destroy();
      } catch {
        /* el iframe ya no existe */
      }
      ytPlayerRef.current = null;
      ytReadyRef.current = false;
      host?.remove();
    };
  }, [mode, ytId, ytAttempt]);

  useEffect(() => {
    if (!autoSync || mode !== 'youtube' || !ytReadyRef.current || !ytPlayerRef.current) return;
    try {
      ytPlayerRef.current.setPlaybackRate(nearestYouTubeRate(rate));
    } catch {
      /* tasa no disponible */
    }
  }, [rate, autoSync, mode]);

  const onFile = (file: File | undefined) => {
    if (!file) return;
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    setVideoUrl(url);
    setFileName(file.name);
    setMode('local');
  };

  return (
    <div className={floating ? 'fixed bottom-4 right-4 z-[600] w-[min(340px,calc(100vw-2rem))]' : 'h-full w-full'}>
      <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-cockpit-700/70 bg-cockpit-900/95 shadow-cockpit backdrop-blur">
        <div className="flex items-center gap-2 border-b border-cockpit-700/60 px-3 py-2">
          <Play size={14} className="text-accent" />
          <span className="text-xs font-medium text-slate-200">Vídeo sincronizado</span>
          <span className="ml-auto rounded-full bg-cockpit-800 px-2 py-0.5 font-mono text-[0.625rem] text-accent-soft">
            ×{autoSync ? displayRate.toFixed(2) : '1.00'}
          </span>
          <button
            className="touch-target text-slate-500 hover:text-slate-200"
            onClick={() => setFloating(f => !f)}
            title={floating ? 'Acoplar' : 'Flotar'}
            aria-label={floating ? 'Acoplar el vídeo' : 'Flotar el vídeo'}
          >
            {floating ? <PanelRightOpen size={14} /> : <PanelRightClose size={14} />}
          </button>
          {(videoUrl || ytId) && (
            <button
              className="text-slate-500 hover:text-red-300"
              onClick={() => {
                setVideoUrl(null);
                setYtUrl('');
                setFileName('');
              }}
              title="Quitar vídeo"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-2 p-3">
          <div className="flex gap-1.5">
            <button
              onClick={() => setMode('local')}
              className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[0.6875rem] ${mode === 'local' ? 'bg-accent/15 text-accent-soft' : 'text-slate-500 hover:text-slate-300'}`}
            >
              <FileVideo size={12} /> Archivo
            </button>
            <button
              onClick={() => setMode('youtube')}
              className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[0.6875rem] ${mode === 'youtube' ? 'bg-accent/15 text-accent-soft' : 'text-slate-500 hover:text-slate-300'}`}
            >
              <Link2 size={12} /> YouTube
            </button>
          </div>

          {mode === 'local' ? (
            !videoUrl ? (
              <label className="flex flex-1 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-cockpit-600 py-8 text-center text-xs text-slate-500 hover:border-accent/40 hover:text-slate-300">
                <FileVideo size={22} />
                Cargar vídeo local (.mp4 / .webm)
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/*"
                  className="hidden"
                  onChange={e => onFile(e.target.files?.[0])}
                />
              </label>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col">
                <video
                  ref={videoRef}
                  src={videoUrl}
                  controls
                  playsInline
                  className="min-h-[140px] w-full flex-1 rounded-xl bg-black object-contain"
                  title={fileName}
                />
                <p className="mt-1 truncate text-[0.625rem] text-slate-500">{fileName}</p>
              </div>
            )
          ) : (
            <div className="flex min-h-0 flex-1 flex-col gap-2">
              <div className="flex gap-1.5">
                <TextInput
                  value={ytUrl}
                  onChange={e => setYtUrl(e.target.value)}
                  placeholder="https://youtube.com/watch?v=…"
                  className="h-8 text-xs"
                  aria-label="URL de YouTube"
                />
              </div>
              {ytError ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[0.6875rem] text-amber-200">
                  <span>No se pudo cargar YouTube ({ytError}). ¿Sin conexión?</span>
                  <Button size="sm" variant="ghost" onClick={() => setYtAttempt(n => n + 1)}>
                    Reintentar
                  </Button>
                </div>
              ) : ytId ? (
                <div
                  ref={ytHostRef}
                  className="relative aspect-video w-full overflow-hidden rounded-xl bg-black [&_iframe]:absolute [&_iframe]:inset-0 [&_iframe]:h-full [&_iframe]:w-full"
                />
              ) : (
                <p className="text-[0.6875rem] text-slate-500">Pega una URL de YouTube para verla mientras ruedas.</p>
              )}
              <p className="text-[0.625rem] leading-relaxed text-slate-500">
                En YouTube la velocidad se sincroniza con las tasas disponibles del reproductor (0.25×–2×) mediante su
                API. En vídeo local el ajuste es continuo.
              </p>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <Toggle checked={autoSync} onChange={setAutoSync} label="Velocidad sincronizada" />
          </div>
        </div>
      </div>
    </div>
  );
}
