import { and, eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { requireReader as requireAuth } from "../middlewares/replitSession";
import {
  CreateBookBody,
  CreateBookResponse,
  type BookSaveError,
  DeleteBookParams,
  EnsureCurrentUserResponse,
  GetBookParams,
  GetBookResponse,
  GetDashboardSummaryResponse,
  ListBooksQueryParams,
  ListBooksResponse,
  PickNextBookQueryParams,
  PickNextBookResponse,
  SearchCatalogQueryParams,
  SearchCatalogResponse,
  SetBookStarBody,
  SetBookStarParams,
  SetBookStarResponse,
  UpdateBookBody,
  UpdateBookParams,
  UpdateBookResponse,
  ExportBooksResponse,
  PreviewLibraryImportBody,
  PreviewLibraryImportResponse,
  ConfirmLibraryImportBody,
  ConfirmLibraryImportResponse,
} from "@workspace/api-zod";
import {
  db,
  readingLogTable,
  starsTable,
  usersTable,
} from "@workspace/db";
import { createLibraryBook, DuplicateLibraryBook, getLibraryBook, listLibraryBooks, toApiBook, updateLibraryBook } from "../lib/library";
import { previewImport } from "../lib/library-import";
import { confirmImport, StaleImportPreview } from "../lib/library-import-commit";
import { normalizeBookInput } from "../lib/book-validation";
import { findLibraryBooks } from "../lib/book-search";
import { computeDashboardSummary } from "../lib/dashboard-summary";
import { pickNextLibraryBook } from "../lib/book-picker";
import { CatalogSearchError, searchCatalog } from "../lib/catalog-search";
import { checkAudiobook } from "../lib/audiobooks";

const router: IRouter = Router();

async function resolveUserId(clerkUserId: string): Promise<number> {
  const [existing] = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.clerkUserId, clerkUserId));
  if (!existing) throw new Error("Could not resolve the signed-in user.");
  return existing.id;
}

router.put("/users/me", requireAuth, async (_req, res): Promise<void> => {
  await resolveUserId(res.locals.clerkUserId as string);
  res.json(EnsureCurrentUserResponse.parse({ ready: true }));
});

async function listStarredBookIds(userId: number): Promise<Set<number>> {
  const rows = await db
    .select({ bookId: starsTable.bookId })
    .from(starsTable)
    .where(eq(starsTable.userId, userId));
  return new Set(rows.map((row) => row.bookId));
}

router.get("/books", requireAuth, async (req, res): Promise<void> => {
  const query = { ...req.query };
  // Avoid JavaScript's Boolean("false") === true coercion in query validators.
  for (const field of ["starredOnly", "isOwned"]) {
    if (query[field] !== undefined && query[field] !== "true" && query[field] !== "false") {
      res.status(400).json({ error: `${field} must be true or false.` });
      return;
    }
  }
  const parsed = ListBooksQueryParams.safeParse({
    ...query,
    ...(query.starredOnly !== undefined ? { starredOnly: query.starredOnly === "true" } : {}),
    ...(query.isOwned !== undefined ? { isOwned: query.isOwned === "true" } : {}),
  });
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const userId = await resolveUserId(res.locals.clerkUserId as string);
  const starredIds = await listStarredBookIds(userId);
  const rows = findLibraryBooks(await listLibraryBooks(userId), parsed.data, starredIds);

  res.json(ListBooksResponse.parse(rows.map((book) => toApiBook(book, starredIds))));
});

router.post("/books", requireAuth, async (req, res): Promise<void> => {
  const parsed = CreateBookBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  let input;
  try {
    input = normalizeBookInput(parsed.data);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
    return;
  }
  const userId = await resolveUserId(res.locals.clerkUserId as string);
  try {
    const book = await createLibraryBook(userId, input);
    res.status(201).json(CreateBookResponse.parse(toApiBook(book, new Set())));
  } catch (error) {
    if (!(error instanceof DuplicateLibraryBook)) throw error;
    res.status(409).json({ error: error.message } satisfies BookSaveError);
  }
});

router.get("/books/export", requireAuth, async (_req, res): Promise<void> => {
  res.setHeader("Cache-Control", "private, no-store");
  const userId = await resolveUserId(res.locals.clerkUserId as string);
  const books = await listLibraryBooks(userId);
  const starredIds = await listStarredBookIds(userId);
  books.sort((a, b) => a.title.localeCompare(b.title));
  res.json(ExportBooksResponse.parse(books.map((book) => toApiBook(book, starredIds))));
});

router.post("/books/import/preview", requireAuth, async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "private, no-store");
  const parsed = PreviewLibraryImportBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  // SELECT only: even local account creation is deferred until confirmation.
  const owner = res.locals.clerkUserId as string;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkUserId, owner));
  const books = user ? await listLibraryBooks(user.id) : [];
  res.json(PreviewLibraryImportResponse.parse(previewImport(parsed.data.rows, books, owner).preview));
});

router.post("/books/import/confirm", requireAuth, async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "private, no-store");
  const parsed = ConfirmLibraryImportBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const owner = res.locals.clerkUserId as string;
  try {
    const result = await confirmImport(owner, parsed.data);
    res.json(ConfirmLibraryImportResponse.parse(result));
  } catch (error) {
    if (!(error instanceof StaleImportPreview)) throw error;
    res.status(409).json({ error: error.message });
  }
});

router.get("/books/next", requireAuth, async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "private, no-store");
  const parsed = PickNextBookQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const userId = await resolveUserId(res.locals.clerkUserId as string);
  const selected = pickNextLibraryBook(await listLibraryBooks(userId), parsed.data);
  if (!selected) {
    res.json(PickNextBookResponse.parse({ book: null }));
    return;
  }
  const starredIds = await listStarredBookIds(userId);
  res.json(PickNextBookResponse.parse({ book: toApiBook(selected, starredIds) }));
});

router.get("/books/:id", requireAuth, async (req, res): Promise<void> => {
  const parsed = GetBookParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const userId = await resolveUserId(res.locals.clerkUserId as string);
  const book = await getLibraryBook(userId, parsed.data.id);
  if (!book) {
    res.status(404).json({ error: "Book not found." });
    return;
  }
  const starredIds = await listStarredBookIds(userId);
  const audiobook = await checkAudiobook(book);
  res.json(GetBookResponse.parse({ ...toApiBook(book, starredIds), audiobook }));
});

router.patch("/books/:id", requireAuth, async (req, res): Promise<void> => {
  const params = UpdateBookParams.safeParse(req.params);
  const body = UpdateBookBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  if (body.data.title !== undefined && !body.data.title.trim()) {
    res.status(400).json({ error: "Title cannot be blank." });
    return;
  }
  if (body.data.author !== undefined && !body.data.author.trim()) {
    res.status(400).json({ error: "Author cannot be blank." });
    return;
  }
  const userId = await resolveUserId(res.locals.clerkUserId as string);
  const current = await getLibraryBook(userId, params.data.id);
  if (!current) {
    res.status(404).json({ error: "Book not found." });
    return;
  }
  let input;
  try {
    input = normalizeBookInput({
      ...current, author: current.authors.join(", "), ...body.data,
      authors: body.data.authors ?? (body.data.author !== undefined ? [body.data.author] : current.authors),
    });
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
    return;
  }
  const catalogChanged = ["title", "author", "authors", "genre", "pages", "publishedYear", "isbn", "description", "coverUrl", "openLibraryId"]
    .some((field) => Object.prototype.hasOwnProperty.call(body.data, field));
  const book = await updateLibraryBook(userId, params.data.id, input, catalogChanged);
  if (!book) {
    res.status(404).json({ error: "Book not found." });
    return;
  }
  const starredIds = await listStarredBookIds(userId);
  res.json(UpdateBookResponse.parse(toApiBook(book, starredIds)));
});

router.delete("/books/:id", requireAuth, async (req, res): Promise<void> => {
  const parsed = DeleteBookParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const userId = await resolveUserId(res.locals.clerkUserId as string);
  const [deleted] = await db
    .delete(readingLogTable)
    .where(and(eq(readingLogTable.id, parsed.data.id), eq(readingLogTable.userId, userId)))
    .returning({ id: readingLogTable.id });
  if (!deleted) {
    res.status(404).json({ error: "Book not found." });
    return;
  }
  res.sendStatus(204);
});

router.put("/books/:id/star", requireAuth, async (req, res): Promise<void> => {
  const params = SetBookStarParams.safeParse(req.params);
  const body = SetBookStarBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const userId = await resolveUserId(res.locals.clerkUserId as string);
  const book = await getLibraryBook(userId, params.data.id);
  if (!book) {
    res.status(404).json({ error: "Book not found." });
    return;
  }
  if (body.data.starred) {
    await db
      .insert(starsTable)
      .values({ userId, bookId: book.catalogBookId })
      .onConflictDoNothing();
  } else {
    await db
      .delete(starsTable)
      .where(
        and(
          eq(starsTable.userId, userId),
          eq(starsTable.bookId, book.catalogBookId),
        ),
      );
  }
  const starredIds = await listStarredBookIds(userId);
  res.json(SetBookStarResponse.parse(toApiBook(book, starredIds)));
});

router.get("/dashboard/summary", requireAuth, async (_req, res): Promise<void> => {
  const userId = await resolveUserId(res.locals.clerkUserId as string);
  const rows = await listLibraryBooks(userId);
  const starredIds = await listStarredBookIds(userId);
  const summary = computeDashboardSummary(rows, starredIds);
  res.json(GetDashboardSummaryResponse.parse(summary));
});

router.get("/catalog/search", requireAuth, async (req, res): Promise<void> => {
  const parsed = SearchCatalogQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const query = parsed.data.q.trim();
  if (query.length < 2) {
    res.status(400).json({ error: "Enter at least two characters to search." });
    return;
  }

  try {
    const catalog = await searchCatalog(query, { googleApiKey: process.env.GOOGLE_BOOKS_API_KEY });
    res.json(SearchCatalogResponse.parse(catalog));
  } catch (error) {
    if (error instanceof CatalogSearchError) {
      req.log.warn({ provider: error.provider, status: error.status }, "Catalog search failed");
      res.status(error.status).json({ error: error.message });
    } else {
      req.log.warn("Catalog search returned an invalid response");
      res.status(502).json({ error: "Catalog search is temporarily unavailable. Please try again or enter the book by hand." });
    }
  }
});

export default router;
