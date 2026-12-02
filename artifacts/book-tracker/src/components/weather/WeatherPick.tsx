import { useState, type FormEvent } from 'react';
import { Link } from 'wouter';
import { ArrowRight, CloudDrizzle, CloudFog, CloudLightning, CloudSnow, CloudSun, Sun } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, customFetch } from '@workspace/api-client-react';

type Condition = 'clear' | 'cloudy' | 'fog' | 'rain' | 'snow' | 'storm';
interface RecentPick { id: number; city: string; temperatureC: number; condition: Condition; mood: string; createdAt: string; bookTitle: string | null; libraryBookId: number | null }
interface WeatherPickResult {
  weather: { city: string; temperatureC: number; weatherCode: number; condition: Condition };
  mood: 'cozy' | 'light' | 'any';
  reason: string;
  book: { id: number; title: string; authors: string[]; pages: number | null; coverUrl: string | null; genre: string | null } | null;
  recent: RecentPick[];
}

const icons: Record<Condition, typeof Sun> = { clear: Sun, cloudy: CloudSun, fog: CloudFog, rain: CloudDrizzle, snow: CloudSnow, storm: CloudLightning };
const moodLabel = { cozy: 'A cozy, long read', light: 'Something light and short', any: 'Any book will do' } as const;
const recentKey = ['weather-picks'];

export function WeatherPick() {
  const queryClient = useQueryClient();
  const [city, setCity] = useState('Berkeley');
  const recent = useQuery({ queryKey: recentKey, queryFn: () => customFetch<{ recent: RecentPick[] }>('/api/weather-picks') });
  const pick = useMutation({
    mutationFn: (place: string) => customFetch<WeatherPickResult>('/api/weather-pick', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ city: place }),
    }),
    onSuccess: data => queryClient.setQueryData(recentKey, { recent: data.recent }),
  });

  const submit = (e: FormEvent) => { e.preventDefault(); if (city.trim() && !pick.isPending) pick.mutate(city.trim()); };
  const errorText = pick.error instanceof ApiError && typeof (pick.error.data as { error?: unknown })?.error === 'string'
    ? (pick.error.data as { error: string }).error : "We couldn't check the weather right now.";
  const result = pick.data;
  const Icon = result ? icons[result.weather.condition] : CloudSun;
  const picks = recent.data?.recent ?? [];

  return <section data-testid="section-weather-pick" className="mt-7 grid gap-7 xl:grid-cols-[.85fr_1.15fr]">
    <div className="rounded-[26px] bg-[#294f3e] p-6 text-[#f4efdf] md:p-9">
      <p className="font-mono text-[9px] uppercase tracking-[.2em] text-[#d4bd83]">Read the room, and the sky</p>
      <h2 className="mt-3 max-w-sm font-serif text-4xl leading-tight">Pick for today's weather.</h2>
      <p className="mt-3 max-w-sm text-sm leading-6 text-[#c6d1c5]">Rainy or cold: the longest book on your Want to read shelf. Warm and clear: the shortest. Weather from Open-Meteo.</p>
      <form onSubmit={submit} className="mt-8 space-y-4">
        <label htmlFor="weather-city" className="mb-2 block font-mono text-[9px] uppercase tracking-[.15em] text-[#c0cfbf]">Where are you reading?</label>
        <input id="weather-city" data-testid="input-weather-city" value={city} onChange={e => setCity(e.target.value)} maxLength={100}
          className="w-full rounded-xl border border-white/20 bg-[#1e4435] px-3 py-3 text-sm text-[#f4efdf] outline-none focus:border-[#e0c77f]" placeholder="City"/>
        <button type="submit" data-testid="button-weather-pick" disabled={pick.isPending || !city.trim()}
          className="inline-flex w-full items-center justify-center gap-3 rounded-full bg-[#e0c77f] px-5 py-3.5 text-sm font-semibold text-[#294b39] disabled:opacity-60">
          <CloudSun size={16}/>{pick.isPending ? 'Checking the sky…' : 'Pick for today’s weather'}
        </button>
      </form>
    </div>

    <div aria-live="polite" className="rounded-[26px] border border-[#d6c29c] bg-[#f8f0de] p-6 md:p-10">
      {pick.isError && <p role="alert" data-testid="text-weather-error" className="font-serif text-2xl text-[#8d4a45]">{errorText}</p>}
      {result && <div data-testid="card-weather-result">
        <div className="flex items-center gap-4">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-[#e9e2d3] text-[#62806d]"><Icon size={26}/></span>
          <div>
            <p data-testid="text-weather-now" className="font-serif text-3xl text-[#3a1f14]">{Math.round(result.weather.temperatureC)}°C · {result.weather.condition}</p>
            <p className="font-mono text-[9px] uppercase tracking-[.15em] text-[#a17d50]">{result.weather.city} · {moodLabel[result.mood]}</p>
          </div>
        </div>
        <p data-testid="text-weather-reason" className="mt-5 text-sm leading-6 text-[#76604f]">{result.reason}</p>
        {result.book ? <div className="mt-5 border-t border-[#e4ddcf] pt-4">
          <h3 data-testid="text-weather-book" className="font-serif text-3xl text-[#3a1f14]">{result.book.title}</h3>
          <p className="mt-1 font-serif text-lg text-[#788477]">{result.book.authors.join(', ')}{result.book.pages ? ` · ${result.book.pages.toLocaleString()} pages` : ''}</p>
          <Link href={`/books/${result.book.id}`} data-testid="link-weather-book" className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#2d5a3d] px-5 py-3 text-xs font-semibold text-[#f8f0de] no-underline">Open the book record <ArrowRight size={14}/></Link>
        </div> : <p data-testid="text-weather-empty" className="mt-5 text-sm text-[#76604f]">Nothing is waiting on your Want to read shelf yet.</p>}
      </div>}
      {!result && !pick.isError && <p className="font-serif text-2xl text-[#3a1f14]">Tell us where you are, and we'll match a book to the sky.</p>}

      <div className="mt-8">
        <p className="font-mono text-[9px] uppercase tracking-[.2em] text-[#a17d50]">Recent weather picks</p>
        {picks.length === 0 ? <p className="mt-2 text-xs text-[#8f9a8d]">None yet.</p> :
          <ul data-testid="list-weather-recent" className="mt-2 space-y-1.5 text-xs text-[#5e4232]">
            {picks.map(p => <li key={p.id}>{new Date(p.createdAt).toLocaleDateString()} · {p.city} · {Math.round(p.temperatureC)}°C {p.condition} → {p.libraryBookId && p.bookTitle ? <Link href={`/books/${p.libraryBookId}`}>{p.bookTitle}</Link> : (p.bookTitle ?? 'no book')}</li>)}
          </ul>}
      </div>
    </div>
  </section>;
}
