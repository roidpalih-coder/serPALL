# Menjalankan serPALL: Lokal, WiFi, dan Vercel

## Ruang Artikel (tahap awal)
- Profil AI dipanggil langsung dari browser. CORS atau izin akses jaringan lokal dapat memblokir provider; 9router harus mengizinkan CORS. URL contoh lokal belum diverifikasi dokumentasinya.
- Artikel disimpan pada IndexedDB per browser dan per alamat. Jangan gunakan key API pada perangkat bersama; fitur backup penuh belum tersedia.
- `api/fetch-page.js` menerima host `grosirmesin.com` saja secara default; atur `REFERENCE_ALLOWED_HOSTS` sebagai daftar dipisah koma. Endpoint membatasi redirect, 1 MB, 8 detik. Host custom harus dipercaya.
- Pratinjau URL artikel terbit memakai allowlist terpisah `PUBLICATION_PREVIEW_HOSTS` (host dipisah koma). Isi hanya domain publik yang dipercaya; tanpa konfigurasi kembali ke `grosirmesin.com`.
- Untuk pengembangan lokal dengan fungsi fetch-page, jalankan runtime serverless lokal (misalnya Vercel CLI); server statis saja tidak menyediakan `/api/fetch-page`.
- Nama produk PALL Suite; modul lama serPALL tetap tersedia. TulisPALL/UnikPALL menyimpan proyek per browser. Cek SERP terbit memakai key serPALL yang sudah ada; tidak ada kredensial WordPress.
- Proxy checker hanya bekerja setelah `ARTICLE_PLAGIARISM_HOSTS` diset pada Vercel ke host resmi vendor; request JSON dibentuk dari nama field yang diberikan pengguna. Cocokkan skema payload/token dengan dokumentasi vendor sebelum mengaktifkan.
- Generate gambar memakai `/images/generations` OpenAI-compatible dari browser. URL gambar hasil provider dapat memerlukan CORS untuk diunduh; respons `b64_json` lebih andal.

serPALL adalah situs statis (HTML + JS). Tidak ada server, database, atau build step, jadi bisa dijalankan di tiga tempat berikut.

## Ringkasan: apakah bisa jalan?
| Cara | Bisa? | Catatan |
|---|---|---|
| Localhost (Live Server, Laragon, XAMPP, Python) | Ya | Paling sederhana |
| Jaringan WiFi / LAN | Ya | Perangkat lain di WiFi yang sama membuka lewat IP komputer Anda |
| Vercel | Ya | Deploy sebagai situs statis tanpa build |

Yang perlu diperhatikan di semua cara:
- **Data tersimpan per browser dan per alamat.** API key dan riwayat ada di `localStorage`. Membuka `localhost:5500` dan `192.168.1.10:5500` dianggap dua tempat berbeda, begitu juga laptop dan HP. Data tidak otomatis ikut pindah.
- **Panggilan API dilakukan dari browser pengguna.** Serper.dev umumnya bisa dipanggil langsung dari browser. Jika muncul error CORS, aktifkan "Lewat proxy" (hanya tersedia di Vercel, lihat bagian 4). SerpApi hampir pasti butuh proxy.
- **Koneksi internet tetap diperlukan** (Tailwind CDN, Google Fonts, dan API pencarian), kecuali Mode Demo untuk melihat tampilan.

---

## 1. Menjalankan di localhost
**VS Code Live Server**
1. Pasang ekstensi *Live Server*.
2. Klik kanan `index.html`, pilih *Open with Live Server*.
3. Buka `http://127.0.0.1:5500`.

**Laragon / XAMPP**
1. Salin folder `serpall` ke `C:\laragon\www` (Laragon) atau `C:\xampp\htdocs` (XAMPP).
2. Nyalakan Apache dari panel kontrol.
3. Buka `http://localhost/serpall/`.

**Python** (tanpa instalasi tambahan, jika Python sudah ada)
```
cd serpall
python -m http.server 8000
```
Buka `http://localhost:8000`.

---

## 2. Mengakses lewat jaringan WiFi (HP atau laptop lain)
Syarat: komputer server dan perangkat lain terhubung ke **WiFi yang sama**.

1. **Jalankan server agar menerima koneksi dari jaringan.**
   - Python: `python -m http.server 8000 --bind 0.0.0.0`
   - Live Server: buka *Settings*, cari `liveServer.settings.host`, isi `0.0.0.0`, lalu jalankan ulang Live Server.
   - Laragon / XAMPP: sudah menerima koneksi jaringan secara default, lanjut ke langkah 3.
2. **Cari alamat IP komputer.**
   - Windows: buka Command Prompt, ketik `ipconfig`, catat *IPv4 Address* pada adapter WiFi (contoh `192.168.1.23`).
   - macOS / Linux: `ipconfig getifaddr en0` atau `hostname -I`.
3. **Izinkan port lewat firewall** (Windows biasanya memunculkan pop-up: pilih *Allow access* untuk jaringan Private). Jika tidak muncul, buka *Windows Defender Firewall > Advanced settings > Inbound Rules > New Rule > Port*, isi port yang dipakai (misal 8000 atau 5500).
4. **Buka dari perangkat lain**: `http://192.168.1.23:8000` (ganti IP dan port sesuai komputer Anda).
5. **Isi API key di tiap perangkat**, karena `localStorage` tidak dibagi.

Jika tidak bisa dibuka:
- Pastikan jaringan WiFi diatur sebagai *Private*, bukan *Public*.
- WiFi kantor, kampus, atau publik sering mengaktifkan *client isolation* yang melarang antarperangkat saling terhubung. Gunakan hotspot HP sebagai gantinya.
- Pastikan server berjalan dengan `0.0.0.0`, bukan hanya `127.0.0.1`.

Catatan keamanan: selama server menyala, siapa pun di WiFi yang sama bisa membuka aplikasinya (tapi tidak melihat API key Anda yang tersimpan di browser lain). Matikan server setelah selesai.

---

## 3. Deploy ke Vercel

### Opsi A: lewat GitHub (disarankan)
1. Buat repo GitHub, lalu unggah isi folder `serpall` (`index.html`, `app.js`, `README.md`, `vercel.json`, dan folder `api` jika ada) ke root repo.
2. Buka vercel.com, login, klik *Add New > Project*, lalu pilih repo tadi.
3. Atur konfigurasi proyek:
   - *Framework Preset*: **Other**
   - *Build Command*: kosongkan
   - *Output Directory*: kosongkan (atau `.`)
4. Klik *Deploy*. Dalam beberapa detik Anda mendapat alamat `https://nama-proyek.vercel.app`.
5. Setiap `git push` berikutnya otomatis men-deploy ulang.

### Opsi B: lewat Vercel CLI
```
npm i -g vercel
cd serpall
vercel          # deploy pratinjau
vercel --prod   # deploy produksi
```
Jawab pertanyaan awal: *Link to existing project?* No, *Build Command* kosong, *Output Directory* `.`.

### Opsi C: seret-dan-lepas
Vercel tidak punya unggah folder lewat dashboard; gunakan Opsi A atau B. Jika hanya ingin hosting statis tanpa akun Git, alternatifnya Netlify Drop atau GitHub Pages.

### Berkas `vercel.json` (disarankan)
```json
{
  "cleanUrls": true,
  "headers": [
    {
      "source": "/(.*)",
      "headers": [
        { "key": "X-Content-Type-Options", "value": "nosniff" },
        { "key": "Referrer-Policy", "value": "no-referrer" }
      ]
    }
  ]
}
```

### Setelah deploy
- Buka alamatnya, pilih *Mode Demo* untuk memastikan tampilan benar, lalu masukkan API key Serper.dev.
- Jika Vercel meminta login saat membuka situs, itu karena *Deployment Protection*. Matikan di *Settings > Deployment Protection* untuk domain produksi jika ingin situs bisa dibuka umum.
- Domain sendiri: *Settings > Domains > Add*, lalu arahkan DNS sesuai petunjuk Vercel.

### Keamanan jika situs dibuka publik
- Jangan menaruh API key Anda di dalam kode atau variabel lingkungan yang dikirim ke browser. Setiap pengguna memasukkan key-nya sendiri, tersimpan hanya di browser mereka.
- Jika situs publik dan Anda tidak ingin orang lain memakainya, aktifkan *Vercel Authentication* atau pasang proteksi password.

---

## 4. Proxy opsional (`api/proxy.js`)
Gunakan jika Serper.dev terblokir CORS atau Anda memakai SerpApi. Hanya bekerja di Vercel (atau hosting yang mendukung fungsi serverless); tidak tersedia di server statis lokal biasa.

Struktur:
```
serpall/
├── index.html
├── app.js
├── vercel.json
└── api/
    └── proxy.js
```

`api/proxy.js`:
```js
const ALLOWED = {
  serper: "https://google.serper.dev/search",
  serpapi: "https://serpapi.com/search.json",
  searchapi: "https://www.searchapi.io/api/v1/search",
  scrapingdog: "https://api.scrapingdog.com/google/",
};

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const { provider, apiKey, params } = req.body || {};
  const base = ALLOWED[provider];
  if (!base || !apiKey || !params) return res.status(400).json({ error: "Permintaan tidak valid" });

  try {
    let upstream;
    if (provider === "serper") {
      upstream = await fetch(base, {
        method: "POST",
        headers: { "X-API-KEY": apiKey, "Content-Type": "application/json" },
        body: JSON.stringify(params),
      });
    } else if (provider === "serpapi") {
      const qs = new URLSearchParams({ ...params, api_key: apiKey });
      upstream = await fetch(`${base}?${qs}`);
    } else {
      const qs = new URLSearchParams({ ...params, api_key: apiKey });
      upstream = await fetch(`${base}?${qs}`);
    }
    const data = await upstream.json().catch(() => ({}));
    return res.status(upstream.status).json(data);
  } catch (e) {
    return res.status(502).json({ error: "Gagal menghubungi penyedia API" });
  }
}
```
Di aplikasi, toggle "Lewat proxy" mengirim `POST /api/proxy` dengan `{ provider, apiKey, params }`. Proxy hanya meneruskan ke empat host allowlist (`api/proxy.js` memvalidasi nama parameter), tidak menyimpan, dan tidak mencatat API key. Jangan menambahkan `console.log` yang mencetak isi permintaan. Untuk `searchapi` kirim `engine=google`; Scrapingdog memakai `query`, `country`, `language`, `page` 0-based.

---

## 5. Daftar cek setelah deploy
- [ ] Halaman terbuka tanpa error di console (Mode Demo).
- [ ] Font dan Tailwind termuat (cek tab Network jika tampilan berantakan).
- [ ] Pengecekan satu keyword dengan API key asli berhasil.
- [ ] Riwayat tersimpan dan tetap ada setelah reload.
- [ ] Ekspor CSV terunduh dan terbuka benar di Excel.
- [ ] Tampilan nyaman di HP (375px) dan desktop.
- [ ] Jika memakai proxy: toggle "Lewat proxy" berhasil untuk SerpApi.
- [ ] Uji tanpa kredit: `node tests/provider-fallback.js`.
- [ ] Fallback: isi dua key, aktifkan toggle, simulasi 402 dengan test; provider cadangan mengisi hasil.
