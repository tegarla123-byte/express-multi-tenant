# Roadmap Menuju Senior Full-Stack Engineer

Hub pembelajaran bertahap untuk naik level dari **Junior** ke **Senior Full-Stack Engineer** (Node.js, Multi-Tenant SaaS, React & AWS) berdasarkan kebutuhan nyata di [`requirement.md`](./requirement.md).

---

## Arsitektur Target Proyek (`express-multi-tenant`)

```mermaid
flowchart TB
    subgraph Clients
        Web["React Admin Portal (Web)"]
        Mobile["Flutter App (API Consumer via OpenAPI)"]
    end

    subgraph Auth["Identity & Auth"]
        IdP["AWS Cognito / Keycloak (OIDC & SAML SSO)"]
    end

    subgraph Backend["Node.js API & Workers"]
        API["Express + TypeScript + Zod API"]
        Worker["BullMQ Background Workers"]
    end

    subgraph Data["Data & Storage Layer"]
        PG["PostgreSQL (Normalised Multi-Tenant + RLS)"]
        Redis["Redis (BullMQ Queues & Cache)"]
        S3["AWS S3 / MinIO (Document Envelopes)"]
        SM["AWS Secrets Manager"]
    end

    Web --> IdP
    Mobile --> IdP
    Web --> API
    Mobile --> API
    API --> PG
    API --> Redis
    API --> S3
    API --> SM
    Redis --> Worker
    Worker --> PG
    Worker --> S3
```

---

## Daftar Modul & Progress Tracker

Kerjakan secara berurutan. Jangan pindah modul sebelum **Definition of Done (DoD)** di modul tersebut terpenuhi.

| Modul | Fokus Utama | Estimasi | Status | ADR Terkait |
| :--- | :--- | :---: | :---: | :--- |
| [00 — Persiapan, Mindset & Setup](./roadmap/00-persiapan-dan-mindset.md) | Peta Gap Senior, Bedah Requirement, Docker, TS Strict, Git Workflow | Minggu 1 | ⬜ Belum Mulai | `ADR-001` |
| [01 — Backend Production & Desain DB](./roadmap/01-backend-production.md) | Express Modular, Zod, Prisma, Error Handling, Logging, OpenAPI | Minggu 2–3 | ⬜ Belum Mulai | — |
| [02 — Multi-Tenancy, RBAC & Auditability](./roadmap/02-multi-tenancy-audit.md) | `AsyncLocalStorage`, PostgreSQL RLS, RBAC, Audit Log, Isolation Tests | Minggu 4–6 | ⬜ Belum Mulai | `ADR-002` |
| [03 — Enterprise Auth & Per-Org SSO](./roadmap/03-enterprise-auth-sso.md) | OIDC/JWKS, Keycloak/Cognito, Home Realm Discovery, Secrets Manager | Minggu 7–8 | ⬜ Belum Mulai | `ADR-003` |
| [04 — Domain Kompleks & BullMQ](./roadmap/04-domain-dan-bullmq.md) | Tasks, Configurable Forms, Document Envelopes, Scheduling & Idempotency | Minggu 9–12 | ⬜ Belum Mulai | `ADR-004` |
| [05 — React Portal & Multi-Client](./roadmap/05-react-dan-multi-client.md) | TanStack Query, RHF + Zod, Org Switcher, Dynamic Forms, Kontrak Flutter | Minggu 13–15 | ⬜ Belum Mulai | — |
| [06 — Testing, CI/CD & AWS Ops](./roadmap/06-testing-cicd-aws.md) | Testing Pyramid, Docker Prod, GitHub Actions, AWS & Runbook | Minggu 16–18 | ⬜ Belum Mulai | `ADR-005` |
| [07 — Bonus: Express ke NestJS](./roadmap/07-bonus-express-ke-nestjs.md) | Pemetaan konsep Express → NestJS & latihan mini-service | Minggu 19 | ⬜ Belum Mulai | — |
| [08 — Interview, Self-Review & Upwork](./roadmap/08-interview-dan-karir.md) | 9 Senior Scenarios, Checklist PR, Strategi Portofolio & Proposal Upwork | Berjalan | ⬜ Belum Mulai | — |

---

## Cara Menggunakan Panduan Ini

1. **Belajar sambil membangun:** Setiap modul langsung dipraktikkan di repository `express-multi-tenant` ini.
2. **Gunakan Git seperti tim nyata:** Buat branch per fitur (`feat/...`), lakukan self-review menggunakan checklist di [Modul 08](./roadmap/08-interview-dan-karir.md), lalu merge via Pull Request.
3. **Dokumentasikan keputusan:** Tulis ADR singkat di `docs/adr/` untuk melatih kemampuan menjelaskan *trade-off* ke founder dan interviewer.
4. **Milestone karir:**
   - Selesai **Modul 02** → siap bersaing di role *Mid-Level Backend/Full-Stack*.
   - Selesai **Modul 04** → portofolio sangat kuat untuk *SaaS Full-Stack*.
   - Selesai **Modul 06 + 07** → siap melamar role **Senior Full-Stack Engineer** seperti di [`requirement.md`](./requirement.md).
