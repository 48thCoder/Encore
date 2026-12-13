# Encore test report

Run on 13 December 2026 on Windows x64 with Node 26.12.1, Python 3.12.16, MongoDB Community 8.0.17 and Playwright 1.56.1 using Chrome.

**21 distinct tests passed.** The four browser tests passed a second time in development mode. The build passed TypeScript checking and Vite bundling.

| Suite | Passed | Failed |
| --- | ---: | ---: |
| Node HTTP integration | 13 | 0 |
| Python management | 4 | 0 |
| Chrome end to end | 4 | 0 |

## Server coverage and HTTP results

The Node coverage runner measured **99.20% lines, 98.29% branches and 100% functions** for server modules loaded by the API tests. This excludes the server entry point, frontend and Python code. The HTTP suite used a separate MongoDB database for each test. The start time tests used a controlled clock.

Run `npm run coverage` while MongoDB is available.

```text
✔ register and log in with normalized email, persistent credentials and distinct tokens (4599.8372ms)
✔ reject malformed registration, duplicate accounts and invalid credentials (1562.6893ms)
✔ all event and booking routes demand an active token (706.1361ms)
✔ the API returns JSON for malformed input and unknown routes (557.9916ms)
✔ record the owner, booking time, count and price at purchase, even if the event changes or is archived (5583.3417ms)
✔ invalid ticket counts and insufficient seats never change seats or create a booking (1420.4964ms)
✔ only the owner may cancel once and recover exactly their seats (1038.838ms)
✔ at and after the event start neither booking nor cancellation is possible (807.4115ms)
✔ racing buyers cannot oversell the last seat and racing cancellations return it once (911.7185ms)
✔ only admins may create, edit, add seats or delete (5577.7695ms)
✔ reject duplicate codes on insert and update without partial changes (1278.8624ms)
✔ invalid details and invalid additions never change inventory (1268.441ms)
✔ search combines literal name, venue, category, inclusive date and price filters for upcoming events (934.2667ms)
ℹ tests 13
ℹ suites 0
ℹ pass 13
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 12239.0355
ℹ start of coverage report
ℹ ---------------------------------------------------------------
ℹ file           | line % | branch % | funcs % | uncovered lines
ℹ ---------------------------------------------------------------
ℹ server         |        |          |         |
ℹ  app.ts        | 100.00 |   100.00 |  100.00 |
ℹ  auth.ts       | 100.00 |    96.97 |  100.00 |
ℹ  bookings.ts   | 100.00 |   100.00 |  100.00 |
ℹ  database.ts   |  85.00 |    50.00 |  100.00 | 17-19
ℹ  errors.ts     | 100.00 |   100.00 |  100.00 |
ℹ  events.ts     | 100.00 |   100.00 |  100.00 |
ℹ  validation.ts | 100.00 |   100.00 |  100.00 |
ℹ ---------------------------------------------------------------
ℹ all files      |  99.20 |    98.29 |  100.00 |
ℹ ---------------------------------------------------------------
ℹ end of coverage report
```

## Python management

Run `python -m unittest -v tools.test_manage` with the project interpreter. Promotion and seed tests used MongoDB on disk. The replica set initialization tests simulated the MongoDB admin commands.

A separate startup check found seven events in the seeded local database, gracefully shut down the project server and restarted it using `tools/manage.py db`. The same seven events were available after restart.

```text
test_never_initialize_another_process_or_an_existing_replica_set (tools.test_manage.LocalServerTests.test_never_initialize_another_process_or_an_existing_replica_set) ... ok
test_new_instance_is_initialized_on_loopback (tools.test_manage.LocalServerTests.test_new_instance_is_initialized_on_loopback) ... ok
test_admin_promotes_only_the_named_registered_user (tools.test_manage.ManagementTests.test_admin_promotes_only_the_named_registered_user) ... ok
test_seed_is_upcoming_unique_and_preserves_live_changes (tools.test_manage.ManagementTests.test_seed_is_upcoming_unique_and_preserves_live_changes) ... ok

----------------------------------------------------------------------
Ran 4 tests in 8.055s

OK
```

## Production browser run

Run `npm run build` followed by `npm run test:ui`. The main desktop viewport was 1440 × 1000 and the mobile viewport was 390 × 844. The login test also checked 1024 × 600, 1366 × 650, 1440 × 900 and 1920 × 1080. The [screenshots](../README.md#screens-in-action) came from the production build.

```text
Running 4 tests using 1 worker


  ok 1 tests\ui.spec.ts:53:1 › login artwork and form fit the viewport on laptops and desktops (1.9s)
  ok 2 tests\ui.spec.ts:75:1 › discover, search, book two tickets, then cancel and restore the seats (6.0s)

  ok 3 tests\ui.spec.ts:122:1 › login after promotion and manage events on a narrow screen (3.7s)
  ok 4 tests\ui.spec.ts:179:1 › an open catalogue disables booking when the featured event starts (2.7s)

  4 passed (21.8s)
```

## Development browser rerun

Set `TEST_DEV=1` and run `npm run test:ui` to use the Vite middleware. This run also checked that two local development instances can coexist.

```text
Running 4 tests using 1 worker


  ok 1 tests\ui.spec.ts:53:1 › login artwork and form fit the viewport on laptops and desktops (1.9s)
  ok 2 tests\ui.spec.ts:75:1 › discover, search, book two tickets, then cancel and restore the seats (4.0s)

  ok 3 tests\ui.spec.ts:122:1 › login after promotion and manage events on a narrow screen (3.9s)
  ok 4 tests\ui.spec.ts:179:1 › an open catalogue disables booking when the featured event starts (2.7s)

  4 passed (21.2s)
```
