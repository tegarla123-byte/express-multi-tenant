# Modul 06: Testing Pyramid, CI/CD, Observability & AWS Operations

> **Estimasi:** Minggu 16–18  
> **Tujuan:** Menguasai pengiriman software secara otomatis, aman, dan dapat dioperasikan di cloud (*"Deploy and operate services on AWS, and contribute to CI/CD and infrastructure decisions"*).

---

## 1. Kenapa Ini Penting di Level Senior?

Kode yang bagus di laptop belum bernilai sampai berjalan stabil di production dan bisa di-deploy berkali-kali tanpa rasa takut. Di startup kecil tempat kamu bekerja langsung dengan founder, seorang senior diharapkan mampu membangun pipeline CI/CD, mendesain arsitektur AWS yang aman & hemat biaya, serta melakukan troubleshooting saat terjadi insiden di production.

---

## 2. Konsep Inti

### A. Testing Pyramid yang Realistis
- **Unit Tests (Cepat & Banyak):** Uji pure business logic tanpa DB/network — state machine envelope, dynamic form validator, permission matrix, helper timezone.
- **Integration Tests (Paling Bernilai untuk Backend Ini):** Uji Express API + Prisma + PostgreSQL RLS + Redis sungguhan (pakai service container di CI atau Testcontainers). Fokus pada **tenant isolation, transaksi, audit log, dan idempotency**.
- **E2E Tests (Sedikit tapi Kritis):** Gunakan **Playwright** untuk 2–3 alur paling penting (login → buat task → ganti org → pastikan task tidak terlihat; upload & kirim document envelope).

### B. Production Docker Hygiene
- Gunakan **multi-stage `Dockerfile`**: stage 1 (`builder`) untuk install devDependencies & compile TypeScript/Prisma; stage 2 (`runner`) hanya berisi hasil build + production dependencies.
- Jalankan container sebagai **non-root user** (`USER node`).
- Siapkan `.dockerignore` agar `node_modules`, `.git`, `.env`, dan file test tidak ikut masuk image.

### C. CI/CD Pipeline (GitHub Actions)
Setiap kali Pull Request dibuka, pipeline CI otomatis memverifikasi:
1. `lint` & `typecheck` (API + Web)
2. `prisma validate` & cek migration consistency
3. `unit tests`
4. `integration tests` (dengan PostgreSQL & Redis service containers di GitHub Actions)
5. `docker build` (memastikan image production bisa dibangun)

### D. Arsitektur AWS untuk Stack Lowongan Ini
Pahami peran masing-masing layanan AWS dan cara mereka saling terhubung secara aman:

```mermaid
flowchart TB
    Internet(("Internet / Users")) --> CF["CloudFront + S3 (React Web Portal)"]
    Internet --> ALB["Application Load Balancer (HTTPS / ACM)"]
    Internet --> Cognito["AWS Cognito (OIDC + SAML SSO)"]

    subgraph VPC["AWS VPC"]
        subgraph Public["Public Subnets"]
            ALB
        end
        subgraph Private["Private Subnets"]
            API["ECS Fargate: API Service"]
            Worker["ECS Fargate: BullMQ Worker"]
            RDS[("Amazon RDS PostgreSQL")]
            Redis[("ElastiCache Redis")]
        end
    end

    ALB --> API
    API --> RDS
    API --> Redis
    Worker --> RDS
    Worker --> Redis
    API --> S3["Amazon S3 (Private Bucket - Envelopes)"]
    Worker --> S3
    API --> SM["AWS Secrets Manager"]
    Worker --> SM
    API --> CW["CloudWatch Logs & Alarms"]
    Worker --> CW
```

- **Prinsip Keamanan AWS:**
  - **Private Subnets:** RDS PostgreSQL dan ElastiCache Redis **tidak boleh** punya akses publik dari internet.
  - **IAM Roles (Least Privilege):** ECS Task Role hanya boleh mengakses bucket S3 spesifik dan secret spesifik di Secrets Manager—**jangan pernah** memakai IAM Access Key statis di production.
  - **Private S3 Bucket:** Akses file dokumen hanya melalui Presigned URL yang digenerate backend.
- **Zero-Downtime Prisma Migration (Expand & Contract):**
  - Jangan langsung `DROP COLUMN` atau `RENAME COLUMN` dalam satu rilis!
  - Rilis 1 (*Expand*): Tambah kolom baru (nullable) → kode mulai menulis ke kolom lama & baru → backfill data lama.
  - Rilis 2 (*Switch*): Kode mulai membaca dari kolom baru.
  - Rilis 3 (*Contract*): Hapus kolom lama setelah tidak ada kode production yang membacanya.

---

## 3. Jebakan Umum (Anti-Pattern)

- ❌ Membuka port PostgreSQL RDS (`5432`) ke `0.0.0.0/0` di Security Group AWS.
- ❌ Menjalankan `prisma migrate dev` di server production (wajib pakai `prisma migrate deploy`!).
- ❌ Menaruh API dan BullMQ Worker di satu container yang di-scale bersamaan tanpa kendali concurrency.
- ❌ Tidak memasang **AWS Budgets Alert** saat belajar di akun AWS pribadi (risiko tagihan lupa mematikan RDS/NAT Gateway).

---

## 4. Checklist Praktik

- [ ] Buat multi-stage `Dockerfile` untuk `api` (dan target/command terpisah untuk `worker`) dengan non-root user.
- [ ] Buat GitHub Actions `.github/workflows/ci.yml` yang menjalankan lint, typecheck, unit test, integration test (PostgreSQL + Redis), dan Docker build.
- [ ] Tulis minimal 2 E2E test kritis dengan **Playwright**.
- [ ] Buat dokumentasi arsitektur cloud di `docs/adr/005-aws-architecture-and-deployment.md`.
- [ ] **Opsional / Sangat Direkomendasikan (AWS Hands-On):**
  - Pasang **AWS Budget Alert** (misal batas \$5/bulan) terlebih dahulu!
  - Coba deploy versi MVP ke AWS (RDS Free Tier + S3 + Cognito + Secrets Manager + ECS/EC2) atau definisikan infrastrukturnya dengan **Terraform / AWS CDK** di folder `infra/`.
  - Pastikan ada script/langkah `terraform destroy` agar resource lab tidak menimbulkan biaya berlebih.
- [ ] Tulis `docs/runbook.md` singkat berisi:
  - Cara melihat & memfilter log berdasarkan `requestId` di CloudWatch.
  - Cara menangani antrean BullMQ yang menumpuk/gagal.
  - Prosedur rollback deployment & strategi zero-downtime migration.

---

## 5. Definition of Done (DoD)

- [ ] Pull Request di GitHub menampilkan status hijau (CI passed) termasuk seluruh *tenant isolation integration tests*.
- [ ] Docker image production berhasil dibangun dan berjalan sebagai non-root user.
- [ ] Kamu bisa menjelaskan aliran jaringan (VPC, Security Group, IAM Role, Secrets Manager, S3 Presigned URL, CloudWatch) tanpa ragu.

---

## 6. Pertanyaan Refleksi

1. Mengapa `prisma migrate deploy` digunakan di CI/CD production alih-alih `prisma migrate dev`?
2. Jika lonjakan trafik membuat API melambat, bagaimana membedakan apakah bottleneck ada di CPU Node.js, koneksi PostgreSQL (connection pool habis), atau antrean BullMQ?

---

[← Modul 05: React & Multi-Client](./05-react-dan-multi-client.md) | [Daftar Isi](../senior-roadmap.md) | [Modul 07: Bonus Express ke NestJS →](./07-bonus-express-ke-nestjs.md)
