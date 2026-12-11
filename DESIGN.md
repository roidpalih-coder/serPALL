# Arahan Desain: serPALL

**Gaya: Swiss Minimalist + Monochrome**, dengan warna hanya untuk makna (peringkat naik/turun, Top 10, tidak ditemukan).

Alasan: serPALL adalah alat baca data. Pengguna memindai angka, membandingkan, dan memutuskan. Grid ketat, hierarki dari ukuran dan bobot huruf, serta warna yang hanya muncul saat membawa arti membuat data paling mudah ditemukan mata, bahkan setelah berjam-jam memantau 300 keyword.

## 1. Prinsip
1. **Struktur adalah informasi.** Garis, jarak, dan perataan membentuk hierarki. Tidak ada dekorasi yang tidak membawa makna.
2. **Monokrom sebagai dasar.** Seluruh antarmuka hitam, putih, dan abu-abu netral (tanpa semburat biru). Warna hanya untuk status peringkat.
3. **Satu elemen utama.** Bilah "Sebaran peringkat" adalah satu-satunya elemen yang sengaja menonjol. Yang lain tenang.
4. **Angka adalah bintangnya.** Ukuran, bobot, dan perataan angka dirancang lebih dulu, baru kemudian elemen lain.

## 2. Palet (CSS variable)
| Token | Terang | Gelap | Peran |
|---|---|---|---|
| `--bg` | `#FFFFFF` | `#000000` | Latar halaman |
| `--surface` | `#F5F5F5` | `#141414` | Header tabel, panel kontrol, baris hover |
| `--rule` | `#D4D4D4` | `#2E2E2E` | Garis tipis pemisah |
| `--rule-strong` | `#000000` | `#FFFFFF` | Garis tebal penanda bagian |
| `--text` | `#000000` | `#FFFFFF` | Teks utama |
| `--text-2` | `#6B6B6B` | `#A3A3A3` | Teks sekunder, label |
| `--top` | `#007A4D` | `#2FCB8A` | Top 10, naik |
| `--mid` | `#B45309` | `#F59E0B` | Peringkat 11-30 |
| `--low` | `#8A8A8A` | `#8A8A8A` | Peringkat 31-100 |
| `--miss` | `#C8102E` | `#FF5A6E` | Tidak ditemukan, turun |

Aturan:
- Tidak ada warna aksen untuk tombol atau link. Tombol utama berlatar `--text` dengan teks `--bg` (hitam di atas putih, dibalik pada tema gelap). Link berwarna `--text` dengan garis bawah.
- Fokus keyboard: outline 2px `--text`, offset 2px.
- Dilarang: gradien, bayangan dekoratif, latar krem, aksen biru/ungu generik, warna selain token di atas.

## 3. Tipografi
- Satu keluarga: **IBM Plex Sans** (400, 500, 600, 700), fallback `Helvetica Neue, Arial, sans-serif`.
- Wordmark **serPALL**: bobot 700, tulis persis `serPALL`, ukuran 20px, tanpa ornamen.
- Angka: selalu `font-variant-numeric: tabular-nums`.
- Skala ukuran: 12 / 14 / 16 / 20 / 32 / 56 px.

| Penggunaan | Ukuran | Bobot |
|---|---|---|
| Angka statistik utama | 56px | 600 |
| Angka statistik sekunder | 32px | 600 |
| Judul bagian | 20px | 600 |
| Isi dan tabel | 14px | 400 |
| Label dan keterangan | 12px | 500, warna `--text-2` |

- Rata kiri untuk teks, rata kanan untuk angka. Tidak pernah rata tengah untuk teks panjang.
- Panjang baris di bawah 80 karakter.
- Dilarang: label ALL CAPS ber-letter-spacing, aksen pada satu kata di judul, penomoran dekoratif, monospace untuk label kecil, panah "→" pada setiap tombol.

## 4. Grid dan jarak
- Grid 12 kolom, lebar maksimal 1440px, gutter 24px, margin sisi 32px (16px di mobile).
- Satuan dasar 8px; jarak hanya kelipatan 8 (8, 16, 24, 32, 48, 64).
- Pemisah antar bagian: garis 1px `--rule`. Awal bagian utama: garis 2px `--rule-strong`.
- Radius 0 pada tabel, panel, dan badge. Kontrol input dan tombol radius 2px.
- Tanpa bayangan, kecuali dropdown dan popover (1px border + bayangan tipis).

## 5. Tata letak (desktop)
```
┌──────────────────────────────────────────────────────────┐
│ serPALL                    [Data simulasi]  Kredit  Tema │ 56px, garis 2px di bawah
├────────────┬─────────────────────────────────────────────┤
│ Panel      │ 56px 32px 32px 32px 32px 32px  (statistik)  │
│ kontrol    │ Rata2  Top3  Top10 Top30 Hilang Naik/Turun  │
│ 320px      ├─────────────────────────────────────────────┤
│ sticky     │ SEBARAN PERINGKAT (elemen utama)            │
│ bisa       │ ████ ██████ ████████ ███ ██                 │
│ dilipat    ├─────────────────────────────────────────────┤
│            │ cari | filter | bandingkan | ekspor         │
│            ├─────────────────────────────────────────────┤
│            │ tabel hasil + paginasi                      │
└────────────┴─────────────────────────────────────────────┘
```
- Mobile: panel kontrol menjadi bagian buka-tutup di atas konten; statistik 2 kolom; tabel digulir horizontal di kontainernya sendiri.
- Tablet: panel kontrol dilipat secara default, dibuka lewat tombol "Buka parameter".

**Dialog Tentang.** Panel berlatar `--bg`, border 2px `--rule-strong`, tanpa radius atau bayangan dekoratif; lebar maksimal 480px. Tautan monokrom bergaris bawah, baris kontak tinggi minimal 40px, gerak menghormati `prefers-reduced-motion`.

## 6. Komponen
**Strip statistik.** Satu baris enam angka tanpa kartu. Dipisahkan garis vertikal 1px. Tiap sel: label 12px di atas, angka 56px (rata-rata) atau 32px (lainnya), selisih 14px di bawah dengan tanda `+` atau `-`. Warna hanya pada selisih.

**Sebaran peringkat (elemen utama).**
- Bilah horizontal tinggi 48px, lima segmen: Top 3 (`--top` pekat), 4-10 (`--top`), 11-30 (`--mid`), 31-100 (`--low`), Tidak ditemukan (`--miss`).
- Lebar proporsional dengan jumlah keyword. Di bawah bilah: angka jumlah dan label per segmen, rata kiri terhadap segmennya.
- Klik segmen memfilter tabel; segmen aktif diberi garis bawah 2px `--rule-strong`, segmen lain menjadi 40% opasitas.
- Segmen yang terlalu sempit menyembunyikan label dan menampilkannya di tooltip.

**Penanda peringkat di tabel.** Bukan pil berwarna. Berupa kotak 8x8px berwarna semantik di kiri angka tebal (`#7`). Untuk tidak ditemukan: kotak `--miss` dan teks "Tidak ditemukan di Top N".

**Perubahan.** Teks berangka: `+5` (`--top`), `-3` (`--miss`), `Baru` dan `Hilang` sebagai teks, `-` untuk tetap. Selalu ada tanda atau kata selain warna.

**Sparkline.** SVG 80x24, garis 1.5px `--text`, titik terakhir berwarna semantik, sumbu terbalik.

**Tabel.** Header berlatar `--surface`, garis bawah 2px `--rule-strong`, teks 12px bobot 600. Baris dipisah garis 1px `--rule`, tinggi 40px. Hover baris: latar `--surface`. Header sticky.

**Form.** Label 12px di atas input, input berborder 1px `--rule-strong`, radius 2px, tinggi 40px. Error: border `--miss` dan pesan di bawah input.

**Dapatkan API Key.** Judul label 12px `--text-2`; baris tautan setinggi minimal 40px dipisah garis 1px `--rule`. Tautan monokrom bergaris bawah, keterangan dan penanda provider terpilih berupa teks, tanpa kartu/ikon.

**Dialog konfirmasi.** Dibuat sendiri; panel putih berborder 2px `--rule-strong`, tombol utama hitam. Tanpa `alert()` / `confirm()`.

**Toast.** Pojok kanan bawah, latar `--text`, teks `--bg`, hilang sendiri setelah 4 detik.

## 7. Gerak
- Tanpa animasi masuk dekoratif.
- Gerak hanya sebagai respons aksi: progress bar bergerak saat pengecekan, baris muncul saat hasil masuk, lebar segmen sebaran bertransisi 200ms.
- Hormati `prefers-reduced-motion`.

## 8. Copywriting
- Bahasa Indonesia, kalimat biasa, kata kerja jelas ("Cek peringkat", "Ekspor CSV", "Bandingkan dengan").
- Nama aksi konsisten di seluruh alur: tombol "Ekspor CSV" menghasilkan toast "CSV diunduh".
- Kondisi kosong memberi arahan: "Isi domain dan keyword, lalu klik Cek peringkat." Error menyebut penyebab dan cara memperbaiki, tanpa permintaan maaf.
- Tagline satu baris di bar atas, jika ada: "Pantau peringkat Google per keyword." (opsional)

## 9. Aksesibilitas dan responsif
- Kontras teks minimal WCAG AA pada kedua tema (token di atas sudah dipilih untuk ini).
- Perubahan tidak hanya dibedakan lewat warna.
- Target sentuh minimal 40px.
- Semua kontrol berlabel; tabel semantik dengan `aria-sort`; progres dan hasil diumumkan lewat `aria-live="polite"`.
- Breakpoint: mobile (<640px), tablet (640-1024px), desktop (>1024px).
- Tema mengikuti `prefers-color-scheme` dengan tombol manual.

## 10. Daftar cek desain
- [ ] Hanya token warna di atas yang dipakai.
- [ ] Tidak ada gradien, bayangan dekoratif, atau radius lebih dari 2px.
- [ ] Semua angka rata kanan dan tabular.
- [ ] Bilah Sebaran peringkat adalah elemen paling menonjol; tidak ada elemen lain yang bersaing.
- [ ] Tema gelap benar-benar inversi, bukan sekadar abu-abu gelap.
