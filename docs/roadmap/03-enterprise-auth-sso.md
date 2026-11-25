# Modul 03: Enterprise Auth, Cognito & Per-Org SSO

> **Estimasi:** Minggu 7–8  
> **Tujuan:** Menguasai arsitektur autentikasi B2B SaaS nyata: OAuth 2.0/OIDC, verifikasi JWT via JWKS, per-org SSO (SAML/OIDC federation), dan manajemen secret yang aman.

---

## 1. Kenapa Ini Penting di Level Senior?

Di aplikasi B2B enterprise, klien perusahaan tidak mau karyawannya membuat password baru di aplikasimu—mereka ingin login memakai **Okta, Microsoft Entra ID (Azure AD), atau Google Workspace** milik kantor mereka (*SSO*). Di sisi lain, klien startup kecil mungkin tetap ingin login pakai email & password biasa. Lowongan ini secara spesifik menyebut: **AWS Cognito, per-org SSO modes, SAML/OIDC federation, dan Secrets Manager**.

---

## 2. Konsep Inti

### A. OAuth 2.0 & OIDC (Authorization Code + PKCE)
- Jangan pernah pakai Implicit Flow (sudah usang/tidak aman) atau Resource Owner Password Flow untuk browser/mobile.
- Gunakan **Authorization Code Flow with PKCE** — standar resmi untuk SPA (React) dan Mobile App (Flutter).
- Pahami perbedaan 3 token:
  - **ID Token:** Bukti identitas user (profil: `sub`, `email`, `name`).
  - **Access Token:** Kunci untuk mengakses API kamu (diverifikasi backend!).
  - **Refresh Token:** Untuk memperbarui access token tanpa login ulang.

### B. Verifikasi JWT Production (JWKS)
- Pada arsitektur Cognito / Keycloak / Auth0, backend **tidak** menandatangani token sendiri dengan secret statis (`HS256`).
- Identity Provider (IdP) menandatangani JWT dengan *Private Key* (`RS256`), lalu mempublikasikan *Public Key* di endpoint **JWKS** (`/.well-known/jwks.json`).
- Backend memverifikasi JWT menggunakan library seperti `jose` dengan mengecek: signature (dari JWKS yang di-cache), `iss` (issuer), `aud` (audience/client_id), dan `exp` (expiry).

### C. SAML 2.0 vs OIDC Federation & AWS Cognito
- **Identity Provider (IdP):** Okta, Entra ID, Google Workspace (tempat akun karyawan disimpan).
- **Service Provider (SP) / Broker:** AWS Cognito User Pool (atau Keycloak di lokal) yang menjembatani aplikasimu dengan berbagai IdP SAML/OIDC milik tiap organisasi, sehingga backend kamu cukup memahami **satu format JWT standar** dari Cognito/Keycloak!

### D. Per-Org SSO Modes & Home Realm Discovery (HRD)
Setiap organisasi bisa memilih mode login sendiri di tabel `OrganizationAuthConfig`:
- `PASSWORD_ONLY`: Login pakai email + password biasa.
- `SSO_OPTIONAL`: Boleh pakai password atau SSO.
- `SSO_ENFORCED`: Wajib SSO (login password ditolak untuk domain email perusahaan tersebut).

**Alur Home Realm Discovery:**
1. User memasukkan emailnya dulu di halaman login (`budi@acme.com`).
2. Frontend memanggil `POST /api/v1/auth/discover` dengan `{ email }`.
3. Backend mengecek domain `acme.com` di `OrganizationAuthConfig`.
4. Jika `SSO_ENFORCED`, backend mengembalikan `{ mode: "SSO", provider: "cognito-acme-saml", authorizeUrl: "..." }`; jika tidak, kembalikan `{ mode: "PASSWORD" }`.

### E. Secrets Management
- Secret production (DB credentials, API key, signing keys) **tidak** boleh disimpan di repo Git atau disalin manual lewat chat.
- Gunakan pola abstraksi `SecretsProvider`:
  - Di lokal → membaca dari `.env` (tervalidasi Zod).
  - Di AWS production → membaca dari **AWS Secrets Manager** menggunakan IAM Role (tanpa AWS Access Key statis!).

---

## 3. Jebakan Umum (Anti-Pattern)

- ❌ Memverifikasi JWT dengan `jwt.decode()` alih-alih `jwt.verify()` (siapa pun bisa memalsukan token!).
- ❌ Lupa memvalidasi `iss` dan `aud` pada JWT.
- ❌ Memercayai `role` atau `orgId` di dalam JWT tanpa mengecek apakah user tersebut baru saja dicabut aksesnya (*revoked*) di tabel `Membership`.
- ❌ Mengizinkan domain klaim SSO sembarangan tanpa verifikasi kepemilikan domain (misal DNS TXT verification di sistem nyata).

---

## 4. Checklist Praktik

- [ ] Tambahkan **Keycloak** ke `docker-compose.yml` (sebagai emulator gratis & lokal untuk AWS Cognito yang mendukung OIDC, JWKS, dan SAML federation) — *atau* gunakan AWS Cognito Free Tier.
- [ ] Buat realm dan client OIDC PKCE untuk Web & Mobile di Keycloak/Cognito.
- [ ] Refactor middleware autentikasi di Express agar memverifikasi Bearer JWT melalui **JWKS** menggunakan library `jose` (lengkap dengan validasi `iss`, `aud`, `exp`).
- [ ] Sinkronkan `sub` (Identity Provider Subject ID) ke tabel `User` (`externalAuthId`) saat login pertama (*Just-In-Time Provisioning* atau *Invite Acceptance*).
- [ ] Buat tabel `OrganizationAuthConfig` (`organizationId`, `ssoMode`, `verifiedDomains`, `idpType`, `idpIdentifier`).
- [ ] Implementasikan endpoint `POST /api/v1/auth/discover` (Home Realm Discovery).
- [ ] Implementasikan endpoint `GET /api/v1/me` (mengembalikan profil user + daftar organisasi & role miliknya untuk org switcher di React/Flutter).
- [ ] Buat abstraksi `SecretsProvider` dengan dua implementasi: `EnvSecretsProvider` (lokal) dan `AwsSecretsManagerProvider` (menggunakan `@aws-sdk/client-secrets-manager`).
- [ ] Tulis integration test untuk token valid, token expired, token invalid signature, dan skenario `SSO_ENFORCED`.
- [ ] Tulis `docs/adr/003-auth-and-per-org-sso.md`.

---

## 5. Definition of Done (DoD)

- [ ] Endpoint protected menolak request tanpa token, token expired, atau token yang dimodifikasi (`401 Unauthorized`).
- [ ] Login untuk email dari organisasi `SSO_ENFORCED` mengarahkan ke alur SSO, sementara organisasi `PASSWORD_ONLY` tetap bisa login normal.
- [ ] Tidak ada secret atau credential yang di-hardcode di source code.

---

## 6. Pertanyaan Refleksi

1. Mengapa aplikasi mobile (Flutter) dan web SPA (React) menggunakan OAuth 2.0 **PKCE** dan tidak boleh menyimpan `client_secret`?
2. Jika seorang karyawan dipecat dan aksesnya dicabut di organisasi, sementara JWT-nya masih berlaku 15 menit lagi, bagaimana sistemmu memastikan dia langsung kehilangan akses ke API?

---

[← Modul 02: Multi-Tenancy & Audit](./02-multi-tenancy-audit.md) | [Daftar Isi](../senior-roadmap.md) | [Modul 04: Domain Kompleks & BullMQ →](./04-domain-dan-bullmq.md)
