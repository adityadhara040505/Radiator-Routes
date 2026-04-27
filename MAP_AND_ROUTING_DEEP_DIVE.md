# 🗺️ Astra — Map & Routing System: Complete Technical Deep-Dive

> **How the map works and how it shows paths so accurately**

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [The Map Engine — `TripMap.tsx`](#2-the-map-engine)
3. [Path Accuracy — OSRM Road-Snapping](#3-path-accuracy--osrm-road-snapping)
4. [Geocoding Pipeline — Turning City Names into Coordinates](#4-geocoding-pipeline)
5. [Local City Routing — Mumbai Transit Engine](#5-local-city-routing--mumbai-transit-engine)
6. [Intercity Routing — Trains, Flights, Buses](#6-intercity-routing--trains-flights-buses)
7. [The TripGo API Orchestrator](#7-the-tripgo-api-orchestrator)
8. [Tourist Spot Discovery — Overpass + Wikipedia](#8-tourist-spot-discovery)
9. [AI Itinerary Generation — Gemini + Curated Fallback](#9-ai-itinerary-generation)
10. [Smart Itinerary Builder — Geo-Aware Day Planning](#10-smart-itinerary-builder)
11. [360° Street View VR Previews](#11-360-street-view-vr-previews)
12. [End-to-End Data Flow Diagram](#12-end-to-end-data-flow)
13. [Key External APIs & Services](#13-key-external-apis--services)
14. [Why the Paths Look So Accurate](#14-why-the-paths-look-so-accurate)

---

## 1. Architecture Overview

Astra is a **Next.js 14** full-stack travel planner with two distinct routing modes:

| Feature | City Rides (`/plan`) | Trip Planning (`/trips/[id]`) |
|---|---|---|
| **Purpose** | Point-to-point navigation within/between cities | Multi-day trip with itinerary, spots, transport |
| **Map** | Shows route path between A → B | Shows source, destination + tourist spot markers |
| **Routing** | OSRM + Mumbai Local Train + Intercity | OSRM for map path + separate transport/AI logic |
| **Path on Map** | Road-snapped via OSRM GeoJSON | Road-snapped via OSRM GeoJSON |

### Technology Stack for Maps & Routing

```
┌─────────────────────────────────────────────────────────┐
│                    FRONTEND (React)                     │
│  Leaflet.js (map) ← CartoDB Voyager Tiles (basemap)    │
│  L.geoJSON() renders real road geometry from OSRM       │
│  Custom divIcon markers (emoji pins)                     │
│  L.latLngBounds auto-fit                                 │
├─────────────────────────────────────────────────────────┤
│                    API LAYER (Next.js)                   │
│  /api/tripgo → City routing orchestrator                 │
│  /api/trips/plan → Trip planning with AI                 │
│  /api/reverse-geocode → Lat/Lng → Address                │
│  /api/transport → Transport options aggregator           │
├─────────────────────────────────────────────────────────┤
│                 EXTERNAL SERVICES (FREE)                │
│  OSRM (routing) → road-snapped paths + turn-by-turn     │
│  Nominatim (geocoding) → city name → lat/lng             │
│  Overpass API → tourist spots from OpenStreetMap          │
│  Wikipedia API → fallback spot enrichment                │
│  Gemini 2.0 Flash → AI itinerary generation              │
│  Google Street View → 360° VR previews                   │
│  OpenRouteService → optional alternate routing           │
│  IRCTC RapidAPI → real train data (if API key set)       │
│  AviationStack → real flight data (if API key set)       │
└─────────────────────────────────────────────────────────┘
```

---

## 2. The Map Engine

**File:** `src/components/trip/TripMap.tsx` (286 lines)

### What it does

The `TripMap` component is a **Leaflet.js**-based interactive map that:
1. Renders a beautiful basemap (CartoDB Voyager tiles — free, no API key needed)
2. Places custom emoji markers for source (🚀), destination (🎯), and tourist spots (📸🍽️🏨)
3. **Draws an accurate road-following route line between source and destination using OSRM**
4. Auto-fits the viewport to show all markers with padding

### How the Map Initializes

```
Component Mount
  ↓
100ms delay (avoids React StrictMode double-init race)
  ↓
Dynamic import of Leaflet (`await import('leaflet')`)
  ↓
Fix default marker icons (CDN links for the blue Leaflet pins)
  ↓
Calculate center from all points (mean of lat/lng)
  ↓
Create L.map() with auto-zoom:
  - >1 point → zoom 7 (region)
  - 1 point → zoom 11 (city)
  - 0 points → zoom 5 (India overview, center: 20.5937, 78.9629)
  ↓
Add CartoDB Voyager tile layer
  ↓
Add source marker (teal #40C9B0)
Add destination marker (orange #C75B39)
  ↓
🔑 FETCH OSRM ROUTE (the key to path accuracy!)
  ↓
Add tourist spot markers
  ↓
Fit bounds with 50px padding (deferred 200ms for container readiness)
  ↓
invalidateSize() at 300ms (ensures tiles render correctly)
```

### Custom Marker System

Each marker is a `L.divIcon` with:
- A colored CSS circle (rotated -45° to look like a pin)
- An emoji centered inside (counter-rotated 45° to stay upright)
- White border + box-shadow for depth
- Different sizes: 36px for source/destination, 34px for selected spots, 28px for unselected

```typescript
const typeConfig = {
    spot: { color: '#E8842A', emoji: '📸' },
    food: { color: '#B5453A', emoji: '🍽️' },
    hotel: { color: '#7B4F91', emoji: '🏨' },
    source: { color: '#40C9B0', emoji: '🚀' },
    destination: { color: '#C75B39', emoji: '🎯' },
};
```

---

## 3. Path Accuracy — OSRM Road-Snapping

### 🔑 THIS IS THE KEY REASON PATHS LOOK SO ACCURATE

**File:** `TripMap.tsx` lines 150-176

The path is NOT a straight line. It follows **real roads** using the **Open Source Routing Machine (OSRM)**:

```typescript
// The actual OSRM call inside TripMap.tsx
const res = await fetch(
    `https://router.project-osrm.org/route/v1/driving/${source.lng},${source.lat};${destination.lng},${destination.lat}?overview=full&geometries=geojson`
);
const data = await res.json();
if (data.routes?.[0]?.geometry) {
    L.geoJSON(data.routes[0].geometry, {
        style: {
            color: '#C75B39',
            weight: 4,
            opacity: 0.75,
            dashArray: '10, 8',  // dashed line for visual appeal
        },
    }).addTo(map);
}
```

### How OSRM Produces Accurate Paths

1. **OSRM (Open Source Routing Machine)** is powered by **OpenStreetMap** road network data
2. The request asks for `overview=full` — this returns the **complete road geometry**, not a simplified version
3. The response is `geometries=geojson` — a sequence of `[lng, lat]` coordinate pairs that trace exact road curves
4. Leaflet's `L.geoJSON()` renders these coordinates as a polyline that **snaps to every road turn, curve, highway exit, and bend**
5. OSRM uses Contraction Hierarchies algorithm for fast shortest-path computation on real road networks

### Fallback: Straight Line

If OSRM fails (network error, server down), a simple straight dashed line is drawn:

```typescript
catch {
    L.polyline(
        [[source.lat, source.lng], [destination.lat, destination.lng]],
        { color: '#C75B39', weight: 3, dashArray: '10, 8', opacity: 0.6 }
    ).addTo(map);
}
```

### OSRM is also used in the API layer

**File:** `src/app/api/tripgo/route.ts` lines 36-61

For the city rides feature, OSRM provides turn-by-turn navigation:

```typescript
async function getOSRMRoute(fromLat, fromLng, toLat, toLng, profile) {
    // profile = 'driving', 'foot', or 'cycling'
    const url = `${OSRM_BASE}/${profile}/${fromLng},${fromLat};${toLng},${toLat}?overview=false&steps=true&geometries=geojson`;
    // ...
    // Returns: totalDistance, totalDuration, and detailed turn-by-turn steps
}
```

OSRM provides **3 routing profiles**:
- `driving` — follows car-accessible roads, highway speeds
- `foot` — follows pedestrian paths, sidewalks
- `cycling` — follows bike lanes and roads

---

## 4. Geocoding Pipeline

### Turning City Names → GPS Coordinates

**Files:** `src/services/api/transportAPI.ts` → `getCityCoordinates()` and `src/services/api/touristAPI.ts`

Uses **Nominatim** (OpenStreetMap's geocoder):

```typescript
const response = await axios.get('https://nominatim.openstreetmap.org/search', {
    params: { q: `${city}, India`, format: 'json', limit: 1, addressdetails: 1 },
    headers: { 'User-Agent': 'RadiatorRoutes-TripPlanner/1.0' },
});
// Returns: { lat, lon, display_name }
```

### Reverse Geocoding (GPS Location → Address)

**File:** `src/app/api/reverse-geocode/route.ts`

When the user clicks the 📍 GPS button on the `/plan` page:
1. Browser's `navigator.geolocation.getCurrentPosition()` gets raw lat/lng
2. Calls `/api/reverse-geocode?lat=X&lng=Y`
3. Uses Nominatim reverse geocoding to get a human-readable address
4. Displays as "Road Name, Suburb" in the source field

### Geocoding in Trip Planning Flow

When a trip is planned via `/api/trips/plan`:

```typescript
const [srcCoords, dstCoords, transportOptions, touristSpots] = await Promise.all([
    getCityCoordinates(source),        // Nominatim geocoding
    getCityCoordinates(destination),    // Nominatim geocoding  
    getAllTransportOptions(source, destination, date),
    getTouristSpots(destination, interests),
]);
```

These coordinates are stored in MongoDB as `sourceCoords` and `destCoords`, so subsequent page loads don't need re-geocoding.

---

## 5. Local City Routing — Mumbai Transit Engine

**File:** `src/lib/mumbai-transit.ts` (383 lines)

### The Station Database

Contains **real GPS coordinates** for 76 stations across 3 Mumbai railway lines:

| Line | Color | Stations | Range |
|------|-------|----------|-------|
| **Western (WR)** | Blue `#1a73e8` | 23 stations | Churchgate → Dahisar |
| **Central (CR)** | Red `#d93025` | 19 stations | CSMT → Thane |
| **Harbour (HL)** | Green `#0d904f` | 16 stations | CSMT → Belapur |

Each station has real coordinates:
```typescript
{ name: 'Bandra', lat: 19.0544, lng: 72.8402, line: 'western', index: 11 }
```

### Transfer System

Three interchange stations connect the lines:
```typescript
const TRANSFERS = {
    'Dadar': ['western', 'central'],
    'Kurla': ['central', 'harbour'],
    'CSMT': ['central', 'harbour'],
};
```

### How Transit Routing Works

```
User Location (lat/lng)
    ↓
findNearestStations() — Haversine distance to all 76 stations
    ↓ (top 4 nearest)
For each pair (source station, dest station):
    ↓
Same line? → buildDirectRoute()
    - Walk to station → Train → Walk from station
    - Train time = stops × 2.5 min (Mumbai local average)
    - Walking speed = 80m/min
    ↓
Different line? → buildTransferRoute()
    - Walk → Train Line A → Transfer walk (5 min) → Train Line B → Walk
    - Finds transfer station (Dadar/Kurla/CSMT)
    - Uses haversine < 500m to match cross-line transfer stations
    ↓
Sort by total duration
Deduplicate by route key
Return top 4 routes
```

### Haversine Distance Formula

Used throughout the project for geographic calculations:

```typescript
function haversine(lat1, lng1, lat2, lng2): number {
    const R = 6371000; // Earth radius in meters
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 + 
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
              Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
```

---

## 6. Intercity Routing — Trains, Flights, Buses

**File:** `src/lib/intercity-transit.ts` (266 lines)

### City Network Graph

12 major Indian cities with precise coordinates for railway stations, airports, and bus stands:

```
Mumbai, Pune, Delhi, Bangalore, Goa, Ahmedabad, 
Jaipur, Hyderabad, Chennai, Kolkata, Nagpur, Lucknow
```

Each city has:
```typescript
{
    name: 'Mumbai', lat: 19.0760, lng: 72.8777,
    railwayStation: { name: 'Mumbai CSMT', lat: 18.9398, lng: 72.8355 },
    airport: { name: 'Chhatrapati Shivaji Airport', code: 'BOM', lat: 19.0896, lng: 72.8656 },
    busStand: { name: 'Mumbai Central Bus Depot', lat: 18.9690, lng: 72.8194 },
}
```

### Connection Database

50+ real connections with actual train names, train numbers, durations, and fares:

```typescript
{ from: 'mumbai', to: 'pune', mode: 'train', name: 'Shatabdi Express', 
  duration: 180, fare: 640, frequency: 'Daily', code: '12027', comfort: 8, safety: 9 }
```

### How Intercity Routing Works

```
User Coordinates (fromLat, fromLng, toLat, toLng)
    ↓
findNearestCity() — matches to closest city node
    ↓
Filter connections between source city → dest city
    ↓
For each connection:
    ↓
    1. First-mile cab: User location → Hub (station/airport/bus stand)
       - Distance via haversine
       - Duration = distance / 20 km/h
       - Fare = ₹50 + ₹6/km
    ↓
    2. Check-in leg (flights only): 90 min at airport
    ↓
    3. Main leg: Train/Flight/Bus with real service data
    ↓
    4. Last-mile cab: Destination hub → Final location
    ↓
Sort by total duration
```

---

## 7. The TripGo API Orchestrator

**File:** `src/app/api/tripgo/route.ts` (186 lines)

This is the **central routing API** that combines all routing modes for the `/plan` page:

```
POST /api/tripgo
Body: { fromLat, fromLng, toLat, toLng, modes }
    ↓
Calculate straight-line distance (haversine)
    ↓
isLongDistance = distance > 50 km?
    ↓
┌──────────────────────────────────────────────────────┐
│ SHORT DISTANCE (< 50km) — City Mode                 │
│                                                       │
│ 1. Mumbai Local Train routes (buildTransitRoute)      │
│ 2. Drive (OSRM /driving)                             │
│ 3. Cab (OSRM driving × 1.05)                        │
│ 4. Auto rickshaw (OSRM driving × 1.2)               │
│ 5. Walk (OSRM /foot, if < 10km)                     │
│ 6. Bicycle (OSRM /cycling, if < 30km)               │
└──────────────────────────────────────────────────────┘
    ↓ OR ↓
┌──────────────────────────────────────────────────────┐
│ LONG DISTANCE (> 50km) — Intercity Mode              │
│                                                       │
│ 1. Intercity trains/flights/buses                    │
│ 2. Drive (OSRM /driving)                             │
│ 3. Cab (OSRM driving × 1.05)                        │
│    (No walk/bike/auto for long distance)             │
└──────────────────────────────────────────────────────┘
```

### Traffic Simulation

Real-time traffic is simulated based on current hour:

```typescript
function getTrafficMultiplier(hour, mode) {
    if (hour >= 8 && hour <= 10 || hour >= 17 && hour <= 20) 
        return mode === 'driving' ? 1.6 : 1.4;  // Rush hour: +60% time
    if (hour >= 11 && hour <= 16) return 1.15;    // Midday: +15%
    if (hour >= 21 || hour <= 6) return 0.85;     // Night: -15% (faster)
    return 1.0;
}
```

### Fare Estimation

```typescript
function estimateFare(mode, distanceM, durationSec) {
    const km = distanceM / 1000;
    switch (mode) {
        case 'drive': return km * 8 + (km > 30 ? 150 : 0);     // ₹8/km + toll
        case 'auto':  return km <= 1.5 ? 23 : 23 + (km-1.5)*14.2;  // Mumbai auto rates
        case 'cab':   return 50 + km*6 + (durationSec/60)*1.5;  // Base + per-km + per-min
    }
}
```

---

## 8. Tourist Spot Discovery

**File:** `src/services/api/touristAPI.ts` (436 lines)

### Three-tier spot discovery:

```
Tier 1: OpenTripMap API (if API key set)
    ↓ fallback
Tier 2: Overpass API (OpenStreetMap query)
    ↓ if < 5 spots found
Tier 3: Wikipedia Geosearch API
```

### Overpass Query

Queries a 15km radius around the city center for:
- Tourism nodes (attractions, museums, viewpoints)
- Historic sites (monuments, forts, ruins)
- Parks and gardens
- Places of worship
- Natural features (beaches, peaks)
- Interest-specific filters (if user selected beaches, temples, etc.)

### Spot Enrichment

Each spot gets:
- **Estimated visit time**: Based on category (museum=3h, temple=1h, beach=3h, fort=2.5h)
- **Entry fee**: Extracted from OSM tags or estimated by category
- **Best visit time**: Morning/Evening/Sunset based on type
- **Popularity score**: Rating(40%) + Category(30%) + Description(20%) + Image(10%)

### Coordinates are Real Lat/Lng

Every tourist spot returned has **real coordinates** from OpenStreetMap/Wikipedia:
```typescript
coordinates: {
    lat: element.lat || element.center?.lat,
    lng: element.lon || element.center?.lon
}
```

These coordinates are what appear as markers on the `TripMap`.

---

## 9. AI Itinerary Generation

**File:** `src/services/aiTripPlanner.ts` (569 lines)

### Gemini 2.0 Flash Integration

```
User preferences + tourist spot data
    ↓
buildPrompt() — constructs a detailed prompt with:
  - Route, dates, travelers, budget, style, pace
  - Top 15 tourist spots with ratings and details
  - Strict instructions for REAL place names
    ↓
Gemini API call (responseMimeType: 'application/json')
    ↓
Parse + validate JSON response
    ↓
Return: { itinerary[], tips[], summary }
```

### Curated Fallback System

If Gemini API fails or no API key:

**4 cities have hand-curated data** with REAL restaurants and spots:
- **Mumbai**: 12 spots, 12+ restaurants across 3 budget tiers
- **Pune**: 10 spots, 12 restaurants
- **Goa**: 10 spots, 9 restaurants
- **Delhi**: 8 spots, 10 restaurants

The fallback algorithm:
1. Separates spots by best time (morning/afternoon/evening)
2. Allocates spots per day based on pace (relaxed=2, moderate=3, packed=4)
3. Interleaves meals from budget-appropriate restaurant list
4. Adds arrival/departure activities for first/last day

---

## 10. Smart Itinerary Builder

**File:** `src/services/itineraryService.ts` (230 lines)

When users manually select tourist spots, this builds a **geo-optimized day plan**:

```
Selected spots with coordinates
    ↓
For each day:
    ↓
    Start at 9 AM
    While spots remain AND totalHours < maxHoursPerDay:
        ↓
        Find CLOSEST unvisited spot (haversine from last spot)
        ↓
        Calculate travel time (haversine distance / 30 km/h city speed)
        ↓
        Check if adding this spot exceeds daily limit
        ↓
        If fits: Add to day with start/end times
        If tight: Add with warning
        If too much: Break to next day
    ↓
    Add warnings:
        - "Day is packed" if > maxHoursPerDay
        - "Day is light" if < 4 hours  
        - "Spots couldn't be scheduled" if any remain
```

This uses **nearest-neighbor heuristic** for TSP-like optimization — it visits the geographically closest next spot to minimize travel time between sites.

---

## 11. 360° Street View VR Previews

**File:** `src/components/trip/StreetViewVR.tsx` (184 lines)

For tourist spots with coordinates, users can:
1. See a **Google Street View Static API** thumbnail in the itinerary
2. Click to open a **full 360° panoramic view** using `google.maps.StreetViewPanorama`
3. The system tries a 500m radius first, then expands to 5km if no street view is available
4. Falls back to a satellite map embed if no panorama exists

---

## 12. End-to-End Data Flow

### Flow A: City Rides (`/plan` page)

```
User types source & destination
    ↓
Nominatim geocodes both → lat/lng coordinates
    ↓
POST /api/tripgo with coordinates
    ↓
TripGo orchestrator runs in parallel:
  - OSRM /driving → road distance, turn-by-turn
  - OSRM /foot → walking route (if < 10km)
  - OSRM /cycling → bike route (if < 30km)
  - Mumbai transit engine → local train routes
  - Intercity engine → train/flight/bus (if > 50km)
    ↓
Returns array of RouteResult objects
    ↓
TripMap renders:
  - Source + destination markers
  - OSRM GeoJSON polyline (road-snapped path)
  - Auto-fit to bounds
    ↓
Left panel shows routes with duration, fare, CO2, traffic info
```

### Flow B: Trip Planning (`/trips/[id]`)

```
User fills 4-step planning form
    ↓
POST /api/trips/plan
    ↓
In parallel:
  ├── Nominatim → geocode source + destination
  ├── transportAPI → getAllTransportOptions()
  │     ├── Nominatim → coords
  │     ├── OSRM → road route details
  │     ├── getTrainOptions() (IRCTC API or heuristic)
  │     ├── getFlightOptions() (AviationStack or heuristic)
  │     ├── getBusOptions() (heuristic)
  │     ├── getMetroOptions() (heuristic)
  │     └── getCarOptions() (heuristic)
  ├── touristAPI → getTouristSpots()
  │     ├── Nominatim → city center coords
  │     ├── Overpass API → OSM tourist nodes in 15km
  │     └── Wikipedia → fallback spots
  └── aiTripPlanner → generateAIItinerary()
        ├── Gemini 2.0 Flash → AI-powered itinerary
        └── Curated fallback → hand-crafted data
    ↓
Save to MongoDB (Trip model)
    ↓
Redirect to /trips/{tripId}
    ↓
TripMap renders:
  - Source marker (🚀)
  - Destination marker (🎯)
  - Tourist spot markers (📸🍽️🏨)
  - OSRM road-snapped route line
  - Auto-fit bounds + legend
    ↓
AI Itinerary Display shows day-by-day plan
  - Street View thumbnails for spots with coords
  - VR button for 360° panoramic preview
  - Pro tips for each activity
```

---

## 13. Key External APIs & Services

| API | Purpose | Auth | Notes |
|-----|---------|------|-------|
| **OSRM** (`router.project-osrm.org`) | Road routing + GeoJSON paths | None (free) | Driving, walking, cycling profiles |
| **Nominatim** (`nominatim.openstreetmap.org`) | Geocoding (name → coords) | None (free) | User-agent header required |
| **CartoDB Voyager** (`basemaps.cartocdn.com`) | Map tiles (beautiful basemap) | None (free) | 4 subdomains for parallel loading |
| **Overpass API** (`overpass-api.de`) | Tourist spot discovery from OSM | None (free) | Complex QL queries, 30s timeout |
| **Wikipedia API** | Fallback spot data + descriptions | None (free) | Geosearch + page extracts |
| **Gemini 2.0 Flash** | AI itinerary generation | API key | JSON response mode, temp=0.8 |
| **Google Street View** | 360° panoramic previews | API key | Static API + JS panorama |
| **OpenRouteService** | Alternate road routing | API key (optional) | Used before OSRM fallback |
| **IRCTC RapidAPI** | Real Indian train data | API key (optional) | Train schedules between stations |
| **AviationStack** | Real flight data | API key (optional) | Flight schedules and airlines |

---

## 14. Why the Paths Look So Accurate

### Summary of all factors:

1. **OSRM Road-Snapping**: The route line is NOT a straight line. OSRM returns the actual road geometry as a GeoJSON `LineString` with hundreds of coordinate points that follow every road curve, highway exit, and intersection. The `overview=full` parameter ensures no simplification.

2. **Real-World Coordinates**: Every data point uses real GPS coordinates:
   - City coordinates from Nominatim/OpenStreetMap
   - Train stations from real Mumbai railway data
   - Tourist spots from OpenStreetMap's Overpass API
   - Airports, bus stands from curated databases

3. **Multiple OSRM Profiles**: Different routing modes use appropriate OSRM profiles — `driving` follows roads with speed limits, `foot` follows sidewalks and pedestrian paths, `cycling` follows bike lanes.

4. **Leaflet's GeoJSON Rendering**: `L.geoJSON()` precisely renders every coordinate pair in the OSRM response, drawing a pixel-perfect polyline on the map.

5. **CartoDB Voyager Tiles**: High-quality, detailed basemap tiles that show streets, labels, and terrain — making the route line visually contextualized against real geography.

6. **Auto-Fit Bounds**: `L.latLngBounds().fitBounds()` with 50px padding ensures all markers and the route line are visible at the optimal zoom level.

7. **Haversine for Fallbacks**: When APIs are unavailable, the Haversine formula provides accurate great-circle distances (with a 1.35× road factor for driving estimates).

---

## Appendix: File Reference

| File | Lines | Purpose |
|------|-------|---------|
| `src/components/trip/TripMap.tsx` | 286 | Leaflet map + OSRM route rendering |
| `src/components/trip/StreetViewVR.tsx` | 184 | Google 360° panoramic viewer |
| `src/components/trip/AIItineraryDisplay.tsx` | 407 | AI itinerary day-by-day viewer |
| `src/components/trip/TripPlanningForm.tsx` | 627 | 4-step trip planning wizard |
| `src/lib/mumbai-transit.ts` | 383 | Mumbai local train routing engine |
| `src/lib/intercity-transit.ts` | 266 | Intercity train/flight/bus routing |
| `src/app/api/tripgo/route.ts` | 186 | Central routing API orchestrator |
| `src/app/api/trips/plan/route.ts` | 213 | Trip planning API with AI |
| `src/services/api/transportAPI.ts` | 455 | Multi-modal transport aggregator |
| `src/services/api/touristAPI.ts` | 436 | Tourist spot discovery engine |
| `src/services/aiTripPlanner.ts` | 569 | Gemini AI + curated fallback |
| `src/services/itineraryService.ts` | 230 | Geo-aware day plan builder |
| `src/models/Trip.ts` | 241 | MongoDB trip data model |
| `src/app/plan/page.tsx` | 578 | City rides page with routing UI |
| `src/app/trips/[id]/page.tsx` | 550 | Trip details page |
