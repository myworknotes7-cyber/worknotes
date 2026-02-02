# Makefile для PostgreSQL + Alembic + тестов

reset-db:
	docker-compose down -v
	docker-compose up -d postgres
	sleep 3
	alembic upgrade head

migrate:
	alembic upgrade head

test:
	pytest backend/tests -q

db-shell:
	docker exec -it $(shell docker ps -qf "name=postgres") psql -U worknotes -d worknotes

count-check:
	python tools/check_counts_sqlite_vs_postgres.py
