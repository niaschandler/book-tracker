import assert from "node:assert/strict";
import test from "node:test";
import {
  createGooglePlacesGateway,
  googleMapsDirectionsUrl,
  PlacesApiError,
  PlacesNotConfiguredError,
} from "./google-places";

const apiKey = "test-google-api-key";
const response = (payload: unknown, status = 200) => new Response(JSON.stringify(payload), {
  status,
  headers: { "Content-Type": "application/json" },
});

test("Directions URLs use the official Maps path, destination, and optional Place ID", () => {
  const withPlaceId = new URL(googleMapsDirectionsUrl("A Good Bookstore, 123 Main Street", "ChIJnearby"));
  assert.equal(withPlaceId.origin, "https://www.google.com");
  assert.equal(withPlaceId.pathname, "/maps/dir/");
  assert.equal(withPlaceId.searchParams.get("api"), "1");
  assert.equal(withPlaceId.searchParams.get("destination"), "A Good Bookstore, 123 Main Street");
  assert.equal(withPlaceId.searchParams.get("destination_place_id"), "ChIJnearby");

  const withoutPlaceId = new URL(googleMapsDirectionsUrl("A Good Bookstore, 123 Main Street"));
  assert.equal(withoutPlaceId.searchParams.get("destination"), "A Good Bookstore, 123 Main Street");
  assert.equal(withoutPlaceId.searchParams.has("destination_place_id"), false);
});

test("Nearby Search uses the New Places endpoint and returns only bookstore details needed by the UI", async () => {
  let requestUrl = "";
  let requestInit: RequestInit | undefined;
  const gateway = createGooglePlacesGateway(() => apiKey, async (input, init) => {
    requestUrl = String(input);
    requestInit = init;
    return response({
      places: [{
        id: "ChIJnearby",
        displayName: { text: "A Good Bookstore" },
        formattedAddress: "123 Main Street",
      }],
    });
  });

  const results = await gateway.searchNearby(47.61, -122.33, 5000);

  assert.equal(requestUrl, "https://places.googleapis.com/v1/places:searchNearby");
  assert.equal(new Headers(requestInit?.headers).get("X-Goog-Api-Key"), apiKey);
  assert.equal(new Headers(requestInit?.headers).get("X-Goog-FieldMask"), "places.id,places.displayName,places.formattedAddress");
  assert.deepEqual(JSON.parse(String(requestInit?.body)), {
    includedTypes: ["book_store"],
    maxResultCount: 20,
    rankPreference: "DISTANCE",
    locationRestriction: { circle: { center: { latitude: 47.61, longitude: -122.33 }, radius: 5000 } },
  });
  assert.deepEqual(results, [{
    placeId: "ChIJnearby",
    name: "A Good Bookstore",
    address: "123 Main Street",
    mapsUrl: "https://www.google.com/maps/dir/?api=1&destination=A+Good+Bookstore%2C+123+Main+Street&destination_place_id=ChIJnearby",
  }]);
});

test("ZIP search uses Text Search and filters to bookstores in the United States", async () => {
  let requestUrl = "";
  let requestInit: RequestInit | undefined;
  const gateway = createGooglePlacesGateway(() => apiKey, async (input, init) => {
    requestUrl = String(input);
    requestInit = init;
    return response({ places: [] });
  });

  assert.deepEqual(await gateway.searchByZip("98101"), []);
  assert.equal(requestUrl, "https://places.googleapis.com/v1/places:searchText");
  assert.deepEqual(JSON.parse(String(requestInit?.body)), {
    textQuery: "bookstores near 98101",
    includedType: "book_store",
    strictTypeFiltering: true,
    pageSize: 20,
    regionCode: "US",
  });
});

test("Place Details fetches only the saved place's display name and address", async () => {
  let requestUrl = "";
  const gateway = createGooglePlacesGateway(() => apiKey, async (input, init) => {
    requestUrl = String(input);
    assert.equal(init?.method, "GET");
    return response({
      id: "ChIJ/place",
      displayName: { text: "Saved Bookstore" },
      formattedAddress: "9 Reader Lane",
    });
  });

  const place = await gateway.getDetails("ChIJ/place");
  assert.equal(requestUrl, "https://places.googleapis.com/v1/places/ChIJ%2Fplace");
  assert.equal(place?.name, "Saved Bookstore");
  assert.equal(place?.address, "9 Reader Lane");
});

test("provider errors and missing configuration fail without leaking credentials", async () => {
  const failing = createGooglePlacesGateway(() => apiKey, async () => response({ error: "private provider payload" }, 403));
  await assert.rejects(failing.searchByZip("10001"), (error: unknown) => {
    assert.ok(error instanceof PlacesApiError);
    assert.equal(error.providerStatus, 403);
    assert.equal(error.message.includes(apiKey), false);
    return true;
  });

  const unconfigured = createGooglePlacesGateway(() => undefined, async () => response({ places: [] }));
  await assert.rejects(unconfigured.searchByZip("10001"), PlacesNotConfiguredError);
});

test("network failures become a sanitized Places API error", async () => {
  const gateway = createGooglePlacesGateway(() => apiKey, async () => {
    throw new Error(`request leaked ${apiKey}`);
  });
  await assert.rejects(gateway.searchByZip("10001"), (error: unknown) => {
    assert.ok(error instanceof PlacesApiError);
    assert.equal(error.message.includes(apiKey), false);
    return true;
  });
});
