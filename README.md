# Pemetaan Lokasi Dealer Kendaraan Berbasis QGIS dengan Integrasi Informasi Bengkel Sekitar di Kota Banjarmasin

**SIGAP (Sistem Informasi Geografis Alternatif Perdealeran)** adalah WebGIS interaktif berbasis Leaflet yang data dan simbologinya disiapkan di **QGIS** lalu diekspor dengan plugin **qgis2web**. Project ini menampilkan sebaran dealer dan bengkel di Kota Banjarmasin dalam bentuk peta web yang dapat dijelajahi. Web ini juga menampilkan bengkel dalam radius 2 km dari dealer yang dipilih atau dari titik lokasi pengguna.

## Identitas Mahasiswa

| | |
|---|---|
| Nama | Adhiem Nabil Maulana |
| NIM | 2510817210022 |
| Nama | Muhammad Ramadhon |
| NIM | 2510817210015 |
| Mata Kuliah | Geoinformatika |
| Dosen Pengampu | Erika Maulidiya S.Kom., M.Kom. |

## Tujuan Project

Web-GIS ini dibuat bertujuan untuk memberikan pilihan alternatif berupa bengkel kepada pengguna kendaraan ketika ingin pergi ke dealer kendaraan, tetapi dealer sedang mengalami kendala. Misalnya, overload pengunjung sehingga pengguna ingin berpindah ke layanan jasa alternatif yaitu bengkel. Bengkel disaring berdasarkan rating dan jumlah perating untuk menyediakan pilihan cepat bagi pengguna.

## Fitur

**Peta dan tampilan**
- Beranda (landing page) yang menjelaskan tujuan SIGAP, ringkasan data, contoh hasil, dan cara kerja.
- Tiga mode peta: **Dealer**, **Bengkel**, dan **Radius 2 km**.
- Peta dasar dibuat dari batas lima kecamatan Kota Banjarmasin (tanpa basemap online), lengkap dengan label kecamatan dan tombol untuk menampilkan atau menyembunyikan batas wilayah.
- Ikon dealer berupa logo brand (Honda, Yamaha, Daihatsu) dan ikon bengkel menurut jenis (motor, mobil).
- Pengelompokan titik bengkel (cluster) yang terurai pada zoom dekat.
- Mode light theme dan dark theme yang pilihannya terdapat di browser.
- Tampilan responsif: panel samping di komputer, panel bawah di HP.
- Batas geser dan zoom-out disesuaikan sehingga peta tidak keluar dari area Kota Banjarmasin.
- Legenda peta beserta sumber dan tanggal data terakhir diperbarui.

**Analisis dan pencarian**
- **Radius 2 km:** pilih satu dealer atau gunakan titik lokasi pengguna, lalu peta menampilkan lingkaran 2 km dan hanya bengkel di dalamnya, terurut dari jarak terdekat.
- Pencarian nama atau alamat dengan **saran alamat** (jalan, kelurahan, kecamatan) yang muncul sejak satu huruf diketik.
- Filter brand dealer, jenis bengkel (Mobil atau Motor), dan rating 4,0 ke atas.
- Pengurutan menurut nama, rating tertinggi, atau terdekat dari lokasi pengguna.
- Tombol **Lokasi saya** (geolokasi browser).

**Informasi objek**
- Popup berisi rating, jumlah ulasan, jam operasional, alamat, tautan Google Maps, dan tautan **petunjuk arah** ke lokasi.

## Struktur Repository

```
Geoinformatika/
├── index.html      # Halaman utama WebGIS (beranda dan peta, termasuk CSS dan JavaScript aplikasi)
├── css/            # Stylesheet library (Leaflet, MarkerCluster, Font Awesome, dll.)
├── js/             # Library JavaScript hasil ekspor (Leaflet, MarkerCluster, plugin)
├── data/           # Data GeoJSON tiap layer (dalam bentuk file .js)
├── legend/         # Gambar legenda layer hasil ekspor qgis2web
├── markers/        # Ikon marker (logo brand dealer dan ikon jenis bengkel)
├── webfonts/       # Font untuk ikon antarmuka
├── screenshots/    # Tangkapan layar untuk dokumentasi
└── README.md       # Dokumentasi project
```

## Data

| Layer | File | Sumber | Keterangan |
|---|---|---|---|
| Batas wilayah | `data/BatasWilayah_1.js` | GADM 3.6 (gadm.org) | 5 poligon kecamatan Kota Banjarmasin (Barat, Selatan, Tengah, Timur, Utara), atribut `NAME_3` |
| Dealer | `data/Dealer_3.js` | Google Maps | 20 titik: Honda 13, Yamaha 5, Daihatsu 2. Atribut: nama, jenis, brand, rating, jumlah perating, jam operasional, alamat, tautan peta, koordinat |
| Bengkel | `data/Bengkel_2.js` | Google Maps | 168 titik: Motor 100, Mobil 68. Atribut: nama, jenis, rating, jumlah perating, alamat, jam operasional, tautan Google Maps, koordinat |

Catatan:
- Data yang dipakai adalah data yang diizinkan untuk penggunaan akademik. Data batas wilayah GADM tersedia untuk digunakan secara akademik dan non-komersial (gadm.org/license).
- Sistem koordinat: Menggunakan **EPSG:4326 (WGS 84)** untuk data dan peta web. Analisis buffer di QGIS memakai **EPSG:32750 (WGS 84 / UTM zona 50S)** agar jarak dihitung dalam satuan meter.
- Jumlah titik di atas sesuai file pada saat dokumentasi ini ditulis (November 2026) dan akan berubah jika data diperbarui.

## Pengolahan Data

Data diolah menggunakan QGIS dengan langkah berikut:

1. Mengumpulkan data dealer dan bengkel dari Google Maps (nama, jenis, rating, jumlah ulasan, alamat, jam operasional, tautan, dan koordinat) ke dalam file CSV, serta batas kecamatan dari GADM 3.6 (`gadm36_IDN_shp`) yang disaring ke Kota Banjarmasin (`NAME_2 = 'Banjarmasin'`).
2. Membersihkan data. Duplikat dihapus berdasarkan alamat, rating, dan jumlah ulasan (bukan nama, karena penulisan nama tempat yang sama bisa berbeda). Koordinat yang tergabung dalam satu sel dipisahkan, jam operasional dilengkapi, dan titik diperiksa terhadap batas wilayah dengan *Extract by Location*.
3. Memuat CSV sebagai *Delimited Text Layer* (pemisah titik koma, pemisah desimal koma, CRS EPSG:4326).
4. Melakukan styling dan pelabelan: dealer dikategorikan menurut brand, bengkel menurut jenis, dan kecamatan menurut `NAME_3`, dengan simbol berupa gambar.
5. Melakukan analisis spasial: layer direproyeksikan ke EPSG:32750, dibuat buffer 2 km untuk setiap dealer, lalu bengkel dalam tiap buffer dihitung dengan *Count Points in Polygon*. Hasilnya dipakai sebagai pembanding untuk memvalidasi fitur Radius 2 km di peta web.
6. Mengekspor ke web map menggunakan plugin **qgis2web** (Leaflet). Tampilan dan fitur web (beranda, mode peta, filter, pencarian, dan radius) dibuat khusus di `index.html` di atas data hasil ekspor.

## Teknologi dan Dependencies

| Komponen | Keterangan |
|---|---|
| QGIS | 4.2.1 |
| qgis2web | [isi versi plugin yang terpasang] |
| Leaflet | 1.9.4 (sudah disertakan di folder `js/`) |
| Leaflet.markercluster | Sudah disertakan di folder `js/` |
| Data | GeoJSON (disimpan sebagai variabel JavaScript `json_*` di `data/*.js`) |
| Font | Poppins dan Volkhov (Google Fonts), Font Awesome (folder `webfonts/`) |


## Cara Menjalankan Project

### Cara 1: Langsung dari browser

1. Clone repository:
   ```bash
   git clone https://github.com/ramapintar123-alt/Geoinformatika.git
   ```
2. Masuk ke folder project:
   ```bash
   cd Geoinformatika
   ```
3. Buka file `index.html` dengan browser (Chrome, Firefox, atau Edge) dengan klik dua kali.

### Cara 2: Menggunakan server lokal (disarankan)

Jika peta atau data tidak termuat karena pembatasan browser, jalankan server lokal:

```bash
# Jika memiliki Python
python -m http.server 8000
```

Lalu buka `http://localhost:8000` di browser. Alternatif lain: ekstensi **Live Server** di VS Code.

> Tombol **Lokasi saya** hanya berfungsi jika halaman dibuka lewat `http://localhost` atau HTTPS, karena browser menolak geolokasi di alamat lain.

## Memperbarui Data

Data berada di folder `data/` dan dibaca otomatis berdasarkan kata pada nama variabelnya (`dealer`, `bengkel`, `batas`). Untuk memperbarui:

1. Ekspor ulang layer dari QGIS dengan qgis2web ke **folder terpisah** (jangan ke folder project, supaya `index.html` tidak tertimpa).
2. Salin file `.js` dari folder `data/` hasil ekspor ke folder `data/` project ini.
3. Jika nama file berbeda, ubah daftar `DATA_FILES` di `index.html`.

## Konfigurasi dan Credential

Project ini **tidak menggunakan API key atau password**, sehingga tidak ada file konfigurasi atau credential yang perlu disiapkan.

## Database

Project ini tidak menggunakan database. Seluruh data disimpan dalam file GeoJSON di folder `data/`.

## Tampilan

**Beranda**

![Beranda SIGAP](screenshots/01-beranda.png)

**Mode Dealer** menampilkan dealer berlogo brand beserta panel filter.

![Mode Dealer](screenshots/02-mode-dealer.png)

**Mode Bengkel** (tema gelap) menampilkan bengkel yang dikelompokkan dalam cluster.

![Mode Bengkel](screenshots/03-mode-bengkel-gelap.png)

**Mode Radius 2 km** menampilkan bengkel dalam radius 2 km dari dealer terpilih, terurut dari jarak terdekat.

![Mode Radius 2 km](screenshots/04-mode-radius.png)

**Tampilan di HP**

<img src="screenshots/05-tampilan-hp.png" alt="Tampilan di HP" width="300">

## Lisensi dan Atribusi

- Library Leaflet: BSD 2-Clause License
- Leaflet.markercluster: MIT License
- Font Awesome Free: ikon CC BY 4.0, font SIL OFL 1.1, kode MIT
- Poppins dan Volkhov: SIL Open Font License 1.1 (Google Fonts)
- Basemap: tidak menggunakan basemap online. Peta dasar dibuat dari batas wilayah kecamatan.
- Data batas wilayah: GADM 3.6 (gadm.org), untuk penggunaan akademik dan non-komersial
- Data dealer dan bengkel: informasi publik dari Google Maps

Project ini dibuat untuk keperluan tugas mata kuliah Geoinformatika.
