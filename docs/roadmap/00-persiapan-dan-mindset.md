# Modul 00: Persiapan, Mindset Senior & Setup Fondasi

> **Estimasi:** Minggu 1  
> **Tujuan:** Memahami perbedaan nyata antara Junior dan Senior, memetakan kebutuhan dari [`requirement.md`](../requirement.md), dan menyiapkan fondasi repository berstandar production.

---

## 1. Perbedaan Mindset: Junior vs Mid vs Senior

Naik ke level senior bukan soal menghafal lebih banyak library, melainkan **tanggung jawab (ownership), manajemen risiko, dan cara berpikir sistem**.

| Dimensi | Junior | Mid-Level | Senior (Target Lowongan Ini) |
| :--- | :--- | :--- | :--- |
| **Fokus Utama** | "Fitur jalan di laptop saya." | "Fitur rapi dan sesuai spesifikasi." | "Fitur aman di multi-tenant, tahan gagal, mudah dirawat tim, selaras bisnis." |
| **Cara Terima Tugas** | Butuh tiket sangat detail step-by-step. | Bisa memecah fitur menengah sendiri. | Terima spesifikasi bisnis/UX dari founder, rancang DB + API + UI end-to-end. |
| **Data & DB** | CRUD dasar. | Paham relasi, migration, index dasar. | Pikirkan tenant isolation, composite index, race condition, audit trail, zero-downtime migration. |
| **Security** | JWT sederhana. | Paham RBAC & validasi input. | Paham OIDC/SAML, tenant boundary, Secrets Manager, least privilege. |
| **Reliability** | Semua dijalankan sinkron di HTTP request. | Bisa pakai queue (BullMQ). | Pikirkan idempotency, retry/backoff, Dead Letter Queue, concurrency, observability. |
| **Kolaborasi** | Menerima feedback code review. | Memberi review kerapian kode. | Tetapkan standar engineering, tulis ADR, jaga backward compatibility (Web + Flutter). |

---

## 2. Pemetaan `requirement.md` → Kompetensi & Jebakan Umum

| Poin di Lowongan | Skill Inti yang Dibangun | Jebakan Umum Junior |
| :--- | :--- | :--- |
| Express, Prisma, BullMQ, Zod + NestJS | Layered architecture, DI, runtime validation, async worker | Semua logic ditumpuk di route handler; tidak validasi env; lupa graceful shutdown. |
| Multi-tenant, Cognito, per-org SSO, SAML/OIDC | `AsyncLocalStorage`, PostgreSQL RLS, RBAC multi-org, JWKS | Mengandalkan developer "ingat" menulis `where: { orgId }` di tiap query. |
| Normalised PostgreSQL & Prisma migrations | 3NF, composite index `(tenant_id, ...)`, transaksi | Asal pakai JSONB untuk semua data; migration merusak production. |
| Tasks, configurable forms, envelopes, scheduling | Versioning schema, state machine, S3 presigned URL, UTC | Mengubah form tanpa versioning; simpan waktu lokal bukan UTC. |
| Auditability from day one | Append-only `audit_logs` (`before`/`after`, actor, IP) | Hanya andalkan `createdAt`/`updatedAt` atau `console.log`. |
| React web portal + Flutter mobile app | TanStack Query, RHF + Zod, kontrak OpenAPI stabil | Copy-paste kode prototype; ubah field API sepihak hingga Flutter crash. |
| Tests, code review, AWS & CI/CD | Integration tests (DB nyata), GitHub Actions, AWS, Secrets Manager | Hanya mock berlebihan tanpa test DB; commit `.env` berisi secret. |

---

## 3. Konsep Inti Fase 0

1. **Strict TypeScript:** Aktifkan `strict: true` dan `noUncheckedIndexedAccess: true` di `tsconfig.json` agar bug `undefined` tertangkap saat compile, bukan di production.
2. **Environment Parity dengan Docker Compose:** Jangan instal Postgres/Redis manual secara acak di OS—definisikan seluruh dependensi lokal (PostgreSQL 16, Redis 7, MinIO S3, Mailpit) di `docker-compose.yml`.
3. **Fail-Fast Environment Validation:** Validasi seluruh `process.env` saat aplikasi start menggunakan Zod. Jika `DATABASE_URL` atau config penting kosong, aplikasi langsung berhenti dengan pesan error yang jelas.
4. **ADR (Architecture Decision Record):** Dokumen 1 halaman di `docs/adr/` yang mencatat *Konteks*, *Keputusan*, *Alternatif yang Dipertimbangkan*, dan *Konsekuensi*.

---

## 4. Checklist Praktik

- [ ] Tentukan struktur repo yang rapi (misal `apps/api`, `apps/web`, `packages/shared`, atau mulai dari `apps/api` yang siap berkembang ke monorepo).
- [ ] Inisialisasi TypeScript strict mode, ESLint, dan Prettier.
- [ ] Buat `docker-compose.yml` berisi:
  - PostgreSQL 16
  - Redis 7
  - MinIO (S3-compatible object storage lokal)
  - Mailpit (SMTP catcher lokal untuk uji notifikasi email)
- [ ] Buat `.env.example` yang lengkap (dan pastikan `.env` masuk `.gitignore`).
- [ ] Implementasikan `src/config/env.ts` dengan validasi Zod.
- [ ] Buat folder `docs/adr/` dan tulis `docs/adr/001-project-setup-and-stack.md`.
- [ ] Biasakan Git workflow: buat branch per task (`feat/...`), lakukan PR & self-review sebelum merge ke `main`.

---

## 5. Definition of Done (DoD)

- [ ] Menjalankan `docker compose up -d` menyalakan semua service infrastruktur lokal tanpa error.
- [ ] Aplikasi gagal start dengan pesan terstruktur jika salah satu environment variable wajib dihapus.
- [ ] `npm run lint` dan `npm run typecheck` lulus bersih (0 error).
- [ ] `ADR-001` sudah ditulis dan di-commit lewat Pull Request.

---

## 6. Pertanyaan Refleksi

1. Mengapa memvalidasi `process.env` saat startup jauh lebih baik daripada membaca `process.env.X` langsung di dalam fungsi service?
2. Mengapa seorang senior menulis ADR padahal ia bekerja sendiri atau di tim kecil?

---

[Daftar Isi](../senior-roadmap.md) | [Modul 01: Backend Production →](./01-backend-production.md)
