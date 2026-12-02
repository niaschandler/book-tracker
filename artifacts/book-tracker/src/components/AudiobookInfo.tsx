import { useEffect, useRef, useState } from "react";
import type { Audiobook } from "@workspace/api-client-react";

function priceLabel(price: number, currency: string | null) {
  try { return new Intl.NumberFormat("en-US", { style: "currency", currency: currency || "USD" }).format(price); }
  catch { return `${currency || "USD"} ${price.toFixed(2)}`; }
}

export function AudiobookInfo({ audiobook, checking = false }: {
  audiobook?: Audiobook | null;
  checking?: boolean;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { setPlaying(false); setError(""); }, [audiobook?.previewUrl]);

  async function toggleSample() {
    if (!audio.current) return;
    setError("");
    if (!audio.current.paused) { audio.current.pause(); return; }
    try { await audio.current.play(); }
    catch { setError("The sample could not be played. You can listen on Apple Books instead."); }
  }

  return <section aria-label="Audiobook" className="mt-7 max-w-[760px] rounded-2xl border border-[#d6c29c] bg-[#f8f5eb] p-5 text-[#5e4232]">
    {checking && !audiobook ? <p role="status" className="text-sm">Checking for an audiobook…</p>
      : !audiobook ? <p className="text-sm text-[#778477]">Audiobook check unavailable. We’ll try again on a later visit.</p>
      : !audiobook.found ? <p className="text-sm text-[#778477]">No audiobook found</p>
      : <>
        <h2 className="font-serif text-xl text-[#3a1f14]">Audiobook{audiobook.price !== null ? ` · ${priceLabel(audiobook.price, audiobook.currency)} on Apple Books` : " on Apple Books"}</h2>
        {audiobook.price !== null && <p className="mt-1 text-[11px] text-[#778477]">Price when checked · {new Date(audiobook.checkedAt).toLocaleDateString()}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-4">
          {audiobook.previewUrl && <button type="button" onClick={() => void toggleSample()} aria-pressed={playing}
            className="rounded-full bg-[#2d5a3d] px-4 py-2 text-xs font-semibold text-[#f8f0de]">{playing ? "Pause sample" : "Play sample"}</button>}
          {audiobook.storeUrl && <a href={audiobook.storeUrl} target="_blank" rel="noopener noreferrer"
            className="text-xs font-semibold text-[#2d5a3d] underline underline-offset-4">Open in Apple Books</a>}
        </div>
        {audiobook.previewUrl && <>
          <p className="mt-2 text-[11px] text-[#778477]">30-second sample</p>
          <audio ref={audio} src={audiobook.previewUrl} preload="none" onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)} onEnded={() => { setPlaying(false); if (audio.current) audio.current.currentTime = 0; }}
            onTimeUpdate={() => {
              if (audio.current && audio.current.currentTime >= 30) {
                audio.current.pause(); audio.current.currentTime = 0;
              }
            }} onError={() => { setPlaying(false); setError("The sample is unavailable. Try Apple Books instead."); }} />
        </>}
        {error && <p role="alert" className="mt-2 text-xs text-[#a7453c]">{error}</p>}
      </>}
    <p className="mt-3 text-[10px] text-[#778477]">Audiobook info from Apple Books</p>
  </section>;
}
