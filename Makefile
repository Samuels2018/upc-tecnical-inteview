# =============================================================================
# UPC Product Catalog — developer shortcuts
# =============================================================================
# Every target is intentionally small and explained in the help output.
# Run `make` or `make help` to see the available commands.
#
# Requirements:
#   - Docker Engine + Docker Compose v2
#   - Node.js 20+ and npm
# =============================================================================

SHELL := /bin/bash
COMPOSE := docker compose
DB_SERVICE := db
API_WORKSPACE := @upc/api

.DEFAULT_GOAL := help

.PHONY: help install db-up db-down db-status db-logs db-shell db-reset adminer \
	migrate migrate-revert load dev build lint lint-fix typecheck test test-e2e verify

# -----------------------------------------------------------------------------
# Help
# -----------------------------------------------------------------------------
help: ## Show this help message
	@echo ""
	@echo "UPC Product Catalog — available commands"
	@echo "========================================"
	@echo ""
	@echo "Setup"
	@echo "  make install              Install npm dependencies and build shared contracts"
	@echo ""
	@echo "Database (Docker Compose)"
	@echo "  make db-up                Start PostgreSQL and wait until it is healthy"
	@echo "  make db-down              Stop and remove containers (keeps data volume)"
	@echo "  make db-status            Show container status"
	@echo "  make db-logs              Follow PostgreSQL logs"
	@echo "  make db-shell             Open a psql shell inside the database container"
	@echo "  make db-reset             Destroy the data volume and start a clean database"
	@echo "  make adminer              Start Adminer at http://localhost:8080"
	@echo ""
	@echo "Application"
	@echo "  make migrate              Run TypeORM migrations"
	@echo "  make migrate-revert       Revert the last migration"
	@echo "  make load                 Run the idempotent CSV import"
	@echo "  make dev                  Start contracts watcher, API and frontend"
	@echo "  make build                Build contracts, API and frontend"
	@echo ""
	@echo "Quality"
	@echo "  make lint                 Run Biome checks"
	@echo "  make lint-fix             Format and auto-fix with Biome"
	@echo "  make typecheck            Type-check every workspace"
	@echo "  make test                 Run unit tests"
	@echo "  make test-e2e             Run API end-to-end tests"
	@echo "  make verify               Full pre-push verification"
	@echo ""

# -----------------------------------------------------------------------------
# Setup
# -----------------------------------------------------------------------------
install: ## Install dependencies and build the shared contracts package
	npm install

# -----------------------------------------------------------------------------
# Database (Docker Compose)
# -----------------------------------------------------------------------------
db-up: ## Start PostgreSQL and block until the healthcheck passes
	$(COMPOSE) up -d --wait $(DB_SERVICE)
	@echo "PostgreSQL is ready on localhost:$${POSTGRES_PORT:-5432}"

db-down: ## Stop containers without deleting the data volume
	$(COMPOSE) down

db-status: ## Show Docker Compose container status
	$(COMPOSE) ps

db-logs: ## Follow PostgreSQL logs
	$(COMPOSE) logs -f $(DB_SERVICE)

db-shell: ## Open a psql shell in the database container
	$(COMPOSE) exec $(DB_SERVICE) psql -U $${POSTGRES_USER:-prueba} -d $${POSTGRES_DB:-productos_upc}

db-reset: ## Destroy the data volume and start a clean database
	$(COMPOSE) down -v
	$(COMPOSE) up -d --wait $(DB_SERVICE)
	@echo "Database volume recreated. Run 'make migrate' and 'make load'."

adminer: ## Start the optional Adminer web client on port 8080
	$(COMPOSE) --profile tools up -d adminer
	@echo "Adminer available at http://localhost:8080"

# -----------------------------------------------------------------------------
# Application
# -----------------------------------------------------------------------------
migrate: ## Run TypeORM migrations
	npm run db:migrate -w $(API_WORKSPACE)

migrate-revert: ## Revert the last TypeORM migration
	npm run db:revert -w $(API_WORKSPACE)

load: ## Run the idempotent CSV import
	npm run load -w $(API_WORKSPACE)

dev: ## Start contracts watcher, API and frontend
	npm run dev

build: ## Build contracts, API and frontend
	npm run build

# -----------------------------------------------------------------------------
# Quality
# -----------------------------------------------------------------------------
lint: ## Run Biome checks
	npm run lint

lint-fix: ## Format and auto-fix with Biome
	npm run lint:fix

typecheck: ## Type-check every workspace
	npm run typecheck

test: ## Run unit tests
	npm run test

test-e2e: ## Run API end-to-end tests
	npm run test:e2e

verify: ## Run the full pre-push verification
	npm run verify
