
const GEOAPIFY_API_KEY = process.env.GEOAPIFY_API_KEY;

const GEOAPIFY_PLACES_URL = "https://api.geoapify.com/v2/places";
const GEOAPIFY_GEOCODING_URL = "https://api.geoapify.com/v1/geocode/search";

const HOSPITAL_CATEGORIES = [
  "healthcare.hospital",
  "healthcare.clinic_or_praxis",
];

const CACHE_TTL = 2 * 60 * 1000;
const cache = new Map();

const DEFAULT_RADIUS = 20000;
const DEFAULT_LIMIT = 30;

function createServiceError(message, statusCode = 500, code = "HOSPITAL_SEARCH_ERROR") {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
}

function toNumber(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function validateCoordinates(latitude, longitude) {
  return (
    latitude !== null &&
    longitude !== null &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

function calculateDistanceKm(lat1, lon1, lat2, lon2) {
  const earthRadius = 6371;
  const toRadians = (degrees) => (degrees * Math.PI) / 180;

  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) ** 2;

  return (
    earthRadius *
    2 *
    Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  );
}

function getCache(key) {
  const cached = cache.get(key);

  if (!cached) return null;

  if (Date.now() - cached.createdAt > CACHE_TTL) {
    cache.delete(key);
    return null;
  }

  return cached.data;
}

function setCache(key, data) {
  cache.set(key, {
    createdAt: Date.now(),
    data,
  });
}

async function fetchGeoapify(url) {
  let response;

  try {
    response = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    throw createServiceError(
      "Hospital search service is temporarily unavailable. Please try again.",
      503,
      "HOSPITAL_SEARCH_UNAVAILABLE"
    );
  }

  const responseText = await response.text();

  let result;

  try {
    result = JSON.parse(responseText);
  } catch {
    throw createServiceError(
      "Hospital search provider returned an invalid response.",
      502,
      "INVALID_HOSPITAL_PROVIDER_RESPONSE"
    );
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw createServiceError(
        "Geoapify API key is invalid or does not have permission.",
        503,
        "GEOAPIFY_AUTH_ERROR"
      );
    }

    if (response.status === 429) {
      throw createServiceError(
        "Hospital search limit reached. Please try again later.",
        503,
        "GEOAPIFY_RATE_LIMIT"
      );
    }

    throw createServiceError(
      result?.message || "Hospital search provider returned an error.",
      503,
      "GEOAPIFY_REQUEST_FAILED"
    );
  }

  return result;
}

async function geocodeCity(city) {
  const params = new URLSearchParams({
    text: `${city}, Pakistan`,
    format: "json",
    limit: "1",
    apiKey: GEOAPIFY_API_KEY,
  });

  const result = await fetchGeoapify(
    `${GEOAPIFY_GEOCODING_URL}?${params.toString()}`
  );

  const location = result?.results?.[0];

  if (!location) {
    throw createServiceError(
      `Could not find the location: ${city}`,
      404,
      "LOCATION_NOT_FOUND"
    );
  }

  const latitude = toNumber(location.lat);
  const longitude = toNumber(location.lon);

  if (!validateCoordinates(latitude, longitude)) {
    throw createServiceError(
      "The selected location has invalid coordinates.",
      502,
      "INVALID_LOCATION_COORDINATES"
    );
  }

  return {
    latitude,
    longitude,
    formatted: location.formatted || city,
  };
}

function getHospitalType(properties) {
  const categories = properties?.categories || [];

  if (categories.includes("healthcare.hospital")) {
    return "HOSPITAL";
  }

  if (
    categories.some((category) =>
      category.startsWith("healthcare.clinic_or_praxis")
    )
  ) {
    return "CLINIC";
  }

  return "HEALTHCARE";
}

function getRawData(properties) {
  return properties?.datasource?.raw || {};
}

function formatHospital(feature, userLatitude, userLongitude) {
  const properties = feature?.properties || {};
  const raw = getRawData(properties);

  const latitude = toNumber(properties.lat);
  const longitude = toNumber(properties.lon);

  if (!validateCoordinates(latitude, longitude)) {
    return null;
  }

  const name =
    properties.name ||
    properties.address_line1 ||
    raw.name ||
    "Unnamed Healthcare Facility";

  const distanceKm = calculateDistanceKm(
    userLatitude,
    userLongitude,
    latitude,
    longitude
  );

  const address =
    properties.formatted ||
    [properties.address_line1, properties.address_line2]
      .filter(Boolean)
      .join(", ") ||
    properties.city ||
    "Address not available";

  const phone =
    properties.contact?.phone ||
    raw.phone ||
    raw["contact:phone"] ||
    null;

  const website =
    properties.contact?.website ||
    raw.website ||
    raw["contact:website"] ||
    null;

  const openingHours =
    properties.opening_hours ||
    raw.opening_hours ||
    null;

  const emergencyValue =
    raw.emergency ||
    properties.emergency ||
    null;

  return {
    id:
      properties.place_id ||
      `${latitude},${longitude}`,

    name,

    type: getHospitalType(properties),

    address,

    city: properties.city || null,

    phone,

    website,

    emergency:
      emergencyValue === "yes" ||
      emergencyValue === true,

    openingHours,

    latitude,

    longitude,

    distanceKm: Number(distanceKm.toFixed(2)),

    mapUrl: `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`,

    directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`,

    source: "GEOAPIFY",
  };
}

async function fetchHospitalsFromGeoapify({
  latitude,
  longitude,
  radius,
  limit,
  query,
}) {
  const params = new URLSearchParams({
    categories: HOSPITAL_CATEGORIES.join(","),
    filter: `circle:${longitude},${latitude},${radius}`,
    bias: `proximity:${longitude},${latitude}`,
    limit: String(limit),
    lang: "en",
    apiKey: GEOAPIFY_API_KEY,
  });

  if (query) {
    params.set("name", query);
  }

  const result = await fetchGeoapify(
    `${GEOAPIFY_PLACES_URL}?${params.toString()}`
  );

  const features = Array.isArray(result?.features)
    ? result.features
    : [];

  return features
    .map((feature) =>
      formatHospital(feature, latitude, longitude)
    )
    .filter(Boolean)
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

export async function findHospitals({
  city,
  lat,
  lon,
  latitude,
  longitude,
  radius = DEFAULT_RADIUS,
  limit = DEFAULT_LIMIT,
  q,
} = {}) {
  if (!GEOAPIFY_API_KEY) {
    throw createServiceError(
      "GEOAPIFY_API_KEY is missing from the backend .env file.",
      500,
      "GEOAPIFY_API_KEY_MISSING"
    );
  }

  let userLatitude = toNumber(lat ?? latitude);
  let userLongitude = toNumber(lon ?? longitude);

  let searchedLocation = city || null;

  if (
    userLatitude === null &&
    userLongitude === null &&
    city
  ) {
    const location = await geocodeCity(city);

    userLatitude = location.latitude;
    userLongitude = location.longitude;
    searchedLocation = location.formatted;
  }

  if (!validateCoordinates(userLatitude, userLongitude)) {
    throw createServiceError(
      "Provide a valid city or both latitude and longitude.",
      400,
      "INVALID_LOCATION"
    );
  }

  const searchRadius = Math.min(
    Math.max(toNumber(radius) || DEFAULT_RADIUS, 1000),
    50000
  );

  const resultLimit = Math.min(
    Math.max(Math.floor(toNumber(limit) || DEFAULT_LIMIT), 1),
    100
  );

  const searchQuery =
    typeof q === "string" ? q.trim() : "";

  const cacheKey = [
    userLatitude,
    userLongitude,
    searchRadius,
    resultLimit,
    searchQuery.toLowerCase(),
  ].join(":");

  const cachedResult = getCache(cacheKey);

  if (cachedResult) {
    return cachedResult;
  }

  const hospitals = await fetchHospitalsFromGeoapify({
    latitude: userLatitude,
    longitude: userLongitude,
    radius: searchRadius,
    limit: resultLimit,
    query: searchQuery || null,
  });

  const response = {
    searchedLocation,
    userLocation: {
      latitude: userLatitude,
      longitude: userLongitude,
    },
    total: hospitals.length,
    hospitals,
    attribution: "Powered by Geoapify. Hospital and location data © OpenStreetMap contributors.",
  };

  setCache(cacheKey, response);

  return response;
}
