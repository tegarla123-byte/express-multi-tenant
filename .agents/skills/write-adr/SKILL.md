---
name: write-adr
description: >-
  Use this skill when documenting an architectural decision, comparing technical
  trade-offs, or adding a new ADR file under docs/adr/.
---

# Write an Architecture Decision Record (ADR)

ADRs record significant architectural choices so future developers and AI agents understand **why** the system is built the way it is.

## Steps

1. Inspect `docs/adr/` to determine the next sequential number (`NNN-short-kebab-title.md`).
2. Create `docs/adr/NNN-<slug>.md` using the structure below:

```markdown
# ADR-NNN: <Decision Title>

- **Status:** Accepted | Proposed | Superseded by ADR-XXX
- **Date:** YYYY-MM-DD
- **Related Modules / Files:** `path/to/key/files`

## Context

What problem or business requirement forces this decision? What constraints exist (security, multi-tenancy, team size, AWS budget, Flutter backward compatibility)?

## Decision

Clear, direct statement of what we chose and how it is enforced in code.

## Alternatives Considered

| Option | Pros | Cons | Why Rejected |
| :--- | :--- | :--- | :--- |
| Option A | ... | ... | ... |
| Option B | ... | ... | ... |

## Consequences

### Positive
- ...

### Trade-offs & Mitigations
- ...

## Verification

How tests, linters, or infrastructure checks prove this decision holds over time.
```

3. Keep ADRs concise (roughly 1 page) and link any new ADR from `README.md` or `docs/architecture.md` if foundational.
