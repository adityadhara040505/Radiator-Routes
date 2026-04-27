# 🌍 ASTRA (Radiator Routes) — Complete Project Documentation

> **Every file, every API, every algorithm, every design decision — documented at the most minute detail.**

**Project Name:** Radiator Routes (codename: Astra / "rodies")  
**Framework:** Next.js 16.1.6 (App Router) + React 19 + TypeScript 5  
**Database:** MongoDB Atlas (Mongoose 9)  
**Styling:** Tailwind CSS 4 + custom "Radiator Springs" design system  
**Deployed at:** `http://localhost:3000`

---

## 📑 Table of Contents

1. [Project Structure — Complete File Tree](#1-project-structure)
2. [Technology Stack & Dependencies](#2-technology-stack)
3. [Design System — "Radiator Springs" Theme](#3-design-system)
4. [Authentication System (Dual Auth)](#4-authentication-system)
5. [Database Models (5 Collections)](#5-database-models)
6. [Landing Page & Marketing Pages](#6-landing-page)
7. [User Dashboard](#7-user-dashboard)
8. [Trip Planning System (Long Trips)](#8-trip-planning-system)
9. [City Rides / Short-Path System](#9-city-rides-system)
10. [Map & Routing Engine (OSRM + Leaflet)](#10-map--routing-engine)
11. [Mumbai Local Train Engine (76 Stations)](#11-mumbai-local-train-engine)
12. [Intercity Transit Engine (12 Cities)](#12-intercity-transit-engine)
13. [Driver Dashboard & Ride System](#13-driver-dashboard)
14. [Payment System (Razorpay)](#14-payment-system)
15. [OTP & Ride Verification](#15-otp--ride-verification)
16. [Live Geofencing & Location Tracking](#16-geofencing--location-tracking)
17. [AI Itinerary Generation (Gemini)](#17-ai-itinerary-generation)
18. [Tourist Spot Discovery (OSM + Wikipedia)](#18-tourist-spot-discovery)
19. [Transport Options Aggregator](#19-transport-options)
20. [360° Street View VR](#20-street-view-vr)
21. [PDF Generation](#21-pdf-generation)
22. [All API Routes (26 Endpoints)](#22-all-api-routes)
23. [Environment Variables](#23-environment-variables)
24. [What's Implemented vs. What's Not](#24-implemented-vs-not)

---

## 1. Project Structure

```
Astra/
├── .env.local                          # API keys & secrets (16 vars)
├── package.json                        # Dependencies (25 packages)
├── tailwindconfig.ts                   # Tailwind theme extension
├── tsconfig.json                       # TypeScript config
├── next.config.ts                      # Next.js config
├── postcss.config.mjs                  # PostCSS (Tailwind)
├── public/
│   ├── images/                         # hero-bg.png, logo-icon.png, etc.
│   ├── delhi/, goa/, mumbai/           # City-specific assets
│   └── *.svg                           # Default Next.js icons
└── src/
    ├── app/                            # Next.js App Router pages
    │   ├── layout.tsx                  # Root layout (fonts, providers)
    │   ├── page.tsx                    # Landing page (/)
    │   ├── globals.css                 # Global styles + design tokens
    │   ├── providers.tsx               # SessionProvider wrapper
    │   ├── favicon.ico
    │   ├── login/page.tsx              # Login page
    │   ├── signup/page.tsx             # Signup page
    │   ├── dashboard/page.tsx          # User dashboard (protected)
    │   ├── plan/page.tsx               # City rides / short trips
    │   ├── driver/page.tsx             # Driver dashboard
    │   ├── trips/[id]/page.tsx         # Trip details view
    │   ├── about/page.tsx              # About page
    │   ├── contact/page.tsx            # Contact page
    │   ├── features/page.tsx           # Features page
    │   ├── city-rides/                 # Empty (placeholder)
    │   └── api/                        # 26 API route files
    │       ├── auth/
    │       │   ├── [...nextauth]/route.ts  # NextAuth (Google, GitHub, Creds)
    │       │   └── signup/route.ts         # POST signup
    │       ├── driver/
    │       │   ├── auth/route.ts           # Driver login/register
    │       │   ├── location/route.ts       # PATCH driver GPS
    │       │   └── rides/route.ts          # GET/POST ride requests
    │       ├── journey/
    │       │   ├── create/route.ts         # POST create + Razorpay order
    │       │   ├── verify-payment/route.ts # POST verify + create rides
    │       │   ├── verify-otp/route.ts     # POST OTP check
    │       │   ├── location-update/route.ts# POST geofence processing
    │       │   ├── status/route.ts         # GET journey + driver info
    │       │   └── cancel/route.ts         # POST cancel + refund
    │       ├── tripgo/route.ts             # POST multi-modal routing
    │       ├── reverse-geocode/route.ts    # GET lat/lng → address
    │       ├── rides/route.ts              # Ride requests
    │       ├── tourist-spots/route.ts      # Tourist spots proxy
    │       ├── transport/
    │       │   ├── distance/route.ts       # Distance calculation
    │       │   ├── flights/route.ts        # Flight options
    │       │   └── trains/route.ts         # Train options
    │       ├── trips/
    │       │   ├── plan/route.ts           # POST trip planning
    │       │   ├── fetch/route.ts          # GET user's trips
    │       │   ├── [id]/route.ts           # GET single trip
    │       │   ├── [id]/save/route.ts      # POST save trip
    │       │   ├── [id]/spots/route.ts     # POST toggle spots
    │       │   ├── [id]/transport/route.ts # POST/DELETE transport
    │       │   └── [id]/regenerate/route.ts# POST AI regenerate
    │       └── user/route.ts               # User profile
    ├── components/
    │   ├── auth/
    │   │   ├── LoginForm.tsx           # 184 lines — email/password + OAuth
    │   │   └── SignupForm.tsx          # 168 lines — registration form
    │   ├── home/
    │   │   ├── Hero.tsx                # 149 lines — hero with Framer Motion
    │   │   ├── Features.tsx            # 111 lines — 6-feature grid
    │   │   ├── HowItWorks.tsx          # 113 lines — 4-step guide
    │   │   └── CTA.tsx                 # 103 lines — call-to-action + footer
    │   ├── layout/
    │   │   ├── Navbar.tsx              # 118 lines — responsive nav
    │   │   └── Footer.tsx              # 101 lines — 4-column footer
    │   ├── trip/
    │   │   ├── TripMap.tsx             # 286 lines — Leaflet map + OSRM
    │   │   ├── TripPlanningForm.tsx     # 627 lines — 4-step wizard
    │   │   ├── AIItineraryDisplay.tsx  # 407 lines — AI itinerary viewer
    │   │   ├── ItineraryDisplay.tsx    # Classic itinerary viewer
    │   │   ├── TouristSpotSelection.tsx# Spot selection grid
    │   │   ├── TransportFilter.tsx     # Filter panel
    │   │   ├── TransportSelection.tsx  # Transport option cards
    │   │   └── StreetViewVR.tsx        # 184 lines — 360° panorama
    │   ├── journey/
    │   │   └── PaymentPanel.tsx        # 544 lines — booking + Razorpay
    │   └── ui/
    │       ├── Button.tsx              # Reusable button component
    │       ├── Card.tsx                # Reusable card component
    │       └── Input.tsx               # Reusable input component
    ├── lib/
    │   ├── mongodb.ts                  # 55 lines — Mongoose connection cache
    │   ├── auth.ts                     # 76 lines — NextAuth config (alt)
    │   ├── utils.ts                    # 19 lines — cn(), formatDate()
    │   ├── mumbai-transit.ts           # 383 lines — local train engine
    │   └── intercity-transit.ts        # 266 lines — intercity routing
    ├── models/
    │   ├── User.ts                     # 35 lines — customer schema
    │   ├── Driver.ts                   # 44 lines — driver schema
    │   ├── Trip.ts                     # 241 lines — trip data schema
    │   ├── RideRequest.ts              # 71 lines — ride request schema
    │   └── ActiveJourney.ts            # 97 lines — journey + legs schema
    ├── services/
    │   ├── aiTripPlanner.ts            # 569 lines — Gemini AI + fallback
    │   ├── itineraryService.ts         # 230 lines — geo-optimized planner
    │   ├── transportService.ts         # 76 lines — transport middleware
    │   ├── touristSpotsService.ts      # 88 lines — spots middleware
    │   └── api/
    │       ├── transportAPI.ts         # 455 lines — multi-modal fetcher
    │       └── touristAPI.ts           # 436 lines — OSM + Wikipedia
    ├── middleware/
    │   └── (empty or auth middleware)
    └── types/
        └── next-auth.d.ts              # 18 lines — session types
```

**Total Source Files:** ~50  
**Total Lines of Code:** ~7,500+

---

## 2. Technology Stack

### Core Framework
| Technology | Version | Purpose |
|---|---|---|
| Next.js | 16.1.6 | Full-stack React framework (App Router) |
| React | 19.2.3 | UI library |
| TypeScript | 5.x | Type safety |
| Node.js | 20+ | Server runtime |

### Frontend
| Package | Version | Purpose |
|---|---|---|
| `tailwindcss` | 4.x | Utility-first CSS |
| `framer-motion` | 12.34.3 | Animations (landing page) |
| `lucide-react` | 0.575.0 | 200+ SVG icons |
| `leaflet` | 1.9.4 | Interactive maps |
| `react-leaflet` | 5.0.0 | React wrapper for Leaflet |
| `react-hot-toast` | 2.6.0 | Toast notifications |
| `jspdf` | 4.2.0 | PDF generation |
| `jspdf-autotable` | 5.0.7 | PDF table formatting |
| `clsx` + `tailwind-merge` | — | Conditional class merging |

### Backend
| Package | Version | Purpose |
|---|---|---|
| `mongoose` | 9.2.1 | MongoDB ODM |
| `mongodb` | 7.1.0 | MongoDB driver |
| `next-auth` | 4.24.13 | Customer authentication |
| `bcryptjs` | 3.0.3 | Password hashing |
| `jsonwebtoken` | 9.0.3 | Driver JWT tokens |
| `razorpay` | 2.9.6 | Payment processing |
| `axios` | 1.13.5 | HTTP client |
| `zod` | 4.3.6 | Schema validation |

### Google Fonts
- **Fredoka** (body text) — weights: 300, 400, 500, 600, 700
- **Luckiest Guy** (display headings) — weight: 400

---

## 3. Design System

### "Radiator Springs" Color Palette

Inspired by the Disney/Pixar Cars universe — desert tones, terracotta, and neon accents:

| Token | Hex | Usage |
|---|---|---|
| `--rs-terracotta` | `#C75B39` | Primary brand, CTAs, active states |
| `--rs-terracotta-light` | `#E87B55` | Hover states |
| `--rs-terracotta-dark` | `#A04328` | Pressed states |
| `--rs-sand` | `#F5E6D3` | Secondary backgrounds |
| `--rs-sand-light` | `#FDF6ED` | Page background |
| `--rs-sand-dark` | `#DFC9AD` | Borders, dividers |
| `--rs-sunset-orange` | `#E8842A` | Gradients, highlights |
| `--rs-sunset-pink` | `#D4637A` | Accent |
| `--rs-sunset-purple` | `#7B4F91` | Accent |
| `--rs-desert-brown` | `#8B6D47` | Secondary text |
| `--rs-dusty-red` | `#B5453A` | Error states |
| `--rs-neon-teal` | `#40C9B0` | Success, online status |
| `--rs-neon-amber` | `#FFB347` | Warnings, ratings |
| `--rs-sky-blue` | `#5BA4CF` | Links, info |
| `--rs-deep-brown` | `#3D2B1F` | Primary text, dark sections |
| `--rs-night-sky` | `#1A1028` | Dark mode backgrounds |
| `--rs-road-gray` | `#2C2C2C` | Asphalt textures |

### Design Tokens (CSS Variables in `globals.css`)

```css
:root {
  --background: var(--rs-sand-light);  /* #FDF6ED */
  --foreground: var(--rs-deep-brown);  /* #3D2B1F */
}
```

**Custom scrollbar** (terracotta on hover), **text selection** (terracotta background), **touch targets** (44px minimum).

---

## 4. Authentication System

### Two Separate Auth Systems

| System | Users | Technology | Session |
|---|---|---|---|
| **NextAuth** | Customers | Google, GitHub, Credentials | JWT, 2-day expiry |
| **Custom JWT** | Drivers | Email/Password only | JWT, 7-day expiry |

### 4.1 Customer Authentication (NextAuth)

**File:** `src/app/api/auth/[...nextauth]/route.ts` (129 lines)

**Providers:**
1. **Google OAuth** — creates User document on first sign-in
2. **GitHub OAuth** — creates User document on first sign-in
3. **Credentials** — email + bcrypt password comparison

**Flow:**
```
Signup: POST /api/auth/signup
  → Validate name, email, password
  → Check email not already registered
  → bcrypt.hash(password, 10)
  → User.create({ name, email, password: hashed })
  → Redirect to /login

Login: signIn('credentials', { email, password })
  → NextAuth authorize() callback
  → dbConnect()
  → User.findOne({ email }).select('+password')
  → bcrypt.compare(password, user.password)
  → Return { id, email, name, image }
  → JWT token created → session active
  → Redirect to /dashboard

OAuth: signIn('google' | 'github')
  → Provider handles OAuth flow
  → signIn callback checks if User exists
  → If not, creates User.create({ email, name, image })
  → JWT token → session → /dashboard
```

**Session callbacks:**
- `jwt()`: Attaches `user.id` to JWT token
- `session()`: Attaches `token.id`, `token.email`, `token.name` to session object

**Custom pages:** `/login` for sign-in, `/login` for errors.

### 4.2 Driver Authentication (Custom JWT)

**File:** `src/app/api/driver/auth/route.ts` (53 lines)

Completely separate from NextAuth. Uses `bcryptjs` + `jsonwebtoken`:

```
Register: POST /api/driver/auth { action: 'register', ... }
  → Check email not taken
  → bcrypt.hash(password, 12)  // 12 rounds (stronger than customer's 10)
  → Driver.create({ name, email, phone, password: hashed, vehicleType, vehicleNumber })
  → jwt.sign({ id, role: 'driver' }, NEXTAUTH_SECRET, { expiresIn: '7d' })
  → Return { token, driver }

Login: POST /api/driver/auth { action: 'login', email, password }
  → Driver.findOne({ email }).select('+password')
  → bcrypt.compare(password, driver.password)
  → jwt.sign({ id, role: 'driver' }, NEXTAUTH_SECRET, { expiresIn: '7d' })
  → Return { token, driver }
```

Token stored in `localStorage.driver_token` on client side.

---

## 5. Database Models

**Database:** MongoDB Atlas cluster `TypingSpeed` → database `roadies`

### 5.1 User (`src/models/User.ts` — 35 lines)

```typescript
{
  email: String (unique, lowercase, required),
  name: String (required),
  password: String (optional — for OAuth users, select: false),
  image: String (optional — OAuth profile picture),
  createdAt: Date,
  updatedAt: Date
}
```

### 5.2 Driver (`src/models/Driver.ts` — 44 lines)

```typescript
{
  name: String (required),
  phone: String (unique, required),
  email: String (unique, lowercase, required),
  password: String (required, select: false),
  vehicleType: 'auto' | 'taxi' | 'cab' (default: 'auto'),
  vehicleNumber: String (required),
  vehicleModel: String (default: 'Standard'),
  isOnline: Boolean (default: false),
  currentLocation: { lat: Number, lng: Number },
  rating: Number (default: 4.5),
  totalRides: Number (default: 0),
  earnings: Number (default: 0),
  isVerified: Boolean (default: true),
  createdAt: Date,
  updatedAt: Date
}
```

### 5.3 Trip (`src/models/Trip.ts` — 241 lines)

The largest model — stores everything about a multi-day trip:

```typescript
{
  userId: ObjectId (required, indexed),
  source: String,
  destination: String,
  startDate: Date,
  endDate: Date,
  travelers: Number (default: 1),
  
  // Coordinates (geocoded at plan time)
  sourceCoords: { lat: Number, lng: Number },
  destCoords: { lat: Number, lng: Number },
  
  // User preferences
  preferences: {
    travelStyle: String,      // 'adventure', 'relaxed', 'cultural'
    budgetType: String,       // 'budget', 'mid-range', 'luxury'
    pacePreference: String,   // 'packed', 'moderate', 'relaxed'
    interests: [String],      // ['temples', 'beaches', 'food']
    accessibility: String,
    dietaryPreference: String,
  },
  
  // Transport
  transportOptions: [{
    mode: String,             // 'flight', 'train', 'bus', 'car'
    provider: String,
    price: Number,
    duration: Number,
    departureTime: String,
    arrivalTime: String,
    carbonEmission: Number,
    details: Mixed,
  }],
  selectedTransport: Mixed,
  
  // Tourist Spots
  allTouristSpots: [{
    name: String,
    description: String,
    category: String,
    rating: Number,
    coordinates: { lat: Number, lng: Number },
    estimatedTime: Number,    // hours
    entryFee: Number,
    bestTimeToVisit: String,
    image: String,
    popularityScore: Number,
  }],
  selectedTouristSpots: [String],  // names of selected spots
  
  // Itineraries
  itinerary: [{               // Classic (manual spot selection)
    day: Number,
    spots: [Mixed],
    totalHours: Number,
    warnings: [String],
  }],
  aiItinerary: [{             // AI-generated
    day: Number,
    theme: String,
    activities: [{
      time: String,
      title: String,
      description: String,
      duration: String,
      cost: Number,
      type: String,
      coordinates: { lat: Number, lng: Number },
      tips: String,
    }],
  }],
  aiTips: [String],
  aiSummary: String,
  
  // Costs
  costs: {
    transport: Number,
    accommodation: Number,
    food: Number,
    attractions: Number,
    total: Number,
  },
  
  status: String (default: 'planning'),
  createdAt: Date,
  updatedAt: Date
}
```

### 5.4 RideRequest (`src/models/RideRequest.ts` — 71 lines)

```typescript
{
  journeyId: String (indexed),
  legIndex: Number,
  userId: String,
  driverId: String (optional),
  
  pickupLat: Number,
  pickupLng: Number,
  pickupName: String,
  dropLat: Number,
  dropLng: Number,
  dropName: String,
  
  vehicleType: 'auto' | 'taxi' | 'cab',
  estimatedFare: Number,
  estimatedDuration: Number,   // minutes
  estimatedDistance: Number,    // meters
  
  otp: String,                 // 4-digit
  otpVerified: Boolean (default: false),
  
  status: 'pending' | 'accepted' | 'rejected' | 'in_progress' | 'completed' | 'cancelled',
  notifyDriversAt: Date,
  driverArrivedAt: Date,
  journeyStartedAt: Date,
  journeyCompletedAt: Date,
  
  createdAt: Date,
  updatedAt: Date
}
```

### 5.5 ActiveJourney (`src/models/ActiveJourney.ts` — 97 lines)

```typescript
{
  userId: String (indexed),
  source: { name: String, lat: Number, lng: Number },
  destination: { name: String, lat: Number, lng: Number },
  legs: [{
    type: 'auto' | 'taxi' | 'cab' | 'train' | 'bus' | 'walk',
    from: { name: String, lat: Number, lng: Number },
    to: { name: String, lat: Number, lng: Number },
    estimatedDuration: Number,
    estimatedDistance: Number,
    cost: Number,
    trainLine: String,
    driverId: String,
    otp: String,
    otpVerified: Boolean (default: false),
    paymentDeducted: Boolean (default: false),
    startedAt: Date,
    completedAt: Date,
  }],
  
  totalCost: Number,
  amountPaid: Number (default: 0),
  amountDeducted: Number (default: 0),
  refundAmount: Number (default: 0),
  razorpayOrderId: String,
  razorpayPaymentId: String,
  
  status: 'searching' | 'driver_assigned' | 'otp_pending' | 'in_progress' | 'completed' | 'cancelled',
  currentLegIndex: Number (default: 0),
  
  cancelledAt: Date,
  cancelReason: String,
  
  createdAt: Date,
  updatedAt: Date
}
```

---

## 6. Landing Page

**URL:** `/`  
**File:** `src/app/page.tsx` (19 lines)

Renders: `Navbar → Hero → Features → HowItWorks → CTA → Footer`

### 6.1 Navbar (`components/layout/Navbar.tsx` — 118 lines)
- Sticky top, glassmorphism (`bg-white/90 backdrop-blur-xl`)
- Logo: `public/images/logo-icon.png` + "Radiator Routes" in Luckiest Guy font
- Nav items: Home, Features, About, Contact
- Auth: "Log in" + "Start Free" button
- Mobile: hamburger menu with slide-down

### 6.2 Hero (`components/home/Hero.tsx` — 149 lines)
- Full-viewport hero with `hero-bg.png` background (Monument Valley sunset)
- Cinematic gradient overlays (left-to-right + bottom-to-top)
- Framer Motion animations: staggered entrance (0.3s → 1.1s delays)
- Badge: "🟢 AI-Powered Trip Planning"
- Heading: "Plan Your Perfect Road Trip With Just Your Voice" (Luckiest Guy)
- CTAs: "Get Started Free" → `/signup`, "Watch Demo"
- Social proof: 4 colored avatars + 5 stars + "Trusted by 10,000+ road trippers"
- Scroll indicator: bouncing mouse wheel animation

### 6.3 Features (`components/home/Features.tsx` — 111 lines)
6 feature cards with gradient icons:
1. Voice-First Planning (Mic) — terracotta to sunset
2. Instant Itineraries (Zap) — amber to sunset
3. Group Planning (Users) — teal to blue
4. Smart Scheduling (Calendar) — purple to pink
5. Hidden Gems (Globe) — dusty red to terracotta
6. Adaptive Learning (TrendingUp) — desert to terracotta

Each card: `whileInView` Framer Motion animation, hover scale effect, accent line that grows.

### 6.4 HowItWorks (`components/home/HowItWorks.tsx` — 113 lines)
Dark section (`bg-rs-deep-brown`), dot grid texture overlay:
1. Describe Your Trip (Mic)
2. AI Builds Your Route (Sparkles)
3. Customize & Refine (MapPin)
4. Navigate & Enjoy (Navigation)

Desktop connector lines between steps.

### 6.5 CTA (`components/home/CTA.tsx` — 103 lines)
Full-width image (`trip-route66.png`), gradient overlay. "Your Next Adventure Is One Voice Command Away." CTAs: "Get Started Free", "View Features". Inline footer with copyright + links.

### 6.6 Footer (`components/layout/Footer.tsx` — 101 lines)
4-column layout: Brand + socials, Explore links, Services links, Newsletter email signup.

---

## 7. User Dashboard

**URL:** `/dashboard`  
**File:** `src/app/dashboard/page.tsx` (327 lines)  
**Protected:** Redirects to `/login` if `unauthenticated`

### Layout
```
┌──────────────────────────────────────────────────────────┐
│  [Logo] Radiator Routes    [🔔] [⚙️] [Log out]         │
├──────────────────────────────────────────────────────────┤
│  Good morning, Aditya                                    │
│  Ready to plan your next adventure?                      │
├──────────────────────────────────────────────────────────┤
│  [Hero Banner with road image]                           │
│  Plan a New Trip                                         │
│  [Create long trip]  [Create Short Trip]                 │
├──────────────────────────────────────────────────────────┤
│  ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐                   │
│  │ 3    │ │ 1    │ │ 15   │ │ ₹5.2k│                   │
│  │Total │ │Conf'd│ │Spots │ │Budget│                    │
│  └──────┘ └──────┘ └──────┘ └──────┘                   │
├──────────────────────────────────────────────────────────┤
│  Your Trips                          [View all →]        │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐                │
│  │[Image]   │ │[Image]   │ │[Image]   │                │
│  │Goa       │ │Delhi     │ │Mumbai    │                │
│  │🟢 Planned│ │🟢 Confirm│ │🟢 Planned│                │
│  │12/5-15/5 │ │20/5-25/5 │ │1/6-3/6  │                │
│  └──────────┘ └──────────┘ └──────────┘                │
├──────────────────────────────────────────────────────────┤
│  🗺️ Recommended Routes                                  │
│  [Blue Ridge] [Overseas Hwy] [Sun Road] [Dragon]        │
└──────────────────────────────────────────────────────────┘
```

**Stats are computed dynamically** from the trips array:
```typescript
calculateStats() → [
  { label: 'Total Trips', value: trips.length },
  { label: 'Confirmed', value: trips.filter(t => t.status === 'confirmed').length },
  { label: 'Tourist Spots', value: trips.reduce(sum + allTouristSpots.length) },
  { label: 'Total Budget', value: `₹${totalCost / 1000}k` },
]
```

**Trip cards** click → navigate to `/trips/{tripId}`

---

## 8. Trip Planning System (Long Trips)

### 8.1 Trip Planning Form (`components/trip/TripPlanningForm.tsx` — 627 lines)

4-step modal wizard:

**Step 1 — Route:** Source city, destination city, start date, end date, travelers count  
**Step 2 — Style:** Travel style (Adventure/Relaxed/Cultural/Family), budget (Budget/Mid-range/Luxury), pace (Packed/Moderate/Relaxed)  
**Step 3 — Interests:** Multi-select checkboxes — Temples, Beaches, Food, History, Nature, Nightlife, Shopping, Art, Photography, Wildlife, Adventure Sports  
**Step 4 — Review:** Summary of all selections, "Plan My Trip" button

Submit → `POST /api/trips/plan`:
```
1. Geocode source + destination (Nominatim)
2. Fetch transport options (transportAPI → IRCTC, AviationStack, heuristics)
3. Fetch tourist spots (touristAPI → Overpass, OpenTripMap, Wikipedia)
4. Generate AI itinerary (Gemini 2.0 Flash or curated fallback)
5. Calculate costs (accommodation, food, attractions, transport)
6. Save Trip to MongoDB
7. Return tripId → redirect to /trips/{id}
```

### 8.2 Trip Details Page (`trips/[id]/page.tsx` — 550 lines)

**Header:** Source → Destination, AI summary, dates, travelers, style, budget badges  
**Buttons:** Download PDF, Save Trip  
**Map:** Collapsible TripMap with source, destination, tourist spot markers  
**Cost Breakdown:** Transport, Accommodation, Food, Attractions, Total  
**4 Tabs:**
1. **AI Itinerary** — day-by-day AI plan with VR previews
2. **Tourist Spots** — select/deselect spots (triggers classic itinerary rebuild)
3. **Transport** — filter + select transport options
4. **Classic Plan** — geo-optimized day-by-day from selected spots

### 8.3 AI Itinerary Display (`components/trip/AIItineraryDisplay.tsx` — 407 lines)

Renders the Gemini-generated itinerary:
- Expandable day cards with theme title
- Each activity shows: time, title, description, duration, cost, tips
- Google Street View thumbnail for spots with coordinates
- "View VR" button opens StreetViewVR panorama
- "Regenerate" button calls `POST /api/trips/{id}/regenerate`

---

## 9. City Rides System

**URL:** `/plan`  
**File:** `src/app/plan/page.tsx` (578 lines)

### Layout: Split-screen
```
┌───────────────┬──────────────────────────────────────────┐
│  LEFT (420px)  │  RIGHT (flexible)                       │
│               │                                          │
│  ● Source     │  [Leaflet Map with OSRM route]          │
│  | (GPS/type) │                                          │
│  ● Destination│                                          │
│               │                                          │
│  [Find Routes]│                                          │
│               │  ────────────────────────────            │
│  Results:     │  Route Details:                          │
│  🚆 Train 12m│  - Turn-by-turn steps                   │
│  🚗 Drive 18m│  - Transit leg breakdown                 │
│  🚕 Cab   19m│  - Duration, distance info               │
│  🛺 Auto  22m│                                          │
│  🚶 Walk  52m│  ────────────────────────────            │
│  🚲 Bike  15m│  [PaymentPanel Ticket]                   │
└───────────────┴──────────────────────────────────────────┘
```

### Place search
- Nominatim geocoding, 300ms debounce, limited to India (`countrycodes=in`)
- GPS location via `navigator.geolocation` → reverse geocode via `/api/reverse-geocode`
- Autocomplete dropdown with up to 5 results

### Route search
`POST /api/tripgo { fromLat, fromLng, toLat, toLng }` returns array of route options sorted by transport mode.

### Route display
Each route card shows:
- Mode icon + name + color badge
- Duration + distance + fare
- Carbon footprint (CO2 saved compared to driving)
- Traffic info (Heavy/Moderate/Light/Normal)
- "Fastest" / "Cheapest" / "Greenest" badge
- Comfort and safety rating bars

### When a route is selected
- Map draws OSRM road-snapped polyline
- Right panel shows turn-by-turn directions (for driving/walk/bike) or transit leg breakdown
- PaymentPanel appears at bottom with fare breakdown and "Book & Pay" button

---

## 10. Map & Routing Engine

### 10.1 TripMap Component (`components/trip/TripMap.tsx` — 286 lines)

**Technology:** Leaflet.js (dynamic import, no SSR) + CartoDB Voyager tiles

**Initialization sequence:**
1. 100ms delay (avoids React StrictMode race)
2. Dynamic `import('leaflet')`
3. Fix Leaflet's default marker icon CDN paths
4. Calculate center point from all markers
5. Create `L.map()` with appropriate zoom
6. Add CartoDB Voyager tile layer: `https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png`
7. Add source marker (teal `#40C9B0`, 🚀 emoji)
8. Add destination marker (orange `#C75B39`, 🎯 emoji)
9. **Fetch OSRM route** (THE KEY ACCURACY FEATURE)
10. Add tourist spot markers (📸🍽️🏨 emojis, different sizes)
11. Fit bounds with 50px padding
12. `invalidateSize()` at 300ms

### 10.2 OSRM Route Fetching

```
GET https://router.project-osrm.org/route/v1/driving/{srcLng},{srcLat};{dstLng},{dstLat}?overview=full&geometries=geojson
```

- `overview=full` → complete road geometry (no simplification)
- `geometries=geojson` → array of [lng, lat] coordinate pairs
- Response: `data.routes[0].geometry` → fed to `L.geoJSON()` for pixel-perfect rendering
- Style: dashed orange line (`#C75B39`, weight 4, dashArray '10, 8')
- **Fallback:** straight `L.polyline()` if OSRM fails

### 10.3 OSRM in API Layer (`api/tripgo/route.ts`)

Three OSRM profiles:
```
/route/v1/driving/...   → cars, cabs, autos (road network)
/route/v1/foot/...      → walking (pedestrian paths, sidewalks)
/route/v1/cycling/...   → bicycles (bike lanes + roads)
```

With `?steps=true` for turn-by-turn navigation:
```typescript
steps = leg.steps.map(s => ({
    instruction: `Turn ${s.maneuver.modifier} on ${s.name}`,
    distance: s.distance,     // meters
    duration: s.duration,     // seconds
}));
```

### 10.4 Haversine Distance Formula

Used in 5+ files for geographic calculations:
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

## 11. Mumbai Local Train Engine

**File:** `src/lib/mumbai-transit.ts` (383 lines)

### Station Database: 76 stations, 3 lines

| Line | Stations | Color | Range |
|------|----------|-------|-------|
| **Western (WR)** | 23 | Blue `#1a73e8` | Churchgate → Dahisar |
| **Central (CR)** | 19 | Red `#d93025` | CSMT → Thane |
| **Harbour (HL)** | 16 | Green `#0d904f` | CSMT → Belapur |

Each station: `{ name, lat, lng, line, index }`

### Transfers
```
Dadar:  Western ↔ Central
Kurla:  Central ↔ Harbour
CSMT:   Central ↔ Harbour
```

### Algorithm
```
User coordinates → findNearestStations() (top 4 by haversine)
For each (srcStation, dstStation) pair:
  Same line? → Direct route (walk → train → walk)
  Different line? → Transfer route (walk → train A → transfer 5 min → train B → walk)
Train time = stops × 2.5 min
Walking speed = 80 m/min
Sort by total duration, deduplicate, return top 4
```

---

## 12. Intercity Transit Engine

**File:** `src/lib/intercity-transit.ts` (266 lines)

### City Network: 12 cities with real hub coordinates
Mumbai, Pune, Delhi, Bangalore, Goa, Ahmedabad, Jaipur, Hyderabad, Chennai, Kolkata, Nagpur, Lucknow

### Connection Database: 50+ real services
Examples:
```
Mumbai → Pune:  Shatabdi Express (12027), 3h, ₹640, Daily
Mumbai → Delhi: Rajdhani Express, 16h, ₹2100, Daily
Mumbai → Goa:  Jan Shatabdi (12051), 8.5h, ₹450, Daily
```

### Multi-leg route building
```
User location → findNearestCity()
→ First-mile cab (user → hub, ₹50 + ₹6/km)
→ Check-in (flights: 90 min)
→ Main leg (train/flight/bus)
→ Last-mile cab (hub → destination)
```

---

## 13. Driver Dashboard

**URL:** `/driver`  
**File:** `src/app/driver/page.tsx` (526 lines)

### Three screens
1. **Auth** — Login/Register with vehicle details (auto/taxi/cab)
2. **Dashboard** — Go online, view stats, accept/reject rides
3. **Active Ride** — OTP verification, ride progress, completion

### GPS Tracking
`navigator.geolocation.watchPosition()` → continuous updates → `PATCH /api/driver/location`

### Ride Polling
Every 10 seconds: `GET /api/driver/rides?driverId=X&lat=Y&lng=Z`
- Filters: `status: 'pending'`, matching `vehicleType`
- Proximity: 50km radius (haversine)
- If no GPS: shows all pending rides

### Accept/Reject
`POST /api/driver/rides { rideId, driverId, action: 'accept' | 'reject' }`
- Accept: sets `driverId`, `status: 'accepted'`
- Switches to Active Ride screen with OTP entry

### OTP Entry: Custom number pad (4 digits)
`POST /api/journey/verify-otp { journeyId, legIndex, otp, driverId }`

### Completion: Client-side earnings update, return to dashboard

---

## 14. Payment System (Razorpay)

**File:** `src/components/journey/PaymentPanel.tsx` (544 lines)

### Fare rates
```
auto: ₹14/km | taxi: ₹18/km | cab: ₹20/km
train: ₹2/km  | bus: ₹1.5/km  | walk: ₹0
```

### Flow
```
1. Build legs from selected route
2. Calculate total cost (sum of leg costs)
3. User clicks "Book & Pay ₹X"
4. POST /api/journey/create → Razorpay order + OTPs
5. Load Razorpay SDK dynamically
6. Open checkout: rzp.open()
7. On success → POST /api/journey/verify-payment
   → Verify HMAC-SHA256 signature
   → Create RideRequests for driver legs
8. Start GPS tracking (30s interval)
9. Start status polling (8s interval)
10. Show journey progress + OTP + driver info
```

### Cancellation
`POST /api/journey/cancel`
- `refundAmount = totalCost - amountDeducted`
- Razorpay refund via `razorpay.payments.refund(paymentId, { amount: paise })`
- "₹X will be refunded within 5-7 working days"

---

## 15. OTP & Ride Verification

### OTP Generation
```typescript
function generateOTP(): string {
    return Math.floor(1000 + Math.random() * 9000).toString();
    // Always 4 digits: 1000-9999
}
```

Generated at journey creation for each auto/taxi/cab leg. Stored in both `ActiveJourney.legs[i].otp` and `RideRequest.otp`.

### Verification (`api/journey/verify-otp/route.ts` — 84 lines)
1. Find `RideRequest` by `journeyId + legIndex + driverId + status='accepted'`
2. Compare: `String(rideRequest.otp).trim() === String(input).trim()`
3. Fallback: check `ActiveJourney.legs[legIndex].otp`
4. On match: update both records → `status: 'in_progress'`, `otpVerified: true`

---

## 16. Geofencing & Location Tracking

**File:** `src/app/api/journey/location-update/route.ts` (173 lines)

Customer GPS updates every **30 seconds**. Server processes geofence triggers:

### Geofence Radii
| Trigger | Radius | Action |
|---|---|---|
| Near pickup (auto/taxi/cab) | 500m | Create RideRequest, notify drivers |
| Near drop (auto/taxi/cab) | 500m | Deduct payment, complete leg |
| Near station entry (train/bus) | 500m | Deduct transit fare |
| Near station exit (train/bus) | 500m | Complete transit leg |
| Walk destination | 100m | Complete walk leg |

### Auto-advance
When a leg completes: `journey.currentLegIndex += 1`  
When all legs complete: `journey.status = 'completed'`

### Events returned to client
`'driver_notified'`, `'payment_deducted'`, `'transit_payment_deducted'`, `'leg_completed'`, `'walk_completed'`, `'journey_completed'`

### ⚠️ What's NOT implemented
- **Live driver location on customer's map** — driver GPS is saved to MongoDB but not sent back through the status API or visualized on a map

---

## 17. AI Itinerary Generation

**File:** `src/services/aiTripPlanner.ts` (569 lines)

### Gemini Integration
```
Model: gemini-2.0-flash
Temperature: 0.8
Response format: application/json
Max tokens: default
```

### Prompt construction
Includes: route, dates, travelers, budget, style, pace, interests, and top 15 tourist spots with ratings and details. Strict instructions for REAL place names only.

### Curated Fallback
If no API key or Gemini fails, 4 cities have hand-curated data:
- **Mumbai**: 12 spots, 12+ restaurants across 3 budget tiers
- **Pune**: 10 spots, 12 restaurants
- **Goa**: 10 spots, 9 restaurants
- **Delhi**: 8 spots, 10 restaurants

Fallback algorithm: separate spots by best time (morning/afternoon/evening), allocate per day based on pace, interleave meals, add arrival/departure activities.

---

## 18. Tourist Spot Discovery

**File:** `src/services/api/touristAPI.ts` (436 lines)

### Three-tier discovery
```
Tier 1: OpenTripMap API (if OPENTRIPMAP_API_KEY set)
  ↓ fallback
Tier 2: Overpass API (OpenStreetMap query, 15km radius)
  ↓ if < 5 spots
Tier 3: Wikipedia Geosearch API
```

### Overpass Query
Queries tourism nodes, historic sites, parks, temples, beaches, peaks within 15km of city center. Interest-specific filters applied.

### Enrichment per spot
- **Visit time**: museum=3h, temple=1h, beach=3h, fort=2.5h
- **Entry fee**: from OSM tags or estimated
- **Best time**: morning/evening/sunset by category
- **Popularity**: rating(40%) + category(30%) + description(20%) + image(10%)

---

## 19. Transport Options

**File:** `src/services/api/transportAPI.ts` (455 lines)

### `getAllTransportOptions(source, destination, date)`
Runs in parallel:
1. `getTrainOptions()` — IRCTC RapidAPI or heuristic fallback
2. `getFlightOptions()` — AviationStack API or heuristic
3. `getBusOptions()` — heuristic (RedBus-like estimates)
4. `getMetroOptions()` — heuristic (if same city)
5. `getCarOptions()` — OSRM driving distance + fuel cost

Each option includes: mode, provider, price, duration, departure, arrival, carbon emission, details.

### Carbon footprint estimates
```
train: 14g CO2/km | bus: 27g/km | car: 120g/km | flight: 255g/km
```

---

## 20. Street View VR

**File:** `src/components/trip/StreetViewVR.tsx` (184 lines)

- Google Street View Static API thumbnail in itinerary
- Click → full `google.maps.StreetViewPanorama` (360° view)
- Search radius: 500m first, then 5km
- Fallback: satellite map embed if no panorama exists
- Requires `NEXT_PUBLIC_GOOGLE_MAPS_KEY`

---

## 21. PDF Generation

**File:** `src/app/trips/[id]/page.tsx` — `generateTripPDF()` function

Uses `jspdf` + `jspdf-autotable`:
- Title: "🌍 Trip Itinerary" (terracotta)
- Route, dates, travelers, style/pace
- AI itinerary: each day as a table (Time, Activity, Duration, Cost)
- Cost summary table
- Auto-pagination for long itineraries
- Filename: `trip-{source}-to-{destination}.pdf`

---

## 22. All API Routes (26 Endpoints)

| Method | Path | File | Purpose |
|---|---|---|---|
| GET/POST | `/api/auth/[...nextauth]` | `auth/[...nextauth]/route.ts` | NextAuth (Google, GitHub, Creds) |
| POST | `/api/auth/signup` | `auth/signup/route.ts` | Customer registration |
| POST | `/api/driver/auth` | `driver/auth/route.ts` | Driver login/register |
| PATCH | `/api/driver/location` | `driver/location/route.ts` | Driver GPS update |
| GET/POST | `/api/driver/rides` | `driver/rides/route.ts` | Get nearby / accept/reject rides |
| POST | `/api/journey/create` | `journey/create/route.ts` | Create journey + Razorpay order |
| POST | `/api/journey/verify-payment` | `journey/verify-payment/route.ts` | Verify payment + create rides |
| POST | `/api/journey/verify-otp` | `journey/verify-otp/route.ts` | Driver verifies OTP |
| POST | `/api/journey/location-update` | `journey/location-update/route.ts` | Geofence processing |
| GET | `/api/journey/status` | `journey/status/route.ts` | Poll journey + driver info |
| POST | `/api/journey/cancel` | `journey/cancel/route.ts` | Cancel + Razorpay refund |
| POST | `/api/tripgo` | `tripgo/route.ts` | Multi-modal routing (OSRM + transit) |
| GET | `/api/reverse-geocode` | `reverse-geocode/route.ts` | Nominatim reverse geocoding |
| — | `/api/rides` | `rides/route.ts` | Ride request handling |
| — | `/api/tourist-spots` | `tourist-spots/route.ts` | Tourist spots API proxy |
| — | `/api/transport/distance` | `transport/distance/route.ts` | Distance calculation |
| — | `/api/transport/flights` | `transport/flights/route.ts` | Flight options |
| — | `/api/transport/trains` | `transport/trains/route.ts` | Train options |
| POST | `/api/trips/plan` | `trips/plan/route.ts` | Full trip planning with AI |
| GET | `/api/trips/fetch` | `trips/fetch/route.ts` | Get user's trips list |
| GET | `/api/trips/[id]` | `trips/[id]/route.ts` | Get single trip details |
| POST | `/api/trips/[id]/save` | `trips/[id]/save/route.ts` | Save trip |
| POST | `/api/trips/[id]/spots` | `trips/[id]/spots/route.ts` | Toggle tourist spot selection |
| POST/DELETE | `/api/trips/[id]/transport` | `trips/[id]/transport/route.ts` | Select/deselect transport |
| POST | `/api/trips/[id]/regenerate` | `trips/[id]/regenerate/route.ts` | Regenerate AI itinerary |
| — | `/api/user` | `user/route.ts` | User profile |

---

## 23. Environment Variables

| Variable | Required | Purpose |
|---|---|---|
| `MONGODB_URI` | ✅ | MongoDB Atlas connection string |
| `NEXTAUTH_SECRET` | ✅ | JWT signing secret |
| `NEXTAUTH_URL` | ✅ | Base URL (`http://localhost:3000`) |
| `RAZORPAY_KEY_ID` | ✅ | Razorpay test key |
| `RAZORPAY_KEY_SECRET` | ✅ | Razorpay secret |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | ✅ | Client-side Razorpay key |
| `OPENROUTE_API_KEY` | Optional | OpenRouteService enhanced routing |
| `RAPIDAPI_KEY` | Optional | IRCTC train data |
| `AVIATIONSTACK_API_KEY` | Optional | Flight data |
| `OPENTRIPMAP_API_KEY` | Optional | Tourist spot details |
| `TRIPGO_API_KEY` | Optional | TripGo routing |
| `GOOGLE_CLIENT_ID` | Optional | Google OAuth |
| `GOOGLE_CLIENT_SECRET` | Optional | Google OAuth |
| `GITHUB_CLIENT_ID` | Optional | GitHub OAuth |
| `GITHUB_CLIENT_SECRET` | Optional | GitHub OAuth |
| `GEMINI_API_KEY` | Optional | AI itinerary (Gemini 2.0 Flash) |
| `NEXT_PUBLIC_GOOGLE_MAPS_KEY` | Optional | Street View VR |

---

## 24. What's Implemented vs. What's Not

### ✅ Fully Implemented
| Feature | Status |
|---|---|
| Customer auth (NextAuth + OAuth) | ✅ Working |
| Driver auth (JWT custom) | ✅ Working |
| Landing page (Hero, Features, HowItWorks, CTA) | ✅ Working |
| User dashboard with trip stats | ✅ Working |
| Trip planning 4-step wizard | ✅ Working |
| AI itinerary generation (Gemini + fallback) | ✅ Working |
| Tourist spot discovery (Overpass + Wikipedia) | ✅ Working |
| Transport option aggregation | ✅ Working |
| OSRM road-snapped map routing | ✅ Working |
| Mumbai local train routing (76 stations) | ✅ Working |
| Intercity transit routing (12 cities) | ✅ Working |
| City rides multi-modal routing | ✅ Working |
| Traffic simulation by time of day | ✅ Working |
| Fare estimation (auto/taxi/cab/drive) | ✅ Working |
| Razorpay payment integration | ✅ Working |
| OTP generation and verification | ✅ Working |
| Driver ride request polling | ✅ Working |
| Driver accept/reject rides | ✅ Working |
| Geofence-based leg completion | ✅ Working |
| Per-leg payment deduction | ✅ Working |
| Journey cancellation + refund | ✅ Working |
| Customer status polling for driver info | ✅ Working |
| 360° Street View VR previews | ✅ Working |
| PDF itinerary export | ✅ Working |
| Smart itinerary (geo-proximity ordering) | ✅ Working |
| AI itinerary regeneration | ✅ Working |
| Cost breakdown (transport/food/accommodation/attractions) | ✅ Working |
| Responsive design (mobile + desktop) | ✅ Working |

### ❌ Not Implemented / Gaps
| Feature | Status | Detail |
|---|---|---|
| **Live driver location on customer map** | ❌ Missing | Driver GPS is saved to DB but `/api/journey/status` doesn't return `currentLocation`, and no map component exists in `PaymentPanel` |
| **Real-time WebSocket/SSE updates** | ❌ Missing | Both customer and driver use polling (8s/10s intervals) instead of real-time push |
| **GTFS integration** | ❌ Missing | Train timing is heuristic (stops × 2.5 min), not real schedule data |
| **Voice input** | ❌ Missing | Landing page mentions "Voice-First Planning" but no speech recognition implemented |
| **Group trip collaboration** | ❌ Missing | Features page mentions it but no multi-user trip editing exists |
| **Weather integration** | ❌ Missing | No weather API calls despite marketing copy mentioning it |
| **Adaptive learning** | ❌ Missing | No ML/recommendation engine |
| **Driver earnings persistence** | ❌ Missing | Earnings tracked only in client React state, not saved to Driver model |
| **Ride request expiry** | ❌ Missing | No TTL on pending ride requests |
| **Google/GitHub OAuth** | ⚠️ Partial | UI buttons exist but env vars for OAuth client IDs may not be configured |
| **About/Contact/Features pages** | ⚠️ Exists | Pages exist but content may be placeholder |
| **Forgot password flow** | ❌ Missing | Login links to `/forgot-password` but no page/API exists |
| **Driver location returned to customer** | ❌ Missing | Status API queries driver but only returns name/phone/vehicle — not coordinates |

---

*Document generated: 2026-04-26 | Covers every source file in the Astra project at commit HEAD*
