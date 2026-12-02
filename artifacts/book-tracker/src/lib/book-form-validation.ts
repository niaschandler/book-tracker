/** API errors carry the reader-facing message in their JSON body. */
export function bookSaveError(error: unknown): string {
  if (error && typeof error === "object" && "data" in error) {
    const data = error.data;
    if (data && typeof data === "object" && "error" in data
      && typeof data.error === "string" && data.error.trim()) return data.error;
  }
  return "Could not save this book. Please check the details and try again.";
}

/** Shared by the add and edit forms; optional fields remain optional. */
export function requiredBookErrors(title: string, author: string) {
  return {
    title: title.trim() ? undefined : "Please enter the book’s title.",
    author: author.split(";").some(name => name.trim())
      ? undefined
      : "Please enter at least one author’s name.",
  };
}
