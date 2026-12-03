GO ?= go
JS_DIR := $(shell test -f webapp/package.json && echo webapp || echo .)
JS_TEST := $(shell test -f webapp/package.json && echo test:browser || echo test)

.PHONY: all setup test security dist
all: dist

setup:
	cd $(JS_DIR) && npm ci

test:
	node scripts/check-manifest.mjs
	test -z "$$($(GO) fmt ./server/...)"
	$(GO) vet ./server/...
	$(GO) test -race ./server/...
	cd $(JS_DIR) && npm run $(JS_TEST)

security:
	$(GO) run golang.org/x/vuln/cmd/govulncheck@v1.1.4 ./...
	cd $(JS_DIR) && npm audit --audit-level=high
	$(GO) run github.com/zricethezav/gitleaks/v8@v8.24.3 git --no-banner --redact

dist:
	node scripts/check-manifest.mjs
	cd $(JS_DIR) && npm run build
	GO="$(GO)" node scripts/package.mjs
