"""Release boundary checks, independent of Pandoc and changing research data."""
import json
import contextlib
import io
import os
import re
from pathlib import Path
import subprocess
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import build_catalogue
import release_catalogue as release

checkout_identity = release.identity


class CatalogueRelease(unittest.TestCase):
    def setUp(self):
        # Fixture failures must not create real workflow summaries or warnings.
        environment = patch.dict(os.environ, {k: v for k, v in os.environ.items() if k != 'GITHUB_STEP_SUMMARY'}, clear=True)
        environment.start(); self.addCleanup(environment.stop)
        silence = contextlib.redirect_stdout(io.StringIO())
        silence.__enter__(); self.addCleanup(silence.__exit__, None, None, None)
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        root = Path(self.temp.name)
        self.current, self.fallback, self.output = root / 'current-source', root / 'fallback-source', root / 'published'
        self.current.mkdir(); self.fallback.mkdir()
        self.current_id = {"commit": "a" * 40, "date": "2026-11-19T12:00:00Z"}
        self.fallback_id = {"commit": "b" * 40, "date": "2026-11-19T11:00:00Z"}
        self.config = {"source_repository": release.REPOSITORY, "source_commit": "b" * 40,
                       "source_commit_date": self.fallback_id["date"], "validated_at": "2026-11-19T11:30:00Z",
                       "validation_run": "https://github.com/1337isnot1337/1337isnot1337.github.io/actions/runs/123"}
        self.fail_current = False
        self.fail_fallback = False
        self.calls = []
        self.ids = {self.current: self.current_id, self.fallback: self.fallback_id}
        for name, replacement in [("identity", lambda p: dict(self.ids[p])), ("run_builder", self.build), ("check_output", lambda *args: None)]:
            mocker = patch.object(release, name, replacement)
            mocker.start(); self.addCleanup(mocker.stop)

    def build(self, source, output, base):
        self.calls.append(source)
        output.mkdir()
        identity = self.ids[source]
        manifest = {"source_repository": release.REPOSITORY, "source_commit": identity["commit"],
                    "source_commit_date": identity["date"], "source_dirty": False,
                    "pages": [{"file": file, "title": "Test", "description": "Test description"} for file in ("index.html", "detail/index.html")]}
        (output / 'build-manifest.json').write_text(json.dumps(manifest))
        text = ('<!doctype html><html><head><title>Test</title>'
                '<link rel="stylesheet" href="/assets/site.css">'
                '<meta name="description" content="Test description">'
                '<meta property="og:title" content="Test">'
                '<meta property="og:description" content="Test description">'
                '<meta name="twitter:title" content="Test">'
                '<meta name="twitter:description" content="Test description">'
                '<script type="application/ld+json">{"name":"Test","description":"Test description"}</script></head><body>'
                '<header><nav class="site-nav" aria-label="Main navigation"><a href="/">Results</a></nav></header>'
                '<main id="main" class="container"><h1>Partial result on an open problem</h1>'
                '<p>Lean: formalized stated result. The general conjecture remains open.</p>'
                f'<a href="{release.REPOSITORY}/blob/main/results/test/README.md">View source</a>'
                '</main></body></html>')
        (output / 'index.html').write_text(text)
        (output / 'detail').mkdir(); (output / 'detail/index.html').write_text(text)
        (output / 'search.json').write_text(json.dumps({"source": identity["commit"]}))
        if (source == self.current and self.fail_current) or (source == self.fallback and self.fail_fallback):
            (output / 'unvalidated-current-file.html').write_text('must never reach publication')
            raise subprocess.CalledProcessError(1, ['builder'])

    def run_release(self):
        result = release.release(self.current, self.fallback, self.output, 'https://example.test/', self.config)
        for page in self.output.rglob('*.html'):
            self.assertRegex(page.read_text(), r'<nav class="site-nav" aria-label="Main navigation">\s*'
                             r'<a class="portfolio-home" href="https://itsdavis\.com/">Home</a>')
        return result

    def test_reader_copies_hashed_style_and_only_adds_home_to_body(self):
        staged = Path(self.temp.name) / 'reader-preview'
        self.build(self.current, staged, 'https://example.test/')
        before = {page: page.read_text().split('</head>', 1)[1] for page in staged.rglob('*.html')}
        info, count = release.prepare_pages(staged)
        self.assertEqual(count, 0)
        self.assertEqual(info['pages'], 2)
        self.assertEqual((staged / info['asset']).read_bytes(), (release.HERE.parent / 'site/research-reader.css').read_bytes())
        for page, body in before.items():
            text = page.read_text()
            home = '\n      <a class="portfolio-home" href="https://itsdavis.com/">Home</a>'
            self.assertEqual(text.count(home), 1)
            self.assertEqual(text.split('</head>', 1)[1].replace(home, ''), body)
            self.assertEqual(text.count('id="website-reader-style"'), 1)
            self.assertIn('/' + info['asset'], text)
            fonts = re.findall(r'<link rel="preload" as="font" [^>]*crossorigin href="/([^"]+)">', text)
            self.assertEqual(fonts, ['assets/reader-fonts/newsreader-common.woff2', 'assets/reader-fonts/geist-common.woff2'])
        css = (staged / info['asset']).read_text()
        for family in ('newsreader', 'newsreader-italic', 'geist'):
            for suffix in ('', '-common'):
                font = f'reader-fonts/{family}{suffix}.woff2'
                self.assertIn(f'url("{font}")', css)
                self.assertTrue((staged / 'assets' / font).read_bytes().startswith(b'wOF2'))
        with self.assertRaisesRegex(ValueError, 'Unrecognized reader stylesheet shell'):
            release.prepare_pages(staged)

    def test_search_text_only_moves_when_the_checked_index_matches_every_row(self):
        assets = self.output / 'assets'
        assets.mkdir(parents=True)
        script = '<script src="/solved-conjectures/assets/site.js" defer></script>'
        body = ('<article class="result-row" data-result="math" data-search="B A &amp; B" '
                'data-status="partial"><a href="/math/">A &amp; B</a></article>')
        page = self.output / 'index.html'
        page.write_text(script + body)
        source = assets / 'site.js'
        code = ('    const normalize = text => text.replace(/\\p{Diacritic}/gu, "").toLocaleLowerCase("en");\n'
                '    const indexed = rows.map(row => normalize(row.dataset.search || row.textContent));\n'
                '    const applyFilters = () => {\n      const tokens = [];\n'
                '      indexed.forEach(item => tokens.every(token => item.text.includes(token)));\n'
                '      if (updateUrl) writeUrl();\n    };')
        source.write_text(code)
        index = self.output / 'search.json'
        for data in ([], [{"slug": "other", "search": "B A & B"}], [{"slug": "math", "search": "A"}]):
            index.write_text(json.dumps(data))
            self.assertIsNone(release.defer_full_text(self.output))
            self.assertEqual(page.read_text(), script + body)

        original = json.dumps([{"slug": "math", "search": "B A & B"}])
        index.write_text(original)
        for changed in (body.replace('result-row', 'new-row'),
                        body.replace('B A &amp; B', 'B É &amp; B'), body + body):
            page.write_text(script + changed)
            self.assertIsNone(release.defer_full_text(self.output))
            self.assertEqual(page.read_text(), script + changed)
        page.write_text(script + body)
        source.write_text('/* Different filter implementation */')
        self.assertIsNone(release.defer_full_text(self.output))
        self.assertEqual(page.read_text(), script + body)
        source.write_text(code.replace('item.text.includes(token)', 'matchesPhrase(item, token)'))
        self.assertIsNone(release.defer_full_text(self.output))
        self.assertEqual(page.read_text(), script + body)
        source.write_text(code.replace('Diacritic', 'Mark'))
        self.assertIsNone(release.defer_full_text(self.output))
        self.assertEqual(page.read_text(), script + body)
        source.write_text(code)
        meta = release.defer_full_text(self.output)
        self.assertEqual(meta['rows'], 1)
        self.assertTrue((self.output / meta['asset']).is_file())
        self.assertIn(f'data-index-url="{meta["index"]}"', page.read_text())
        self.assertIn(f'data-words-url="/solved-conjectures/{meta["words"]}"', page.read_text())
        self.assertIn(f'data-terms-url="/solved-conjectures/{meta["terms"]}"', page.read_text())
        self.assertEqual(json.loads((self.output / meta['words']).read_text()),
                         {"words": ["& a b"], "rows": [{"slug": "math", "gaps": [0], "search": ""}]})
        self.assertEqual(json.loads((self.output / meta['terms']).read_text()),
                         {"words": ["a b"], "rows": [{"slug": "math", "gaps": [0], "search": ""}]})
        self.assertEqual(page.read_text().split('</script>')[1], body.replace(' data-search="B A &amp; B"', ''))
        self.assertEqual(index.read_text(), original)
        self.assertEqual(source.read_text(), code)

    def test_word_search_keeps_substrings_and_leaves_diacritics_to_the_browser(self):
        data = release.word_index([('graphs', 'Graph graph aph A GRAPH Erdős x^2 a`b ΠΣ'),
                                   ('trees', 'tree graph'), ('cuts', 'cut tree')])
        self.assertEqual(set(data['words']), {'graph', 'tree', 'cut'})
        self.assertEqual(len(data['words']), 3)
        self.assertEqual(set(data['rows'][0]['search'].split()), {'Erdős', 'x^2', 'a`b', 'ΠΣ'})
        for row, expected in zip(data['rows'], [{'graph'}, {'graph', 'tree'}, {'tree', 'cut'}]):
            found, index = set(), 0
            for gap in row['gaps']:
                index += gap
                found.add(data['words'][index])
            self.assertEqual(found, expected)

    def test_simple_search_folds_diacritics_and_preserves_terms_on_either_side_of_symbols(self):
        text = "aph graph rap GR x^2/(a`b):3-SAT #17 Erdős D'Arcy ²"
        data = release.word_index([('math', text)], simple=True)
        self.assertEqual(set(data['words'][0].split()), {'graph', 'x2', 'ab', '3-sat', '#17', "d'arcy"})
        self.assertEqual(data['rows'][0], {'slug': 'math', 'gaps': [0], 'search': 'Erdős ²'})

    def test_page_checks_still_run_in_the_collection_and_can_fail(self):
        scripts = self.current / 'scripts'
        scripts.mkdir()
        (scripts / 'check_site.py').write_text(
            'import sys\nfrom pathlib import Path\n'
            'class Page:\n'
            '    def __init__(self, path): self.text = path.read_text()\n'
            'def main():\n'
            '    root = Path(sys.argv[1])\n'
            '    if any("bad" in Page(root / name).text for name in ("index.html", "a/index.html")): raise SystemExit(1)\n')
        self.output.mkdir(); (self.output / 'a').mkdir()
        (self.output / 'index.html').write_text('good')
        page = self.output / 'a/index.html'
        def check():
            return subprocess.run([sys.executable, release.HERE / 'check_catalogue.py', self.current, self.output],
                                  capture_output=True).returncode
        page.write_text('good'); self.assertEqual(check(), 0)
        page.write_text('bad'); self.assertEqual(check(), 1)
        page.write_bytes(b'\xff'); self.assertEqual(check(), 1)
        page.unlink(); self.assertEqual(check(), 1)

    def test_kept_conversions_need_the_same_input_and_the_same_pandoc(self):
        folder = Path(self.temp.name) / 'conversions'
        (self.current / 'site').mkdir()
        worker = self.current / 'site/pandoc-worker.lua'
        worker.write_text('first')
        calls = []
        @contextlib.contextmanager
        def pandoc_pool(count):
            def convert(mode, data):
                calls.append((mode, data))
                if data == b'broken': raise RuntimeError('Pandoc failed')
                return mode + ' ' + data.decode() + '\r\n'
            yield convert
        def build(*requests, version=b'pandoc 3.1.3'):
            calls.clear()
            module = SimpleNamespace(ROOT=self.current, READER='markdown', pandoc_pool=pandoc_pool)
            with patch.object(build_catalogue.subprocess, 'check_output', return_value=version):
                build_catalogue.keep_conversions(module, folder)
            with module.pandoc_pool(1) as convert:
                return [convert(*request) for request in requests], list(calls)
        page, other = ('read', b'page'), ('render', b'page')
        self.assertEqual(build(page, other), (['read page\r\n', 'render page\r\n'], [page, other]))
        self.assertEqual(build(page, other), (['read page\r\n', 'render page\r\n'], []))
        self.assertEqual(build(page)[1], [])
        self.assertEqual(build(page, other)[1], [other], 'unused output is dropped')
        self.assertEqual(build(page, version=b'pandoc 3.2')[1], [page])
        worker.write_text('second')
        self.assertEqual(build(page)[1], [page])
        for _ in range(2):
            with self.assertRaisesRegex(RuntimeError, 'Pandoc failed'): build(('read', b'broken'))

    def test_unknown_reader_shell_does_not_replace_existing_release(self):
        self.run_release()
        previous = (self.output / 'index.html').read_text()
        original = self.build
        def changed_shell(source, output, base):
            original(source, output, base)
            page = output / 'index.html'
            page.write_text(page.read_text().replace('/assets/site.css', '/styles/unknown.css'))
        with patch.object(release, 'run_builder', changed_shell):
            with self.assertRaisesRegex(ValueError, 'Unrecognized reader stylesheet shell'):
                self.run_release()
        self.assertEqual((self.output / 'index.html').read_text(), previous)

    def test_current_success_never_uses_snapshot(self):
        provenance = self.run_release()
        self.assertEqual(provenance['mode'], 'current')
        self.assertEqual(self.calls, [self.current])
        self.assertNotIn('catalogue-snapshot', (self.output / 'index.html').read_text())
        self.assertEqual(provenance['attempted_source'], provenance['rendered_source'])

    def test_history_checkout_is_lazy_pinned_and_temporary(self):
        def git(*args):
            return subprocess.check_output(["git", "-c", "user.name=Test", "-c", "user.email=test@example.org",
                                            "-c", "commit.gpgsign=false", *args], cwd=self.current, text=True)

        git("init", "-q", "-b", "main")
        for value in ("snapshot", "current"):
            (self.current / "source").write_text(value)
            git("add", "source")
            git("commit", "-qm", value)
            if value == "snapshot":
                pin = checkout_identity(self.current)
        self.config.update(source_commit=pin["commit"], source_commit_date=pin["date"],
                           validated_at=pin["date"])
        self.ids[self.current] = checkout_identity(self.current)
        worktrees = git("worktree", "list")

        def build(source, output, base):
            self.assertEqual(worktrees == git("worktree", "list"), source == self.current)
            if source != self.current:
                self.assertEqual((source / "source").read_text(), "snapshot")
                self.ids[source] = pin
            self.build(source, output, base)

        with patch.object(release, "identity", checkout_identity), patch.object(release, "run_builder", build):
            for self.fail_current in (False, True):
                result = release.release(self.current, None, self.output, "https://example.test/", self.config)
                self.assertEqual(result["mode"], "snapshot" if self.fail_current else "current")
                self.assertEqual(git("worktree", "list"), worktrees)
                self.assertEqual(git("status", "--porcelain"), "")
            self.assertEqual(len(self.calls), 3)
            self.assertFalse(self.calls[-1].exists())
            self.config.update(source_commit="HEAD")
            with self.assertRaisesRegex(ValueError, "reviewed snapshot"):
                release.release(self.current, None, self.output, "https://example.test/", self.config)
            self.assertEqual(len(self.calls), 3)

    def test_failure_publishes_only_dated_pinned_checked_snapshot(self):
        self.fail_current = True
        provenance = self.run_release()
        self.assertEqual(provenance['mode'], 'snapshot')
        self.assertEqual(provenance['attempted_source']['commit'], 'a' * 40)
        self.assertEqual(provenance['rendered_source']['commit'], 'b' * 40)
        self.assertFalse((self.output / 'unvalidated-current-file.html').exists())
        self.assertEqual(json.loads((self.output / 'search.json').read_text())['source'], 'b' * 40)
        for page in self.output.rglob('*.html'):
            text = page.read_text()
            self.assertEqual(text.count('class="catalogue-snapshot"'), 1)
            self.assertIn('19 Nov 2026, 11:00 UTC', text)
            self.assertIn('validated 19 Nov 2026, 11:30 UTC', text)
            self.assertIn('Newer repository changes are not included because catalogue validation has not passed.', text)
            self.assertIn('/blob/' + 'b' * 40 + '/', text)
            self.assertNotIn('/blob/main/', text)
            self.assertIn('Partial result on an open problem', text)
            self.assertIn('The general conjecture remains open.', text)
            self.assertIn('<title>Snapshot 19 Nov 2026 · Test</title>', text)
            self.assertIn('Catalogue snapshot (19 Nov 2026, 11:00 UTC). Test description', text)

    def test_current_recovery_removes_every_snapshot_annotation(self):
        self.fail_current = True
        self.run_release()
        self.fail_current = False
        provenance = self.run_release()
        self.assertEqual(provenance['mode'], 'current')
        for page in self.output.rglob('*.html'):
            self.assertNotIn('catalogue-snapshot', page.read_text())
            self.assertNotIn('Catalogue snapshot (', page.read_text())
        self.assertEqual(json.loads((self.output / 'search.json').read_text())['source'], 'a' * 40)

    def test_wrong_built_provenance_is_not_silently_fallen_back(self):
        build = self.build
        def mismatched(source, output, base):
            build(source, output, base)
            marker = output / 'build-manifest.json'
            manifest = json.loads(marker.read_text()); manifest['source_dirty'] = True
            marker.write_text(json.dumps(manifest))
        with patch.object(release, 'run_builder', mismatched):
            with self.assertRaisesRegex(ValueError, 'provenance'): self.run_release()
        self.assertEqual(self.calls, [self.current])
        self.assertFalse(self.output.exists())

    def test_invalid_fallback_preserves_previous_output(self):
        self.fail_current = self.fail_fallback = True
        self.output.mkdir(); (self.output / 'keep').write_text('previous release')
        with self.assertRaises(subprocess.CalledProcessError): self.run_release()
        self.assertEqual((self.output / 'keep').read_text(), 'previous release')

    def test_failed_promotion_restores_existing_generated_output(self):
        self.build(self.fallback, self.output, '')
        (self.output / 'keep').write_text('previous release')
        original = Path.rename
        def rename(path, target):
            if path.name == 'current' and Path(target) == self.output:
                raise OSError('simulated promotion failure')
            return original(path, target)
        with patch.object(Path, 'rename', rename):
            with self.assertRaisesRegex(OSError, 'promotion failure'): self.run_release()
        self.assertEqual((self.output / 'keep').read_text(), 'previous release')

    def test_wrong_snapshot_sha_aborts_before_build(self):
        self.config['source_commit'] = 'c' * 40
        with self.assertRaisesRegex(ValueError, 'reviewed snapshot'): self.run_release()
        self.assertEqual(self.calls, [])

    def test_post_annotation_failure_does_not_publish(self):
        self.fail_current = True
        with patch.object(release, 'check_output', side_effect=subprocess.CalledProcessError(1, ['check'])):
            with self.assertRaises(subprocess.CalledProcessError): self.run_release()
        self.assertFalse(self.output.exists())

    def test_unknown_html_shell_rejected(self):
        self.build(self.fallback, self.output, '')
        (self.output / 'index.html').write_text('<html><head></head><body>No expected main</body></html>')
        with self.assertRaisesRegex(ValueError, 'Unrecognized catalogue shell'):
            release.annotate_snapshot(self.output, {"rendered_source": self.fallback_id}, self.config)

    def test_missing_notice_and_moving_source_link_rejected(self):
        self.fail_current = True; provenance = self.run_release()
        page = self.output / 'detail/index.html'
        text = page.read_text()
        page.write_text(text.replace('class="catalogue-snapshot"', 'class="missing"'))
        with self.assertRaisesRegex(ValueError, 'notice coverage'): release.verify_annotation(self.output, provenance)
        page.write_text(text.replace('/blob/' + 'b' * 40 + '/', '/blob/main/'))
        with self.assertRaisesRegex(ValueError, 'moving main'): release.verify_annotation(self.output, provenance)

    def test_research_output_overlap_rejected(self):
        self.output = self.current / 'output'
        with self.assertRaisesRegex(ValueError, 'separate'): self.run_release()

    def test_unrelated_output_and_symlink_are_not_replaced(self):
        self.output.mkdir(); (self.output / 'personal.txt').write_text('keep')
        with self.assertRaisesRegex(ValueError, 'not a generated catalogue'): self.run_release()
        self.assertEqual((self.output / 'personal.txt').read_text(), 'keep')
        link = self.output.parent / 'output-link'; link.symlink_to(self.output, target_is_directory=True)
        self.output = link
        with self.assertRaisesRegex(ValueError, 'symlink'): self.run_release()

    def test_changed_or_dirty_source_aborts(self):
        with patch.object(release, 'identity', side_effect=ValueError('dirty checkout')):
            with self.assertRaisesRegex(ValueError, 'dirty'): self.run_release()
        self.assertEqual(self.calls, [])
        calls = 0
        def changing_identity(source):
            nonlocal calls
            calls += 1
            return dict(self.ids[source]) if calls <= 2 else dict(self.ids[source], commit='c' * 40)
        with patch.object(release, 'identity', changing_identity):
            with self.assertRaisesRegex(ValueError, 'changed during'): self.run_release()
        self.assertFalse(self.output.exists())


    def test_breadcrumb_schema_follows_existing_result_hierarchy(self):
        self.output.mkdir()
        base = "https://itsdavis.com/solved-conjectures/"
        pages = [
            ("index.html", "All results", base),
            ("results/example/index.html", "Example result", base + "results/example/"),
            ("results/example/proof/index.html", "Example proof", base + "results/example/proof/"),
            ("docs/formalization/index.html", "Lean formalization", base + "docs/formalization/"),
        ]
        (self.output / "build-manifest.json").write_text(json.dumps({
            "pages": [{"file": filename, "title": title, "canonical": url}
                      for filename, title, url in pages]
        }))
        for filename, title, url in pages:
            page = self.output / filename
            page.parent.mkdir(parents=True, exist_ok=True)
            data = json.dumps({"@context": "https://schema.org", "@type": "WebPage",
                               "url": url, "name": title})
            page.write_text('<html><head><link rel="stylesheet" href="/assets/site.css">'
                            f'<script type="application/ld+json">{data}</script></head>'
                            '<body><nav class="site-nav" aria-label="Main navigation"></nav></body></html>')
        info, count = release.prepare_pages(self.output)
        self.assertEqual(info["pages"], 4)
        self.assertEqual(count, 3)
        proof = (self.output / "results/example/proof/index.html").read_text()
        graph = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', proof).group(1))
        self.assertEqual(graph["@type"], "WebPage")
        self.assertEqual(graph["url"], base + "results/example/proof/")
        self.assertEqual([node["item"] for node in graph["breadcrumb"]["itemListElement"]],
                         [base, base + "results/example/", base + "results/example/proof/"])
        self.assertNotIn('"breadcrumb"', (self.output / "index.html").read_text())




if __name__ == '__main__': unittest.main()
