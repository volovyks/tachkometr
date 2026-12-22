#!/usr/bin/env python3
"""Marks a built copy of the site (_site/) with its environment: develop or prod.

The same code is published twice (see docs/development.md, "Environments and releases"):
  prod     tachkometr.com.ua          from main, GitHub Pages
  develop  dev.tachkometr.com.ua      from develop, Cloudflare Pages

For every environment the version goes into the footer of index.html (a release tag like v2026.12.20
on prod, the branch and commit elsewhere). For develop it also:
  - adds a coloured label in the corner of every page, so a test copy is never mistaken for the real site;
  - closes the copy to search engines: <meta name="robots" content="noindex"> on every page,
    robots.txt that disallows everything and an X-Robots-Tag header (_headers, read by Cloudflare Pages);
  - sends visits to a separate GoatCounter site, or turns counting off when none is given,
    so test visits never mix with the real statistics.

  python3 scripts/mark_env.py _site --env develop --host dev.tachkometr.com.ua --version "develop · 1a2b3c4" \
      [--goatcounter tachkometr-dev]
"""

import argparse
import html as html_lib
import re
from pathlib import Path

COUNTER = "tachkometr.goatcounter.com"
COUNTER_MODULE = "js/ui/analytics.js"  # the model pages and the rating count with it; index.html has its own script
LABEL = {"develop": ("DEV", "#d9480f")}


def label_html(env, version):
    text, color = LABEL[env]
    return (
        f'<div data-env-label style="position:fixed;left:50%;top:0;transform:translateX(-50%);z-index:2147483647;'
        f"padding:1px 8px;border-radius:0 0 6px 6px;background:{color};color:#fff;"
        f'font:600 11px/1.4 system-ui,sans-serif;letter-spacing:.04em;opacity:.9;pointer-events:none">'
        f"{text} · {html_lib.escape(version)}</div>"
    )


def mark_page(text, env, host, version, counter):
    if env != "prod":
        if 'name="robots"' not in text:
            text = re.sub(r"(<head[^>]*>)", r'\1\n<meta name="robots" content="noindex, nofollow">', text, count=1)
        text = re.sub(r"(</body>)", label_html(env, version) + r"\n\1", text, count=1)
        if counter:
            text = text.replace(COUNTER, f"{counter}.goatcounter.com")
            text = re.sub(r'location\.hostname === "[^"]*"', f'location.hostname === "{host}"', text)
        else:
            text = re.sub(r'location\.hostname === "[^"]*"', "false", text)
    return text


def mark_counter(code, host, counter):
    """Counts the visits of this copy on its own GoatCounter site, or on no address at all."""
    code = re.sub(r'PUBLIC_HOST = "[^"]*"', f'PUBLIC_HOST = "{host if counter else ""}"', code)
    return code.replace(COUNTER, f"{counter}.goatcounter.com") if counter else code


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("site")
    ap.add_argument("--env", choices=["develop", "prod"], required=True)
    ap.add_argument("--host", required=True)
    ap.add_argument("--version", required=True)
    ap.add_argument("--goatcounter", default="", help="GoatCounter code for this environment; empty turns counting off")
    a = ap.parse_args()
    site = Path(a.site)

    pages = 0
    for page in site.rglob("*.html"):
        old = page.read_text(encoding="utf-8")
        new = mark_page(old, a.env, a.host, a.version, a.goatcounter if a.env != "prod" else "")
        if page == site / "index.html":
            ver = f'<span class="site-ver"> · Версія {html_lib.escape(a.version)}</span>'
            new = re.sub(r"(</footer>)", ver + r"\1", new, count=1)
        if new != old:
            page.write_text(new, encoding="utf-8")
            pages += 1

    if a.env != "prod":
        module = site / COUNTER_MODULE
        module.write_text(mark_counter(module.read_text(encoding="utf-8"), a.host, a.goatcounter), encoding="utf-8")
        (site / "robots.txt").write_text("User-agent: *\nDisallow: /\n", encoding="utf-8")
        (site / "_headers").write_text("/*\n  X-Robots-Tag: noindex, nofollow\n", encoding="utf-8")
        for f in ("sitemap.xml", "CNAME"):
            (site / f).unlink(missing_ok=True)
    print(f"{a.env}: marked {pages} pages, version {a.version}")


if __name__ == "__main__":
    main()
