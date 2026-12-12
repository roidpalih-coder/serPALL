# Spesifikasi Fungsional: serPALL

## Penamaan produk
- PALL Suite adalah nama induk; modul: `serPALL`, `TulisPALL`, `UnikPALL`. Modul baru ditambahkan melalui navigasi workspace, bukan mengganti nama lama.

## TulisPALL dan UnikPALL (tahap implementasi)
- Navigasi ruang kerja terpisah; data artikel disimpan lokal di IndexedDB, profil AI di localStorage.
- CSV bertajuk bagian dan input manual diterima lewat `article-core.js`; Tier 2 dilewati, kemungkinan kredensial baris diabaikan.
- Validator, konversi/generate WebP, fetch-page terbatas, n-gram lokal, pencarian frasa SERP, serta adapter checker generik tersedia. URL terbit diperiksa manual melalui mesin serPALL dengan kecocokan URL kanonis dan ekspor CSV. Checker eksternal perlu endpoint dan pemetaan dari dokumentasi vendor.
- Terbit & SERP menyimpan data publikasi manual (judul, URL, keyword, jumlah kata, teks artikel/pratinjau), hasil SERP terakhir, serta ekspor CSV. SERP hanya diperbarui per artikel atas permintaan; tidak ada pengecekan otomatis.

## 1. Pengguna dan tujuan
Praktisi SEO atau pemilik website di Indonesia yang memantau banyak keyword secara rutin. Dalam satu layar, pengguna harus tahu: kondisi peringkat keseluruhan, keyword yang naik atau turun, dan keyword yang perlu ditindaklanjuti.

Bahasa antarmuka: Indonesia, sentence case, tombol berupa kata kerja jelas ("Cek peringkat", "Ekspor CSV"). Pesan error menyebut penyebab dan cara memperbaiki, tanpa permintaan maaf.

## 2. Form input
| Input | Aturan |
|---|---|
| API Provider | `Serper.dev` (default), `SerpApi`, `SearchApi`, `Scrapingdog`, `Mode Demo`. Di mode demo, sembunyikan API key dan tampilkan label "Data simulasi" di bar atas |
| API Key | Input password, disimpan terpisah per provider di localStorage. Tampilkan catatan CORS untuk provider yang butuh proxy |
| Peringkat | Hitung hanya URL valid unik; dedup URL kanonis lintas halaman, nomor halaman memakai halaman API aktual, abaikan di atas depth. Halaman kosong diulang dua kali; kosong halaman pertama jadi error `empty`, kosong berikutnya mengakhiri pemindaian dengan metadata |
| Konfirmasi hilang | Toggle aktif secara default; konfirmasi ulang sekali hanya jika keyword sebelumnya ditemukan pada depth yang sama |
| Stabilitas | Label Tidak stabil dari maksimal lima run domain/region terakhir; error dikecualikan |
| Dapatkan API Key | Blok di bawah input API key, tetap tampil pada Mode Demo; link Serper.dev dan SerpApi, catatan kuota informatif, tandai provider terpilih |
| Fallback provider | Toggle opsional; bila aktif, coba key provider lain berurutan setelah error jaringan, HTTP, kuota, atau auth. Tampilkan sumber efektif per keyword |
| Region | Indonesia `gl=id,hl=id` (default); AS `us,en`; Malaysia `my,ms`; Singapura `sg,en` |
| Target Domain | Normalisasi otomatis: hapus protokol, `www.`, path, query, port; huruf kecil. Tampilkan hasil normalisasi saat mengetik |
| Keyword | Textarea, satu per baris. Hapus baris kosong dan duplikat. **Maksimal 300**; jika lebih, tampilkan pesan dan nonaktifkan tombol cek |
| Kedalaman | Top 10, Top 30, Top 50, Top 100 |
| Estimasi kredit | Teks "Maksimal X kredit" = jumlah keyword x jumlah halaman. Beri peringatan bila estimasi tinggi (lihat bagian 3) |
| Lewat proxy (toggle) | Muncul hanya jika `/api/proxy` tersedia (di Vercel). Wajib untuk SerpApi; opsional untuk Serper.dev jika terblokir CORS. Di server statis lokal, toggle nonaktif dengan keterangan |
| Aksi | "Cek peringkat" (utama), "Batalkan" saat berjalan |
| Refresh | Tombol manual menjalankan ulang keyword pada run aktif sebagai run baru. Refresh otomatis tidak disediakan |

## 3. Skala 300 keyword
- Estimasi kredit maksimal selalu tampil. Jika estimasi di atas 1.000 kredit, tampilkan peringatan dan minta konfirmasi sebelum mulai (dialog buatan sendiri, bukan `confirm()`).
- Waktu: 300 keyword x 10 halaman dengan jeda 500ms dapat memakan puluhan menit. Tampilkan sisa waktu perkiraan di progress bar.
- **Pembatalan**: hasil yang sudah masuk tetap tersimpan sebagai run berstatus "Sebagian" dan tampil di riwayat.
- **Lanjutkan**: tombol "Lanjutkan keyword yang belum dicek" untuk run sebagian.
- **Percobaan ulang**: keyword yang error dapat diulang lewat tombol "Ulangi yang gagal".
- Hentikan seluruh proses secara otomatis hanya pada error fatal (API key tidak valid atau kredit habis). Error lain hanya menandai baris keyword terkait.
- Fallback aktif mencoba provider berikutnya untuk error jaringan, HTTP, kuota, atau key; berhenti pada respons valid pertama (termasuk keyword tidak ditemukan) atau setelah key tersedia habis. Tanpa fallback, aturan error fatal tetap berlaku.
- Tabel dipaginasi 50 baris per halaman (pilihan 25/50/100) agar tetap ringan.

## 4. Logika pengecekan
1. Proses keyword berurutan, jeda 500ms antar permintaan.
2. Ambil hasil per halaman (10 hasil). Berhenti saat domain ditemukan atau kedalaman tercapai.
3. Rank dihitung dari urutan kumulatif hasil organik, bukan dari field `position` milik API.
4. `halaman = Math.ceil(rank / 10)`.
5. Domain cocok jika hostname sama persis dengan target atau merupakan subdomain-nya.
6. Simpan juga domain peringkat #1 dan URL yang terdeteksi.
7. Mode demo: hasil acak tetapi konsisten per keyword (seeded).
8. Sumber provider per keyword disimpan bersama run dan ditampilkan di tabel.

### Provider Google Search
- SearchApi: `GET https://www.searchapi.io/api/v1/search`, params `engine=google`, `q`, `gl`, `hl`, `page` (mulai 1), `api_key`; hasil `organic_results`.
- Scrapingdog: `GET https://api.scrapingdog.com/google/`, params `query`, `country`, `language`, `page` (mulai 0), `api_key`; hasil `organic_results`.

## 5. Ringkasan statistik
Dihitung dari hasil terbaru, ditampilkan sebagai satu strip dibatasi garis tipis:
- Rata-rata peringkat (hanya yang ditemukan) beserta selisih vs. pembanding
- Keyword di Top 3
- Keyword di Top 10 beserta persentasenya
- Keyword di Top 30
- Tidak ditemukan
- Naik / turun vs. pembanding

Selisih memakai tanda `+` / `-` selain warna, agar terbaca tanpa warna.

## 6. Riwayat dan perbandingan
- Setiap pengecekan disimpan sebagai satu run. Maksimal 30 run terakhir per kombinasi domain + region; yang terlama dibuang otomatis.
- Dropdown "Bandingkan dengan": daftar run sebelumnya, default run terakhir sebelum yang sekarang.
- Kolom **Perubahan**: `+5` (naik 5), `-3` (turun 3), `Baru` (sebelumnya tidak ditemukan), `Hilang` (sekarang tidak ditemukan), `-` (tetap atau tanpa pembanding).
- Kolom **Tren**: sparkline SVG lebar 80px dari rank di maksimal 10 run terakhir. Sumbu terbalik (rank kecil di atas). Titik terakhir berwarna sesuai semantik rank.
- Panel riwayat: daftar run dengan aksi Lihat dan Hapus, serta "Hapus semua riwayat".

## 7. Tabel hasil
Kolom: Keyword | Posisi | Perubahan | Tren | Halaman | URL terdeteksi | Kompetitor #1.

- **Sortir**: klik header (naik, turun, netral), `aria-sort` terpasang. Pada sortir rank naik, "tidak ditemukan" berada paling bawah.
- **Filter**: pencarian keyword real-time; rentang rank (Semua, Top 3, Top 10, 11-30, 31-100, Tidak ditemukan); perubahan (Semua, Naik, Turun, Baru, Hilang). Klik segmen pada Sebaran peringkat juga menerapkan filter.
- Teks "Menampilkan X dari Y keyword" dan tombol "Reset filter".
- Header sticky; tabel digulir horizontal di dalam kontainernya sendiri pada layar sempit.
- Badge posisi: emerald (1-10), amber (11-30), slate (31-100), rose "Tidak ditemukan di Top N".

## 8. Ekspor CSV
Mengekspor data sesuai filter dan sortir aktif. Kolom: keyword, posisi, perubahan, halaman, URL, kompetitor #1, tanggal. BOM UTF-8 agar terbaca di Excel. Nama file `serp-{domain}-{region}-{tanggal}.csv`.

## 9. Kondisi khusus
- **Kosong**: ajakan singkat "Isi domain dan keyword, lalu klik Cek peringkat" dengan tombol Coba Mode Demo.
- **Loading**: baris placeholder dan progress bar bertuliskan "Mengecek 'keyword' (3/300)".
- **Error API** (401/403, kredit habis, jaringan atau CORS): pesan spesifik berikut langkah perbaikan.
- **localStorage penuh atau tidak tersedia**: aplikasi tetap berjalan dengan peringatan bahwa riwayat tidak tersimpan.
