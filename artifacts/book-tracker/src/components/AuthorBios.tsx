import { getGetBookAuthorBiosQueryKey, useGetBookAuthorBios, type Book } from '@workspace/api-client-react';

export function AuthorBios({ book }: { book: Pick<Book, 'id' | 'author' | 'authors'> }) {
  const query = useGetBookAuthorBios(book.id, {
    query: {
      queryKey: [...getGetBookAuthorBiosQueryKey(book.id), book.authors, book.author],
      staleTime: Infinity,
      retry: false,
    },
  });

  return <section aria-label="About the author" className="mt-6 max-w-[760px] border-t border-[#d6c29c] pt-5" data-testid="author-bios">
    <h2 className="font-serif text-xl text-[#3a1f14]">About the author</h2>
    {query.isLoading ? <p role="status" className="mt-2 text-sm text-[#788477]">Loading author bio…</p>
      : query.isError ? <div role="status" className="mt-2 text-sm text-[#76604f]">
        Author bio temporarily unavailable. <button type="button" onClick={() => void query.refetch()} className="font-semibold underline underline-offset-4">Try again</button>
      </div>
      : !query.data?.length ? <p className="mt-2 text-sm text-[#76604f]">No author bio available</p>
      : query.data.map(bio => <div key={bio.authorKey} className="mt-3">
        <h3 className="text-sm font-semibold text-[#5e4232]">{bio.author}</h3>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#5e4232]">{bio.status === 'found' ? bio.summary : 'No author bio available'}</p>
        {bio.status === 'found' && bio.wikiUrl && <a href={bio.wikiUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-xs font-semibold text-[#3b5a47] underline underline-offset-4">Read more on Wikipedia<span className="sr-only"> about {bio.author} (opens in a new tab)</span></a>}
      </div>)}
  </section>;
}
