# Kriteria Selesai dan Uji: serPALL

## Fungsi inti
- [ ] Halaman kosong diulang 1s/2s; halaman pertama kosong menjadi Error `empty`, halaman berikut kosong tercatat sebagai akhir awal.
- [ ] Rank menghitung URL unik valid; nomor halaman adalah halaman API; hasil di atas depth diabaikan.
- [ ] Hasil menyimpan metadata pemindaian, retry, konfirmasi, halaman; run lama tetap dimuat.
- [ ] Konfirmasi ulang aktif default dan hanya untuk keyword sebelumnya ditemukan pada depth sama; permintaan tambahan dilaporkan.
- [ ] Label/filter Tidak stabil menggunakan lima run terakhir, mengabaikan Error.
- [ ] CSV memuat `halaman_api`, `dipindai`, `tidak_stabil`.
- [ ] Domain + keyword + region menghasilkan rank, halaman, URL, dan kompetitor #1 yang benar.
- [ ] `https://www.contoh.com/artikel/` dinormalisasi menjadi `contoh.com`.
- [ ] Subdomain (`blog.contoh.com`) dianggap cocok dengan `contoh.com`.
- [ ] Pengecekan berhenti di halaman tempat domain ditemukan (hemat kredit).
- [ ] Keyword tidak ditemukan tertulis "Tidak ditemukan di Top N" sesuai kedalaman.

## Batas 300 keyword
- [ ] 300 keyword diterima; keyword ke-301 ditolak dengan pesan jelas dan tombol cek nonaktif.
- [ ] Duplikat dan baris kosong dihapus sebelum dihitung.
- [ ] Estimasi kredit tampil dan berubah saat keyword atau kedalaman berubah.
- [ ] Estimasi di atas 1.000 kredit memunculkan dialog konfirmasi buatan sendiri.
- [ ] Batalkan di tengah jalan menyimpan run berstatus "Sebagian".
- [ ] "Lanjutkan" memproses hanya keyword yang belum dicek.
- [ ] "Ulangi yang gagal" memproses hanya keyword yang error.
- [ ] Error 401/402/403 menghentikan batch tanpa fallback; error jaringan pada satu keyword tidak.
- [ ] Tabel dengan 300 baris tetap responsif (paginasi bekerja).

## Statistik, riwayat, perbandingan
- [ ] Dua kali pengecekan berturut-turut memunculkan kolom Perubahan dan selisih statistik yang benar.
- [ ] Rumus perubahan: `+N`, `-N`, `Baru`, `Hilang`, `-` sesuai SPEC.
- [ ] Sparkline memakai maksimal 10 run terakhir dengan sumbu terbalik.
- [ ] Maksimal 30 run per domain + region; yang terlama dibuang otomatis.
- [ ] Dropdown pembanding dapat memilih run mana pun; statistik ikut berubah.

## Tabel
- [ ] Sortir semua kolom bekerja; "tidak ditemukan" di paling bawah pada rank naik.
- [ ] Filter rank, filter perubahan, dan pencarian bekerja bersamaan.
- [ ] Klik segmen Sebaran peringkat menerapkan filter; "Reset filter" membersihkannya.
- [ ] Ekspor CSV sesuai filter dan sortir aktif; terbuka benar di Excel (BOM UTF-8).

## Desain dan aksesibilitas
- [ ] Nyaman dipakai dari 375px hingga 1440px; body tidak pernah scroll ke samping.
- [ ] Tema terang dan gelap berfungsi, mengikuti preferensi sistem.
- [ ] Fokus keyboard terlihat; kontras teks memenuhi WCAG AA.
- [ ] Perubahan tidak hanya dibedakan lewat warna (ada tanda `+` / `-`).
- [ ] Tidak memakai `alert()`, `confirm()`, atau `prompt()`.
- [ ] `prefers-reduced-motion` dihormati.

## Desain (Swiss Minimalist + Monochrome)
- [ ] Nama tampil persis "serPALL" di bar atas dan judul tab.
- [ ] Hanya token warna di `DESIGN.md` yang dipakai; tombol utama hitam (putih pada tema gelap).
- [ ] Tidak ada gradien, bayangan dekoratif, atau radius lebih dari 2px.
- [ ] Bilah Sebaran peringkat menjadi elemen paling menonjol dan bisa diklik untuk memfilter.
- [ ] Penanda peringkat berupa kotak 8px di sebelah angka, bukan pil.

## Deploy
- [ ] Berjalan dari server lokal (Live Server, Laragon/XAMPP, Python).
- [ ] Dapat dibuka dari HP lewat `http://IP-komputer:port` di WiFi yang sama.
- [ ] Deploy ke Vercel tanpa build command; semua file termuat tanpa error 404.
- [ ] Toggle "Lewat proxy" aktif di Vercel dan nonaktif (dengan keterangan) di server statis.
- [ ] Langkah di `DEPLOY.md` dapat diikuti sampai selesai tanpa langkah yang hilang.

## Teknis
- [ ] Tidak ada error di console pada Mode Demo.
- [ ] Aplikasi tetap berjalan jika localStorage tidak tersedia.
- [ ] README menjelaskan cara mendapat API key Serper.dev, cara menjalankan lokal, dan catatan CORS SerpApi.
- [ ] Blok Dapatkan API Key menampilkan Serper.dev dan SerpApi dengan URL, target tab baru, rel, teks sr-only, dan catatan.
- [ ] Blok tetap tampil pada Mode Demo; label Dipilih mengikuti provider dan hilang untuk Demo.
- [ ] Tautan dan label lolos escaping, fokus terlihat, tema terang/gelap dan lebar mobile/desktop berfungsi.
- [ ] Provider SearchApi dan Scrapingdog meneruskan query, locale, halaman, key; hasil organik konsisten.
- [ ] Key terpisah per provider; migrasi mempertahankan key lama dan riwayat run.
- [ ] Fallback aktif mencoba provider berkey saat provider sebelumnya gagal; atribusi tampil di tabel/riwayat.
- [ ] Refresh manual membuat run baru dari keyword run aktif; auto-refresh tidak tersedia.
- [ ] `node tests/provider-fallback.js` membuktikan fallback kuota memakai fetch tiruan tanpa menghabiskan kredit.
- [ ] Sumber provider tampil di kolom tersendiri; ekspor CSV lama tetap tujuh kolom.
# Status perluasan Artikel
- [x] PALL Suite dengan modul serPALL, TulisPALL, UnikPALL; impor CSV/manual, profil AI browser-first, IndexedDB, validasi dasar, endpoint fetch referensi terbatas, konversi WebP canvas, kemiripan n-gram lokal.
- [ ] Proxy AI publik dengan allowlist dan browser E2E 375px/WebP/EXIF.
- [x] Konversi WebP, opsi ZIP via JSZip CDN, generate gambar browser, IndexedDB dan slot artikel tersedia.
- [ ] Checker plagiarisme provider belum tervalidasi; dokumentasi resmi diperlukan untuk memastikan pemetaan payload/respons.
- [x] Terbit & SERP menyimpan data publikasi manual, teks pratinjau, cached SERP; refresh satu artikel hanya atas permintaan, CSV/backup mencakup data publikasi.
- [x] Simpan URL terbit secara manual, cek URL kanonis per keyword memakai mesin/fallback serPALL, riwayat cek dan ekspor CSV.
- Template prompt resmi disalin ke `prompts/` dan dimuat otomatis; validasi output memeriksa HTML/kriteria yang dapat diuji deterministik.
