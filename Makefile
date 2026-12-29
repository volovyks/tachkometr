# Shortcuts for the commands in docs/development.md. Each target is one plain command, so it is fine to run them without make.
NODE_MODULES = node_modules/.package-lock.json

.PHONY: help serve build data check test ui lint format rating

help:
	@echo "make serve   - build the site and open it on http://localhost:8000"
	@echo "make build   - build the site into _site/"
	@echo "make data    - rebuild site/cars.csv and site/cars.min.json after a change in data/catalog/"
	@echo "make check   - everything CI checks: data in sync, types, calculation tests, lint"
	@echo "make test    - calculation tests only"
	@echo "make ui      - browser tests (see tests/ui/README.md)"
	@echo "make lint    - ruff lint and format check on scripts/ (skipped if ruff is not installed)"
	@echo "make rating  - build _site/rating/index.html (the yearly ranking by cost of owning; not kept in git, Pages builds it)"
	@echo "make format  - format Python (ruff), JavaScript and CSS (prettier)"

$(NODE_MODULES): package-lock.json
	npm ci

serve: build
	python3 -m http.server 8000 --directory _site

build: $(NODE_MODULES)
	python3 scripts/build_site.py

data:
	python3 scripts/build_cars.py

check: build
	npm run typecheck
	python3 scripts/validate_data.py
	python3 scripts/build_cars.py --check
	python3 scripts/build_site_data.py --check
	node --test "tests/*.test.ts"
	@$(MAKE) --no-print-directory lint

test: build
	node --test "tests/*.test.ts"

ui: $(NODE_MODULES)
	npm run test:ui

lint:
	@if command -v ruff >/dev/null 2>&1; then ruff check scripts && ruff format --check scripts; else echo "ruff is not installed, lint skipped (pipx install ruff)"; fi
	npx --yes prettier@3.10.3 --check .

format:
	ruff format scripts
	npx --yes prettier@3.10.3 --write .

rating: build
	node scripts/build_rating.ts
