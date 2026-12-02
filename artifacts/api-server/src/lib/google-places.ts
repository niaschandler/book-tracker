const PLACES_API_BASE = "https://places.googleapis.com/v1";
const SEARCH_FIELD_MASK = "places.id,places.displayName,places.formattedAddress";
const DETAILS_FIELD_MASK = "id,displayName,formattedAddress";
const REQUEST_TIMEOUT_MS = 8_000;

export type BookstorePlace = {
  placeId: string;
  name: string;
  address: string;
  mapsUrl: string;
};

type GooglePlace = {
  id?: unknown;
  displayName?: { text?: unknown } | null;
  formattedAddress?: unknown;
  googleMapsUri?: unknown;
};

type PlacesGateway = {
  searchNearby(latitude: number, longitude: number, radiusMeters: number): Promise<BookstorePlace[]>;
  searchByZip(zip: string): Promise<BookstorePlace[]>;
  getDetails(placeId: string): Promise<BookstorePlace | null>;
};

export class PlacesApiError extends Error {
  constructor(readonly providerStatus?: number) {
    super("Google Places request failed.");
    this.name = "PlacesApiError";
  }
}

export class PlacesNotConfiguredError extends Error {
  constructor() {
    super("Google Places is not configured.");
    this.name = "PlacesNotConfiguredError";
  }
}

export function googleMapsDirectionsUrl(destination: string, placeId?: string): string {
  const params = new URLSearchParams({ api: "1", destination: destination.trim() });
  if (placeId?.trim()) params.set("destination_place_id", placeId);
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

function normalizePlace(place: GooglePlace | null | undefined): BookstorePlace | null {
  if (typeof place?.id !== "string" || !place.id.trim()) return null;
  const name = typeof place.displayName?.text === "string" ? place.displayName.text.trim() : "";
  const address = typeof place.formattedAddress === "string" ? place.formattedAddress.trim() : "";
  const displayName = name || "Bookstore";
  const destination = address ? `${displayName}, ${address}` : displayName;
  return {
    placeId: place.id,
    name: displayName,
    address,
    mapsUrl: googleMapsDirectionsUrl(destination, place.id),
  };
}

async function placesRequest(
  path: string,
  apiKey: string | undefined,
  init: RequestInit,
  fetchImpl: typeof fetch,
): Promise<unknown> {
  if (!apiKey?.trim()) throw new PlacesNotConfiguredError();
  let response: Response;
  try {
    response = await fetchImpl(`${PLACES_API_BASE}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": init.method === "GET" ? DETAILS_FIELD_MASK : SEARCH_FIELD_MASK,
        ...init.headers,
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new PlacesApiError();
  }
  if (!response.ok) throw new PlacesApiError(response.status);
  try {
    return await response.json();
  } catch {
    throw new PlacesApiError(response.status);
  }
}

function placesFromResponse(value: unknown): BookstorePlace[] {
  if (!value || typeof value !== "object" || !Array.isArray((value as { places?: unknown }).places)) {
    return [];
  }
  return (value as { places: GooglePlace[] }).places
    .map(normalizePlace)
    .filter((place): place is BookstorePlace => place !== null);
}

export function createGooglePlacesGateway(
  apiKey: () => string | undefined = () => process.env.GOOGLE_MAPS_API_KEY,
  fetchImpl: typeof fetch = fetch,
): PlacesGateway {
  return {
    async searchNearby(latitude, longitude, radiusMeters) {
      const value = await placesRequest("/places:searchNearby", apiKey(), {
        method: "POST",
        body: JSON.stringify({
          includedTypes: ["book_store"],
          maxResultCount: 20,
          rankPreference: "DISTANCE",
          locationRestriction: {
            circle: {
              center: { latitude, longitude },
              radius: radiusMeters,
            },
          },
        }),
      }, fetchImpl);
      return placesFromResponse(value);
    },

    async searchByZip(zip) {
      const value = await placesRequest("/places:searchText", apiKey(), {
        method: "POST",
        body: JSON.stringify({
          textQuery: `bookstores near ${zip}`,
          includedType: "book_store",
          strictTypeFiltering: true,
          pageSize: 20,
          regionCode: "US",
        }),
      }, fetchImpl);
      return placesFromResponse(value);
    },

    async getDetails(placeId) {
      try {
        const value = await placesRequest(`/places/${encodeURIComponent(placeId)}`, apiKey(), {
          method: "GET",
        }, fetchImpl);
        return normalizePlace(value as GooglePlace);
      } catch (error) {
        if (error instanceof PlacesApiError && error.providerStatus === 404) return null;
        throw error;
      }
    },
  };
}

export const googlePlaces = createGooglePlacesGateway();
