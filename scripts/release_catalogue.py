#!/usr/bin/env python3
"""Publish a checked catalogue, or an explicitly dated, checked snapshot.

Current and fallback builds never share output. A failed current build cannot
supply any files to the release. Research checkouts are read-only inputs.
"""
from concurrent.futures import ProcessPoolExecutor
from contextlib import ExitStack
from datetime import datetime, timezone
from html import escape, unescape
from itertools import pairwise, zip_longest
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
from textwrap import indent

HERE = Path(__file__).resolve().parent
REPOSITORY = "https://github.com/1337isnot1337/solved-conjectures"
STYLE = '''<style id="catalogue-snapshot-style">
.catalogue-snapshot{margin:20px 0 28px;padding:16px 20px;border:1px solid #b9c6bc;border-left:4px solid #665584;background:#eee9f4;color:#24352f;font:inherit;line-height:1.6}
.catalogue-snapshot p{margin:4px 0}.catalogue-snapshot a{color:#3e365d;text-decoration:underline}.catalogue-snapshot strong{font-weight:650}
@media(max-width:480px){.catalogue-snapshot{padding:12px 14px}}
</style>'''


def utc(value):
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        raise ValueError("Provenance dates must include a timezone")
    return parsed.astimezone(timezone.utc)


def readable(value):
    return utc(value).strftime("%d %b %Y, %H:%M UTC")


def identity(source):
    def git(*args):
        return subprocess.check_output(["git", "-C", str(source), *args], text=True).strip()
    commit = git("rev-parse", "HEAD")
    if not re.fullmatch(r"[0-9a-f]{40}", commit):
        raise ValueError("Source must identify an immutable commit")
    if git("status", "--porcelain"):
        raise ValueError("Catalogue source checkout must be clean")
    return {"commit": commit, "date": git("show", "-s", "--format=%cI", "HEAD")}


def snapshot_identity(current, commit):
    """Check the reviewed commit before building, without reading its blobs."""
    if not re.fullmatch(r"[0-9a-f]{40}", commit):
        raise ValueError("Invalid reviewed snapshot commit")
    sha, date = subprocess.check_output(
        ["git", "-C", str(current), "show", "-s", "--format=%H%n%cI", commit, "--"],
        text=True).splitlines()
    return {"commit": sha, "date": date}


def run_builder(source, output, base_url):
    env = dict(os.environ, PYTHONDONTWRITEBYTECODE="1")
    subprocess.run([sys.executable, str(HERE.parent / "tests/catalogue_compat_test.py"), str(source)], check=True, env=env)
    subprocess.run([sys.executable, str(HERE / "build_catalogue.py"), "--source", str(source),
                    "--output", str(output), "--base-url", base_url], check=True, env=env)
    check_output(source, output)


def check_output(source, output):
    subprocess.run([sys.executable, str(HERE / "check_catalogue.py"), str(source), str(output)],
                   check=True, env=dict(os.environ, PYTHONDONTWRITEBYTECODE="1"))


def verify_manifest(output, expected):
    manifest = json.loads((output / "build-manifest.json").read_text())
    if (manifest.get("source_repository") != REPOSITORY
            or manifest.get("source_commit") != expected["commit"]
            or manifest.get("source_dirty") is not False
            or utc(manifest["source_commit_date"]) != utc(expected["date"])):
        raise ValueError("Built catalogue provenance does not match its clean source")
    return manifest


def snapshot_metadata(text, item, date):
    old_title, old_description = item["title"], item["description"]
    title = f"Snapshot {utc(date).strftime('%d %b %Y')} · {old_title}"
    description = f"Catalogue snapshot ({readable(date)}). {old_description}"
    replacements = [(f"<title>{escape(old_title)}</title>", f"<title>{escape(title)}</title>")]
    for attribute, key, old, new in [("name", "description", old_description, description),
                                   ("property", "og:title", old_title, title),
                                   ("property", "og:description", old_description, description),
                                   ("name", "twitter:title", old_title, title),
                                   ("name", "twitter:description", old_description, description)]:
        replacements.append((f'<meta {attribute}="{key}" content="{escape(old)}">',
                             f'<meta {attribute}="{key}" content="{escape(new)}">'))
    for old, new in replacements:
        if text.count(old) != 1:
            raise ValueError("Unrecognized snapshot metadata")
        text = text.replace(old, new, 1)
    scripts = list(re.finditer(r'<script type="application/ld\+json">(.*?)</script>', text, re.S))
    if len(scripts) != 1:
        raise ValueError("Unrecognized snapshot structured metadata")
    match = scripts[0]
    structured = json.loads(match.group(1))
    if structured.get("name") != old_title or structured.get("description") != old_description:
        raise ValueError("Structured metadata does not match the source manifest")
    structured.update(name=title, description=description)
    encoded = json.dumps(structured, ensure_ascii=False).replace("<", "\\u003c")
    text = text[:match.start(1)] + encoded + text[match.end(1):]
    item.update(title=title, description=description)
    return text


def annotate_snapshot(output, provenance, config):
    rendered = provenance["rendered_source"]
    sha = rendered["commit"]
    notice = (f'<aside class="catalogue-snapshot" aria-label="Catalogue snapshot">'
              f'<strong>Catalogue snapshot · {escape(readable(rendered["date"]))}</strong>'
              f'<p>Source <a href="{REPOSITORY}/commit/{sha}">{sha[:7]}</a>, '
              f'<a href="{escape(config["validation_run"], quote=True)}">validated {escape(readable(config["validated_at"]))}</a>.</p>'
              '<p>Newer repository changes are not included because catalogue validation has not passed. '
              f'<a href="{REPOSITORY}">See the current repository</a>.</p></aside>')
    manifest_path = output / "build-manifest.json"
    manifest = json.loads(manifest_path.read_text())
    manifest_pages = {item["file"]: item for item in manifest["pages"]}
    pages = list(output.rglob("*.html"))
    if not pages:
        raise ValueError("Snapshot has no HTML pages")
    if set(manifest_pages) != {page.relative_to(output).as_posix() for page in pages}:
        raise ValueError("Snapshot manifest does not cover every HTML page")
    for page in pages:
        text = page.read_text()
        if text.count('<main id="main" class="container">') != 1 or text.count('</head>') != 1:
            raise ValueError(f"Unrecognized catalogue shell: {page}")
        if 'class="catalogue-snapshot"' in text:
            raise ValueError("Snapshot must start from an unannotated build")
        text = snapshot_metadata(text, manifest_pages[page.relative_to(output).as_posix()], rendered["date"])
        # Generated source/code links refer to this snapshot, not a moving main.
        for kind in ("blob", "tree"):
            text = text.replace(f'href="{REPOSITORY}/{kind}/main/', f'href="{REPOSITORY}/{kind}/{sha}/')
        text = text.replace('</head>', STYLE + '\n</head>', 1)
        text = text.replace('<main id="main" class="container">', '<main id="main" class="container">\n' + notice, 1)
        page.write_text(text)
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
    return len(pages)


def verify_annotation(output, provenance):
    snapshot = provenance["mode"] == "snapshot"
    for page in output.rglob("*.html"):
        text = page.read_text()
        if text.count('class="catalogue-snapshot"') != int(snapshot):
            raise ValueError(f"Incorrect snapshot notice coverage: {page}")
        if snapshot:
            date = provenance["rendered_source"]["date"]
            description_prefix = escape(f"Catalogue snapshot ({readable(date)}).")
            title_prefix = escape(f"Snapshot {utc(date).strftime('%d %b %Y')} · ")
            for prefix in (f'<title>{title_prefix}',
                           f'<meta name="description" content="{description_prefix}',
                           f'<meta property="og:title" content="{title_prefix}',
                           f'<meta property="og:description" content="{description_prefix}',
                           f'<meta name="twitter:title" content="{title_prefix}',
                           f'<meta name="twitter:description" content="{description_prefix}'):
                if text.count(prefix) != 1:
                    raise ValueError(f"Missing dated snapshot metadata: {page}")
            if provenance["rendered_source"]["commit"] not in text:
                raise ValueError(f"Missing snapshot revision: {page}")
            if any(f'href="{REPOSITORY}/{kind}/main/' in text for kind in ("blob", "tree")):
                raise ValueError(f"Snapshot source link points at moving main: {page}")



def add_breadcrumb_schema(text, filename, pages):
    """Mirror the visible result hierarchy in the page's existing JSON-LD."""
    item = pages[filename]
    home = pages.get("index.html", {}).get("canonical")
    if not home or filename == "index.html" or item.get("noindex") or not item.get("canonical"):
        return text
    url = item["canonical"]
    crumbs = [("All results", home)]
    parts = filename.split("/")
    if len(parts) >= 4 and parts[0] == "results" and parts[-1] == "index.html":
        result_file = "/".join(parts[:2]) + "/index.html"
        parent = pages.get(result_file)
        if parent and parent.get("canonical") and parent["canonical"] != url:
            crumbs.append((parent["title"].split(" | ")[0], parent["canonical"]))
    crumbs.append((item["title"].split(" | ")[0], url))
    script = re.search(r'<script type="application/ld\+json">(.*?)</script>', text, re.S)
    if script is None:
        raise ValueError(f"Missing JSON-LD in {filename}")
    structured = json.loads(script.group(1))
    if not isinstance(structured, dict) or structured.get("url") != url:
        raise ValueError(f"Unexpected structured page metadata in {filename}")
    structured["breadcrumb"] = {
        "@type": "BreadcrumbList",
        "@id": url + "#breadcrumbs",
        "itemListElement": [
            {"@type": "ListItem", "position": i, "name": name, "item": link}
            for i, (name, link) in enumerate(crumbs, 1)
        ],
    }
    encoded = json.dumps(structured, ensure_ascii=False).replace("<", "\\u003c")
    return text[:script.start(1)] + encoded + text[script.end(1):]


def prepare_pages(output):
    """Write the stylesheet link, home link and structured breadcrumbs in one pass."""
    css = (HERE.parent / "site/research-reader.css").read_bytes()
    if not css.strip():
        raise ValueError("Website reader stylesheet is empty")
    digest = hashlib.sha256(css).hexdigest()
    name = f"reader-{digest[:16]}.css"
    pages = list(output.rglob("*.html"))
    manifest = json.loads((output / "build-manifest.json").read_text())
    records = {item["file"]: item for item in manifest["pages"]}
    if not pages or records.keys() != {page.relative_to(output).as_posix() for page in pages}:
        raise ValueError("Reader styling requires complete manifest coverage")
    links = []
    breadcrumbs = 0
    for page in pages:
        text = page.read_text()
        originals = re.findall(r'<link rel="stylesheet" href="(/(?:[^"?#]+/)?assets/site\.css)">', text)
        if len(originals) != 1 or text.count('</head>') != 1 or 'id="website-reader-style"' in text:
            raise ValueError(f"Unrecognized reader stylesheet shell: {page}")
        base = escape(originals[0].removesuffix("site.css"), quote=True)
        link = f'<link id="website-reader-style" rel="stylesheet" href="{base}{name}">'
        # Preload the common letters. Let the stylesheet request italics and rare characters.
        preload = ''.join(f'<link rel="preload" as="font" type="font/woff2" crossorigin '
                          f'href="{base}reader-fonts/{face}-common.woff2">\n' for face in ("newsreader", "geist"))
        text = text.replace('</head>', link + '\n' + preload + '</head>', 1)
        text = add_portfolio_home(text, page)
        updated = add_breadcrumb_schema(text, page.relative_to(output).as_posix(), records)
        if updated != text:
            breadcrumbs += 1
        page.write_text(updated)
        links.append(link)
    asset = output / "assets" / name
    asset.parent.mkdir(exist_ok=True)
    if asset.exists():
        raise ValueError("Reader asset unexpectedly overlaps source output")
    shutil.copytree(HERE / "reader-fonts", asset.parent / "reader-fonts")
    asset.write_bytes(css)
    for page, link in zip(pages, links):
        if page.read_text().count(link) != 1:
            raise ValueError(f"Missing reader stylesheet: {page}")
    if hashlib.sha256(asset.read_bytes()).hexdigest() != digest:
        raise ValueError("Reader stylesheet copy changed")
    return {"asset": f"assets/{name}", "sha256": digest, "pages": len(pages)}, breadcrumbs


def search_terms(text, simple):
    # Both indexes need distinct terms. Split repeated TeX and identifiers once.
    for word in set(text.split(" ")):
        if not word:
            continue
        if not word.isascii() or not word.isprintable():
            # Keep Unicode together for the catalogue's browser-side normalization.
            yield word
        elif simple:
            # The filter strips diacritics before matching, including ASCII ^ and `.
            yield from re.findall("[a-z0-9'#-]+", word.lower().replace("^", "").replace("`", ""))
        else:
            yield word.lower()


def word_index(entries, *, simple=False):
    """Keep all substrings of each term, sharing vocabulary across results."""
    documents, rows = {}, []
    for i, (slug, text) in enumerate(entries):
        words = sorted(set(search_terms(text, simple)))
        # A word occurs inside another if the next sorted suffix starts with it.
        # Keep very long tokens intact to bound the cost of copying suffixes.
        suffixes = sorted(word[j:] for word in words if len(word) <= 256 for j in range(len(word)))
        embedded = {word for word, following in pairwise(suffixes) if following.startswith(word)}
        other = []
        for word in words:
            # The catalogue folds accents (including ^ and `) and Unicode in JS.
            if not word.isascii() or not word.isprintable() or "^" in word or "`" in word:
                other.append(word)
            elif word not in embedded:
                # A longer word already covers any extra occurrence, e.g. graph in graphs.
                documents.setdefault(word, []).append(i)
        rows.append({"slug": slug, "search": " ".join(other), "gaps": []})

    # Words present in exactly the same results need just one ID. Sort by
    # result list so successive IDs are close and store only their gaps.
    groups = {}
    for word, results in documents.items():
        groups.setdefault(tuple(results), []).append(word)
    vocabulary = []
    previous = [0] * len(rows)
    for number, results in enumerate(sorted(groups)):
        vocabulary.append(" ".join(groups[results]))
        for i in results:
            rows[i]["gaps"].append(number - previous[i])
            previous[i] = number
    return {"words": vocabulary, "rows": rows}


def defer_full_text(output):
    """Use the checked search index instead of repeating it in every result row."""
    page = output / "index.html"
    html = page.read_bytes()
    script = re.search(rb'<script src="(/(?:[^"?#]+/)?assets/)site\.js" defer></script>', html)
    if not script or b' data-search="' not in html:
        return

    # Keep the original page if the generator changes its search format.
    source = (output / "assets/site.js").read_text()
    hook = "      if (updateUrl) writeUrl();\n    };"
    match = "item.text.includes(token)"
    if (source.count(hook) != 1 or source.count(match) != 1 or '.toLocaleLowerCase("en")' not in source
            or r'.replace(/\p{Diacritic}/gu, "")' not in source
            or "normalize(row.dataset.search || row.textContent)" not in source
            or "const indexed = rows.map(" not in source or "const tokens =" not in source):
        return
    row = re.compile(rb'(<article class="result-row" data-result="([^"]+)") data-search="([^"]*)"')
    index = (output / "search.json").read_bytes()
    version = hashlib.sha256(index).hexdigest()[:16]
    entries = [(entry["slug"], entry.get("search")) for entry in json.loads(index)]
    del index
    # Keep only one decoded copy. The inline text can be tens of megabytes.
    if html.count(b' data-search="') != len(entries):
        return
    for expected, match_row in zip_longest(entries, row.finditer(html)):
        if not match_row or expected != (match_row[2].decode(), unescape(match_row[3].decode())):
            return

    # Only quoted phrases require the original order and repetitions.
    def save_index(name, data):
        body = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()
        file = name + "-" + hashlib.sha256(body).hexdigest()[:16] + ".json"
        (output / "assets" / file).write_bytes(body)
        return "assets/" + file

    with ProcessPoolExecutor(1) as other:
        simple = other.submit(word_index, entries, simple=True)
        words = save_index("words", word_index(entries))
        terms = save_index("terms", simple.result())

    # Extend the generated filter on the catalogue home only. Other pages
    # retain the original script, including their table of contents.
    helper = (HERE.parent / "site/research-search.js").read_text()
    extension = hook.replace("\n    };", "\n      if (tokens.length) ensureFullText();\n    };")
    code = source.replace(match, "matchToken(item, token)")
    code = code.replace(hook, extension + "\n\n" + indent(helper, "    "))
    name = "search-" + hashlib.sha256(code.encode()).hexdigest()[:16] + ".js"
    assets = script[1].decode()
    base = assets.removesuffix("assets/")
    url = base + "search.json?v=" + version
    tag = (f'<script src="{assets}{name}" data-index-url="{url}" '
           f'data-words-url="{base}{words}" data-terms-url="{base}{terms}" defer></script>')
    (output / "assets" / name).write_text(code)
    page.write_bytes(row.sub(rb'\1', html).replace(script[0], tag.encode(), 1))
    return {"asset": f"assets/{name}", "index": url, "words": words, "terms": terms, "rows": len(entries)}


def add_portfolio_home(text, page):
    nav = '<nav class="site-nav" aria-label="Main navigation">'
    home = '<a class="portfolio-home" href="https://itsdavis.com/">Home</a>'
    if text.count(nav) != 1 or home in text:
        raise ValueError(f"Unrecognized catalogue navigation: {page}")
    return text.replace(nav, f"{nav}\n      {home}", 1)


def promote(staged, output):
    # Only replace generated catalogue output, never an unrelated directory.
    if output.is_symlink():
        raise ValueError("Output cannot be a symlink")
    if output.exists():
        marker = output / "build-manifest.json"
        if not marker.exists() or json.loads(marker.read_text()).get("source_repository") != REPOSITORY:
            raise ValueError("Existing output is not a generated catalogue")
        backup = staged.parent / "previous-output"
        output.rename(backup)
        try:
            staged.rename(output)
        except BaseException:
            backup.rename(output)
            raise
        shutil.rmtree(backup)
    else:
        staged.rename(output)


def release(current, fallback, output, base_url, config, run_url=None):
    if output.is_symlink():
        raise ValueError("Output cannot be a symlink")
    current, output = current.resolve(), output.resolve()
    if fallback is not None:
        fallback = fallback.resolve()
    if any(output.is_relative_to(source) or source.is_relative_to(output) for source in (current, fallback) if source is not None):
        raise ValueError("Output and research checkouts must be separate")
    attempted = identity(current)
    fallback_identity = (identity(fallback) if fallback is not None
                         else snapshot_identity(current, config["source_commit"]))
    if (config.get("source_repository") != REPOSITORY
            or fallback_identity["commit"] != config["source_commit"]
            or utc(fallback_identity["date"]) != utc(config["source_commit_date"])):
        raise ValueError("Fallback checkout does not match the reviewed snapshot")
    if not config["validation_run"].startswith("https://github.com/1337isnot1337/1337isnot1337.github.io/actions/runs/"):
        raise ValueError("Snapshot must identify its successful website validation")
    if utc(config["validated_at"]) < utc(config["source_commit_date"]):
        raise ValueError("Snapshot validation cannot precede its source commit")
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".catalogue-release-", dir=output.parent) as temporary, ExitStack() as cleanup:
        staging = Path(temporary)
        selected, selected_source, rendered = staging / "current", current, attempted
        mode = "current"
        try:
            run_builder(current, selected, base_url)
            verify_manifest(selected, attempted)
        except subprocess.CalledProcessError:
            print("::warning::Current catalogue sync did not pass; validating the explicitly dated snapshot.")
            mode = "snapshot"
            if fallback is None:
                # The partial clone downloads the old tree only on failure.
                fallback = staging / "fallback-source"
                git = ["git", "-C", str(current), "worktree"]
                subprocess.run([*git, "add", "--detach", str(fallback), fallback_identity["commit"]], check=True)
                cleanup.callback(subprocess.run, [*git, "remove", str(fallback)], check=True)
                if identity(fallback) != fallback_identity:
                    raise ValueError("Unexpected fallback checkout")
            selected, selected_source, rendered = staging / "snapshot", fallback, fallback_identity
            run_builder(fallback, selected, base_url)
            verify_manifest(selected, rendered)
        provenance = {"mode": mode, "source_repository": REPOSITORY,
                      "attempted_source": attempted, "rendered_source": rendered,
                      "current_catalogue_validation": "passed" if mode == "current" else "failed",
                      "rendered_catalogue_validation": "passed", "website_run": run_url,
                      "checked_at": datetime.now(timezone.utc).isoformat()}
        if mode == "snapshot":
            provenance["snapshot_previous_validation"] = {"at": config["validated_at"], "run": config["validation_run"]}
            provenance["notice_pages"] = annotate_snapshot(selected, provenance, config)
        verify_annotation(selected, provenance)
        search = defer_full_text(selected)
        if search:
            provenance["website_search"] = search
        provenance["website_reader"], provenance["breadcrumb_schema_pages"] = prepare_pages(selected)
        (selected / "catalogue-provenance.json").write_text(json.dumps(provenance, indent=2) + "\n")
        check_output(selected_source, selected)
        verify_manifest(selected, rendered)
        if identity(current) != attempted or (fallback is not None and identity(fallback) != fallback_identity):
            raise ValueError("Research input changed during the build")
        cleanup.close()
        promote(selected, output)
    print(json.dumps(provenance, indent=2))
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as summary:
            summary.write(f"## Catalogue: {mode}\n\n")
            summary.write(f"Attempted source: [{attempted['commit'][:7]}]({REPOSITORY}/commit/{attempted['commit']}).\n\n")
            summary.write(f"Rendered source: [{rendered['commit'][:7]}]({REPOSITORY}/commit/{rendered['commit']}), {readable(rendered['date'])}.\n\n")
            if mode == "snapshot":
                summary.write("Current catalogue validation did not pass. Every published catalogue page and its search/social metadata identify the dated snapshot. The snapshot was independently rebuilt and checked; no failed current-build files are included.\n")
    return provenance


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, required=True)
    snapshot = parser.add_mutually_exclusive_group(required=True)
    snapshot.add_argument("--fallback-source", type=Path)
    snapshot.add_argument("--snapshot-from-history", action="store_true",
                          help="Use the source repository's reviewed revision if the current build fails")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--base-url", required=True)
    parser.add_argument("--config", type=Path, default=HERE / "catalogue_snapshot.json")
    args = parser.parse_args()
    run_url = None
    if os.environ.get("GITHUB_RUN_ID"):
        run_url = f'https://github.com/{os.environ["GITHUB_REPOSITORY"]}/actions/runs/{os.environ["GITHUB_RUN_ID"]}'
    release(args.source, args.fallback_source, args.output, args.base_url,
            json.loads(args.config.read_text()), run_url)


if __name__ == "__main__":
    main()
