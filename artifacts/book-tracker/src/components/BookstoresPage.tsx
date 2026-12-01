import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import {
  getListBookstoreFavoritesQueryKey,
  useListBookstoreFavorites,
  useRemoveBookstoreFavorite,
  useSaveBookstoreFavorite,
  useSearchBookstores,
  type Bookstore,
} from '@workspace/api-client-react';
import { BookmarkCheck, BookmarkPlus, ExternalLink, LoaderCircle, LocateFixed, MapPin, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { bookstoreLocationError, validateBookstoreZip } from '@/lib/bookstore-search';

const zipSchema = z.object({
  zip: z.string().refine((value) => validateBookstoreZip(value) === null, {
    message: 'Enter a valid five-digit ZIP code.',
  }),
});
type ZipFormValues = z.infer<typeof zipSchema>;

function GoogleMapsAttribution() {
  return <img
    src={`${import.meta.env.BASE_URL}google-maps-logo.svg`}
    alt="Google Maps"
    translate="no"
    data-testid="image-google-maps-attribution"
    width="98"
    height="18"
    className="h-[18px] w-[98px]"
  />;
}

export function BookstoresPage() {
  const queryClient = useQueryClient();
  const [locationPending, setLocationPending] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');
  const [searchLabel, setSearchLabel] = useState('');
  const zipForm = useForm<ZipFormValues>({
    resolver: zodResolver(zipSchema),
    defaultValues: { zip: '' },
    mode: 'onChange',
  });
  const search = useSearchBookstores();
  const favorites = useListBookstoreFavorites({
    query: {
      queryKey: getListBookstoreFavoritesQueryKey(),
      staleTime: 0,
      gcTime: 0,
      refetchOnMount: 'always',
    },
  });
  const save = useSaveBookstoreFavorite({
    mutation: {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: getListBookstoreFavoritesQueryKey() }),
    },
  });
  const remove = useRemoveBookstoreFavorite({
    mutation: {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: getListBookstoreFavoritesQueryKey() }),
    },
  });

  const savedIds = new Set((favorites.data ?? []).map((store) => store.placeId));
  const results = search.data ?? [];
  const actionPending = save.isPending || remove.isPending;

  const submitZip = ({ zip }: ZipFormValues) => {
    const normalizedZip = zip.trim();
    setSearchLabel(`Near ${normalizedZip}`);
    search.reset();
    setLocationMessage('');
    search.mutate({ data: { zip: normalizedZip } });
  };

  const searchNearby = () => {
    zipForm.clearErrors('zip');
    search.reset();
    setLocationMessage('');
    if (!navigator.geolocation) {
      setLocationMessage('Location is not available in this browser. Enter a ZIP code instead.');
      return;
    }
    setLocationPending(true);
    setLocationMessage('Finding your position…');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocationPending(false);
        setSearchLabel('Near your location');
        setLocationMessage('');
        search.mutate({ data: { latitude: coords.latitude, longitude: coords.longitude } });
      },
      (error) => {
        setLocationPending(false);
        setLocationMessage(bookstoreLocationError(error.code as 1 | 2 | 3));
      },
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 0 },
    );
  };

  const toggleFavorite = (store: Bookstore) => {
    if (savedIds.has(store.placeId)) remove.mutate({ data: { placeId: store.placeId } });
    else save.mutate({ data: { placeId: store.placeId } });
  };

  const renderStore = (store: Bookstore, saved: boolean, group: 'result' | 'favorite') => (
    <article key={store.placeId} data-testid={`card-bookstore-${group}-${store.placeId}`} className="group flex flex-col justify-between gap-5 border-t border-[#cdbb97] py-5 sm:flex-row sm:items-center">
      <div className="flex min-w-0 gap-4">
        <div className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[#d8c69e] bg-[#f5ecd8] text-[#52705a]">
          <MapPin size={17} strokeWidth={1.7}/>
        </div>
        <div className="min-w-0">
          <h3 data-testid={`text-bookstore-name-${group}-${store.placeId}`} className="font-serif text-[22px] leading-tight text-[#3a1f14]">{store.name}</h3>
          <p data-testid={`text-bookstore-address-${group}-${store.placeId}`} className="mt-1.5 text-sm leading-6 text-[#76604f]">{store.address}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2 pl-14 sm:pl-0">
        <a data-testid={`link-bookstore-maps-${group}-${store.placeId}`} href={store.mapsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full border border-[#cbb991] px-4 py-2.5 text-xs font-semibold text-[#42604c] no-underline transition hover:bg-[#eee3ca]">
          Directions <ExternalLink size={13}/>
        </a>
        <button type="button" data-testid={`button-bookstore-${saved ? 'remove' : 'save'}-${group}-${store.placeId}`} disabled={actionPending} onClick={() => toggleFavorite(store)} className={`inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold transition disabled:cursor-wait disabled:opacity-60 ${saved ? 'border border-[#a8b49e] bg-[#e6ebdf] text-[#365b43] hover:bg-[#dfe7d8]' : 'bg-[#315940] text-[#f7f0df] hover:bg-[#254a34]'}`}>
          {saved ? <><BookmarkCheck size={14}/> Saved</> : <><BookmarkPlus size={14}/> Save</>}
        </button>
      </div>
    </article>
  );

  return <div className="fade-up">
    <header className="mb-8 border-b border-[#cdbb97] pb-7">
      <p className="mb-2 font-mono text-[9px] uppercase tracking-[.2em] text-[#9a7950]">The neighborhood stacks</p>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-5xl leading-none tracking-[-.03em] text-[#3a1f14] md:text-6xl">Bookshops nearby.</h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-[#76604f]">Find a good place to get lost between the shelves. Keep the ones you want to return to.</p>
        </div>
        <span className="mb-1 font-mono text-[9px] uppercase tracking-[.15em] text-[#8b8069]">A reader’s field guide</span>
      </div>
    </header>

    <section aria-labelledby="store-search-title" className="relative overflow-hidden rounded-[22px] border border-[#c6ae80] bg-[#3b2418] p-6 text-[#f3ead6] shadow-[0_14px_36px_rgba(62,39,23,.12)] md:p-8">
      <div className="absolute right-0 top-0 h-full w-1/3 opacity-20" aria-hidden="true" style={{ background: 'radial-gradient(ellipse at 100% 0%, #d5b574, transparent 68%)' }}/>
      <div className="relative">
        <p className="font-mono text-[9px] uppercase tracking-[.2em] text-[#d6bd80]">Open the city map</p>
        <h2 id="store-search-title" className="mt-2 font-serif text-3xl md:text-4xl">Where shall we look?</h2>
        <div className="mt-6 grid gap-5 lg:grid-cols-[auto_1fr] lg:items-center">
          <button type="button" data-testid="button-search-my-location" onClick={searchNearby} disabled={search.isPending || locationPending} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#d6bc7e] px-6 text-sm font-semibold text-[#2f261a] transition hover:bg-[#e4ce98] disabled:opacity-60">
            {locationPending || (search.isPending && searchLabel === 'Near your location') ? <LoaderCircle size={16} className="animate-spin"/> : <LocateFixed size={16}/>}
            Use My Location
          </button>
          <div className="flex items-center gap-4">
            <span className="hidden h-px flex-1 bg-[#80684b] lg:block"/>
            <span className="font-mono text-[9px] uppercase tracking-[.16em] text-[#c2ad8d]">or search by ZIP</span>
            <span className="hidden h-px flex-1 bg-[#80684b] lg:block"/>
          </div>
          <Form {...zipForm}>
            <form onSubmit={zipForm.handleSubmit(submitZip)} className="flex flex-col gap-2 sm:flex-row lg:col-start-2" noValidate>
              <FormField control={zipForm.control} name="zip" render={({ field }) => (
                <FormItem className="flex-1">
                  <FormLabel className="sr-only">Five-digit ZIP code</FormLabel>
                  <FormControl>
                    <Input {...field} id="bookstore-zip" data-testid="input-bookstore-zip" inputMode="numeric" autoComplete="postal-code" maxLength={5} placeholder="Enter ZIP code" className="min-h-12 rounded-full border-[#80684b] bg-[#2d1b12] px-5 text-sm text-[#f3ead6] outline-none placeholder:text-[#b09a7a] focus-visible:border-[#d6bc7e]"/>
                  </FormControl>
                  <FormMessage data-testid="status-bookstore-zip-error" className="text-xs text-[#f0b8a5]"/>
                </FormItem>
              )}/>
              <Button type="submit" data-testid="button-search-bookstore-zip" disabled={search.isPending || locationPending} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-[#b99f72] bg-transparent px-6 text-sm font-semibold text-[#f3ead6] transition hover:bg-[#ffffff12] disabled:opacity-60">
                <Search size={15}/> Find bookshops
              </Button>
            </form>
          </Form>
        </div>
        {locationMessage && <p data-testid="status-bookstore-location" role="status" className="mt-4 text-xs text-[#e7d7bb]">{locationMessage}</p>}
      </div>
    </section>

    <section aria-labelledby="bookstore-results-title" className="mt-10">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[9px] uppercase tracking-[.18em] text-[#a17d50]">The search desk</p>
          <h2 id="bookstore-results-title" className="mt-1 font-serif text-3xl text-[#3a1f14]">Nearby bookshops</h2>
        </div>
        {search.data && <span data-testid="status-bookstore-result-count" className="font-mono text-[10px] text-[#7d897e]">{results.length} {results.length === 1 ? 'place' : 'places'} · {searchLabel}</span>}
      </div>
      <div className="rounded-2xl border border-[#d6c29c] bg-[#f8f0de] px-5 md:px-7">
        {search.isPending ? <div data-testid="status-bookstore-search-loading" role="status" className="space-y-5 py-6">{[1, 2, 3].map((item) => <div key={item} className="flex animate-pulse gap-4 border-t border-[#e2d5b9] pt-5 first:border-0"><div className="h-10 w-10 rounded-full bg-[#e5d7b8]"/><div className="flex-1 space-y-2 pt-1"><div className="h-5 w-1/3 rounded bg-[#e5d7b8]"/><div className="h-3 w-2/3 rounded bg-[#e5d7b8]"/></div></div>)}</div>
          : search.isError ? <div data-testid="status-bookstore-search-error" role="alert" className="py-10 text-center"><p className="font-serif text-2xl text-[#623e32]">The map is taking a moment.</p><p className="mt-2 text-sm text-[#80665a]">We couldn’t find the shelves just now. Please try your search again.</p><button type="button" data-testid="button-retry-bookstore-search" onClick={() => { if (/^Near \d{5}$/.test(searchLabel)) search.mutate({ data: { zip: searchLabel.slice(5) } }); else searchNearby(); }} className="mt-4 rounded-full bg-[#315940] px-5 py-2.5 text-xs font-semibold text-[#f7f0df]">Try again</button></div>
          : search.data ? results.length ? results.map((store) => renderStore(store, savedIds.has(store.placeId), 'result')) : <div data-testid="status-bookstore-no-results" className="py-12 text-center"><div className="mx-auto grid h-12 w-12 place-items-center rounded-full border border-[#d9c8a4] text-[#6b856d]"><MapPin size={20}/></div><h3 className="mt-4 font-serif text-2xl text-[#3a1f14]">No shops found this time.</h3><p className="mt-2 text-sm text-[#76604f]">Try another ZIP code or search from your current location.</p></div>
          : <div data-testid="status-bookstore-search-intro" className="py-10 text-center"><p className="font-serif text-2xl text-[#5a3926]">A good bookshop is never far.</p><p className="mt-2 text-sm text-[#76604f]">Search by ZIP code or use your location to begin.</p></div>}
        {results.length > 0 && <div className="border-t border-[#e2d5b9] py-3"><GoogleMapsAttribution/></div>}
      </div>
      <p className="mt-3 text-xs leading-5 text-[#76604f]">When searching for businesses or places near a location, Google Maps will show local results. Several factors—primarily relevance, distance and prominence—are combined to help find the best results. <a href="https://support.google.com/maps/answer/3092445" target="_blank" rel="noreferrer" className="underline underline-offset-2">Learn more</a>.</p>
    </section>

    {(save.isError || remove.isError) && <p data-testid="status-bookstore-favorite-action-error" role="alert" className="mt-4 rounded-xl border border-[#e4c8be] bg-[#fbefeb] px-4 py-3 text-sm text-[#774b40]">That change could not be saved. Please try again.</p>}

    <section aria-labelledby="saved-bookstores-title" className="mt-12">
      <div className="mb-3 flex items-end justify-between gap-4">
        <div><p className="font-mono text-[9px] uppercase tracking-[.18em] text-[#a17d50]">Keep close at hand</p><h2 id="saved-bookstores-title" className="mt-1 font-serif text-3xl text-[#3a1f14]">Your saved places</h2></div>
        {!favorites.isLoading && !favorites.isError && <span data-testid="status-bookstore-favorites-count" className="font-mono text-[10px] text-[#7d897e]">{favorites.data?.length ?? 0} saved</span>}
      </div>
      <div className="rounded-2xl border border-[#d6c29c] bg-[#f8f0de] px-5 md:px-7">
        {favorites.isLoading ? <div data-testid="status-bookstore-favorites-loading" className="space-y-5 py-6">{[1, 2].map((item) => <div key={item} className="flex animate-pulse gap-4 border-t border-[#e2d5b9] pt-5 first:border-0"><div className="h-10 w-10 rounded-full bg-[#e5d7b8]"/><div className="flex-1 space-y-2 pt-1"><div className="h-5 w-1/3 rounded bg-[#e5d7b8]"/><div className="h-3 w-2/3 rounded bg-[#e5d7b8]"/></div></div>)}</div>
          : favorites.isError ? <div data-testid="status-bookstore-favorites-error" role="alert" className="py-8 text-center"><p className="text-sm text-[#80665a]">Your saved places couldn’t be loaded.</p><button type="button" data-testid="button-retry-bookstore-favorites" onClick={() => favorites.refetch()} className="mt-3 rounded-full border border-[#bca981] px-4 py-2 text-xs font-semibold text-[#42604c]">Try again</button></div>
          : favorites.data?.length ? favorites.data.map((store) => renderStore(store, true, 'favorite')) : <div data-testid="status-bookstore-favorites-empty" className="py-9 text-center"><BookmarkPlus size={19} className="mx-auto text-[#789078]"/><p className="mt-3 font-serif text-xl text-[#5a3926]">Your little black book is empty.</p><p className="mt-1 text-sm text-[#76604f]">Save a shop from your search and it will be waiting here next time.</p></div>}
        {!!favorites.data?.length && <div className="border-t border-[#e2d5b9] py-3"><GoogleMapsAttribution/></div>}
      </div>
    </section>
  </div>;
}
