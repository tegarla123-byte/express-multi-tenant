# Modul 01: Backend Production-Grade & Desain Database

> **Estimasi:** Minggu 2–3  
> **Tujuan:** Membangun fondasi backend Express + TypeScript + Prisma + Zod yang rapi, mudah di-test, observable, dan memiliki kontrak API jelas untuk Web (React) maupun Mobile (Flutter).

---

## 1. Kenapa Ini Penting di Level Senior?

Tutorial Express biasa sering menaruh validasi, query Prisma, dan business logic di satu file route. Begitu fitur membesar (ada 40+ endpoint, dikonsumsi React dan Flutter sekaligus), kode seperti itu cepat membusuk dan sulit di-test. Di level senior, struktur kode harus memisahkan tanggung jawab dengan tegas dan mempermudah anggota tim baru memahami pola kerja dalam 10 menit.

---

## 2. Konsep Inti

### A. Layered / Modular Architecture
Organisasikan kode berdasarkan **domain fitur** (bukan berdasarkan jenis file global seperti menumpuk 50 controller di satu folder):

```text
src/
├── config/           # env validation, logger, prisma client
├── common/           # AppError, middleware (error, validate, requestId), pagination
├── modules/
│   ├── health/
│   ├── organizations/
│   │   ├── org.routes.ts
│   │   ├── org.controller.ts   # Hanya urus HTTP req/res
│   │   ├── org.service.ts      # Business logic (tanpa import Express!)
│   │   ├── org.repository.ts   # Akses Prisma / DB
│   │   └── org.schema.ts       # Zod schemas & inferred types
│   └── ...
├── app.ts            # Wiring Express app (dipakai juga oleh integration test!)
└── server.ts         # Boot HTTP server + graceful shutdown
```

> **Tip Senior:** Memisahkan `app.ts` dari `server.ts` memungkinkan Supertest menguji Express app langsung tanpa harus membuka port jaringan.

### B. Zod sebagai Single Source of Truth
- Validasi `body`, `query`, dan `params` di layer middleware sebelum masuk controller.
- Gunakan inferensi tipe (`z.infer<typeof createTaskSchema>`) agar tipe TypeScript selalu sinkron dengan validasi runtime.
- Generate dokumentasi **OpenAPI 3.1 (Swagger)** langsung dari Zod schema (misal dengan `@asteasolutions/zod-to-openapi`) agar tim Flutter selalu punya spesifikasi API yang akurat.

### C. Centralized Error Handling (Format Seragam)
- Buat hierarki error eksplisit (`AppError`, `ValidationError` 400, `UnauthorizedError` 401, `ForbiddenError` 403, `NotFoundError` 404, `ConflictError` 409).
- Kembalikan response error yang konsisten (misal standar **RFC 7807 Problem Details**: `type`, `title`, `status`, `detail`, `requestId`, `errors`).
- Jangan pernah membocorkan stack trace atau raw error Prisma ke client di mode production!

### D. Observability & Lifecycle
- **Structured Logging (`pino` + `pino-http`):** Log dalam format JSON dengan `requestId` (Correlation ID) di setiap baris log agar mudah dilacak di CloudWatch.
- **Health Checks:**
  - `GET /health/live` → apakah proses Node.js hidup?
  - `GET /health/ready` → apakah koneksi ke PostgreSQL dan Redis sehat?
- **Graceful Shutdown:** Tangkap `SIGINT`/`SIGTERM`, hentikan penerimaan request baru, tunggu request aktif selesai, lalu tutup `prisma.$disconnect()` dan koneksi Redis.

### E. Prisma & PostgreSQL Hygiene
- Konvensi penamaan: `camelCase` di TypeScript/Prisma, `snake_case` di PostgreSQL via `@map` dan `@@map`.
- Pahami perbedaan `prisma migrate dev` (lokal) vs `prisma migrate deploy` (staging/production).
- Hindari **N+1 query** (gunakan `include`/`select` seperlunya atau batch query) dan hindari over-fetching kolom sensitif.
- Gunakan **cursor-based pagination** (`cursor`, `limit`, `nextCursor`) untuk daftar data yang besar/dinamis—lebih stabil daripada `offset` terutama untuk infinite scroll di Flutter.

---

## 3. Jebakan Umum (Anti-Pattern)

- ❌ Mengembalikan langsung objek Prisma mentah ke response HTTP (rawan membocorkan field internal seperti `passwordHash` atau metadata internal).
- ❌ Menulis `res.status(500).json({ error: err.message })` di setiap controller.
- ❌ Memakai `console.log` alih-alih structured logger.
- ❌ Memakai `prisma db push` untuk production alih-alih migration terversi.

---

## 4. Checklist Praktik

- [ ] Setup struktur modular di `apps/api/src/`.
- [ ] Setup Prisma + PostgreSQL dengan migration pertama dan konvensi `snake_case` di DB.
- [ ] Buat `AppError` hierarchy dan middleware global error handler (tangani juga error khusus Prisma seperti `P2002` Unique Constraint → `409 Conflict` dan `P2025` Record Not Found → `404 Not Found`).
- [ ] Buat middleware generik `validate(schema)` berbasis Zod untuk `body`, `query`, dan `params`.
- [ ] Pasang `pino` + middleware `X-Request-Id` sehingga setiap log mencantumkan `requestId`.
- [ ] Implementasikan `/health/live` dan `/health/ready` (cek DB & Redis).
- [ ] Implementasikan helper **cursor-based pagination** yang reusable.
- [ ] Setup generasi dokumen **OpenAPI** + endpoint `/docs` (Swagger UI).
- [ ] Implementasikan graceful shutdown di `server.ts`.

---

## 5. Definition of Done (DoD)

- [ ] Tidak ada `try/catch` boilerplate berulang di controller; error dari async handler otomatis diteruskan ke global error handler.
- [ ] Request dengan payload tidak valid selalu menghasilkan `400` dengan daftar error per field yang rapi dan konsisten.
- [ ] Endpoint `/health/ready` mengembalikan `503` jika container PostgreSQL dimatikan, dan `200` saat menyala.
- [ ] Spesifikasi OpenAPI tersedia di `/docs` dan bisa dicoba langsung.

---

## 6. Pertanyaan Refleksi

1. Mengapa `offset` pagination bermasalah pada data yang sering berubah (misal daftar task atau audit log) dibandingkan `cursor` pagination?
2. Mengapa `service` layer sebaiknya tidak meng-import tipe `Request` dan `Response` dari Express?

---

[← Modul 00: Persiapan & Mindset](./00-persiapan-dan-mindset.md) | [Daftar Isi](../senior-roadmap.md) | [Modul 02: Multi-Tenancy & Audit →](./02-multi-tenancy-audit.md)
