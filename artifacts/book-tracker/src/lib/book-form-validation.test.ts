import assert from "node:assert/strict";
import test from "node:test";
import { bookSaveError, requiredBookErrors } from "./book-form-validation";

test("save failures display the server's duplicate message without an HTTP prefix", () => {
  const message = "This book is already on your shelf. You can edit the existing entry in your library.";
  assert.equal(bookSaveError({ status: 409, data: { error: message } }), message);
  assert.equal(bookSaveError(new Error("Network failed")), "Could not save this book. Please check the details and try again.");
  assert.equal(bookSaveError({ data: { error: "" } }), bookSaveError(null));
});
test("empty and whitespace-only required fields show friendly messages", () => {
  for (const blank of ["", "   ", "\t\n", "\u00a0"]) {
    const errors = requiredBookErrors(blank, blank);
    assert.equal(errors.title, "Please enter the book’s title.");
    assert.equal(errors.author, "Please enter at least one author’s name.");
  }
});

test("each missing field is identified independently", () => {
  assert.equal(requiredBookErrors("", "Octavia Butler").author, undefined);
  assert.equal(requiredBookErrors("Kindred", "").title, undefined);
  assert.ok(requiredBookErrors("Kindred", "").author);
  assert.ok(requiredBookErrors("", "Octavia Butler").title);
});

test("author separators alone do not count as an author", () => {
  assert.ok(requiredBookErrors("Kindred", " ; ; ").author);
});

test("correcting required fields clears their errors", () => {
  for (const author of [" Octavia Butler ", "Author One; Author Two", "; Author One; "]) {
    assert.deepEqual(requiredBookErrors(" A book title ", author), {
      title: undefined,
      author: undefined,
    });
  }
});
