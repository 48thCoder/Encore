# Encore

Encore is a ticket booking app built as a test-driven assessment. Customers can discover upcoming events, choose a ticket count, see the total and cancel before the start. Administrators manage events and release additional seats.

![Encore showing upcoming events](docs/discover.png)

## Stack

| Part | Implementation |
| --- | --- |
| Web | React, TypeScript, HTML, Tailwind CSS and Vite |
| API | Node.js with Express 5 and the official MongoDB driver |
| Storage | MongoDB Community, with on-disk data and multi-document transactions |
| Operations | Python and PyMongo for the local database, example events and administrator promotion |
| Tests | Node test runner, Python unittest and Playwright with Chrome |

## Local setup

Use Node.js 24.14 or newer, npm, Python 3.11 or newer and MongoDB Community. This build was tested with Node 26.12.1, Python 3.12.16 and MongoDB 8.0.17. Chrome is used only for browser tests. Run the commands from the repository root.

If you received a Git bundle, clone it first. Replace the example filename with the one you received.

```sh
git clone event-ticket-booking.bundle encore
cd encore
```

### 1. Install project dependencies

On Windows with PowerShell, run

```powershell
npm ci
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

On macOS or Linux, run

```sh
npm ci
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
```

The commands below use the Windows interpreter path. Substitute `.venv/bin/python` on macOS or Linux.

### 2. Start MongoDB

Install the MongoDB Community server for your platform or put the extracted `mongod` executable in `.tools/bin/` under the repository. On Windows, the expected path is `.tools/bin/mongod.exe`. A Windows service is unnecessary. For a fresh Windows x64 checkout, the following PowerShell commands fetch the [tested MongoDB Community archive](https://fastdl.mongodb.org/windows/mongodb-windows-x86_64-8.0.17.zip) and check its SHA-256 before extracting the binary.

```powershell
New-Item -ItemType Directory -Force .tools | Out-Null
curl.exe -fL https://fastdl.mongodb.org/windows/mongodb-windows-x86_64-8.0.17.zip -o .tools/mongo.zip
if ((Get-FileHash .tools/mongo.zip).Hash -ne '39f0b72797f73e0909da3b454739d0f86bfcd5df436509f43d3df1aeeafc30e3') {
  throw 'Archive checksum mismatch'
}
tar.exe -xf .tools/mongo.zip -C .tools --strip-components=1 mongodb-win32-x86_64-windows-8.0.17/bin/mongod.exe
```

In the first terminal, start the local database and leave it running.

```powershell
.\.venv\Scripts\python.exe tools/manage.py db
```

Wait for **MongoDB ready**. The Python command starts a single-node replica set named `encore` at `127.0.0.1:27018`. The database files live in `data/db`. Stop it using Ctrl+C and rerun the same command to start it again. This loopback-only configuration is for local development.

If you already have a transaction-capable MongoDB replica set, skip the local server command. Set `MONGODB_URI` to its connection string and `DB_NAME` to your application's database name in each terminal. By default these are `mongodb://127.0.0.1:27018/?replicaSet=encore` and `encore`. Use a dedicated development instance for testing. A standalone server cannot run the booking transactions.

### 3. Run the app

In a second terminal, seed the optional seven events and start both the Express API and Vite frontend.

```powershell
.\.venv\Scripts\python.exe tools/manage.py seed
npm run dev
```

Open [Encore at 127.0.0.1:4317](http://127.0.0.1:4317) and choose **Create account**. The seed command adds missing event codes only. Running it again preserves existing prices, schedules and seats. It creates no users. Set the `PORT` environment variable before startup to use a different port.

For a local production build, stop the development server, then run

```sh
npm run build
npm start
```

The build type-checks the server, client and tests before bundling the React application into `dist/`. Express serves the compiled frontend and the API together.

### 4. Enable administrator access

Register normally. From another terminal, promote your existing account using its email address.

```powershell
.\.venv\Scripts\python.exe tools/manage.py admin you@example.com
```

Sign out and sign back in. Open **Manage** to create, edit or delete an event or add seats. Access is checked against the stored user on every protected API request. Public registration always creates a regular user.

## Screens in action

| Sign in | Select tickets |
| --- | --- |
| ![Login form](docs/login.png) | ![Two tickets and the total](docs/booking.png) |

![Confirmed booking and cancellation control](docs/history.png)

| Mobile discovery | Mobile administration |
| --- | --- |
| <img src="docs/mobile.png" alt="Mobile catalogue" width="300"> | <img src="docs/manage.png" alt="Mobile event manager" width="300"> |

## API

All routes accept and return JSON. Registration and login return `{ user, token }`. Send `Authorization: Bearer <token>` for all other routes. Passwords must be 8–256 characters. The server salts and hashes passwords with scrypt. Each login issues a random bearer token. MongoDB stores the SHA-256 digest and an expiry timestamp. The browser uses session storage. Sign-out clears that tab's token. Server-side expiry is 24 hours after issue.

| Method | Path | Access | Body or result |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | Public | `name`, `email`, `password` |
| POST | `/api/auth/login` | Public | `email`, `password` |
| GET | `/api/events` | Signed in | All upcoming events in chronological order, including sold-out events |
| GET | `/api/events/search` | Signed in | Combine `name`, `venue`, `category`, `from`, `to`, `minPrice` and `maxPrice` |
| POST | `/api/events` | Admin | Create an event using the fields below |
| PUT | `/api/events/:id` | Admin | Update one or more event fields |
| DELETE | `/api/events/:id` | Admin | Remove an event from sale |
| POST | `/api/events/:id/add-seats` | Admin | `{"seats":50}` |
| POST | `/api/events/:id/book` | Signed in | `{"tickets":2}` returns a confirmed booking |
| GET | `/api/bookings/me` | Signed in | The caller's bookings, newest first |
| POST | `/api/bookings/:id/cancel` | Booking owner | Cancel a confirmed booking before the start |

An example event request follows.

```json
{
  "eventCode": "LIVE-42",
  "name": "Acoustic Evening",
  "venue": "The Courtyard, Pune",
  "category": "Music",
  "startsAt": "2030-08-24T18:30:00+05:30",
  "ticketPrice": 499.50,
  "seatsAvailable": 120
}
```

A successful creation returns HTTP 201 with the generated `id`. Errors return `{"error":"…"}` with 400 for invalid fields, 401 for invalid authentication, 403 for insufficient permissions, 404 for missing records or 409 for conflicts such as a duplicate code, insufficient inventory or a second cancellation.

### Design decisions

- Event codes are trimmed, uppercased and protected by a unique index. Deleted events are archived so booking history and the original code survive. Existing bookings retain their status and the normal cancellation deadline.
- Name and venue use literal, case-insensitive substring matches. Category uses exact case-insensitive matching. Ranges are inclusive. Date-only API bounds cover whole UTC days. The UI sends local day boundaries as UTC instants and displays times in the browser's time zone.
- The currency is INR. Prices use integer paise internally and rupees in the API. Booking records retain the original price and total even after a price edit. Input limits are ₹10,000,000 per ticket and 1,000,000 seats per event.
- A purchase updates inventory and inserts the booking in one transaction. A cancellation checks ownership and status, restores seats and marks the booking cancelled in one transaction. MongoDB retries conflicting writes, rechecking all conditions before commit. The exact start instant closes booking and cancellation.
- No payment gateway is involved. A successful booking immediately confirms the requested quantity.

## Testing

With the local replica set running, run

```powershell
npm test
npm run coverage
.\.venv\Scripts\python.exe -m unittest -v tools.test_manage
npm run build
npm run test:ui
```

The API suite uses real HTTP requests and independent databases. The Python tests use local port 27018 for seeding and promotion and test server identity checks with mocks. Playwright starts a separate Express server on port 4178 and seeds its own temporary database. The tests clean up their generated databases. They need permission to create and drop those databases.

The browser suite defaults to installed Chrome. For bundled Chromium, run `npx playwright install chromium` and set `BROWSER_CHANNEL=chromium`. Set `PYTHON` to override the virtual environment interpreter, `CAPTURE=1` to regenerate screenshots or `TEST_DEV=1` to exercise Vite middleware. See the [test report](docs/test-report.md) for measured results.

## My AI Usage

OpenAI Codex read the assessment, designed the test cases and generated the application, original SVG illustrations, database tools, tests and documentation. Codex also used review, artwork and Python coding agents. The Git history credits Codex on assisted commits. The [prompts directory](prompts/) contains the visible conversation records captured for this task.

The work started with failing HTTP tests. When the requested stack changed, Codex adapted the persistence tests to MongoDB before replacing the SQLite implementation. Subsequent tests covered event permissions, concurrent purchases, cancellations and browser interactions. Codex ran the tests, inspected screenshots and checked the local server after a database restart.

AI accelerated the first implementation and made it inexpensive to try edge cases. Its initial choices still needed verification. The production browser tests passed while development mode failed to serve the page because Vite resolved paths relative to a different root. Running both modes exposed that gap. Testing concurrent requests against real MongoDB also gave stronger evidence for the inventory rules than reviewing generated code alone.
