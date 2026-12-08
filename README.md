# Voyara: full stack travel booking platform

HTML, CSS and vanilla JavaScript on the front, Node.js + Express REST API behind it, MySQL for data.

## Features
- Animated landing page: photo slideshow, split-flap departures board, parallax, 3D card tilt, mood rail, world map
- Search, filter, sort and pagination
- Sign up and sign in (bcrypt hashing, JWT in an HttpOnly cookie, user and admin roles)
- Booking with live seat availability, shown as a boarding pass; change, cancel, remove
- Reviews and wishlist
- Admin dashboard: revenue statistics, trip CRUD, booking management
- Four external APIs: Open-Meteo (weather), ExchangeRate-API (currency), Wikipedia (photos), OpenStreetMap (maps)

## Run it
You need Node.js 20+ and MySQL 8 (MySQL Installer, XAMPP or Docker).

    npm install
    cp .env.example .env        (Windows: copy .env.example .env)

Open `.env`, then set `DB_PASSWORD` (your MySQL password; empty on a default XAMPP),
`JWT_SECRET` (any 32+ characters) and `ADMIN_PASSWORD`. Then:

    npm run db:setup
    npm start

Open http://localhost:3000. Sign in with `ADMIN_EMAIL` / `ADMIN_PASSWORD` to see the Admin page.
`npm test` runs the API tests. `npm run db:reset` wipes and re-creates the database.
With Docker: `docker compose up -d`, wait about 30 seconds, then `npm run db:setup`.

Photos, weather, rates and maps need an internet connection. Without it you see generated artwork
and a short "unavailable" message. To use your own photo, paste an https link in Admin > Edit.

## Structure
    public/            frontend (ES modules, no framework)
    server/routes/     REST endpoints
    server/services/   booking rules, external APIs
    server/middleware/ authentication and error handling
    database/          schema, seed data, setup script
    tests/             end-to-end API tests

## API
| Method | Endpoint | Who |
|---|---|---|
| POST | /api/auth/register, /login, /logout | anyone |
| GET | /api/destinations, /:id, /:id/weather, /:id/availability, /:id/reviews | anyone |
| POST, PUT, DELETE | /api/destinations, /:id | admin |
| GET, POST, PUT, DELETE | /api/bookings, /:id | signed in, own data |
| PATCH | /api/bookings/:id/cancel | owner |
| PUT | /api/destinations/:id/reviews | signed in |
| DELETE | /api/reviews/:id | author or admin |
| GET, PUT, DELETE | /api/wishlist, /:id | signed in |
| GET, PATCH | /api/admin/stats, /bookings, /bookings/:id | admin |

## Interview preparation
**How do you stop two people booking the last seat?**
A transaction locks the trip row with `SELECT ... FOR UPDATE`, counts booked seats, then inserts.
See `server/services/bookings.js`. A test fires 8 requests at once.

**How do you prevent SQL injection?** Values go through `?` placeholders. Sort order comes from a fixed list.

**And XSS?** The `html` template function in `public/js/ui.js` escapes every value, and Helmet sets a Content Security Policy.

**Why a cookie and not localStorage for the token?** JavaScript cannot read an HttpOnly cookie. `SameSite=Strict` limits CSRF.

**Why is the price calculated on the server?** Anything sent by the browser can be edited.

**What happens if you delete a trip that has bookings?** It is archived, so booking history survives.

**What would you improve next?** Payments in test mode, email confirmations, image uploads, Redis caching, deployment.

## Note
Demo project. Trips and prices are sample data; no real bookings or payments happen.
