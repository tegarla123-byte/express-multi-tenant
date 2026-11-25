# Modul 04: Complex Domain Modeling & Async Processing (BullMQ)

> **Estimasi:** Minggu 9–12  
> **Tujuan:** Mengimplementasikan 4 fitur inti dari [`requirement.md`](../requirement.md) — **Task Management**, **Configurable Forms**, **Document Envelopes**, dan **Scheduling** — lengkap dengan penanganan konkurensi, state machine, file storage aman, dan background worker BullMQ yang idempotent.

---

## 1. Kenapa Ini Penting di Level Senior?

Keempat fitur di lowongan ini bukan CRUD biasa—masing-masing menyimpan *edge case* klasik di sistem production:
- **Tasks:** Race condition saat diedit bersamaan & validasi relasi lintas tenant.
- **Configurable Forms:** Perubahan struktur form tidak boleh merusak data submission historis.
- **Document Envelopes:** Transisi status ketat (state machine), file besar, dan integritas bukti tanda tangan.
- **Scheduling & BullMQ:** Perbedaan timezone, penjadwalan ulang, retry kegagalan, dan **idempotency**.

---

## 2. Bedah 4 Domain Inti

### A. Task Management (Concurrency & Cross-Tenant Integrity)
- **Optimistic Locking:** Tambahkan kolom `version Int @default(1)` pada tabel `Task`. Saat client mengirim `PATCH`, ia harus menyertakan `version` terakhir yang dibacanya. Query update hanya berhasil jika `where: { id, organizationId, version }`, sambil menaikkan `version: { increment: 1 }`. Jika 0 baris ter-update → kembalikan `409 Conflict` agar user tidak saling menimpa perubahan (*lost update*).
- **Validasi Cross-Tenant FK:** Saat meng-assign task ke `assigneeId`, wajib pastikan `assigneeId` adalah member aktif di `organizationId` yang sama!

### B. Configurable Forms (Dynamic Schema + Immutable Versioning)
Jangan menyimpan daftar field form di satu baris yang terus ditimpa. Pisahkan menjadi 3 entitas:
1. `Form` (`id`, `organizationId`, `title`, `slug`)
2. `FormVersion` (`id`, `formId`, `versionNumber`, `status: DRAFT | PUBLISHED | ARCHIVED`, `schemaJson`)
3. `FormSubmission` (`id`, `organizationId`, `formVersionId`, `submittedById`, `answersJson`, `submittedAt`)

**Aturan Emas:**
- `FormVersion` yang sudah `PUBLISHED` bersifat **immutable** (tidak boleh diedit lagi; perubahan membuat `versionNumber + 1` berstatus `DRAFT`).
- Setiap `FormSubmission` selalu menunjuk ke `formVersionId` spesifik, sehingga data jawaban tahun lalu tetap bisa dibaca dengan akurat meski form versi terbaru sudah berubah total.
- Backend wajib melakukan **dynamic validation** terhadap `answersJson` berdasarkan `schemaJson` (jangan hanya mengandalkan validasi di React!).

### C. Document Envelopes (State Machine + S3 Presigned URL + Integrity)

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> SENT : send()
    DRAFT --> VOIDED : void()
    SENT --> VIEWED : open()
    SENT --> VOIDED : void()
    SENT --> EXPIRED : timeout
    VIEWED --> SIGNED : sign()
    VIEWED --> VOIDED : void()
    SIGNED --> COMPLETED : all_recipients_signed()
```

- **State Machine Eksplisit:** Definisikan peta transisi yang legal di domain service. Transisi ilegal (misal `COMPLETED → DRAFT`) wajib ditolak dengan `409 Conflict`.
- **Upload/Download Aman via S3/MinIO Presigned URL:**
  1. Client minta izin upload (`POST /envelopes/:id/upload-url`) dengan nama file, `contentType`, dan ukuran file.
  2. Backend cek permission tenant, validasi MIME type (misal hanya `application/pdf`) & batas ukuran (misal maks 10MB), lalu generate **Presigned PUT URL** berdurasi singkat (misal 5 menit) ke path terisolasi: `orgs/{orgId}/envelopes/{envelopeId}/{fileId}.pdf`.
  3. Client upload langsung ke S3/MinIO (hemat memori & bandwidth Node.js!).
  4. Untuk download, backend cek izin tenant lalu generate **Presigned GET URL** berdurasi 60 detik.
- **Tamper-Evident Integrity:** Hitung hash **SHA-256** dari file PDF dan simpan di database beserta jejak audit (IP, timestamp, actor) saat ditandatangani.

### D. Scheduling & Background Jobs (BullMQ + Redis)
- **Timezone Rule:**
  - Simpan **semua timestamp di PostgreSQL sebagai `TIMESTAMPTZ` (UTC)**.
  - Simpan timezone IANA (misal `Asia/Jakarta`, `America/New_York`) untuk konversi tampilan & perhitungan recurring schedule (termasuk Daylight Saving Time).
- **BullMQ Architecture:**
  - Jalankan worker di **proses terpisah** (`src/worker.ts`) dari HTTP API (`src/server.ts`) agar beban CPU (misal generate PDF) tidak memperlambat response API.
  - Pisahkan queue berdasarkan prioritas/jenis: `notifications`, `documents`, `schedules`.
  - Konfigurasikan `attempts` + `backoff: { type: 'exponential', delay: 2000 }` untuk error sementara (*transient errors*), dan pantau failed jobs (*Dead Letter*).
- **Idempotency (Sangat Penting!):**
  - Di sistem terdistribusi, job bisa tereksekusi lebih dari sekali (*at-least-once delivery*).
  - Pastikan setiap job **idempotent**: gunakan `jobId` deterministik (misal `reminder:${scheduleId}:${triggerAtIso}`) dan catat status eksekusi di DB dengan unique constraint (misal tabel `processed_events` atau kolom `sentAt`) sebelum mengirim email/notifikasi.
  - Jika jadwal diubah atau dibatalkan, **hapus/reschedule delayed job lama** di BullMQ menggunakan `jobId`-nya!

---

## 3. Jebakan Umum (Anti-Pattern)

- ❌ Menjalankan generate PDF atau kirim SMTP email secara sinkron di dalam HTTP controller (menyebabkan request timeout).
- ❌ Mengupload file PDF 20MB lewat `multer` ke disk container (container bersifat ephemeral dan rawan kehabisan RAM/disk).
- ❌ Menyimpan waktu jadwal tanpa timezone atau dalam waktu lokal server.
- ❌ Membiarkan job BullMQ mengirim email duplikat saat worker restart di tengah proses.

---

## 4. Checklist Praktik

- [ ] **Tasks:** Implementasikan CRUD Task, assignment (dengan cek membership tenant), filter + cursor pagination, dan **optimistic locking** (`version`).
- [ ] **Configurable Forms:** Implementasikan `Form`, `FormVersion` (immutable saat `PUBLISHED`), `FormSubmission`, serta dynamic runtime validator di backend dari `schemaJson`.
- [ ] **Document Envelopes:** Implementasikan state machine `DRAFT → SENT → VIEWED → SIGNED → COMPLETED / VOIDED`, S3/MinIO Presigned PUT/GET URL, dan penyimpanan SHA-256 hash dokumen.
- [ ] **BullMQ & Redis:**
  - Buat proses worker terpisah (`src/worker.ts`) dengan graceful shutdown.
  - Buat job async saat envelope dikirim/selesai: generate PDF ringkasan + audit certificate (`pdf-lib`) → simpan ke MinIO/S3 → kirim email ke Mailpit.
  - Buat fitur **Scheduling** dengan delayed job reminder otomatis + kemampuan cancel/reschedule reminder saat jadwal berubah.
- [ ] Tulis unit test untuk: State Machine Envelope, Dynamic Form Validator, dan Optimistic Locking conflict (`409`).
- [ ] Tulis integration test untuk idempotency job BullMQ (menjalankan job yang sama 2x tidak menghasilkan 2 email / 2 duplikat record).
- [ ] Tulis `docs/adr/004-domain-modeling-and-async-jobs.md`.

---

## 5. Definition of Done (DoD)

- [ ] Keempat fitur (Tasks, Forms, Envelopes, Scheduling) berjalan end-to-end, terisolasi per tenant (RLS), dan tercatat di `audit_logs`.
- [ ] Transisi status envelope yang ilegal dan update task dengan `version` usang ditolak dengan `409 Conflict`.
- [ ] Worker BullMQ memproses PDF dan email (terlihat masuk di UI Mailpit lokal) secara asynchronous dan aman terhadap retry/duplikasi.

---

## 6. Pertanyaan Refleksi

1. Jika BullMQ worker berhasil mengirim email via SMTP, lalu container crash sebelum sempat menandai `emailSent = true` di PostgreSQL, strategi apa yang bisa kamu gunakan untuk meminimalkan duplikasi?
2. Mengapa menyimpan `organizationId` di dalam payload job BullMQ wajib dilakukan (karena worker tidak punya HTTP request)?

---

[← Modul 03: Enterprise Auth & SSO](./03-enterprise-auth-sso.md) | [Daftar Isi](../senior-roadmap.md) | [Modul 05: React & Multi-Client →](./05-react-dan-multi-client.md)
