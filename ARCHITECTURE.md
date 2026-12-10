# Arsitektur: serPALL

## 1. Struktur file
```
serpall/
├── index.html    # antarmuka (Tailwind via CDN, font Google)
├── app.js        # seluruh logika
├── README.md     # panduan API key dan menjalankan lokal
├── vercel.json   # konfigurasi dan header Vercel
└── api/
    └── proxy.js  # opsional: proxy serverless (lihat DEPLOY.md)
```
Tanpa build step; berjalan sebagai situs statis di localhost, jaringan WiFi, dan Vercel (lihat `DEPLOY.md`). Grafik (sebaran, sparkline) digambar dengan SVG buatan sendiri; tanpa library grafik.

## 2. Fungsi di `app.js` (dipisah per tanggung jawab)
| Kelompok | Fungsi |
|---|---|
| Util | `normalizeDomain`, `hostOf`, `matchesDomain`, `parseKeywords`, `esc`, `sleep` |
| Provider | `fetchPage(provider, key, q, gl, hl, page)`, `serperPage`, `serpapiPage`, `demoPage`, `viaProxy`, `detectProxy` |
| Pengecekan | `checkKeyword`, `runBatch` (antrean, jeda, pembatalan, lanjutkan, ulangi gagal) |
| Estimasi | `estimateCredits(count, depth)` |
| Statistik | `computeStats(results, baseline)`, `computeDistribution(results)` |
| Riwayat | `saveRun`, `loadRuns`, `deleteRun`, `compareRuns(current, baseline)`, `buildTrend(keyword, runs)` |
| Tabel | `applyFilters`, `applySort`, `paginate`, `renderTable` |
| Grafik | `renderDistribution`, `renderSparkline` |
| Ekspor | `exportCsv(rows)` |
| Storage | `storageGet`, `storageSet` (selalu try/catch) |
| UI | `render`, `showToast`, `showConfirm`, `setProgress`, `setTheme` |

## 3. Model data
```js
// Hasil satu keyword
{
  keyword: "mesin grosir",
  rank: 7,            // null jika tidak ditemukan
  page: 1,            // Math.ceil(rank/10), null jika tidak ditemukan
  url: "https://...", // "" jika tidak ditemukan
  top1: "kompas.com",
  depth: 100,
  error: null         // string jika gagal
}

// Satu run
{
  id: "2026-12-10T09:30:00Z",
  at: 1765359000000,
  domain: "grosirmesin.com",
  gl: "id", hl: "id",
  depth: 100,
  provider: "serper",
  status: "selesai",  // "selesai" | "sebagian"
  results: [ /* hasil per keyword */ ]
}
```

## 4. localStorage
| Key | Isi |
|---|---|
| `serp_api_key` | API key |
| `serp_use_proxy` | status toggle proxy |
| `serp_provider` | provider terpilih |
| `serp_form` | domain, keyword, region, kedalaman, tema |
| `serp_runs:{domain}:{gl}` | array run, maksimal 30, terbaru di depan |

Semua read/write dibungkus try/catch. Jika gagal, aplikasi tetap berjalan dan memberi peringatan bahwa riwayat tidak tersimpan. Tampilkan juga peringatan bila ukuran data mendekati batas (sekitar 5 MB).

## 5. API
**Serper.dev**
```
POST https://google.serper.dev/search
Headers: X-API-KEY: <key>, Content-Type: application/json
Body: { "q": "...", "gl": "id", "hl": "id", "num": 10, "page": 1 }
Hasil: data.organic[] -> { link, title }
```
**SerpApi**
```
GET https://serpapi.com/search.json?engine=google&q=...&gl=id&hl=id&num=10&start=0&api_key=<key>
Hasil: data.organic_results[] -> { link, title }
```
SerpApi umumnya diblokir CORS dari browser. Gunakan toggle "Lewat proxy" yang memanggil `POST /api/proxy` (body `{provider, apiKey, params}`), diimplementasikan sebagai fungsi serverless Vercel (kode di `DEPLOY.md`). Proxy hanya meneruskan ke `google.serper.dev` dan `serpapi.com`, dan tidak menyimpan atau mencatat API key. Aplikasi mendeteksi ketersediaan proxy dengan permintaan ringan ke `/api/proxy`; jika 404, toggle dinonaktifkan.

**Penanganan status**: 401/403 = key tidak valid atau kredit habis (error fatal, hentikan batch); 429 = tunggu lalu coba ulang maksimal 2 kali; error jaringan/CORS = tandai keyword, lanjutkan.

## 6. Alur batch
```
validasi form -> estimasi kredit -> (konfirmasi jika >1.000)
-> untuk tiap keyword: cek per halaman -> simpan hasil -> render -> jeda 500ms
-> selesai / dibatalkan -> simpan run (status selesai atau sebagian)
-> hitung statistik dan perubahan vs. run pembanding
```

## 7. Kinerja untuk 300 keyword
- Render tabel hanya halaman aktif (default 50 baris).
- Perbarui tabel secara bertahap per keyword selesai, bukan menggambar ulang semua baris.
- Hitung statistik dari array hasil di memori, bukan dari DOM.
