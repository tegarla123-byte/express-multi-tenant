# Modul 05: React Web Portal & Multi-Client Readiness (Flutter)

> **Estimasi:** Minggu 13–15  
> **Tujuan:** Membangun web admin portal React berstandar production (bukan kode prototype) dan menjaga kontrak API yang aman serta *backward-compatible* untuk aplikasi mobile Flutter.

---

## 1. Kenapa Ini Penting di Level Senior?

Di [`requirement.md`](../requirement.md), kamu diminta *"turning detailed specifications, UX flows, and an existing React prototype into production features"* sekaligus melayani **aplikasi Flutter terpisah yang mengonsumsi API yang sama**. Prototype biasanya hanya fokus pada tampilan (hardcoded data, state berantakan, tidak ada penanganan error/loading/tenant switch). Tugas senior adalah mengubahnya menjadi arsitektur frontend yang bersih dan menjaga API tidak memecahkan klien mobile.

---

## 2. Konsep Inti

### A. Arsitektur Frontend Production (Feature-Based)
```text
apps/web/src/
├── app/              # Router, Providers (QueryClient, Auth, Tenant)
├── lib/              # Typed API client, auth PKCE helper, error parser
├── components/       # Reusable UI primitives (Button, Modal, DataTable)
└── features/
    ├── auth/         # Login + Home Realm Discovery
    ├── tasks/        # API hooks, komponen list/detail/modal task
    ├── forms/        # Form Builder + Dynamic Form Renderer
    ├── envelopes/    # Upload via Presigned URL + Status Timeline
    └── audit/        # Audit Log Viewer dengan filter
```

### B. Server State vs Client State
- Gunakan **TanStack Query (React Query)** untuk semua data dari API (caching, background refetch, pagination, optimistic updates, loading & error state).
- Gunakan state lokal / context ringan hanya untuk UI state (modal terbuka, tema, active `orgId`).
- **Tenant Switcher Safety (Sangat Kritis!):** Saat user berpindah dari Org A ke Org B, kamu **wajib memanggil `queryClient.clear()`**! Jika lupa, data cache Org A bisa tampil sekilas saat user sudah berada di Org B (*client-side tenant leak*).

### C. Forms & Validasi (React Hook Form + Zod)
- Gunakan **React Hook Form + `@hookform/resolvers/zod`** untuk form statis agar performant dan type-safe.
- Jika memakai monorepo, bagikan schema validasi Zod lewat `packages/shared-schemas` agar validasi frontend & backend selalu sinkron.
- Untuk **Configurable Forms**, bangun komponen `<DynamicFormRenderer schema={version.schemaJson} />` yang secara dinamis me-render input sesuai tipe field (`text`, `number`, `select`, `date`, `checkbox`) dan memvalidasinya sebelum submit.

### D. RBAC di UI (UX vs Security)
- Buat komponen helper `<Can permission="forms:publish">...</Can>` untuk menyembunyikan tombol yang tidak boleh diakses user.
- **Ingat:** Menyembunyikan tombol di React hanyalah **UX**, bukan keamanan! Backend tetap wajib menolak request tidak berizin.

### E. Menjaga Kontrak API untuk Aplikasi Flutter
Berbeda dengan web (yang langsung ter-update saat kamu deploy), user aplikasi **Flutter** sering terlambat update berminggu-minggu. Karena itu:
- Gunakan prefix versi API: `/api/v1/...`.
- **Aturan Backward Compatibility:**
  - ✅ Aman: Menambah field opsional baru di response, menambah endpoint baru.
  - ❌ Breaking: Menghapus/me-rename field di response, mengubah tipe data (misal `string` → `number`), mengubah struktur error, atau menambah field *required* baru pada request yang sudah ada.
- Gunakan strategi **Expand & Contract** saat perlu mengubah kontrak data: tambahkan field baru berdampingan dengan field lama → rilis Flutter versi baru → tunggu adopsi → baru hapus field lama di versi berikutnya.

---

## 3. Jebakan Umum (Anti-Pattern)

- ❌ Fetching API di dalam `useEffect` tanpa abort controller, caching, dan penanganan race condition.
- ❌ Lupa mengosongkan cache TanStack Query saat user logout atau berganti organisasi.
- ❌ Mengupload file ke backend Express dulu lalu diteruskan ke S3, padahal sudah ada Presigned URL.
- ❌ Membiarkan uncaught runtime error di satu komponen membuat seluruh halaman menjadi layar putih kosong (tidak ada Error Boundary).

---

## 4. Checklist Praktik

- [ ] Setup `apps/web` dengan React + TypeScript + Vite + Tailwind (atau UI library pilihan) + TanStack Query + React Hook Form + Zod.
- [ ] Buat typed API client yang otomatis menyisipkan `Authorization: Bearer <token>` dan header `X-Org-Id: <activeOrgId>`, serta menangani refresh token / redirect saat `401`.
- [ ] Implementasikan alur Login dengan **Home Realm Discovery** (input email → deteksi password vs SSO).
- [ ] Implementasikan **Organization Switcher** yang mem-flush seluruh cache TanStack Query saat berganti tenant.
- [ ] Bangun 4 halaman fitur utama:
  - **Tasks:** List dengan cursor pagination, filter, create/edit, dan penanganan error `409 Conflict` (optimistic locking).
  - **Configurable Forms:** Builder sederhana untuk membuat/publish `FormVersion` + **Dynamic Form Renderer** untuk mengisi form.
  - **Document Envelopes:** Upload PDF langsung ke MinIO/S3 via Presigned URL (dengan progress bar), kirim envelope, lihat status, dan download.
  - **Audit Logs:** Tabel filterable menampilkan siapa mengubah apa beserta diff `before`/`after`.
- [ ] Tambahkan `ErrorBoundary`, loading skeletons, empty states, dan toast notification untuk error RFC 7807 dari backend.
- [ ] Tulis frontend test (Vitest + React Testing Library) untuk: Org Switcher (memastikan cache dibersihkan), `<Can>` RBAC component, dan `<DynamicFormRenderer>`.
- [ ] Pastikan file OpenAPI (`openapi.json`) bisa di-export dari backend (simulasikan seolah tim Flutter akan meng-generate Dart client dari file tersebut).

---

## 5. Definition of Done (DoD)

- [ ] Seluruh alur bisnis utama berjalan mulus dari browser tanpa error di console.
- [ ] Berpindah organisasi langsung memuat data organisasi baru tanpa menampilkan sisa cache organisasi sebelumnya.
- [ ] Upload & download PDF berjalan langsung ke MinIO/S3 menggunakan Presigned URL.

---

## 6. Pertanyaan Refleksi

1. Mengapa TanStack Query lebih cocok daripada Redux untuk menyimpan data hasil fetch API?
2. Jika tim Flutter mengeluh app versi lama mereka crash setelah kamu merilis perubahan API, perubahan seperti apa yang paling mungkin menyebabkannya dan bagaimana mencegahnya di CI?

---

[← Modul 04: Domain & BullMQ](./04-domain-dan-bullmq.md) | [Daftar Isi](../senior-roadmap.md) | [Modul 06: Testing, CI/CD & AWS →](./06-testing-cicd-aws.md)
