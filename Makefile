# Shortcuts for the commands in docs/development.md. Each target is one plain command, so it is fine to run them without make.
.PHONY: help serve build check test ui lint format rating

help:
	@echo "make serve   - site on http://localhost:8000"
	@echo "make build   - rebuild site/cars.csv, site/cars.min.json and the ?v= marks of the styles and code"
	@echo "make check   - everything CI checks: data in sync, calculation tests, lint"
	@echo "make test    - calculation tests only"
	@echo "make ui      - browser tests (npm ci first; see tests/ui/README.md)"
	@echo "make lint    - ruff lint and format check on scripts/ (skipped if ruff is not installed)"
	@echo "make rating  - build site/rating/index.html (the yearly ranking by cost of owning; not kept in git, Pages builds it)"
	@echo "make format  - format scripts/ (ruff) and site/js, site/sw.js, site/styles.css (prettier)"

serve:
	python3 -m http.server 8000 --directory site

build:
	python3 scripts/build_cars.py
	python3 scripts/stamp_assets.py

check:
	python3 scripts/validate_data.py
	python3 scripts/build_cars.py --check
	python3 scripts/build_site_data.py --check
	node --test "tests/*.test.js"
	@$(MAKE) --no-print-directory lint

test:
	node --test "tests/*.test.js"

ui:
	npm run test:ui

lint:
	@if command -v ruff >/dev/null 2>&1; then ruff check scripts && ruff format --check scripts; else echo "ruff is not installed, lint skipped (pipx install ruff)"; fi
	npx --yes prettier@3.10.3 --check site/js site/sw.js site/styles.css

format:
	ruff format scripts
	npx --yes prettier@3.10.3 --write site/js site/sw.js site/styles.css

rating:
	node scripts/build_rating.js
