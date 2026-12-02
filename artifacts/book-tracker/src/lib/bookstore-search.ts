export type GeolocationErrorCode = 1 | 2 | 3;

export function validateBookstoreZip(zip: string): string | null {
  return /^\d{5}$/.test(zip.trim()) ? null : "Enter a valid five-digit ZIP code.";
}

export function bookstoreLocationError(code: GeolocationErrorCode): string {
  if (code === 1) return "Location access was declined. Enter a ZIP code to search instead.";
  if (code === 2) return "We could not determine your location. Please try again or search by ZIP code.";
  return "Your location request timed out. Please try again or search by ZIP code.";
}
