import hashlib
import json
import sys
import unittest
from pathlib import Path
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[2]
ARCHITECTURE = ROOT / "docs" / "architecture"
sys.path.insert(0, str(ARCHITECTURE))

from render import DEMO_VIEW, DRAWN, FROZEN_SHA256, FROZEN_VIEW, GLOBAL_VIEW
from schema import physical_tables, physical_views


class DiagramTests(unittest.TestCase):
    def test_mld_applies_schema_moves_and_additions(self):
        migrations = {path.name: path.read_text(encoding="utf-8")
                      for path in sorted((ROOT / "db/migrations").glob("*.sql"))}
        tables = physical_tables(migrations)
        self.assertIn("global_role", tables["identity.users"][0])
        self.assertIn("disabled_at", tables["identity.users"][0])
        self.assertNotIn("last_seq", tables["groups.conversations"][0])
        self.assertEqual(tables["realtime.events"][1], {"stream_id", "seq"})
        self.assertEqual(tables["realtime.events"][3], [(("stream_id",), "realtime.streams", ("id",))])
        self.assertEqual(tables["messaging.messages"][3], [])
        self.assertIn("attached_at", tables["files.files"][0])
        self.assertIn("first_media_route", tables["calls.calls"][0])
        self.assertEqual(tables["operations.restart_gate"][1], {"singleton"})
        self.assertNotIn("public.attachments", tables)
        self.assertEqual({key for key, _ in physical_views(migrations, "")},
                         {"12-donnees-chat", "13-donnees-media"})

    def test_offline_reader_has_every_diagram_and_preserves_archives(self):
        data = (ARCHITECTURE / "lecteur.js").read_text(encoding="utf-8")
        reader = json.loads(data.removeprefix("const architecture = ").rstrip().removesuffix(";"))
        catalogue = json.loads((ARCHITECTURE / "vues.json").read_text(encoding="utf-8"))
        self.assertEqual(reader["views"], catalogue)
        views = {view["id"]: view for level in catalogue for view in (level, *level["details"])}
        svg = ARCHITECTURE / "svg"
        self.assertEqual(set(views), {path.stem for path in svg.glob("*.svg")})
        current = {GLOBAL_VIEW, DEMO_VIEW, FROZEN_VIEW, *DRAWN}
        self.assertLessEqual(set(reader["pending"]), set(views) - current)
        self.assertTrue(views[DEMO_VIEW]["archive"])
        self.assertTrue(views[FROZEN_VIEW]["archive"])
        self.assertEqual(hashlib.sha256((svg / f"{FROZEN_VIEW}.svg").read_bytes()).hexdigest(), FROZEN_SHA256)
        for key in current - {FROZEN_VIEW}:
            root = ElementTree.parse(svg / f"{key}.svg").getroot()
            for node in root.iter():
                href = node.get("href", "")
                self.assertTrue(not href or href.startswith(("data:", "#")), (key, href[:80]))


if __name__ == "__main__":
    unittest.main()
