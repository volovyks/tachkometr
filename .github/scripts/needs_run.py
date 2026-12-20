"""Чи потрібна перевірка: чи є серед змінених файлів хоч один, що не підпадає під SKIP.

Замість paths-ignore у тригерах: з paths-ignore GitHub не запускає workflow зовсім, і обов'язкова перевірка
на develop ніколи не з'являється, тож PR з автозлиттям чекав би вічно. Тепер workflow запускається завжди,
а цей скрипт вирішує, чи йти важким задачам. Пропущена задача для GitHub — зелена.

Виклик: python3 .github/scripts/needs_run.py <base-sha> <head-sha>; SKIP — шаблони по одному в рядку,
як у paths-ignore: * — будь-що в межах однієї папки, ** — будь-що разом із папками.
Пише run=true|false у $GITHUB_OUTPUT.
"""

import os
import re
import subprocess
import sys


def to_regex(pattern):
    parts = re.split(r"(\*\*|\*)", pattern)
    out = "".join(".*" if p == "**" else "[^/]*" if p == "*" else re.escape(p) for p in parts)
    return re.compile(out + r"\Z")


def main():
    base, head = sys.argv[1], sys.argv[2]
    skip = [to_regex(p.strip()) for p in os.environ.get("SKIP", "").splitlines() if p.strip()]
    if not base or set(base) == {"0"}:
        run, why = True, "немає попереднього коміту для порівняння"
    else:
        diff = subprocess.run(["git", "diff", "--name-only", f"{base}...{head}"], capture_output=True, text=True)
        if diff.returncode != 0:
            run, why = True, "не вдалося порівняти коміти: " + diff.stderr.strip()
        else:
            files = [f for f in diff.stdout.splitlines() if f]
            needed = [f for f in files if not any(r.match(f) for r in skip)]
            run = bool(needed) or not files
            why = f"змінено {needed[0]}" if needed else ("файлів не змінено" if not files else "усі зміни в SKIP")
    print(f"run={'true' if run else 'false'} ({why})")
    with open(os.environ["GITHUB_OUTPUT"], "a") as fh:
        fh.write(f"run={'true' if run else 'false'}\n")


if __name__ == "__main__":
    main()
