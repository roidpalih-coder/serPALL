# Prompt Utama: serPALL

Salin seluruh isi di bawah garis ini sebagai pesan pertama ke AI / tool pembuat kode.

---

Buatkan aplikasi web **serPALL**: dashboard SEO profesional, padat data, dan responsif, untuk memantau peringkat domain di Google berdasarkan Region, Domain, dan daftar Keyword (hingga **300 keyword** sekali cek), dengan ringkasan statistik, riwayat, perbandingan antar tanggal, serta filter dan sortir tabel. Nama aplikasi ditulis persis **serPALL** (huruf kecil "ser", huruf besar "PALL").

Ikuti dokumen berikut sebagai acuan wajib. Jika dokumen tidak terlampir, gunakan ringkasan di bawah.
- `SPEC.md`: perilaku dan aturan fitur
- `DESIGN.md`: arah desain
- `ARCHITECTURE.md`: struktur file, model data, API
- `DEPLOY.md`: cara menjalankan di Vercel dan jaringan WiFi

## Ringkasan teknis
- **Stack**: HTML5, Tailwind CSS via CDN, Vanilla JavaScript. Tanpa database dan tanpa build step. File: `index.html`, `app.js`, `README.md`, `vercel.json`, dan opsional `api/proxy.js`.
- **Harus berjalan** sebagai situs statis: dibuka lewat server lokal, jaringan WiFi/LAN, dan di-deploy ke Vercel tanpa build.
- **Provider**: Serper.dev (default), SerpApi, Mode Demo (data simulasi konsisten per keyword).
- **Region**: Indonesia `id/id` (default), AS `us/en`, Malaysia `my/ms`, Singapura `sg/en`.
- **Input**: API key (password, disimpan di localStorage), domain (dinormalisasi otomatis), keyword per baris (maks 300, duplikat dihapus, penghitung real-time), kedalaman Top 10/30/50/100.
- **Logika**: cek per halaman (10 hasil), berhenti saat domain ditemukan, jeda 500ms antar permintaan, rank dihitung dari urutan kumulatif hasil organik, `halaman = Math.ceil(rank/10)`, subdomain dianggap cocok.
- **Tabel**: Keyword, Posisi, Perubahan, Tren (sparkline), Halaman, URL terdeteksi, Kompetitor #1; sortir, filter, pencarian, paginasi 50 baris, ekspor CSV sesuai filter.
- **Statistik**: rata-rata rank, jumlah Top 3, Top 10, Top 30, tidak ditemukan, naik/turun vs. pembanding.
- **Riwayat**: maksimal 30 run per domain + region; bandingkan dengan run mana pun.
- **Skala 300 keyword**: estimasi kredit sebelum mulai, konfirmasi jika di atas 1.000 kredit, simpan hasil sebagian saat dibatalkan, lanjutkan dan ulangi yang gagal.
- **Proxy opsional**: toggle "Lewat proxy" yang memanggil `/api/proxy` (Vercel serverless) untuk SerpApi atau jika Serper.dev terblokir CORS. Proxy hanya boleh meneruskan ke `google.serper.dev` dan `serpapi.com`, dan tidak menyimpan atau mencatat API key.

## Arah desain: Swiss Minimalist + Monochrome
- Seluruh antarmuka hitam, putih, abu-abu netral. Warna hanya untuk makna peringkat: hijau (Top 10 / naik), kuning-oranye (11-30), abu-abu (31-100), merah (tidak ditemukan / turun). Tanpa warna aksen untuk tombol; tombol utama hitam dengan teks putih.
- Font IBM Plex Sans, angka `tabular-nums`, wordmark **serPALL** bobot 700. Skala 12/14/16/20/32/56px.
- Grid 12 kolom, satuan 8px, garis 1px sebagai pemisah dan 2px sebagai penanda bagian. Radius 0 (kontrol 2px). Tanpa gradien dan bayangan dekoratif.
- Satu elemen utama: bilah **Sebaran peringkat** (5 segmen proporsional, bisa diklik untuk memfilter tabel).
- Penanda peringkat berupa kotak 8px berwarna di sebelah angka tebal, bukan pil. Perubahan memakai tanda `+` / `-` selain warna.
- Tema terang dan gelap (gelap = inversi hitam murni), gerak hanya sebagai respons aksi, hormati `prefers-reduced-motion`.
- Dilarang: label ALL CAPS ber-letter-spacing, aksen pada satu kata judul, penomoran dekoratif, panah "→" di tombol, `alert()` / `confirm()`.

## Keluaran yang diminta
1. Rencana desain singkat (5-8 baris); tinjau bagian yang terasa generik dan perbaiki sebelum menulis kode.
2. Kode lengkap semua file di atas.
3. `README.md` yang memuat cara mendapat API key Serper.dev, menjalankan lokal, dan merujuk ke `DEPLOY.md`.
4. Daftar singkat asumsi yang Anda ambil.

Kerjakan sampai memenuhi seluruh kriteria di `ACCEPTANCE.md`.
