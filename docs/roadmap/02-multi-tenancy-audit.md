# Modul 02: Multi-Tenancy, RBAC & Auditability

> **Estimasi:** Minggu 4–6  
> **Tujuan:** Membangun isolasi data antar organisasi yang aman secara arsitektural (*by design*), kontrol akses berbasis peran (RBAC), dan sistem audit log *append-only* sejak hari pertama.

---

## 1. Kenapa Ini Modul Paling Kritis?

Di produk B2B SaaS, **kebocoran data antar tenant (*cross-tenant data leak*) adalah insiden fatal** yang bisa menghancurkan bisnis. Lowongan di [`requirement.md`](../requirement.md) secara eksplisit menekankan: *"multi-tenancy, security, and auditability matter from day one"*.

Jika isolasi data hanya mengandalkan ingatan developer untuk menulis `where: { organizationId }` di setiap query, suatu hari pasti akan ada satu endpoint yang lupa dan membocorkan data klien lain.

---

## 2. Konsep Inti

### A. Memilih Strategi Multi-Tenancy
Ada 3 pendekatan utama di PostgreSQL:
1. **Database-per-Tenant:** Isolasi paling tinggi, tapi biaya mahal dan migrasi skema untuk ribuan tenant sangat kompleks.
2. **Schema-per-Tenant:** Satu DB banyak schema PostgreSQL. Menengah, tapi connection pooling & Prisma migration tetap rumit saat tenant tumbuh.
3. **Shared Database + Shared Schema (Normalized + RLS):** Semua tenant berbagi tabel dengan kolom `organization_id`. Paling efisien dan cocok dengan kalimat *"normalised multi-tenant schema"* di lowongan, **asalkan** dijaga dengan lapisan keamanan berlapis (*Defense in Depth*).

### B. Defense in Depth untuk Tenant Isolation (3 Lapisan)

```mermaid
flowchart LR
    Req["HTTP Request + JWT + Org Header"] --> L1["Lapis 1: AsyncLocalStorage (Tenant Context)"]
    L1 --> L2["Lapis 2: Prisma Client Extension (Auto-Scoping)"]
    L2 --> L3["Lapis 3: PostgreSQL Row-Level Security (RLS)"]
    L3 --> DB[("PostgreSQL Tables")]
```

1. **Lapis 1 — Request Context (`AsyncLocalStorage`):** Setelah autentikasi & verifikasi membership, simpan `{ tenantId, userId, role, requestId }` di Node.js `AsyncLocalStorage` agar bisa diakses aman oleh service/audit logger tanpa harus mengoper parameter ke semua fungsi.
2. **Lapis 2 — ORM Layer (Prisma Client Extensions):** Extension Prisma otomatis menyisipkan `organizationId` pada query dan mencegah mutasi lintas tenant.
3. **Lapis 3 — Database Layer (PostgreSQL RLS — *Gold Standard*):**
   - Aktifkan `ENABLE ROW LEVEL SECURITY` dan `FORCE ROW LEVEL SECURITY` di setiap tabel milik tenant.
   - Buat policy: `USING (organization_id = current_setting('app.current_tenant_id', true)::uuid)`.
   - Di awal transaksi, jalankan `SET LOCAL app.current_tenant_id = '<orgId>'`.
   - **Hasilnya:** Bahkan jika ada bug di kode atau raw SQL yang lupa `WHERE`, PostgreSQL sendiri yang menolak mengembalikan baris milik tenant lain!
   - *(Penting: Pastikan user database yang dipakai aplikasi **bukan** superuser / `BYPASSRLS`, karena superuser melewati aturan RLS!)*

### C. Indexing Multi-Tenant
Pada tabel multi-tenant, hampir semua query memfilter `organization_id` terlebih dahulu. Karena itu, **selalu letakkan `organization_id` di posisi pertama pada composite index**, misalnya:
- `@@index([organizationId, status, createdAt])`
- `@@unique([organizationId, slug])` (dua organisasi berbeda boleh punya slug yang sama, tapi dalam satu organisasi harus unik).

### D. Multi-Org RBAC
Satu `User` bisa tergabung di banyak `Organization` dengan peran berbeda (misal `ADMIN` di Org A, `MEMBER` di Org B):
- Model: `Organization` ↔ `Membership (userId, organizationId, role, status)` ↔ `User`.
- Pisahkan antara **Role** (`OWNER`, `ADMIN`, `MEMBER`, `AUDITOR`) dan **Permission** (`tasks:read`, `tasks:write`, `forms:publish`, `audit:read`). Pengecekan di endpoint sebaiknya berbasis permission (`requirePermission('forms:publish')`), bukan hardcode `if (role === 'ADMIN')`.

### E. Auditability from Day One
Buat tabel `audit_logs` yang **append-only** (tidak ada endpoint UPDATE/DELETE, bahkan di level DB role bisa dicabut hak `UPDATE`/`DELETE`-nya):
- Kolom penting: `id`, `organizationId`, `actorId`, `actorEmail`, `action` (misal `task.updated`, `envelope.signed`), `resourceType`, `resourceId`, `beforeState` (JSONB), `afterState` (JSONB), `ipAddress`, `userAgent`, `requestId`, `createdAt`.
- **Aturan Transaksi:** Penulisan audit log untuk mutasi data **wajib berada di dalam transaksi database yang sama** dengan mutasi datanya, agar tidak pernah terjadi data berubah tapi audit log gagal tersimpan (atau sebaliknya).

---

## 3. Jebakan Umum (Anti-Pattern)

- ❌ Mempercayai `organizationId` dari request body/header tanpa memverifikasi bahwa `userId` benar-benar punya `Membership` aktif di organisasi tersebut.
- ❌ Menjalankan aplikasi dengan akun `postgres` superuser saat memakai RLS (RLS tidak berlaku untuk superuser!).
- ❌ Menggunakan `SET` tanpa `LOCAL` pada connection pool (state tenant bisa "bocor" ke request berikutnya yang memakai ulang koneksi DB yang sama!).
- ❌ Menyimpan field sensitif (token, password, secret) ke dalam `beforeState`/`afterState` di `audit_logs`.

---

## 4. Checklist Praktik

- [ ] Desain skema Prisma: `Organization`, `User`, `Membership`, `AuditLog` (plus satu resource uji coba, misal `Project` atau `Task`).
- [ ] Buat role PostgreSQL khusus aplikasi (`app_user`) tanpa privilege `SUPERUSER`/`BYPASSRLS` di init script Docker.
- [ ] Tulis Prisma migration SQL untuk mengaktifkan **PostgreSQL RLS** pada tabel-tabel ber-tenant.
- [ ] Implementasikan `TenantContext` menggunakan `AsyncLocalStorage` dan helper `withTenantTransaction(tenantId, fn)` yang menjalankan `SET LOCAL app.current_tenant_id`.
- [ ] Implementasikan middleware `requireTenantMembership` dan `requirePermission(permission)`.
- [ ] Implementasikan `AuditService.record(tx, ...)` yang otomatis mengambil `actorId`, `tenantId`, `requestId`, `ipAddress` dari context, serta melakukan *redaction* field sensitif.
- [ ] Setup **Vitest + Supertest** melawan database PostgreSQL test sungguhan.
- [ ] Tulis minimal **15 Tenant Isolation & RBAC Integration Tests**, mencakup:
  - Org A `GET` list tidak pernah memuat data Org B.
  - Org A `GET /resource/:idMilikOrgB` → `404`.
  - Org A `PATCH` & `DELETE /resource/:idMilikOrgB` → gagal & data Org B utuh.
  - User yang bukan member Org B mengirim header `X-Org-Id: <orgB>` → `403`.
  - Role `MEMBER` mencoba aksi khusus `ADMIN` → `403`.
  - Setiap create/update/delete tercatat di `audit_logs` dengan `beforeState`/`afterState` akurat.
- [ ] Tulis `docs/adr/002-multi-tenancy-and-rls.md`.

---

## 5. Definition of Done (DoD)

- [ ] Seluruh integration test isolasi tenant dan RBAC lulus pada PostgreSQL sungguhan.
- [ ] Uji bukti RLS: bahkan jika kamu sengaja membuat query tanpa `where: { organizationId }` di dalam `withTenantTransaction`, PostgreSQL tetap hanya mengembalikan data milik tenant aktif.
- [ ] `ADR-002` menjelaskan alasan memilih Shared Schema + RLS dibanding Database-per-Tenant dan Schema-per-Tenant.

---

## 6. Pertanyaan Refleksi

1. Apa bahayanya memakai `SET app.current_tenant_id` tanpa kata kunci `LOCAL` ketika memakai connection pooling (seperti PgBouncer atau Prisma pool)?
2. Mengapa mengakses resource milik tenant lain lebih baik mengembalikan `404 Not Found` daripada `403 Forbidden`? (Petunjuk: *resource ID enumeration*).

---

[← Modul 01: Backend Production](./01-backend-production.md) | [Daftar Isi](../senior-roadmap.md) | [Modul 03: Enterprise Auth & SSO →](./03-enterprise-auth-sso.md)
