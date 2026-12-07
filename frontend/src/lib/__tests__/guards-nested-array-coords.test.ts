import { hasItemsArray, isApiErrorShape } from "../guards";

interface GeoWaypoint {
  label: string;
  lat: number;
  lng: number;
}

interface RoutePlan {
  id: number;
  waypoints: GeoWaypoint[];
}

const isLatitude = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= -90 && value <= 90;

const isLongitude = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= -180 && value <= 180;

const isGeoWaypoint = (value: unknown): value is GeoWaypoint => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { label?: unknown; lat?: unknown; lng?: unknown };
  return (
    typeof candidate.label === "string" &&
    candidate.label.trim().length > 0 &&
    isLatitude(candidate.lat) &&
    isLongitude(candidate.lng)
  );
};

const isRoutePlan = (value: unknown): value is RoutePlan => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { id?: unknown; waypoints?: unknown };
  return (
    typeof candidate.id === "number" &&
    Number.isInteger(candidate.id) &&
    candidate.id > 0 &&
    Array.isArray(candidate.waypoints) &&
    candidate.waypoints.every(isGeoWaypoint)
  );
};

const validRoutesPayload: unknown = {
  items: [
    {
      id: 1,
      waypoints: [
        { label: "Gondar", lat: 12.6, lng: 37.4667 },
        { label: "Woldia", lat: 11.8333, lng: 39.6 },
      ],
    },
    { id: 2, waypoints: [] },
  ],
};

const invalidLatitudePayload: unknown = {
  items: [
    {
      id: 1,
      waypoints: [{ label: "OutOfBounds", lat: 95.5, lng: 37.4667 }],
    },
  ],
};

if (!hasItemsArray(validRoutesPayload, isRoutePlan)) {
  throw new Error("Expected valid routes with valid latitude and longitude to pass hasItemsArray");
}

if (hasItemsArray(invalidLatitudePayload, isRoutePlan)) {
  throw new Error("Expected latitude > 90 to fail isRoutePlan");
}

if (isApiErrorShape({ waypoints: [{ label: "Gondar", lat: 12.6, lng: 37.4667 }] })) {
  throw new Error("Expected waypoints payload without message string to fail isApiErrorShape");
}
