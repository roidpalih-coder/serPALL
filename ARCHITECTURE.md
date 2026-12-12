# Arsitektur: serPALL

Nama produk: PALL Suite. `serPALL` adalah modul SERP lama; `TulisPALL` ruang artikel/gambar; `UnikPALL` pemeriksaan kemiripan.

## Ruang artikel
- PALL Suite memiliki modul `serPALL`, `TulisPALL`, `UnikPALL`; `article-core.js` berisi fungsi murni, `article-workspace.js` mengelola UI dan antrean.
- IndexedDB menyimpan proyek, riwayat SERP terbit, dan blob gambar; localStorage menyimpan profil provider serta template prompt. Backup proyek tidak menyertakan key provider.
- Key profil hanya disimpan di `article_ai_profile` pada localStorage dan dikirim hanya ke base URL profil. AI dan gambar langsung dipanggil dari browser; CORS wajib disediakan provider.
- UnikPALL menghitung n-gram lokal; SERP frasa memakai `checkKeywordWithFallback` lama. API checker eksternal nonaktif hingga dokumentasi resmi tersedia.
- `api/plagiarism.js` adalah relay JSON generik HTTPS dengan allowlist env; provider menentukan nama field. Relay tidak menafsirkan skema respons vendor.
- Terbit & SERP menyimpan daftar publikasi dan snapshot SERP dalam record IndexedDB yang sama; preview meminta `api/fetch-page.js` hanya setelah klik. Preview memakai `PUBLICATION_PREVIEW_HOSTS`, terpisah dari allowlist referensi. Refresh keyword membaca konfigurasi provider/key lama dan berjalan untuk satu record terpilih.

## Metadata peringkat
- Hasil menyimpan `foundOnPage` dan `meta` (`scanned`, `pageSizes`, `retries`, `confirmed`, `endedEarly`); data lama tetap opsional.
- `canonicalUrl(link)` menormalkan URL untuk deduplikasi, bukan domain.
- Error bertipe `empty` berarti halaman pertama tetap kosong setelah retry; bukan fatal.
- Preferensi konfirmasi ulang tersimpan pada `serp_confirm_missing`.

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
| Provider | `fetchPage`, `serperPage`, `serpapiPage`, `searchapiPage`, `scrapingdogPage`, `demoPage`, `viaProxy`, `detectProxy` |
| Pengecekan | `checkKeyword`, `checkKeywordWithFallback`, `runBatch` (antrean, jeda, pembatalan, lanjutkan, ulangi gagal, refresh manual) |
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
  sources: ["serper", "searchapi"],
  fallbackEnabled: true,
  fallbackUsed: true,
  providerStatus: { serper: { status: "fatal", message: "Insufficient credits" } },
  status: "selesai",  // "selesai" | "sebagian"
  results: [ /* hasil per keyword */ ]
}
```

## 4. localStorage
| Key | Isi |
|---|---|
| `serp_api_key` | API key |
| `serp_api_keys` | Key terpisah per provider; migrasi membaca `serp_api_key` untuk provider tersimpan |
| `serp_use_proxy` | status toggle proxy |
| `serp_provider` | provider terpilih |
| `serp_fallback` | status fallback provider |
| `serp_form` | domain, keyword, region, kedalaman, tema |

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
**SearchApi** `GET https://www.searchapi.io/api/v1/search`: `engine=google`, `q`, `gl`, `hl`, `page` (1-based), `api_key`; `organic_results[]`.

**Scrapingdog** `GET https://api.scrapingdog.com/google/`: `query`, `country`, `language`, `page` (0-based), `api_key`; `organic_results[]`.

Proxy allowlist meliputi keempat provider; setiap key hanya dikirim ke host tetap provider tersebut. Hasil menyimpan `source` per keyword. Fallback non-demo mencoba provider berkunci; respons auth/kuota failover per keyword, lalu batch lanjut kecuali semua keys ditolak. Refresh manual membuat run baru dari keyword run aktif; auto-refresh tidak tersedia.
Provider dapat diblokir CORS dari browser. Gunakan toggle "Lewat proxy" yang memanggil `POST /api/proxy` (body `{provider, apiKey, params}`), diimplementasikan sebagai fungsi serverless Vercel. Proxy meneruskan hanya ke host allowlist provider dan tidak menyimpan atau mencatat API key. Aplikasi mendeteksi ketersediaan proxy lewat `/api/proxy`; jika 404, toggle dinonaktifkan.

**Penanganan status**: 401/402/403 = auth/kuota; 429 = retry maksimal dua kali; fallback aktif mencoba provider berikutnya setelah error. Provider yang menolak key/kuota dilewati untuk sisa batch. Tanpa fallback, error fatal berhenti batch; network/CORS menandai keyword dan lanjut.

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
