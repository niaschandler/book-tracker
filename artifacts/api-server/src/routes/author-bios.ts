import { Router, type IRouter } from "express";
import { GetBookAuthorBiosParams, GetBookAuthorBiosResponse } from "@workspace/api-zod";
import { requireReader } from "../middlewares/replitSession";
import { getLibraryBook } from "../lib/library";
import { getAuthorBio } from "../lib/author-bios";

const router: IRouter = Router();

router.get("/books/:id/author-bios", requireReader, async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "private, no-store");
  const params = GetBookAuthorBiosParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid book ID." });
    return;
  }
  const book = await getLibraryBook(res.locals.userId as number, params.data.id);
  if (!book) {
    res.status(404).json({ error: "Book not found." });
    return;
  }
  try {
    const authors = [...new Map(book.authors.map(author => [author.trim().toLowerCase(), author.trim()])).values()];
    const bios = await Promise.all(authors.map(async author => ({ ...await getAuthorBio(author), author })));
    res.json(GetBookAuthorBiosResponse.parse(bios));
  } catch {
    req.log.warn("Author biographies could not be loaded.");
    res.status(503).json({ error: "Author biographies are temporarily unavailable. Please try again." });
  }
});

export default router;
