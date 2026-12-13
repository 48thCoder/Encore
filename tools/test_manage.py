"""Run with python -m unittest tools.test_manage while local mongod is running."""

import os
import subprocess
import sys
import unittest
from datetime import UTC, datetime
from pathlib import Path
from unittest.mock import Mock
from uuid import uuid4

from pymongo import MongoClient

LOCAL = "mongodb://127.0.0.1:27018/?replicaSet=encore"


class ManagementTests(unittest.TestCase):
    def setUp(self):
        client = MongoClient(LOCAL, tz_aware=True, serverSelectionTimeoutMS=5000)
        self.addCleanup(client.close)
        client.admin.command("ping")
        self.db = client["encore_test_" + uuid4().hex]
        self.addCleanup(client.drop_database, self.db.name)

    def run_cli(self, *args, expected=0):
        result = subprocess.run(
            [sys.executable, "-B", Path(__file__).with_name("manage.py"), *args],
            env={**os.environ, "MONGODB_URI": LOCAL, "DB_NAME": self.db.name},
            capture_output=True, text=True, timeout=20,
        )
        self.assertEqual(result.returncode, expected, result.stderr)
        return result

    def test_seed_is_upcoming_unique_and_preserves_live_changes(self):
        self.run_cli("seed")
        events = list(self.db.events.find().sort("startsAt"))
        self.assertEqual(len(events), 7)
        self.assertEqual(len({event["eventCode"] for event in events}), 7)
        self.assertEqual(events[0]["eventCode"], "JAZZ-01")
        self.assertEqual(events[0]["name"], "Sunset Sessions")
        self.assertEqual(sum(e["seatsAvailable"] == 0 for e in events), 1)
        for event in events:
            self.assertGreater(event["startsAt"], datetime.now(UTC))
            self.assertIsInstance(event["pricePaise"], int)
            self.assertGreater(event["pricePaise"], 0)
            self.assertGreaterEqual(event["seatsAvailable"], 0)
            self.assertTrue(event["category"] and event["venue"])
        self.db.events.update_one({"eventCode": "JAZZ-01"}, {"$inc": {"seatsAvailable": -1}})
        events[0]["seatsAvailable"] -= 1
        self.run_cli("seed")
        self.assertEqual(list(self.db.events.find().sort("startsAt")), events)

    def test_admin_promotes_only_the_named_registered_user(self):
        self.db.users.insert_many([
            {"email": "jo@example.org", "role": "user"},
            {"email": "lee@example.org", "role": "user"},
        ])
        self.run_cli("admin", " JO@EXAMPLE.ORG ")
        self.run_cli("admin", "jo@example.org")
        self.run_cli("admin", "missing@example.org", expected=1)
        self.assertEqual(self.db.users.count_documents({}), 2)
        self.assertEqual(self.db.users.find_one({"email": "jo@example.org"})["role"], "admin")
        self.assertEqual(self.db.users.find_one({"email": "lee@example.org"})["role"], "user")


class LocalServerTests(unittest.TestCase):
    def test_never_initialize_another_process_or_an_existing_replica_set(self):
        from tools.manage import initialize_local

        admin = Mock()
        admin.command.side_effect = [{"pid": 42}, {"setName": "encore"}]
        initialize_local(admin, 42)
        self.assertEqual(admin.command.call_count, 2)
        admin.command.side_effect = [{"pid": 99}]
        with self.assertRaises(RuntimeError):
            initialize_local(admin, 42)

    def test_new_instance_is_initialized_on_loopback(self):
        from tools.manage import initialize_local

        admin = Mock()
        admin.command.side_effect = [{"pid": 42}, {"isreplicaset": True}, {"ok": 1}]
        initialize_local(admin, 42)
        admin.command.assert_called_with("replSetInitiate", {
            "_id": "encore", "members": [{"_id": 0, "host": "127.0.0.1:27018"}],
        })
