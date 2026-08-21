# Potensi Kreatif - Interactive Video LMS

Sistem LMS Video Interaktif **Potensi Kreatif**, sudah dipre-load dengan tugas dan video **"#ThinkTwice - Your Digital Footprint Matters"** (Edpuzzle Media ID: `6a78ed5862681401e1f384be`, YouTube Video ID: `9eSxZPu4oqQ`).


---

## 🌟 Fitur Utama

1. **Interactive Video Player (Student View)**:
   - Integrasi langsung dengan YouTube IFrame API.
   - **15 Checkpoint Interaktif** (13 pertanyaan pilihan ganda / multi-select dan 2 catatan instruktur) pada timestamp yang presisi:
     - `00:46` - Pertanyaan 1: Definisi *sexting*.
     - `00:56` - Pertanyaan 2 & 3: Persentase remaja (% sexting) & True/False.
     - `01:44` - Pertanyaan 4: Aplikasi media sosial yang sering digunakan (Multi-select).
     - `03:02` - Pertanyaan 5 & 6: Dampak permanen jejak digital & seleksi atlet/kampus.
     - `04:11` - Pertanyaan 7: Siapa saja yang berinteraksi di media sosial.
     - `05:38` - Pertanyaan 8: Hukuman pidana untuk penyebaran konten anak di bawah umur.
     - `05:50` - Pertanyaan 9: Konsekuensi status *registered sex offender*.
     - `06:01` - Pertanyaan 10: Area kehidupan yang terdampak jejak digital (Multi-select).
     - `07:13` - Pertanyaan 11: True/False akurasi profil medsos vs kepribadian asli.
     - `08:24` - Pertanyaan 12: Dampak medsos terhadap pekerjaan di masa depan.
     - `08:48` - *Catatan Guru*: Pertimbangan sebelum posting (*"Would I feel comfortable showing this to my Grandmother?"*).
     - `09:21` - Pertanyaan 13: Siapa yang dapat melihat unggahan Anda.
     - `10:00` - *Catatan Guru*: Rangkuman Think Twice.
   - Video otomatis berhenti (*auto-pause*) saat mencapai setiap checkpoint.
   - Opsi **Prevent Skipping (Edpuzzle Mode)** untuk mencegah siswa melewati materi video.
   - Tombol **Re-watch Section** untuk mengulang bagian video sebelum menjawab pertanyaan.
   - Umpan balik instan (*Instant feedback*), penjelasan jawaban, dan kalkulasi nilai otomatis.

2. **Teacher Studio / Pembuat Materi**:
   - Tambah video YouTube baru hanya dengan memasukkan link atau ID video.
   - Tambah checkpoint interaktif (Pertanyaan Kuis & Catatan Guru) pada menit/detik tertentu.

3. **Gradebook & Analytics Dashboard**:
   - Rekap nilai siswa secara realtime.
   - Statistik rata-rata nilai kelas, tingkat kelulusan, dan persentase menonton (*watch time*).

---

## 🚀 Cara Menjalankan di Localhost

1. Buka terminal dan masuk ke direktori proyek:
   ```bash
   cd /home/chandra/.gemini/antigravity/scratch/edpuzzle-lms
   ```

2. Jalankan server:
   ```bash
   node server.js
   ```

3. Buka browser dan akses:
   ```
   http://localhost:3005
   ```
   *(atau port yang ditampilkan di terminal)*

---

## 📁 Struktur Direktori

```
edpuzzle-lms/
├── server.js               # Node.js backend server (Zero external dependencies)
├── package.json            # Manifest & run scripts
├── README.md               # Dokumentasi proyek
├── data/
│   ├── lessons.json        # Database materi video & pertanyaan #ThinkTwice
│   └── submissions.json    # Database respon & nilai siswa
└── public/
    ├── index.html          # Halaman utama (LMS UI & Player)
    ├── app.js              # Logika frontend, YouTube Player API, & evaluasi kuis
    └── styles.css          # Custom styling & timeline checkpoint markers
```
