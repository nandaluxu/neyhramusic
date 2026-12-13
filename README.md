# NeyhraMusic

Aplikasi web streaming musik full-stack (Node.js + Express + Vanilla JS/CSS) dengan rekomendasi personal, lirik tersinkronisasi + terjemahan, antrean interaktif, 8 tema gradien, serta impor playlist dari Spotify & YouTube Music.

## Fitur Utama

- **Beranda Personal**: Menyesuaikan daftar lagu (*Untuk Kamu*), koleksi rekomendasi, rak *Lainnya dari Artis*, dan *Baru Saja Diputar* berdasarkan riwayat dengar dan lagu disukai.
- **Pemutar Audio Multi-Sumber**: Resolver audio 5-tier dengan proxy Range-aware (`/api/music/play`), Media Session API, antrean geser-hapus, dan pintasan keyboard (`Space`, `/`, `L`, `Q`, `F`, `M`, `Esc`).
- **Layar Penuh & Lirik Tersinkronisasi**: Cover 3D tilt, mode *Lagu Serupa*, *Credits*, panel lirik kanan (tombol mic), dan terjemahan otomatis.
- **Pencarian & Penjelajahan**: Dropdown saran pencarian langsung, halaman `cari.html` dengan *Artis yang Kamu Suka* dan 16 kategori *Genre & Mood*.
- **Manajemen & Impor Playlist**: Kolase 2x2 otomatis, upload cover & banner custom, modal *Edit detail* (nama, deskripsi, status privat/publik), serta impor playlist publik dari Spotify, YouTube Music, atau daftar teks di halaman **Pengaturan**.
- **8 Tema Gradien**: Monochrome (default), Graphite & Lime, Slate & Coral, Tokyo Midnight, Kurogane Indigo, Obsidian Pitch, Nordic Amber, dan Rosewood Dusk.

## Menjalankan Secara Lokal

```bash
cp .env.example .env
npm install
npm start
```

Aplikasi akan berjalan di `http://localhost:3000`. Tanpa mengisi `.env`, seluruh fitur musik, profil lokal, dan penghitung pendengar tetap berjalan normal dengan mode fallback lokal.

## Deploy ke Vercel (MongoDB + Upstash Redis + OAuth)

1. Push proyek ke GitHub lalu import ke Vercel (`vercel.json` dan `api/index.js` sudah siap).
2. Tambahkan environment variables dari `.env.example` di **Vercel > Project Settings > Environment Variables**:
   - `APP_URL` (misal `https://neyhramusic.vercel.app`) dan `SESSION_SECRET`
   - `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` (callback: `<APP_URL>/api/auth/google/callback`)
   - `DISCORD_CLIENT_ID` & `DISCORD_CLIENT_SECRET` (callback: `<APP_URL>/api/auth/discord/callback`)
   - `GITHUB_CLIENT_ID` & `GITHUB_CLIENT_SECRET` (callback: `<APP_URL>/api/auth/github/callback`)
   - `MONGODB_URI` & `MONGODB_DB` untuk menyimpan data akun, playlist, lagu disukai, following, & riwayat
   - `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` untuk penghitung live pendengar aktif secara real-time
