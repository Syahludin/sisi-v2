# Rencana: Peta Offline Bangka + Navigasi WO (STAGING)

Rancangan: `docs/superpowers/specs/2026-12-10-peta-offline-bangka-design.md` · Mockup: `mockup/peta-offline-wo.html`
Aturan: tiap tugas dikerjakan sesudah Ketua setuju; production tidak disentuh; versi tidak dinaikkan kecuali diminta.

| T | Tugas | Berkas | Bukti selesai |
|---|---|---|---|
| T4a | Pembuat paket + paket penuh Bangka | `scripts/peta/buat_paket.py` (laptop) | 2 MBTiles + manifest; ukuran nyata; pratinjau pantai/laut + 3 lokasi |
| T4b | Backend: `petaOfflineUrl` di ping | `backend/src/modules/01_Inti/0110_Versi.js`, `tests/backend.test.js` | `npm run test` lulus |
| T4c | HP: pembaca MBTiles + TileProvider gabungan | `mobile/lib/core/peta_offline.dart`, `peta_tile.dart` | tes unit: lokal saat online gagal, overzoom satelit, TMS |
| T4d | HP: pengunduh lanjut + cek sha256 | `mobile/lib/core/unduh_peta.dart` | tes: putus di tengah → lanjut dari byte N; sha salah → tidak dipakai |
| T4e | HP: Pengaturan › Peta Offline + unduh sesudah login | `features/settings/peta_offline_screen.dart`, `pengaturan_screen.dart`, alur login | tes widget layar + `flutter analyze` |
| T4f | HP: peta WO navigasi offline | `features/wo/wo_peta_tim.dart` (+ bantu) | tes: jarak/arah, getar < 20 m sekali, Navigasi tersembunyi saat offline |
| T5 | Unggah paket ke `public_html/peta-staging/bangka/` + isi `PETA_OFFLINE_URL` staging + push/deploy STAGING | Hostinger TUS, backend staging | ukuran remote = lokal; ping staging berisi `petaOfflineUrl` |
| T6 | APK staging → uji Ketua di HP | `build-rilis.ps1 -Target staging` | Ketua: unduh Wi-Fi, mode pesawat, peta WO + panah + getar |

Catatan: `PETA_OFFLINE_URL` di Script Property staging diisi Ketua (atau saya beri nilainya). Catat hasil tiap tugas
di `docs/pratinjau-mingguan/2026-12-10.md` (atau tanggal kerja).
