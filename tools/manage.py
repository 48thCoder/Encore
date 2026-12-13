"""Local MongoDB, example events and administrator setup for Encore."""

import argparse
import os
import shutil
import subprocess
import sys
from datetime import UTC, datetime, timedelta, timezone
from pathlib import Path

from pymongo import MongoClient
from pymongo.errors import PyMongoError

ROOT = Path(__file__).resolve().parents[1]
HOST = "127.0.0.1:27018"
LOCAL = f"mongodb://{HOST}/?replicaSet=encore"
IST = timezone(timedelta(hours=5, minutes=30))

# Code, name, category, venue, days ahead, local hour, price in rupees, seats.
EVENTS = [
    ("JAZZ-01", "Sunset Sessions", "Music", "The Piano Man, Delhi", 3, 18, 999, 48),
    ("LAUGH-02", "Off Script", "Comedy", "The Habitat, Mumbai", 5, 20, 499, 8),
    ("COURT-03", "Bengaluru Open", "Sports", "KSLTA Stadium, Bengaluru", 7, 16, 799, 120),
    ("AMP-04", "Indie After Hours", "Music", "Hard Rock Cafe, Pune", 9, 19, 1299, 65),
    ("STAGE-05", "The Last Act", "Theatre", "Prithvi Theatre, Mumbai", 12, 18, 599, 0),
    ("CLAY-06", "Clay & Coffee", "Workshop", "Clay Station, Bengaluru", 15, 11, 1499, 16),
    ("DESIGN-07", "Design Assembly", "Conference", "HICC, Hyderabad", 21, 10, 2499, 240),
]


def seed(db):
    db.events.create_index("eventCode", unique=True)
    today = datetime.now(IST).replace(minute=0, second=0, microsecond=0)
    added = 0
    for code, name, category, venue, days, hour, rupees, seats in EVENTS:
        start = today.replace(hour=hour) + timedelta(days=days)
        result = db.events.update_one(
            {"eventCode": code},
            {"$setOnInsert": {
                "name": name, "category": category, "venue": venue,
                "startsAt": start.astimezone(UTC), "pricePaise": rupees * 100,
                "seatsAvailable": seats,
            }},
            upsert=True,
        )
        added += int(result.upserted_id is not None)
    print(f"Added {added} events. Existing events were left unchanged.")


def promote(db, email):
    result = db.users.update_one(
        {"email": email.strip().lower()}, {"$set": {"role": "admin"}}
    )
    if not result.matched_count:
        raise RuntimeError("No matching account. Register that email in Encore first.")
    print("Admin access enabled. Sign out and back in to see the admin controls.")


def initialize_local(admin, pid):
    # Another process may already own the port. Never reconfigure it.
    if admin.command("serverStatus")["pid"] != pid:
        raise RuntimeError(f"Another MongoDB process is using {HOST}.")
    hello = admin.command("hello")
    if hello.get("setName") == "encore":
        return
    if hello.get("setName") or not hello.get("isreplicaset"):
        raise RuntimeError("Unexpected MongoDB configuration. Check data/db.")
    admin.command("replSetInitiate", {
        "_id": "encore", "members": [{"_id": 0, "host": HOST}],
    })


def start_local():
    binary = "mongod.exe" if os.name == "nt" else "mongod"
    bundled = ROOT / ".tools" / "bin" / binary
    executable = bundled if bundled.is_file() else shutil.which("mongod")
    if not executable:
        raise RuntimeError("Place mongod in .tools/bin or add it to PATH.")
    data = ROOT / "data"
    (data / "db").mkdir(parents=True, exist_ok=True)
    command = [
        executable, "--dbpath", data / "db", "--logpath", data / "mongod.log",
        "--logappend", "--bind_ip", "127.0.0.1", "--port", "27018",
        "--replSet", "encore", "--oplogSize", "64", "--wiredTigerCacheSizeGB", "0.25",
    ]
    process = subprocess.Popen(command)
    try:
        with MongoClient(f"mongodb://{HOST}/?directConnection=true", serverSelectionTimeoutMS=20000) as client:
            initialize_local(client.admin, process.pid)
        with MongoClient(LOCAL, serverSelectionTimeoutMS=20000) as client:
            client.admin.command("ping")
        print(f"MongoDB ready at {HOST}. Press Ctrl+C to stop.", flush=True)
        while process.poll() is None:
            try:
                process.wait(timeout=1)
            except subprocess.TimeoutExpired:
                continue
        if process.returncode:
            raise RuntimeError("MongoDB exited. Check data/mongod.log.")
    except KeyboardInterrupt:
        # The foreground mongod receives the same Ctrl+C and flushes its journal.
        print("Stopping MongoDB...")
        process.wait(timeout=30)
    finally:
        if process.poll() is None:
            process.terminate()
            process.wait()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("db", help="Run the local MongoDB replica set")
    commands.add_parser("seed", help="Insert missing example events")
    commands.add_parser("admin", help="Promote a registered user").add_argument("email")
    args = parser.parse_args()
    if args.command == "db":
        start_local()
        return
    with MongoClient(os.getenv("MONGODB_URI") or LOCAL, serverSelectionTimeoutMS=5000) as client:
        db = client[os.getenv("DB_NAME") or "encore"]
        if args.command == "seed":
            seed(db)
        else:
            promote(db, args.email)


if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, OSError, PyMongoError) as error:
        sys.exit(str(error))
