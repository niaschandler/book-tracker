import assert from "node:assert/strict";
import test from "node:test";
import { bookstoreLocationError, validateBookstoreZip } from "./bookstore-search";

test("ZIP validation accepts exactly five digits after trimming", () => {
  assert.equal(validateBookstoreZip("98101"), null);
  assert.equal(validateBookstoreZip(" 10001 "), null);
  assert.equal(validateBookstoreZip(""), "Enter a valid five-digit ZIP code.");
  assert.equal(validateBookstoreZip("1234"), "Enter a valid five-digit ZIP code.");
  assert.equal(validateBookstoreZip("12A45"), "Enter a valid five-digit ZIP code.");
  assert.equal(validateBookstoreZip("123456"), "Enter a valid five-digit ZIP code.");
});

test("geolocation failures give distinct recovery guidance", () => {
  assert.match(bookstoreLocationError(1), /declined.*ZIP code/i);
  assert.match(bookstoreLocationError(2), /could not determine.*ZIP code/i);
  assert.match(bookstoreLocationError(3), /timed out.*ZIP code/i);
});
