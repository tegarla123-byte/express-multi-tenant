# Modul 08: Interview Senior, Self-Review & Strategi Upwork

> **Waktu Penggunaan:** Dibaca berulang sepanjang perjalanan, terutama saat melatih *self-review* PR dan menjelang melamar kerja/klien.  
> **Tujuan:** Mengubah skill teknis yang sudah dibangun menjadi bukti nyata yang meyakinkan founder, hiring manager, dan klien di Upwork.

---

## 1. 9 "Senior Scenarios" (Latihan Interview & System Design)

Kamu siap melamar posisi senior jika kamu bisa menjawab **sambil menunjukkan implementasi nyatanya di repo ini** untuk 9 skenario berikut:

1. **Tenant Isolation:** *"Jika developer baru lupa menulis `where: { organizationId }` di query Prisma, bagaimana sistemmu mencegah kebocoran data?"*
   - *Kunci jawaban:* Defense in depth (`AsyncLocalStorage` + Prisma extension + **PostgreSQL RLS** dengan `SET LOCAL` + non-superuser DB role + automated cross-tenant integration tests).
2. **Zero-Downtime Migration:** *"Bagaimana me-rename kolom `full_name` → `display_name` di tabel berjuta baris tanpa downtime untuk web & Flutter versi lama?"*
   - *Kunci jawaban:* Pola **Expand & Contract** dalam 3 rilis terpisah + `prisma migrate deploy`.
3. **Concurrency:** *"Dua admin mengedit task yang sama secara bersamaan lalu menekan Save. Bagaimana mencegah perubahan salah satunya hilang diam-diam?"*
   - *Kunci jawaban:* **Optimistic Locking** dengan kolom `version` → `409 Conflict`.
4. **BullMQ Failure & Idempotency:** *"Worker mengirim email lalu container crash sebelum sempat update status DB. Saat retry, bagaimana mencegah email terkirim 2 kali?"*
   - *Kunci jawaban:* Deterministic `jobId`, idempotency key + unique constraint di DB, serta outbox/state check sebelum aksi eksternal.
5. **Dynamic Form Evolution:** *"Admin menghapus field dari form yang sudah diisi 300 user bulan lalu. Bagaimana menampilkan submission lama tanpa error?"*
   - *Kunci jawaban:* Pisahkan `Form` dan `FormVersion` yang immutable saat `PUBLISHED`; `FormSubmission` selalu merujuk ke `formVersionId`.
6. **Secure File Upload:** *"Kenapa upload PDF memakai S3 Presigned URL, dan bagaimana mencegah user mengupload file berbahaya atau melebihi batas ukuran?"*
   - *Kunci jawaban:* Hemat bandwidth/RAM API, validasi MIME + size sebelum sign URL, bucket S3 private, path terisolasi `orgs/{orgId}/...`, expiry pendek, dan verifikasi SHA-256 / content scanning.
7. **Multi-Org SSO:** *"Bagaimana satu aplikasi mendukung Org A (Okta SAML), Org B (Google OIDC), dan Org C (email + password) sekaligus?"*
   - *Kunci jawaban:* AWS Cognito sebagai federation broker + tabel `OrganizationAuthConfig` + alur **Home Realm Discovery** berdasarkan email domain.
8. **Query Performance:** *"Daftar task melambat saat satu org punya 200.000 baris. Bagaimana cara mendiagnosis dan memperbaikinya?"*
   - *Kunci jawaban:* `EXPLAIN ANALYZE`, pastikan composite index diawali `organization_id`, ganti offset ke cursor pagination, dan gunakan `select` secukupnya.
9. **Mobile Backward Compatibility:** *"User Flutter versi lama belum update, padahal web portal butuh perubahan struktur response. Apa strategimu?"*
   - *Kunci jawaban:* API versioning (`/api/v1`), perubahan additive-only, OpenAPI contract testing, dan deprecation window sebelum menghapus field lama.

---

## 2. Checklist Self-Review PR Ala Senior

Gunakan checklist ini setiap kali kamu membuka Pull Request (bahkan di proyek solo ini!):

- [ ] **Tenant Safety:** Semua query DB, Redis cache key (`org:{orgId}:...`), S3 object key (`orgs/{orgId}/...`), dan payload BullMQ sudah membawa & memvalidasi `organizationId`?
- [ ] **Auth & Authz:** Endpoint memverifikasi *siapa user-nya* (JWT/JWKS) DAN *apakah dia berhak* (membership + permission)?
- [ ] **Input Validation:** Seluruh `body`, `query`, `params` divalidasi dengan Zod?
- [ ] **Auditability:** Aksi mutasi tercatat di `audit_logs` dalam transaksi yang sama, tanpa membocorkan data rahasia (password/token)?
- [ ] **Database Hygiene:** Tidak ada N+1 query? Query baru terdukung index? Operasi multi-tabel dibungkus transaksi?
- [ ] **Migration Safety:** Apakah migration aman untuk zero-downtime dan tidak mematahkan API yang sedang berjalan?
- [ ] **Resilience:** Apa yang terjadi jika Redis, S3, atau SMTP timeout?
- [ ] **Tests:** Ada test untuk *happy path*, *error path*, dan *cross-tenant attempt*?

---

## 3. Mengubah Repo Ini Menjadi "Etalase Senior"

Ketika selesai minimal sampai **Modul 04** (dan idealnya **Modul 06**), poles `README.md` di root repository agar reviewer bisa langsung menilai kualitasmu dalam 2 menit:

1. **Diagram Arsitektur** (Mermaid) + ringkasan masalah bisnis yang diselesaikan.
2. **Engineering Highlights:** Tautkan langsung ke folder `docs/adr/` (menunjukkan kamu berpikir tentang *trade-off*, bukan sekadar ikut tutorial).
3. **Bukti Kualitas:** Badge GitHub Actions CI passing, contoh output *Tenant Isolation Tests*, dan tangkapan layar OpenAPI Swagger UI.
4. **Video Demo 3–5 Menit (Loom):**
   - Tunjukkan login & org switcher.
   - Tunjukkan bukti isolasi tenant (akses ID milik Org B gagal).
   - Buat dynamic form → isi submission → publish versi baru → submission lama tetap utuh.
   - Upload PDF via Presigned URL → kirim envelope → tunjukkan BullMQ worker memproses job & email masuk → buka Audit Log Viewer.

---

## 4. Strategi Melamar di Upwork untuk Role Senior / Founder-Facing

Founder di Upwork yang mencari senior bukan sekadar mencari "tukang ketik kode"—mereka mencari **partner teknis yang memberi rasa tenang (*peace of mind*)**.

### Formula Proposal Upwork yang Menonjol
1. **Jangan mulai dengan perkenalan klise** (*"Hello, I am a passionate full stack developer with X years..."*).
2. **Langsung bahas inti teknis proyek mereka (Paragraf 1):**
   - Tunjukkan bahwa kamu membaca kebutuhan mereka dengan teliti: sebutkan **multi-tenant data isolation**, **auditability**, dan **stabilitas kontrak API untuk React + Flutter**.
3. **Berikan 1–2 bukti nyata (Paragraf 2):**
   - Ceritakan secara ringkas arsitektur yang sudah kamu bangun (misal: *"Saya membangun sistem multi-tenant Express + Prisma + PostgreSQL RLS + BullMQ + React dengan automated cross-tenant tests dan S3 Presigned URLs"*) + sertakan link repo & demo Loom 3 menit.
4. **Ajukan 2 pertanyaan tajam layaknya Senior (Paragraf 3):**
   - Contoh untuk [`requirement.md`](../requirement.md):
     - *"Untuk configurable forms, apakah sudah diperlukan immutable schema versioning agar submission historis tetap valid ketika admin mengubah field?"*
     - *"Untuk per-org SSO di Cognito, apakah tahap awal fokus pada OIDC/SAML spesifik (seperti Entra ID/Okta) atau perlu alur self-serve onboarding per organisasi?"*
5. **Tutup dengan ajakan diskusi singkat (Call to Action):**
   - Tawarkan call 15 menit untuk mereview UX flow / prototype React mereka dan memetakan milestone pengiriman pertama.

---

## 5. Kapan Mulai Melamar?

Jangan menunggu 100% sempurna baru berani mencoba pasar:
- **Setelah Modul 02:** Mulai lamar role *Mid-Level Backend / Full-Stack* untuk melatih interview nyata.
- **Setelah Modul 04:** Sudah sangat kompetitif untuk proyek SaaS Full-Stack menengah–atas di Upwork.
- **Setelah Modul 06 + 07:** Siap melamar penuh percaya diri untuk posisi **Senior Full-Stack Engineer** seperti [`requirement.md`](../requirement.md).

---

[← Modul 07: Bonus Express ke NestJS](./07-bonus-express-ke-nestjs.md) | [Daftar Isi](../senior-roadmap.md)
