"""Unit and upstream-integration checks; takes a read-only source checkout."""
from pathlib import Path
from types import SimpleNamespace
import sys
import unittest
from unittest.mock import patch

SOURCE = Path(sys.argv.pop(1)).resolve()
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from build_catalogue import compatible_status, install_adapter, load_builder, main


class StatusCompatibility(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.upstream = load_builder(SOURCE)

    def parse(self, text):
        return compatible_status(text, self.upstream.landing_lean_status)

    def test_explicit_plain_tokens(self):
        for declaration, expected in [("full", "full"), ("complete", "full"),
                                      ("partial", "partial"), ("none", "none")]:
            self.assertEqual(self.parse("Lean status: " + declaration), expected)

    def test_stated_theorem_scope_is_not_general_conjecture(self):
        text = ("Lean status: complete for the stated abelian voltage-cover theorem and its\n"
                "sharpness example. The general minimum-degree-three conjecture remains\n"
                "outside this result.\n")
        self.assertEqual(self.parse(text), "full")

    def test_legacy_markers_still_use_upstream_parser(self):
        self.assertEqual(self.parse("**Lean status:** partial"), "partial")
        self.assertEqual(self.parse("This result has no Lean formalization."), "none")

    def test_unknown_ambiguous_or_duplicate_declarations_fail(self):
        for text in ["Lean status: probably complete", "Lean status: complete?",
                     "Lean status: full except the final step", "Lean status: complete for a lemma only",
                     "Lean status: complete for the stated theorem, but one case is pending.",
                     "Lean status: complete for the stated theorem?",
                     "Lean status: complete for the stated theorem if the missing lemma is proved.",
                     "Lean status: complete for the stated lemma only.",
                     "Lean status: complete for the stated theorem. This is not verified.",
                     "Lean status: full\nNot yet checked.",
                     "Lean status: full\n**Lean status:** partial",
                     "Lean status: partial\nLean status: partial"]:
            with self.subTest(text=text), self.assertRaises(ValueError):
                self.parse(text)

    def test_output_cannot_modify_research_checkout(self):
        with patch.object(sys, 'argv', ['build_catalogue.py', '--source', str(SOURCE), '--output', str(SOURCE / '_site')]):
            with self.assertRaisesRegex(ValueError, 'outside the read-only research checkout'):
                main()

    def test_generated_previews_preserve_canonical_and_noindex(self):
        module = load_builder(SOURCE)
        install_adapter(module)
        builder = object.__new__(module.Builder)
        builder.base_url = "https://itsdavis.com/solved-conjectures/"
        builder.base_path = "/solved-conjectures/"
        page = builder.head("Example", "Example proof", "results/example/proof/")
        self.assertIn(builder.canonical("results/example/proof/"), page)
        self.assertIn('name="twitter:card" content="summary_large_image"', page)
        self.assertIn('name="twitter:image" content="https://itsdavis.com/assets/conjectures-preview.jpg"', page)
        missing = builder.head("Missing", "Missing page", "404.html", noindex=True)
        self.assertIn('content="noindex,follow"', missing)
        self.assertNotIn('property="og:image"', missing)

    def test_adapter_preserves_independent_checks_and_partial_math_scope(self):
        module = load_builder(SOURCE)
        self.assertEqual(module.STATUS_LABELS["full"], "Lean: formalized stated result")
        checker = module.Builder.check_authoritative_statuses
        install_adapter(module)
        self.assertIs(module.Builder.check_authoritative_statuses, checker)
        # Minimal Pandoc table fixture; exercise the actual upstream checker.
        def cell(text):
            return [None, None, None, None, [{"t": "Plain", "c": [{"t": "Str", "c": text}]}]]
        row = [None, [cell("Erdős–Gyárfás abelian covers"),
                      cell("Complete for the stated theorem"), cell("General conjecture remains outside this result.")]]
        def status_table(rows):
            return {"t": "Table", "c": [None, None, None, None, [[None, None, None, rows]]]}

        status_pages = getattr(module, "LEAN_STATUS_PAGES", ("docs/lean-status.md",))
        status_rows = {page: [] for page in status_pages}
        status_rows[status_pages[0]].append(row)
        written_page = getattr(module, "LEAN_STATUS_WRITTEN", status_pages[0])
        builder = object.__new__(module.Builder)
        # Newer upstream requires the actual ranked README table; older snapshots
        # only use the Lean-status document in this isolated check.
        readme_blocks = []
        if hasattr(module.Builder, "readme_result_entries"):
            labels = ("Problem", "Lean verification status") * 2
            leader = cell("1.")
            leader[-1][0]["c"] += [
                {"t": "Space"},
                {"t": "Link", "c": [["", [], []], [{"t": "Str", "c": "Result"}],
                                    ["results/hegyvari-floor-doubling/", ""]]},
            ]
            ranked_row = [None, [leader, cell("⬜"), cell(""), cell("")]]
            status_rows[written_page].append([None, [cell("Hegyvári’s conjecture"),
                                                     cell("Not formalized"), cell("Fixture result.")]])
            readme_blocks.append({"t": "Table", "c": [
                None, None, None, [None, [[None, [cell(label) for label in labels]]]],
                [[None, None, None, [ranked_row]]],
            ]})
        builder.documents = {
            page: SimpleNamespace(ast={"blocks": [status_table(rows)]})
            for page, rows in status_rows.items()
        }
        builder.documents["README.md"] = SimpleNamespace(ast={"blocks": readme_blocks})
        result = SimpleNamespace(status="full", scope="partial", checked_scope="")
        results = {"erdos-gyarfas-abelian-covers": result}
        if readme_blocks:
            results["hegyvari-floor-doubling"] = module.Result(
                slug="hegyvari-floor-doubling", title="Hegyvári’s conjecture",
                category="Number theory", status="none", summary="Fixture result.")
        checker(builder, results)
        self.assertEqual(result.scope, "partial")
        self.assertIn("General conjecture remains outside", result.checked_scope)
        result.status = "partial"
        with self.assertRaisesRegex(ValueError, "Stale catalogue status"):
            checker(builder, results)


if __name__ == "__main__":
    unittest.main()
