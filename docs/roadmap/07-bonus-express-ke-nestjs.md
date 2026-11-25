# Modul 07 (Bonus): Jembatan dari Express ke NestJS

> **Estimasi:** Minggu 19 (1 Minggu)  
> **Tujuan:** Memetakan seluruh pola arsitektur Express yang sudah kamu bangun ke **NestJS**, karena [`requirement.md`](../requirement.md) menyebut Express di bagian tugas harian sekaligus NestJS di bagian Tech Stack.

---

## 1. Kenapa Ada Express dan NestJS di Satu Lowongan?

Ini sangat umum terjadi di startup yang sedang berkembang:
- Backend lama/inti dibangun dengan **Express**, lalu layanan baru dibangun dengan **NestJS** (atau sedang migrasi bertahap).
- Kabar baiknya: di balik layar, NestJS secara default berjalan di atas **Express**! Jika kamu sudah menguasai layered architecture, Dependency Injection, Zod, Prisma, dan BullMQ di Express (Modul 01–04), belajar NestJS hanya soal memahami **konvensi dan decorator-nya**.

---

## 2. Tabel Pemetaan Konsep: Express → NestJS

| Pola yang Kamu Bangun di Express | Padanan Resmi di NestJS | Catatan Penting |
| :--- | :--- | :--- |
| Folder per domain (`modules/tasks/`) | `@Module({ imports, controllers, providers })` | Enkapsulasi jelas antar modul. |
| Express Router + Controller | `@Controller('tasks')`, `@Get()`, `@Post()` | Routing deklaratif berbasis decorator. |
| Service + Repository (DI manual) | `@Injectable()` Providers + Built-in DI Container | Constructor injection otomatis, mudah di-mock saat test. |
| Auth & RBAC Middleware | **Guards** (`CanActivate`) + Custom Decorator (`@RequirePermissions(...)`) | Guard dieksekusi setelah middleware, sebelum interceptor/pipe. |
| Middleware Validasi Zod | **Pipes** (`ZodValidationPipe` / `nestjs-zod`) | Validasi & transformasi parameter/body sebelum masuk handler. |
| `AsyncLocalStorage` Tenant Context | **Middleware / Interceptor** + `nestjs-cls` | Pola paling populer di NestJS untuk membawa `tenantId` & `requestId` ke seluruh layer. |
| Global Error Handler | **Exception Filters** (`@Catch()`) | Format error RFC 7807 terpusat. |
| `pino-http` Logger | `nestjs-pino` | Structured JSON logging dengan Correlation ID otomatis. |
| BullMQ Manual Setup | `@nestjs/bullmq` (`@InjectQueue`, `@Processor`) | Worker terintegrasi dengan DI Container NestJS. |
| Swagger dari Zod | `@nestjs/swagger` + `nestjs-zod` | Generasi OpenAPI otomatis untuk Flutter. |

---

## 3. Memahami Request Lifecycle NestJS

Salah satu hal yang sering ditanyakan saat interview NestJS adalah urutan eksekusi request:

```text
Incoming Request
  → 1. Middleware (logging, AsyncLocalStorage / CLS)
  → 2. Guards (Auth JWT/JWKS, Tenant Membership, RBAC)
  → 3. Interceptors (Before — timing, audit context)
  → 4. Pipes (Zod validation & transformation)
  → 5. Controller & Service (Business logic + Prisma RLS)
  → 6. Interceptors (After — response serialization)
  → 7. Exception Filters (Jika ada error di tahap mana pun)
→ HTTP Response
```

---

## 4. Checklist Latihan Praktik (Mini-Service 1 Minggu)

- [ ] Buat folder kecil terpisah (misal `apps/api-nestjs-lab` atau repo latihan singkat) menggunakan NestJS CLI.
- [ ] Port **1 modul lengkap** dari proyek Express-mu (rekomendasi: modul **Tasks** + **Multi-Tenant RLS** + **RBAC Guard** + **BullMQ Queue**).
- [ ] Gunakan `nestjs-cls` (berbasis `AsyncLocalStorage`) untuk menyimpan `tenantId` dan `actorId`.
- [ ] Implementasikan `ZodValidationPipe` dan `RbacGuard` dengan custom decorator `@RequirePermissions('tasks:write')`.
- [ ] Implementasikan global `ProblemDetailsExceptionFilter` agar format error-nya identik dengan versi Express.
- [ ] Tulis minimal 5 integration test menggunakan `@nestjs/testing` + Supertest (termasuk test lintas tenant).

---

## 5. Definition of Done (DoD)

- [ ] Kamu bisa menjelaskan kelebihan & kekurangan Express (fleksibel, ringan, kontrol penuh) vs NestJS (terstruktur, opini kuat, cocok untuk tim membesar).
- [ ] Kamu sudah pernah menulis langsung Guard, Pipe, Interceptor, Exception Filter, dan BullMQ Processor di NestJS—bukan cuma baca dokumentasinya.

---

[← Modul 06: Testing, CI/CD & AWS](./06-testing-cicd-aws.md) | [Daftar Isi](../senior-roadmap.md) | [Modul 08: Interview & Karir →](./08-interview-dan-karir.md)
