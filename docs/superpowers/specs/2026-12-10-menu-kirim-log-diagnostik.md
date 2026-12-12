# Menu Kirim Log Diagnostik di Pengaturan (10 Des 2026)

Permintaan Ketua: "tambahkan 1 menu di Pengaturan untuk mengirim log diagnostik, karena saya sempat beberapa kali mengirim log ke server tapi gagal."

Status: DIKERJAKAN SEBAGIAN — keputusan Ketua 10 Des: TIDAK menambah menu baru, tetap pintu 5 ketukan kartu versi;
yang dikerjakan hanya perbaikan isi halaman Diagnosis (kartu kejadian menunggu, sebab kegagalan, kunci manual per jam).

## 1. Pemakai dan alur pakai

- Pemakai: semua akun bersesi (petugas, admin, super) yang mengalami aplikasi berhenti sendiri / galat.
- Alur sekarang: Pengaturan -> kartu versi diketuk 5 kali dalam 4 detik -> layar Diagnosis -> tombol "Kirim laporan".
- Alur usulan: Pengaturan -> menu **Kirim Log Diagnostik** (terlihat, tanpa ketukan rahasia) -> layar Diagnosis (layar yang sama, judul "Log Diagnostik") -> tombol Kirim -> hasil per kejadian + alasan nyata.

## 2. Kenapa pengiriman bisa gagal (temuan dari kode, bukan dugaan)

1. `mobile/lib/features/settings/pengaturan_screen.dart:39-53` — menu Diagnosis hanya terbuka lewat 5 ketukan kartu versi. Tidak ada pintu yang terlihat.
2. `mobile/lib/core/diagnosis.dart:363-380` — `kirim()` menelan SEMUA galat (`catch (_) { return false; }`). Kegagalan 401, 403, validasi, atau koneksi semuanya jadi `false` tanpa alasan.
3. `mobile/lib/core/diagnosis.dart:368-370` — hanya `diterima: true` atau `alasan: 'duplikat'` yang dihitung sukses. Server membalas `alasan: 'terlalu_sering'` bila akun sudah 10 laporan/jam (`backend/src/modules/01_Inti/0111_Diagnosis.js:11,35`); jawaban itu dihitung GAGAL dan kejadian tetap di antrean, jadi percobaan berulang selalu tampak gagal.
4. `mobile/lib/core/api_client.dart:53-56` + `mobile/lib/core/kunci_update.dart:21-22` — bila aplikasi di bawah versi minimum (`KunciUpdate.aktif`), semua aksi selain `get*`/`ping`/`login`/... dilempar `UPDATE_APLIKASI_DULU`, dan `laporDiagnosis` TIDAK ada di daftar putih. Akibatnya laporan log tidak pernah bisa terkirim dari aplikasi versi lama, dan pesan di layar tetap "Periksa sinyal".
5. `mobile/lib/features/diagnosis/diagnosis_ui.dart:128-146` — layar hanya menampilkan "Sebagian belum terkirim (n). Periksa sinyal."; `ApiException` yang ditangkap tidak pernah berisi sebab karena sudah ditelan di poin 2.

Batas yang sudah selaras: HP menyimpan maks 5 kejadian (`maksTertunda`), jejak 60 baris / 3000 karakter (`KejadianDiagnosis._jejakTeks`), sama dengan batas validasi server.

## 3. Usulan perubahan (tampilan)

Tidak membuat layar baru — memakai `DiagnosisScreen` yang sudah ada (Ketua: "untuk form samakan dengan yang sudah ada").

- Pengaturan, seksi "Aplikasi", tepat DI ATAS kartu versi: satu baris menu
  ikon `Icons.bug_report_rounded`, judul **Kirim Log Diagnostik**,
  sub "Catatan masalah aplikasi di HP ini. Perlu internet."
- Judul layar: "Log Diagnostik" (dulu "Diagnosis").
- Di layar: kartu ringkas "Yang akan dikirim" (versi app, model, Android, jumlah kejadian tertunda, n baris jejak) supaya Ketua tahu isinya.
- Tombol Kirim -> selama proses tombol mati + pemintal; sesudah selesai muncul hasil per kejadian memakai dialog lembar:
  - "Terkirim (n)" hijau,
  - "Sudah pernah diterima (n)" abu,
  - "Tertunda - batas 10 laporan/jam tercapai, coba lagi nanti (n)" kuning,
  - "Gagal: sesi habis, silakan login ulang" merah,
  - "Gagal: aplikasi wajib diperbarui dulu" merah,
  - "Gagal: tidak ada sinyal / server <kode>" merah.
- Tombol "Coba lagi" pada hasil yang masih tertunda/gagal; tombol "Bagikan catatan" tetap sebagai jalur cadangan tanpa server.

## 4. Keputusan yang perlu jawaban Ketua (default dipakai bila tidak dijawab)

- K1. Menu baru membuka layar Diagnosis yang ada (bukan layar baru). Default: ya.
- K2. Pintu rahasia 5 ketukan kartu versi: dipertahankan atau dihapus? Default: dipertahankan (tidak mengganggu), menu baru jadi pintu utama.
- K3. `terlalu_sering` diperlakukan TERTUNDA (bukan gagal): kejadian tetap disimpan, pesan memberi tahu batas per jam. Default: ya.
- K4. `laporDiagnosis` ditambahkan ke daftar putih `KunciUpdate.bolehAksi` supaya laporan log tetap bisa dikirim walau aplikasi wajib update. Default: ya.
- K5. Menu tampil untuk SEMUA peran, termasuk petugas Yandal. Default: ya (menu "Ganti Password" yang dikhususkan, menu ini tidak).

## 5. Task (dikerjakan satu per satu sesudah disetujui)

- T1 (HP, tanpa server). Tambah baris menu "Kirim Log Diagnostik" di `pengaturan_screen.dart` + judul layar "Log Diagnostik". Tes widget: baris menu ada dan membuka layar.
- T2 (HP, tanpa server). `Diagnosis.kirim` mengembalikan hasil terperinci (enum: terkirim / duplikat / terlaluSering / sesiHabis / wajibUpdate / galat) tanpa menelan `ApiException`; tes unit `test/diagnosis_test.dart`.
- T3 (HP). `DiagnosisScreen`: kartu "Yang akan dikirim", dialog hasil per kejadian, tombol Coba lagi; tes widget.
- T4 (HP). `KunciUpdate.bolehAksi` + `laporDiagnosis`; tes. Lalu `flutter analyze` + `flutter test` + `npm run test` + `npm run test:web`, naikkan build APK staging, dan catat di `docs/pratinjau-mingguan/2026-12-10.md`.
- Tidak ada perubahan backend/PHP: aksi `laporDiagnosis` dan tab `log_Diagnosis` sudah ada.

## 6. Catatan risiko

- Perbaikan ini hidup di HP: baru berlaku setelah Ketua memasang APK baru; APK lama tetap "gagal" tanpa alasan.
- Bila tab `log_Diagnosis` belum dibuat di spreadsheet auth, server menjawab galat `STRUKTUR_BERUBAH`/Sheet tidak ada. Jalankan sekali `ADMIN_siapkanLogDiagnosis` dari editor Apps Script (aman diulang). Ini perlu dicek terpisah karena Sheet-nya privat dari agen.
