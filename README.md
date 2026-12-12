<div align="center">

# PALL Suite

PALL Suite adalah nama induk. `serPALL` tetap menjadi modul SERP; `TulisPALL` untuk artikel/gambar; `UnikPALL` untuk pemeriksaan plagiarisme.

> Fitur TulisPALL memuat template resmi dari `prompts/` dan memerlukan provider API yang dapat diakses browser. Uji CORS, batas provider, serta aturan keluaran sebelum produksi.

**Pantau peringkat Google per keyword.**

**TulisPALL (prototipe bertahap):** impor CSV/manual, profil AI browser-first, template prompt yang dapat ditempel, pemeriksaan HTML dasar, konversi/generate WebP lokal. **UnikPALL** menyediakan n-gram lokal dan pencarian frasa via SERP. URL terbit dapat dipantau manual memakai mesin serPALL. Adapter checker generik aktif hanya jika pemetaan endpoint tersedia; format vendor belum diasumsikan.

Backup TulisPALL tersedia sebagai JSON (tanpa key API), hasil artikel dapat diekspor CSV/HTML. Gambar disimpan lokal di IndexedDB; ZIP memakai JSZip dari CDN saat diminta.

Terbit & SERP menyimpan judul, URL, keyword, jumlah kata, teks pratinjau, serta hasil SERP terakhir secara lokal. Refresh SERP manual per artikel; tidak ada pemeriksaan otomatis.

Dashboard SEO ringan untuk mengecek posisi domain, membandingkan riwayat, dan menemukan keyword yang perlu ditindaklanjuti.

[Mulai cepat](#mulai-cepat) · [Fitur](#fitur) · [Provider](#provider-api) · [Deploy](#deploy)

</div>

---

## Sekilas

| Cek rank | Bandingkan run | Ekspor CSV | Tanpa build |
|:--:|:--:|:--:|:--:|
| Hingga 300 keyword | Riwayat per domain | Format Excel-friendly | HTML + JavaScript |

Pilih Serper.dev, SerpApi, SearchApi, Scrapingdog, atau Mode Demo. Hasil dan API key tersimpan lokal di browser; tidak memerlukan database.

## Fitur

- Region Google: Indonesia, Amerika Serikat, Malaysia, Singapura.
- Kedalaman Top 10, 30, 50, atau 100; subdomain ikut dicocokkan.
- Statistik, sebaran posisi interaktif, tren, serta perbandingan antar-run.
- Pencarian, filter gabungan, sortir, paginasi, dan ekspor CSV UTF-8.
- Batalkan, lanjutkan keyword tersisa, atau ulangi keyword yang gagal.
- Fallback urut provider saat permintaan gagal, sumber ditampilkan per keyword; refresh manual menjalankan ulang keyword run.
- Tema terang/gelap, responsif, dan Mode Demo tanpa API key.

## Mulai cepat

### 1. Unduh proyek

```bash
git clone https://github.com/roidpalih-coder/serPALL.git
cd serPALL
```

### 2. Jalankan server lokal

Perlu Python 3:

```bash
python -m http.server 8000
```

Buka **http://localhost:8000**. Windows juga dapat memakai `py -m http.server 8000`.

Tanpa terminal: buka folder proyek di VS Code, pasang ekstensi **Live Server**, lalu klik kanan `index.html` → **Open with Live Server**.

### 3. Coba aplikasi

Klik **Coba Mode Demo** untuk mencoba tanpa API key. Untuk hasil Google nyata, pilih provider, masukkan API key, domain, keyword, lalu klik **Cek peringkat**.

## Provider API

### Diagnostik Mode Demo

Tambahkan `?debug=1` ke URL, pilih **Mode Demo**, lalu pilih gangguan di panel provider. Untuk halaman target gunakan `page=1` atau `page=2` di URL sebelum memuat: `?debug=1&fault=empty-once&page=2`. Gangguan: `empty-once`, `empty-always`, `duplicate`, `short`, `missing-link`, `overfull`. Gunakan kedalaman Top 10 untuk simulasi hasil di luar batas.

### Mendapatkan API key

- [Serper.dev](https://serper.dev/api-keys) — 2.500 query gratis saat daftar.
- [SerpApi](https://serpapi.com/manage-api-key) — 250 pencarian gratis per bulan.

Halaman penyedia mungkin meminta Anda masuk atau mendaftar terlebih dahulu.

### Serper.dev

1. Buat akun di [serper.dev](https://serper.dev/).
2. Salin API key dari dashboard akun.
3. Pilih **Serper.dev**, tempel key di kolom **API Key**.

Serper.dev biasanya dapat dipanggil langsung dari browser. Jika muncul masalah CORS, deploy ke Vercel dan aktifkan **Lewat proxy**.

### SerpApi

SerpApi umumnya memerlukan proxy karena permintaan langsung dari browser diblokir CORS. Deploy ke Vercel, lalu pilih **SerpApi**; aplikasi menggunakan proxy tersedia otomatis.

### SearchApi dan Scrapingdog

Pilih provider, masukkan API key. Endpoint Google Search mengikuti [SearchApi](https://www.searchapi.io/docs/google) dan [Scrapingdog](https://docs.scrapingdog.com/google-search-scraper-api). Proxy mendukung keduanya bila browser memblokir CORS.

Aktifkan **Fallback provider** untuk mencoba provider berurutan setelah gagal. Isi key provider cadangan terlebih dulu; gagal kuota/auth juga mengaktifkan fallback. Hasil mencatat sumber provider. **Refresh hasil** menjalankan ulang keyword di run aktif. Refresh otomatis tidak tersedia.

> API key disimpan terpisah per provider di `localStorage` browser. Jangan gunakan perangkat bersama atau bagikan akses browser yang menyimpan key.

## Akses dari HP lewat WiFi

Jalankan server yang menerima koneksi jaringan:

```bash
python -m http.server 8000 --bind 0.0.0.0
```

Cari IP komputer (`ipconfig` di Windows), lalu buka `http://IP-KOMPUTER:8000` dari perangkat pada WiFi yang sama. Izinkan port di firewall bila diminta. Detail pemecahan masalah ada di [`DEPLOY.md`](DEPLOY.md).

## Deploy

### Vercel

1. Impor repo ini di [vercel.com](https://vercel.com/).
2. Pilih preset **Other**; kosongkan Build Command, Output Directory isi `.`.
3. Klik **Deploy**. Proxy ada di `api/proxy.js`.

Panduan lengkap untuk localhost, WiFi/LAN, Vercel, dan proxy: [`DEPLOY.md`](DEPLOY.md).

## Catatan

- Batas 300 keyword. Estimasi kredit ditampilkan sebelum run; konfirmasi muncul di atas 1.000 kredit.
- Mode Demo memakai data simulasi konsisten; bukan data Google live.
- Riwayat dan API key terpisah per browser/per alamat situs.
- Antarmuka memakai Tailwind CSS dan IBM Plex Sans dari CDN, sehingga perlu koneksi internet untuk memuat tampilan lengkap.

## Teknologi

HTML5 · Tailwind CSS CDN · Vanilla JavaScript · Vercel Serverless Functions

