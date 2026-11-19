---
name: database-design
description: Design SQLAlchemy models, migrations, queries, transactions and database safety.
---

# Database design

- Establish schema ownership and the repository interface with the backend owner. Bind values in
  SQL; validate any dynamic identifiers separately. Make constraints and transaction boundaries
  explicit.
- Use one synchronous SQLAlchemy session per request or explicitly scoped unit of work; do not
  share it across concurrent tasks or threads. Roll back failed operations and release resources.
- Review indexes, pagination, query count and execution plans when relevant. Avoid N+1 queries and
  unbounded collections. Use fixed-precision decimal types for money, with explicit scale and
  rounding rules.
- Use the central Alembic revision chain. Test migrations on empty and representative existing
  data. Disabling a module must not delete tables or data.
- For Oracle production, prepare reviewed SQL and a DBA procedure; test against the supported
  Oracle version before claiming compatibility. SQLite tests do not establish Oracle behavior.
- Document irreversible changes, backfill, locking, backup and rollback limits. Never connect to
  production or apply migrations without explicit authorization.
