# 🛺 Astra — Driver System & City Rides: Complete Technical Deep-Dive

> **How the driver dashboard, ride booking, OTP verification, Razorpay payments, and short-path city travel all work together**

---

## Table of Contents

1. [System Overview](#1-system-overview)
2. [Data Models — The Foundation](#2-data-models)
3. [Driver Dashboard (`/driver`)](#3-driver-dashboard)
4. [City Rides Short-Path System (`/plan`)](#4-city-rides-short-path-system)
5. [Journey Creation & Razorpay Payment](#5-journey-creation--razorpay-payment)
6. [The Ride Request Lifecycle](#6-the-ride-request-lifecycle)
7. [OTP Verification System](#7-otp-verification-system)
8. [Live Location Tracking & Geofencing](#8-live-location-tracking--geofencing)
9. [Journey Cancellation & Refund](#9-journey-cancellation--refund)
10. [Short-Path Routing Engine — OSRM + Transit](#10-short-path-routing-engine)
11. [Fare Estimation System](#11-fare-estimation-system)
12. [Customer ↔ Driver Interaction Flow](#12-customer--driver-interaction-flow)
13. [Complete End-to-End Flow Diagrams](#13-complete-end-to-end-flow-diagrams)
14. [File Reference](#14-file-reference)

---

## 1. System Overview

Astra has a **two-sided marketplace** for city travel:

| Side | Page | Role | Key Features |
|------|------|------|------|
| **Customer** | `/plan` | Books rides, pays, shares OTP | Route search, booking, Razorpay payment, live tracking |
| **Driver** | `/driver` | Accepts rides, verifies OTP, earns money | Auth, go online, poll for rides, OTP verification |

### Architecture Diagram

```
┌──────────────────────────────────────────────────────────────────────┐
│                      CUSTOMER SIDE (/plan)                           │
│                                                                      │
│  1. Enter source & destination                                       │
│  2. Find routes (OSRM + transit + intercity)                        │
│  3. View fare breakdown (legs: walk + train + auto/cab)             │
│  4. Click "Book & Pay ₹X" → Razorpay payment                       │
│  5. OTP generated for each driver leg → shown to customer           │
│  6. Live GPS tracking → geofence triggers events                    │
│  7. Driver assigned → customer sees driver info                     │
│  8. Share OTP with driver → ride starts                             │
│  9. Journey complete / cancel with refund                           │
├──────────────────────────────────────────────────────────────────────┤
│                        API LAYER                                     │
│                                                                      │
│  POST /api/journey/create      → Razorpay order + journey record    │
│  POST /api/journey/verify-payment → Signature check + ride requests │
│  POST /api/journey/verify-otp  → Driver verifies customer OTP      │
│  POST /api/journey/location-update → Geofence-based leg tracking   │
│  GET  /api/journey/status      → Customer polls for driver info     │
│  POST /api/journey/cancel      → Cancel + Razorpay refund          │
│                                                                      │
│  POST /api/driver/auth   → Login/Register with bcrypt + JWT         │
│  PATCH /api/driver/location → GPS updates to MongoDB                │
│  GET  /api/driver/rides  → Pending rides within 50km                │
│  POST /api/driver/rides  → Accept/Reject ride                       │
│                                                                      │
│  POST /api/tripgo        → OSRM routing orchestrator                │
├──────────────────────────────────────────────────────────────────────┤
│                      DRIVER SIDE (/driver)                           │
│                                                                      │
│  1. Login / Register (separate auth, not NextAuth)                  │
│  2. Go online → GPS tracking starts                                 │
│  3. Poll every 10s for nearby pending ride requests                 │
│  4. Accept ride → navigate to pickup                                │
│  5. Enter customer's 4-digit OTP → ride verified                    │
│  6. Drop at destination → Mark complete → earnings update           │
└──────────────────────────────────────────────────────────────────────┘
```

---

## 2. Data Models

### 2.1 Driver Model (`src/models/Driver.ts`)

```typescript
interface IDriver {
    name: string;
    phone: string;              // unique
    email: string;              // unique, lowercase
    password: string;           // bcrypt hashed, not returned in queries (select: false)
    vehicleType: 'auto' | 'taxi' | 'cab';
    vehicleNumber: string;      // e.g. "MH-01-AB-1234"
    vehicleModel: string;
    isOnline: boolean;          // whether accepting rides
    currentLocation?: {         // updated via GPS every few seconds
        lat: number;
        lng: number;
    };
    rating: number;             // default 4.5
    totalRides: number;         // lifetime count
    earnings: number;           // lifetime earnings in INR
    isVerified: boolean;        // default true (auto-verified)
}
```

**Key design decisions:**
- Password uses `select: false` — never returned in queries unless explicitly requested with `.select('+password')`
- Driver auth is **separate from NextAuth** — uses JWT tokens with 7-day expiry
- `currentLocation` is updated by the driver's browser GPS via `PATCH /api/driver/location`

---

### 2.2 Ride Request Model (`src/models/RideRequest.ts`)

```typescript
interface IRideRequest {
    // Journey reference
    journeyId: string;          // links to ActiveJourney._id
    legIndex: number;           // which leg of the multi-leg journey this is for
    userId: string;             // customer who booked

    // Driver (filled when accepted)
    driverId?: string;

    // Location
    pickupLat: number;
    pickupLng: number;
    pickupName: string;         // human-readable address
    dropLat: number;
    dropLng: number;
    dropName: string;

    // Ride details
    vehicleType: 'auto' | 'taxi' | 'cab';
    estimatedFare: number;      // INR
    estimatedDuration: number;  // minutes
    estimatedDistance: number;   // meters

    // OTP
    otp?: string;               // 4-digit, generated during journey creation
    otpVerified: boolean;       // flips to true when driver enters correct OTP

    // Lifecycle
    status: 'pending' | 'accepted' | 'rejected' | 'in_progress' | 'completed' | 'cancelled';
    notifyDriversAt?: Date;
    driverArrivedAt?: Date;
    journeyStartedAt?: Date;    // set when OTP verified
    journeyCompletedAt?: Date;  // set when passenger reaches drop
}
```

**Key design decisions:**
- Each `RideRequest` belongs to a specific **leg** of a multi-leg journey
- The OTP in `RideRequest` is the **source of truth** for verification (with `ActiveJourney.legs[i].otp` as fallback)
- Vehicle type matching: drivers only see requests matching their vehicle type

---

### 2.3 Active Journey Model (`src/models/ActiveJourney.ts`)

```typescript
interface IActiveJourney {
    userId: string;
    source: { name: string; lat: number; lng: number };
    destination: { name: string; lat: number; lng: number };
    legs: IRideLeg[];           // ordered list of journey segments

    // Payment (single upfront payment via Razorpay)
    totalCost: number;          // full journey cost
    amountPaid: number;         // what was paid upfront
    amountDeducted: number;     // deducted so far (leg by leg via geofencing)
    refundAmount: number;       // what was refunded on cancellation
    razorpayOrderId: string;
    razorpayPaymentId?: string;

    // Status progression
    status: 'searching' | 'driver_assigned' | 'otp_pending' | 'in_progress' | 'completed' | 'cancelled';
    currentLegIndex: number;    // which leg is the user currently on

    cancelledAt?: Date;
    cancelReason?: string;
}

interface IRideLeg {
    type: 'auto' | 'taxi' | 'cab' | 'train' | 'bus' | 'walk';
    from: { name: string; lat: number; lng: number };
    to: { name: string; lat: number; lng: number };
    estimatedDuration: number;  // minutes
    estimatedDistance: number;   // meters
    cost: number;               // INR for this leg
    trainLine?: string;         // e.g. "WR" for Western Railway
    driverId?: string;
    otp?: string;               // 4-digit OTP for driver legs
    otpVerified?: boolean;
    paymentDeducted?: boolean;  // flipped when geofence triggers at drop
    startedAt?: Date;
    completedAt?: Date;
}
```

**Key design decisions:**
- A journey has **multiple legs** — e.g., "Walk to station → Train → Auto to destination"
- **Single upfront payment** via Razorpay for the total cost of ALL legs
- Payment is **deducted per-leg** as the user reaches each destination via geofencing
- Undeducted amount is **refunded** on cancellation

---

## 3. Driver Dashboard

**File:** `src/app/driver/page.tsx` (526 lines)

### 3.1 Three Screens

The driver page has 3 screens managed by a `screen` state variable:

```
┌─────────────────────────────┐
│     screen = 'auth'         │ → Login / Register form
│     screen = 'dashboard'    │ → Online toggle, ride requests, earnings
│     screen = 'ride_active'  │ → OTP entry, ride progress, completion
└─────────────────────────────┘
```

### 3.2 Driver Authentication

**Separate from the customer's NextAuth system.** Uses a dedicated `POST /api/driver/auth` endpoint:

```
Driver submits email + password
    ↓
POST /api/driver/auth { action: 'login', email, password }
    ↓
Server:
  1. Find driver by email in MongoDB
  2. bcrypt.compare(password, hashedPassword)
  3. Generate JWT: jwt.sign({ id, role: 'driver' }, SECRET, { expiresIn: '7d' })
    ↓
Returns: { token, driver: { id, name, email, vehicleType, vehicleNumber } }
    ↓
Client stores in localStorage:
  - localStorage.driver_token = token
  - localStorage.driver_data = JSON.stringify(driver)
```

**Registration** creates a new Driver document with:
- `bcrypt.hash(password, 12)` for secure password storage
- Vehicle type: `auto` | `taxi` | `cab`
- Vehicle number (e.g., MH-01-AB-1234)
- Default rating: 4.5

### 3.3 Going Online — GPS Tracking

When driver toggles **Online**:

```typescript
// Browser GPS → watchPosition (continuous tracking)
navigator.geolocation.watchPosition(
    (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        setLocation({ lat, lng });
        
        // Send to server
        fetch('/api/driver/location', {
            method: 'PATCH',
            headers: { Authorization: `Bearer ${token}` },
            body: JSON.stringify({ driverId: driver.id, lat, lng, isOnline: true }),
        });
    },
    { enableHighAccuracy: true, maximumAge: 5000 }
);
```

**Server side** (`PATCH /api/driver/location`):
```typescript
await Driver.findByIdAndUpdate(driverId, {
    currentLocation: { lat, lng },
    isOnline: true
});
```

### 3.4 Polling for Ride Requests

Every **10 seconds** while online, the driver polls for nearby pending rides:

```typescript
// Client polls
fetch(`/api/driver/rides?driverId=${driver.id}&lat=${lat}&lng=${lng}`)
```

**Server** (`GET /api/driver/rides`):
```
1. Find all RideRequests with status: 'pending' AND vehicleType matching driver's type
2. Sort by createdAt (newest first)
3. Filter by 50km proximity:
   - If driver has GPS → haversine(driverLat, driverLng, pickupLat, pickupLng) <= 50,000m
   - If no GPS → show ALL pending rides (for testing)
4. Return nearby rides
```

### 3.5 Accept / Reject Ride

```typescript
// POST /api/driver/rides
{ rideId, driverId, action: 'accept' | 'reject' }
```

**Accept flow:**
```
Driver clicks "Accept Ride"
    ↓
POST /api/driver/rides { action: 'accept' }
    ↓
Server:
  1. Find RideRequest by ID
  2. Check status === 'pending' (race condition protection)
  3. Set status = 'accepted', driverId = driver.id
  4. Mark driver as online (busy)
  5. Return ride details + driver info
    ↓
Client:
  - Move to 'ride_active' screen
  - Show pickup/drop route card
  - Show OTP entry pad
```

**Reject flow:** Simply sets `status = 'rejected'` and removes from UI.

### 3.6 OTP Verification (Driver Side)

After accepting a ride, the driver meets the customer and enters their 4-digit OTP:

```
┌──────────────────────────────────────────┐
│  4-digit OTP Entry with Number Pad       │
│                                          │
│  ┌───┐ ┌───┐ ┌───┐ ┌───┐               │
│  │ 1 │ │ 2 │ │ · │ │ · │  (visual)     │
│  └───┘ └───┘ └───┘ └───┘               │
│                                          │
│  [1] [2] [3]                             │
│  [4] [5] [6]                             │
│  [7] [8] [9]      (number pad)          │
│  [ ] [0] [⌫]                            │
│                                          │
│  [ Verify OTP & Start ]                  │
└──────────────────────────────────────────┘
```

```typescript
// POST /api/journey/verify-otp
{
    journeyId: activeRide.journeyId,
    legIndex: activeRide.legIndex,
    otp: otpInput,      // "1234"
    driverId: driver.id
}
```

### 3.7 Completing a Ride

After dropping the customer at the destination:

```typescript
// Client-side only (no API call)
handleCompleteRide = () => {
    setEarnings(prev => ({
        today: prev.today + activeRide.estimatedFare,
        total: prev.total + activeRide.estimatedFare,
        rides: prev.rides + 1,
    }));
    setActiveRide(null);
    setScreen('dashboard');
};
```

---

## 4. City Rides Short-Path System

**File:** `src/app/plan/page.tsx` (578 lines)

### 4.1 How the Customer Finds Routes

```
┌────────────────────────────────────────────────────────────┐
│  LEFT PANEL (420px)                                        │
│                                                            │
│  ● Source: [GPS 📍] or type address                       │
│  |  (Nominatim geocoding, 300ms debounce)                 │
│  ● Destination: type address                               │
│                                                            │
│  [🔍 Find Routes]                                         │
│                                                            │
│  ────── Results ──────                                     │
│  🚆 Local Train    12 min  3.2 km   ₹10                  │
│  🚗 Drive          18 min  5.1 km   ₹41                  │
│  🚕 Cab            19 min  5.1 km   ₹81                  │
│  🛺 Auto           22 min  5.1 km   ₹65                  │
│  🚶 Walk           52 min  4.0 km   Free                  │
│  🚲 Bicycle        15 min  4.5 km   Free                  │
├────────────────────────────────────────────────────────────┤
│  RIGHT PANEL (flex-1)                                      │
│                                                            │
│  [Leaflet Map with OSRM route]                            │
│                                                            │
│  [Route Details: turn-by-turn or transit legs]            │
│                                                            │
│  [PaymentPanel — BOOK & PAY button]                       │
└────────────────────────────────────────────────────────────┘
```

### 4.2 Place Search (Nominatim)

```typescript
async function searchPlaces(q: string) {
    if (q.length < 3) return [];
    const r = await fetch(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=5&countrycodes=in`
    );
    return (await r.json()).map((i) => ({
        display: i.display_name,
        lat: +i.lat,
        lng: +i.lon
    }));
}
```

- Debounced with 300ms delay
- Limited to India (`countrycodes=in`)
- Returns top 5 results with display name and coordinates

### 4.3 GPS Location ("Use My Location")

```
User clicks 📍 button
    ↓
navigator.geolocation.getCurrentPosition()
    ↓
Got (latitude, longitude)
    ↓
POST /api/reverse-geocode?lat=X&lng=Y
    ↓
Nominatim reverse geocoding → returns address object
    ↓
Format: "Road Name, Suburb" (first 2 address components)
    ↓
Display in source field
```

### 4.4 Route Search (POST /api/tripgo)

When user clicks **Find Routes**:

```typescript
const res = await fetch('/api/tripgo', {
    method: 'POST',
    body: JSON.stringify({ fromLat, fromLng, toLat, toLng, modes })
});
```

The TripGo API orchestrator decides between city and intercity routing:

```
Coordinates received
    ↓
haversine(from, to) → straight-line distance
    ↓
isLongDistance = distance > 50km?
    ↓
┌─── SHORT (< 50km) ───────────────────────────────┐
│                                                    │
│  1. LOCAL TRAIN (Mumbai transit engine)            │
│     - buildTransitRoute(fromLat, fromLng, ...)    │
│     - Finds nearest stations (haversine)          │
│     - Direct or transfer routes                   │
│     - Walk + Train + Walk legs                    │
│     - Fare: ≤3 stops = ₹5, ≤8 = ₹10, >8 = ₹15  │
│                                                    │
│  2. DRIVE (OSRM /driving profile)                 │
│     - Real road distance + turn-by-turn           │
│     - Traffic multiplier based on time of day     │
│     - Fare: ₹8/km + ₹150 toll if >30km           │
│                                                    │
│  3. CAB (same road path, +5% duration)            │
│     - Fare: ₹50 base + ₹6/km + ₹1.5/min         │
│                                                    │
│  4. AUTO (same road path, +20% duration)          │
│     - Mumbai auto rates: ₹23 base, ₹14.2/km      │
│                                                    │
│  5. WALK (OSRM /foot, if <10km only)              │
│     - Pedestrian paths, sidewalks                 │
│     - Free fare                                    │
│                                                    │
│  6. BICYCLE (OSRM /cycling, if <30km only)        │
│     - Bike lanes + roads                           │
│     - Free fare                                    │
└───────────────────────────────────────────────────┘

┌─── LONG (> 50km) ────────────────────────────────┐
│                                                    │
│  1. INTERCITY (intercity-transit.ts)              │
│     - Nearest city matching                       │
│     - Train/Flight/Bus connections                │
│     - First-mile cab + main leg + last-mile cab   │
│     - Real train names: Shatabdi, Rajdhani, etc.  │
│                                                    │
│  2. DRIVE (OSRM /driving)                         │
│                                                    │
│  3. CAB (OSRM driving × 1.05)                    │
│     (No walk/bike/auto for long distance)         │
└───────────────────────────────────────────────────┘
```

### 4.5 Traffic Simulation

The system simulates real-time traffic based on the **current hour**:

```typescript
function getTrafficMultiplier(hour: number, mode: string): number {
    // Walking and cycling: no traffic impact
    if (mode === 'foot' || mode === 'cycling') return 1.0;
    
    // Rush hours (8-10 AM, 5-8 PM)
    if ((hour >= 8 && hour <= 10) || (hour >= 17 && hour <= 20))
        return mode === 'driving' ? 1.6 : 1.4;  // +60% / +40%
    
    // Midday
    if (hour >= 11 && hour <= 16) return 1.15;    // +15%
    
    // Late night / early morning
    if (hour >= 21 || hour <= 6) return 0.85;     // -15%
    
    return 1.0;
}
```

This multiplier is applied to OSRM's base duration:
- **Drive**: base duration × traffic multiplier
- **Cab**: base duration × traffic multiplier × 1.05 (slightly slower)
- **Auto**: base duration × traffic multiplier × 1.2 (significantly slower)

### 4.6 OSRM Turn-by-Turn Directions

For single-mode routes (drive/walk/bike), OSRM returns **step-by-step navigation**:

```typescript
async function getOSRMRoute(fromLat, fromLng, toLat, toLng, profile) {
    const url = `${OSRM_BASE}/${profile}/${fromLng},${fromLat};${toLng},${toLat}?overview=false&steps=true`;
    // ...
    const steps = leg.steps
        .filter(s => s.distance > 20 || s.maneuver?.type === 'depart' || 'arrive')
        .map(s => ({
            instruction: `${modifier} on ${s.name || 'road'}`,
            distance: Math.round(s.distance),
            duration: Math.round(s.duration),
        }));
}
```

Each step includes:
- **Instruction**: "Turn left on Marine Drive", "Continue on SV Road"
- **Distance**: in meters
- **Duration**: in seconds

If OSRM fails, a **haversine-based fallback** estimates:
```typescript
function estimateDriveRoute(fromLat, fromLng, toLat, toLng) {
    const dist = haversine(fromLat, fromLng, toLat, toLng) * 1.35; // 35% road factor
    return {
        totalDistance: dist,
        totalDuration: dist / 11,  // ~40 km/h average city speed
        steps: [
            { instruction: 'Start', distance: 0 },
            { instruction: 'Drive toward destination', distance: dist },
            { instruction: 'Arrive at destination', distance: 0 },
        ],
    };
}
```

### 4.7 Route Display

Each route result is rendered as a card with:

```
┌──────────────────────────────────────────┐
│  🚆 Local Train         ₹10             │
│     12 min • 3.2 km                      │
│     🌿 -0kg CO2                          │
│     ⚡ Fastest                            │
├──────────────────────────────────────────┤
│  [When selected: Transit leg breakdown]  │
│                                          │
│  ○ Bandra Station                        │
│  │───── WR ─────│ 🚆 Western Line       │
│  │              │ 15m (5 stops)          │
│  │              │ Every 3-5 min          │
│  ● Churchgate                            │
└──────────────────────────────────────────┘
```

**Insight Badges:**
- 🌿 CO2 saved (train/bus vs car)
- 🔥 Calories burned (walk/bike)
- Traffic info (Heavy/Moderate/Light/Normal)

---

## 5. Journey Creation & Razorpay Payment

**File:** `src/components/journey/PaymentPanel.tsx` (544 lines) + `src/app/api/journey/create/route.ts`

### 5.1 Leg Building from Route

When a route is selected, the `PaymentPanel` converts it into bookable legs:

```typescript
function buildLegsFromRoute(route, src, dst, source, destination): Leg[] {
    if (route.type === 'transit' && route.legs) {
        // Multi-leg transit: walk → train → walk → auto → etc.
        return route.legs.map(leg => ({
            type: leg.type === 'walk' ? 'walk' : 'train',
            from: { name: leg.from.name, lat: ..., lng: ... },
            to: { name: leg.to.name, lat: ..., lng: ... },
            cost: type === 'train' ? max(5, km * 2) : 0,
            ...
        }));
    } else {
        // Single-mode: one leg (auto/cab/drive)
        const cost = max(20, km * FARE_PER_KM[mode]);
        return [{ type: mode, from: source, to: destination, cost, ... }];
    }
}
```

**Fare rates per km:**
```typescript
const FARE_PER_KM = {
    auto: 14,    // ₹14/km
    taxi: 18,    // ₹18/km
    cab: 20,     // ₹20/km
    train: 2,    // ₹2/km
    bus: 1.5,    // ₹1.5/km
    walk: 0,     // free
};
```

### 5.2 Journey Creation Flow

```
Customer clicks "Book & Pay ₹X"
    ↓
POST /api/journey/create
{
    source: { name: "Bandra", lat: 19.054, lng: 72.840 },
    destination: { name: "Churchgate", lat: 18.935, lng: 72.827 },
    legs: [
        { type: "walk", from: {...}, to: {...}, cost: 0, estimatedDuration: 5 },
        { type: "train", from: {...}, to: {...}, cost: 10, estimatedDuration: 25 },
        { type: "auto", from: {...}, to: {...}, cost: 45, estimatedDuration: 8 },
    ],
    totalCost: 55
}
    ↓
Server:
  1. Authenticate user (NextAuth session)
  2. Generate 4-digit OTP for each driver leg (auto/taxi/cab):
     generateOTP() → Math.floor(1000 + Math.random() * 9000).toString()
  3. Create Razorpay order:
     razorpay.orders.create({
         amount: totalCost * 100,  // paise (₹55 → 5500 paise)
         currency: 'INR',
         receipt: `journey_${Date.now()}`
     })
  4. Save ActiveJourney to MongoDB
    ↓
Returns:
{
    journeyId: "abc123",
    razorpayOrderId: "order_xxx",
    razorpayKeyId: "rzp_xxx",
    amount: 5500,
    legs: [
        { index: 0, type: "walk", otp: undefined },
        { index: 1, type: "train", otp: undefined },
        { index: 2, type: "auto", otp: "4827" },   // OTP for driver leg
    ]
}
```

### 5.3 Razorpay Payment

```typescript
// Load Razorpay SDK dynamically
const loadRazorpay = () => new Promise<boolean>((resolve) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve(true);
    document.head.appendChild(s);
});

// Open Razorpay checkout
const options = {
    key: razorpayKeyId,         // from server
    amount: 5500,               // paise
    currency: 'INR',
    name: 'Radiator Routes',
    description: 'Bandra → Churchgate',
    order_id: razorpayOrderId,  // from server
    handler: async (response) => {
        // Payment successful → verify signature
        await fetch('/api/journey/verify-payment', {
            body: JSON.stringify({
                journeyId,
                razorpayOrderId,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
            })
        });
    },
    theme: { color: '#c2410c' }, // terracotta
};
new Razorpay(options).open();
```

### 5.4 Payment Verification & Ride Request Creation

**File:** `src/app/api/journey/verify-payment/route.ts`

```
Razorpay callback with payment details
    ↓
POST /api/journey/verify-payment
    ↓
1. Verify Razorpay signature:
   expected = HMAC-SHA256(orderId|paymentId, RAZORPAY_KEY_SECRET)
   if (expected !== signature) → 400 Invalid signature
    ↓
2. Update journey:
   journey.razorpayPaymentId = paymentId
   journey.amountPaid = totalCost
   journey.status = 'searching'
    ↓
3. Create RideRequests for EVERY auto/taxi/cab leg:
   For each leg where type ∈ ['auto', 'taxi', 'cab']:
     - Check no duplicate exists
     - Create RideRequest with:
       - pickupLat/Lng from leg.from
       - dropLat/Lng from leg.to
       - OTP from leg.otp
       - vehicleType from leg.type
       - status: 'pending'
    ↓
4. Returns: { success: true, rideRequestsCreated: N }
```

**All ride requests are created immediately after payment** — so drivers can see them right away. This is different from a "create on approach" model.

---

## 6. The Ride Request Lifecycle

```
                    Customer pays → RideRequest created
                              ↓
                    ┌─────────────────┐
                    │    PENDING      │  ← Visible to nearby drivers
                    └────────┬────────┘
                             │
           ┌─────────────────┼─────────────────┐
           ↓                                   ↓
  ┌─────────────────┐              ┌─────────────────┐
  │   ACCEPTED      │              │   REJECTED       │
  │   (driverId     │              │   (removed       │
  │    assigned)    │              │    from list)    │
  └────────┬────────┘              └──────────────────┘
           │
           ↓  Driver enters OTP
  ┌─────────────────┐
  │  IN_PROGRESS    │ ← Journey started, customer in vehicle
  └────────┬────────┘
           │
           ↓  Geofence: user within 500m of drop
  ┌─────────────────┐
  │   COMPLETED     │ ← Payment deducted, earnings credited
  └─────────────────┘
```

---

## 7. OTP Verification System

**File:** `src/app/api/journey/verify-otp/route.ts`

### 7.1 OTP Generation

OTPs are generated at **two points**:

1. **Journey creation** (`/api/journey/create`): Each auto/taxi/cab leg gets an OTP stored in `ActiveJourney.legs[i].otp`
2. **Payment verification** (`/api/journey/verify-payment`): The same OTP is copied to `RideRequest.otp`

```typescript
function generateOTP(): string {
    return Math.floor(1000 + Math.random() * 9000).toString();
    // Always 4 digits: 1000-9999
}
```

### 7.2 OTP Display (Customer Side)

After payment, the customer sees their OTP in the `PaymentPanel`:

```
┌──────────────────────────────────────────┐
│  🔑 Share this OTP with your driver      │
│                                          │
│  ┌────┐ ┌────┐ ┌────┐ ┌────┐           │
│  │ 4  │ │ 8  │ │ 2  │ │ 7  │           │
│  └────┘ └────┘ └────┘ └────┘           │
│                                          │
│  Driver enters this OTP to start the    │
│  ride & process payment                  │
└──────────────────────────────────────────┘
```

### 7.3 OTP Verification (Driver Side → Server)

```
Driver enters 4 digits on number pad
    ↓
POST /api/journey/verify-otp
{ journeyId, legIndex, otp: "4827", driverId }
    ↓
Server:
  1. Normalize: inputOtp = String(otp).trim()
  2. Find RideRequest:
     { journeyId, legIndex, driverId, status: 'accepted' }
  3. Compare OTPs:
     storedOtp = String(rideRequest.otp).trim()
     if (storedOtp !== inputOtp) {
         // FALLBACK: check ActiveJourney.legs[legIndex].otp
         const legOtp = journey.legs[legIndex].otp
         if (legOtp !== inputOtp) → 400 "Invalid OTP"
     }
  4. On match:
     - rideRequest.otpVerified = true
     - rideRequest.status = 'in_progress'
     - rideRequest.journeyStartedAt = now()
     - journey.legs[legIndex].otpVerified = true
     - journey.legs[legIndex].driverId = driverId
     - journey.legs[legIndex].startedAt = now()
     - journey.status = 'in_progress'
    ↓
Returns: { success: true, message: "OTP verified! Journey started." }
```

**Why two-source OTP check?**  The OTP exists in both `RideRequest.otp` and `ActiveJourney.legs[i].otp`. The system checks the RideRequest first (source of truth) and falls back to ActiveJourney for backward compatibility or race conditions where one record updated before the other.

---

## 8. Live Location Tracking & Geofencing

**File:** `src/app/api/journey/location-update/route.ts` (173 lines)

### 8.1 Customer GPS Tracking

After payment, the customer's browser starts continuous GPS tracking:

```typescript
// Every 30 seconds, send position to server
const startGeolocation = (journeyId, otps) => {
    navigator.geolocation.getCurrentPosition(pos =>
        sendUpdate(pos.coords.latitude, pos.coords.longitude)
    );
    setInterval(() => {
        navigator.geolocation.getCurrentPosition(pos =>
            sendUpdate(pos.coords.latitude, pos.coords.longitude)
        );
    }, 30000); // 30 seconds
};
```

### 8.2 Location Update Processing (Server)

Each GPS update triggers geofence checks:

```
POST /api/journey/location-update { journeyId, lat, lng }
    ↓
Get current leg (journey.legs[currentLegIndex])
    ↓
Calculate distances:
  distToFrom = haversine(userLat, userLng, leg.from.lat, leg.from.lng)
  distToTo   = haversine(userLat, userLng, leg.to.lat, leg.to.lng)
    ↓
┌─── AUTO/TAXI/CAB LEG ──────────────────────────────────────────┐
│                                                                 │
│  IF distToFrom ≤ 500m AND NOT otpVerified:                     │
│    → Create RideRequest (if not exists)                        │
│    → Event: 'driver_notified'                                  │
│    → journey.status = 'searching'                              │
│                                                                 │
│  IF distToTo ≤ 500m AND otpVerified AND NOT paymentDeducted:   │
│    → leg.paymentDeducted = true                                │
│    → leg.completedAt = now()                                   │
│    → journey.amountDeducted += leg.cost                        │
│    → journey.currentLegIndex++                                 │
│    → Event: 'leg_completed', 'payment_deducted'                │
│    → Update RideRequest status → 'completed'                   │
│                                                                 │
│    IF currentLegIndex >= totalLegs:                             │
│      → journey.status = 'completed'                            │
│      → Event: 'journey_completed'                              │
└────────────────────────────────────────────────────────────────┘

┌─── TRAIN/BUS LEG ─────────────────────────────────────────────┐
│                                                                │
│  IF distToFrom ≤ 500m AND NOT paymentDeducted:                │
│    → leg.paymentDeducted = true                               │
│    → leg.startedAt = now()                                    │
│    → journey.amountDeducted += leg.cost                       │
│    → Event: 'transit_payment_deducted'                        │
│                                                                │
│  IF distToTo ≤ 500m AND paymentDeducted AND NOT completedAt:  │
│    → leg.completedAt = now()                                  │
│    → journey.currentLegIndex++                                │
│    → Event: 'leg_completed'                                   │
└────────────────────────────────────────────────────────────────┘

┌─── WALK LEG ──────────────────────────────────────────────────┐
│                                                                │
│  IF distToTo ≤ 100m:  (tighter geofence for walking)         │
│    → leg.completedAt = now()                                  │
│    → journey.currentLegIndex++                                │
│    → Event: 'walk_completed'                                  │
└────────────────────────────────────────────────────────────────┘
```

**Key geofence radii:**
- **500 meters** for pickup approach (driver notification trigger)
- **500 meters** for drop detection (payment deduction)
- **100 meters** for walk completion (tighter for pedestrian accuracy)

### 8.3 Customer-Side Event Handling

The location update response triggers UI updates:

```typescript
fetch('/api/journey/location-update', { ... })
    .then(data => {
        // Update UI state
        setCurrentLegIdx(data.currentLegIndex);
        setAmountDeducted(data.amountDeducted);
        setCurrentOtp(data.currentOtp);
        setDistInfo({ toFrom: data.distToFrom, toTo: data.distToTo });
        
        // Handle events
        if (data.events.includes('driver_notified'))
            setStatusMsg('🚗 Driver notified — they are on the way!');
        if (data.events.includes('payment_deducted'))
            setStatusMsg(`💳 Fare settled — ₹${data.amountDeducted} deducted.`);
        if (data.events.includes('transit_payment_deducted'))
            setStatusMsg('🎫 Transit fare deducted. Have a great ride!');
        if (data.status === 'completed')
            setState('completed');
    });
```

---

## 9. Journey Cancellation & Refund

**File:** `src/app/api/journey/cancel/route.ts`

### Cancellation Flow

```
Customer clicks "Cancel Journey"
    ↓
Confirmation dialog:
  "Cancel this journey? You'll get a refund of ₹{refundEstimate}"
    ↓
POST /api/journey/cancel { journeyId, reason: "Customer cancelled" }
    ↓
Server:
  1. Check journey exists and belongs to user
  2. Check not already completed/cancelled
  3. Calculate refund:
     refundAmount = totalCost - amountDeducted
     (Only legs NOT yet used are refunded)
    ↓
  4. Issue Razorpay refund:
     razorpay.payments.refund(paymentId, {
         amount: refundAmount * 100,  // paise
         notes: { reason, journeyId }
     })
    ↓
  5. Update journey:
     status = 'cancelled'
     cancelledAt = now()
     cancelReason = reason
     refundAmount = calculated amount
    ↓
Returns: { refundAmount, message: "₹X will be refunded within 5-7 working days" }
```

**Example:**
- Total paid: ₹55
- Legs completed (walk + train): ₹10 deducted
- Remaining (auto leg not used): ₹45
- **Refund: ₹45** via Razorpay

---

## 10. Short-Path Routing Engine

### 10.1 Mumbai Local Train Routing (`mumbai-transit.ts`)

**76 stations** across 3 lines with real GPS coordinates:

```
Western Line (Blue):  Churchgate ↔ Dahisar (23 stations)
Central Line (Red):   CSMT ↔ Thane (19 stations)  
Harbour Line (Green): CSMT ↔ Belapur (16 stations)
```

**Transfer stations:**
```
Dadar:  Western ↔ Central
Kurla:  Central ↔ Harbour
CSMT:   Central ↔ Harbour
```

**Algorithm:**
```
1. findNearestStations(lat, lng) →  top 4 closest by haversine
2. For each (srcStation, dstStation) pair:
   a. Same line? → Direct route
      - Walk to srcStation (80m/min walking speed)
      - Train: |srcIndex - dstIndex| stops × 2.5 min/stop
      - Walk from dstStation
   b. Different line? → Transfer route
      - Walk → Train Line A → Transfer (5 min walk) → Train Line B → Walk
3. Deduplicate by route signature
4. Sort by total duration
5. Return top 4 routes
```

### 10.2 Intercity Routing (`intercity-transit.ts`)

**12 cities** with railway stations, airports, and bus stands.
**50+ connections** with real service names:

```
Mumbai → Pune:   Shatabdi Express (12027), 3h, ₹640
Mumbai → Delhi:  Rajdhani Express, 16h, ₹2100
Mumbai → Goa:    Jan Shatabdi (12051), 8.5h, ₹450
Delhi → Jaipur:  Shatabdi Express, 4.5h, ₹800
```

Each intercity route includes:
```
First-mile cab (user → station/airport)
  → Check-in (flights: 90 min)
  → Main leg (train/flight/bus)
  → Last-mile cab (destination hub → final location)
```

### 10.3 OSRM Road Routing

Three profiles with different networks:

| Profile | Speed | Used For | Network |
|---------|-------|----------|---------|
| `driving` | ~40-80 km/h | Cars, cabs, autos | Roads, highways |
| `foot` | ~5 km/h | Walking | Sidewalks, paths |
| `cycling` | ~15-20 km/h | Bicycles | Bike lanes, roads |

---

## 11. Fare Estimation System

### Per-Mode Fare Formulas

| Mode | Formula | Example (5km, 10min) |
|------|---------|---------------------|
| **Drive** | `km × 8 + (km > 30 ? 150 : 0)` | ₹40 |
| **Auto** | `km ≤ 1.5 ? 23 : 23 + (km-1.5) × 14.2` | ₹73 |
| **Cab** | `50 + km × 6 + min × 1.5` | ₹95 |
| **Local Train** | `≤3 stops: ₹5, ≤8: ₹10, >8: ₹15` | ₹10 |
| **Walk** | Free | ₹0 |
| **Bicycle** | Free | ₹0 |

### In PaymentPanel (for booking):

```typescript
const FARE_PER_KM = { auto: 14, taxi: 18, cab: 20, train: 2, bus: 1.5, walk: 0 };
const cost = Math.max(mode === 'walk' ? 0 : 20, Math.round(km * FARE_PER_KM[mode]));
```

---

## 12. Customer ↔ Driver Interaction Flow

### Customer Status Polling

Every **8 seconds**, the customer polls for driver assignment:

```typescript
const startStatusPolling = (journeyId) => {
    setInterval(async () => {
        const res = await fetch(`/api/journey/status?journeyId=${journeyId}`);
        const data = await res.json();
        
        if (data.driver && !driverInfo) {
            setDriverInfo(data.driver);
            setStatusMsg('🎉 Driver assigned!');
        }
        if (data.status === 'completed') {
            setState('completed');
        }
    }, 8000);
};
```

**`GET /api/journey/status`** returns:
```json
{
    "status": "in_progress",
    "currentLegIndex": 2,
    "amountDeducted": 10,
    "totalCost": 55,
    "rideStatus": "accepted",
    "driver": {
        "name": "Rajesh Kumar",
        "phone": "9876543210",
        "vehicleType": "auto",
        "vehicleNumber": "MH-01-AB-1234",
        "vehicleModel": "Bajaj RE",
        "rating": 4.7
    },
    "otp": "4827"
}
```

### Driver Info Card (Customer Side)

Once a driver accepts, the customer sees:

```
┌──────────────────────────────────────────┐
│  🚗 Driver Assigned         🟢 En Route │
│                                          │
│  🛺 Rajesh Kumar            [📞 Call]    │
│  ⭐ 4.7 rating                           │
│                                          │
│  Vehicle:  Auto · Bajaj RE              │
│  Number:   MH-01-AB-1234               │
│  Phone:    9876543210                    │
└──────────────────────────────────────────┘
```

---

## 13. Complete End-to-End Flow Diagrams

### Flow 1: Customer Books → Driver Completes (Happy Path)

```
CUSTOMER                          SERVER                         DRIVER
   │                                │                               │
   │  Enter source + destination    │                               │
   │──────────────────────────────→ │                               │
   │                                │                               │
   │  POST /api/tripgo             │                               │
   │──────────────────────────────→ │                               │
   │  ← routes (train/drive/auto)  │                               │
   │                                │                               │
   │  Select route, click "Book"   │                               │
   │──────────────────────────────→ │                               │
   │  POST /api/journey/create     │                               │
   │  ← journeyId, razorpayOrder  │                               │
   │                                │                               │
   │  [Razorpay checkout popup]    │                               │
   │  Pay ₹55                      │                               │
   │──────────────────────────────→ │                               │
   │  POST /api/journey/verify-pay │                               │
   │  ... creates RideRequests     │                               │
   │  ← { success }               │                               │
   │                                │                               │
   │  Start GPS tracking (30s)     │    Go online, poll every 10s  │
   │  Start status polling (8s)    │    GET /api/driver/rides       │
   │                                │  ←───────────────────────────│
   │                                │    [ride appears: pickup      │
   │                                │     Bandra, drop ChurchGate]  │
   │                                │                               │
   │                                │    POST /api/driver/rides     │
   │                                │    { action: 'accept' }       │
   │                                │  ←───────────────────────────│
   │                                │                               │
   │  GET /api/journey/status      │                               │
   │──────────────────────────────→ │                               │
   │  ← { driver: { name, phone,  │                               │
   │       vehicleNumber }, otp }  │                               │
   │                                │                               │
   │  Show OTP: [4][8][2][7]       │                               │
   │  Show driver card              │                               │
   │                                │                               │
   │  ─── Customer tells OTP ───→  │  ─── Driver enters OTP ───→  │
   │                                │                               │
   │                                │    POST /api/journey/verify  │
   │                                │    { otp: "4827" }           │
   │                                │  ←───────────────────────────│
   │                                │    ← OTP verified! Started   │
   │                                │                               │
   │  [GPS: approaching drop]      │                               │
   │  POST /api/journey/location   │                               │
   │──────────────────────────────→ │                               │
   │  ← event: 'payment_deducted' │                               │
   │  ← event: 'journey_completed'│                               │
   │                                │                               │
   │  🎉 Journey Complete!         │    Mark Completed → earnings  │
   │  Total paid: ₹55              │    [+₹45 today's earning]     │
```

### Flow 2: Multi-Leg Journey (Walk + Train + Auto)

```
Customer books: Andheri → Colaba

Leg 0: WALK        Andheri East → Andheri Station     (0.8km, free)
Leg 1: TRAIN (WR)  Andheri → Churchgate               (24km, ₹10)  
Leg 2: AUTO         Churchgate → Colaba               (3km, ₹45)

Payment: ₹55 upfront via Razorpay

Journey Progress:
─────────────────────────────────────────────────────────
  LEG 0 (Walk): GPS says user within 100m of Andheri Station
    → walk_completed event
    → currentLegIndex = 1
    
  LEG 1 (Train): GPS says user within 500m of Andheri Station  
    → transit_payment_deducted (₹10)
    → amountDeducted = 10
    ... user rides train ...
    GPS says user within 500m of Churchgate
    → leg_completed
    → currentLegIndex = 2
    
  LEG 2 (Auto): OTP shown to customer → "5193"
    Driver polls → sees ride request
    Driver accepts → customer sees driver info
    Customer shares OTP → driver enters "5193"
    verify-otp → ✅ journey started
    GPS says user within 500m of Colaba
    → payment_deducted (₹45)
    → amountDeducted = 55
    → journey_completed!
─────────────────────────────────────────────────────────
```

### Flow 3: Cancellation Mid-Journey

```
Paid ₹55 for: Walk(₹0) + Train(₹10) + Auto(₹45)

Completed: Walk + Train → amountDeducted = ₹10
User cancels before auto leg:

POST /api/journey/cancel
  refundAmount = ₹55 - ₹10 = ₹45
  → Razorpay refund of ₹45
  → "₹45 will be refunded within 5-7 working days"
```

---

## 14. File Reference

| File | Lines | Purpose |
|------|-------|---------|
| **Frontend** | | |
| `src/app/driver/page.tsx` | 526 | Driver dashboard: auth, online toggle, ride requests, OTP |
| `src/app/plan/page.tsx` | 578 | Customer city rides: search, map, route results |
| `src/components/journey/PaymentPanel.tsx` | 544 | Booking flow: legs, Razorpay, GPS, OTP, driver card |
| **API Routes** | | |
| `src/app/api/tripgo/route.ts` | 186 | OSRM routing orchestrator (city + intercity) |
| `src/app/api/journey/create/route.ts` | 89 | Create journey + Razorpay order + OTPs |
| `src/app/api/journey/verify-payment/route.ts` | 101 | Verify Razorpay signature + create RideRequests |
| `src/app/api/journey/verify-otp/route.ts` | 84 | Driver verifies customer OTP |
| `src/app/api/journey/location-update/route.ts` | 173 | Geofence-based leg progression + payment |
| `src/app/api/journey/status/route.ts` | 66 | Customer polls for driver info |
| `src/app/api/journey/cancel/route.ts` | 63 | Cancel + Razorpay refund |
| `src/app/api/driver/auth/route.ts` | 53 | Driver login/register (bcrypt + JWT) |
| `src/app/api/driver/location/route.ts` | 22 | Driver GPS updates |
| `src/app/api/driver/rides/route.ts` | 97 | Get nearby rides + accept/reject |
| **Data Models** | | |
| `src/models/Driver.ts` | 44 | Driver schema (vehicle, location, earnings) |
| `src/models/RideRequest.ts` | 71 | Ride request (pickup/drop, OTP, status) |
| `src/models/ActiveJourney.ts` | 97 | Journey with legs + Razorpay + status |
| **Routing Engines** | | |
| `src/lib/mumbai-transit.ts` | 383 | Mumbai local train routing (76 stations) |
| `src/lib/intercity-transit.ts` | 266 | Intercity train/flight/bus (12 cities) |
