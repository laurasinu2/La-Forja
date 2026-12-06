"""Keep the original rollback engine separate from the candidate runtime."""
from pathlib import Path
import hashlib
import unittest
ROOT = Path(__file__).resolve().parents[1]
# Git blob hashes of the previously shipped legacy scripts, not reconstructed copies.
ORIGINAL = {
    "app.js": "45ac73580531cc09540836caca3685df0bd8b7ce",
    "atlas.js": "2ab1a5977218029c5b2ad046ff54aa1cf3816adf",
    "diary.js": "a9ddfa5be3457965e10fcd8298d56301f544cbcc",
    "history.js": "f6ceb42e7f191c41fdf995233ef706fbc37fbb26",
    "workspace.js": "676a2dd25fa0c013b5e2ee78586847ba06e3de4c",
    "world.js": "ef382fb349ab16317c4aef3fbbee2436b492aba1"
}
class LegacyIsolation(unittest.TestCase):
    def test_legacy_scripts_preserved_and_removed_from_active_root(self):
        html = (ROOT / "legacy.html").read_text(encoding="utf-8")
        sw = (ROOT / "sw.js").read_text(encoding="utf-8")
        for name, digest in ORIGINAL.items():
            self.assertFalse((ROOT / name).exists(), name)
            data = (ROOT / "compat" / name).read_bytes()
            self.assertEqual(hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest(), digest)
            self.assertIn(f'src="compat/{name}?v=2.15.7"', html)
            self.assertIn(f'"./compat/{name}?v=2.15.7"', sw)
    def test_candidate_does_not_load_legacy_scripts(self):
        for path in [ROOT / "index.html", *ROOT.glob("forja-*.html"), * (ROOT / "src").glob("*.mjs")]:
            source = path.read_text(encoding="utf-8")
            self.assertNotIn("compat/", source, path.name)
        self.assertIn("dungeon.js", (ROOT / "src/dungeon-adapter.mjs").read_text(encoding="utf-8"))
