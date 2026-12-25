#!/usr/bin/env python3
"""Run the collection's own page checks with its pages parsed on every core.

The checks stay in the collection. Most of their time goes to parsing pages, and
each page is parsed on its own. This shares out that step and changes no check.
"""
from concurrent.futures import ProcessPoolExecutor
import multiprocessing
from pathlib import Path
import sys


def main():
    source, output = (Path(argument).resolve() for argument in sys.argv[1:])
    sys.path.insert(0, str(source / "scripts"))
    import check_site

    parse = check_site.Page
    files = sorted(output.rglob("*.html"))
    with ProcessPoolExecutor(mp_context=multiprocessing.get_context("fork")) as pool:
        parsed = dict(zip(files, pool.map(parse, files, chunksize=8)))
    check_site.Page = lambda path: parsed.pop(path) if path in parsed else parse(path)
    sys.argv = [check_site.__file__, str(output)]
    check_site.main()


if __name__ == "__main__":
    main()
