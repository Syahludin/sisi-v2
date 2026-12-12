import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/inspeksi_tiang/km_tier_model.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_api.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_model.dart';

// Rilis R1.13 (H11): sisa km per Tier dicabut (km akhir kini di insjar_header). Yang tinggal: validasi km dan tanggal WIB.

void main() {
  test('cekKmAwal: kosong, bukan angka, negatif, di atas batas ditolak; koma desimal diterima', () {
    expect(cekKmAwal(''), 'Km awal wajib diisi.');
    expect(cekKmAwal('  '), 'Km awal wajib diisi.');
    expect(cekKmAwal('abc'), 'Km awal harus berupa angka.');
    expect(cekKmAwal('-1'), 'Km tidak boleh negatif.');
    expect(cekKmAwal('100001'), 'Km awal terlalu besar.');
    expect(cekKmAwal('100000'), isNull);
    expect(cekKmAwal('12340,5'), isNull);
    expect(cekKmAwal('0'), isNull);
  });

  test('cekKmAkhir: harus > km awal (sama / kurang ditolak), kosong / bukan angka / negatif / di atas batas ditolak', () {
    expect(cekKmAkhir(12340, ''), 'Km akhir wajib diisi.');
    expect(cekKmAkhir(12340, 'x'), 'Km akhir harus berupa angka.');
    expect(cekKmAkhir(12340, '-5'), 'Km tidak boleh negatif.');
    expect(cekKmAkhir(12340, '12340'), 'Km akhir harus lebih besar dari km awal.');
    expect(cekKmAkhir(12340, '12339,9'), 'Km akhir harus lebih besar dari km awal.');
    expect(cekKmAkhir(12340, '100001'), 'Km akhir terlalu besar.');
    expect(cekKmAkhir(12340, '12340,1'), isNull);
    expect(cekKmAkhir(12340, '12384'), isNull);
  });

  test('tanggalWib: hari menurut UTC+7 (jam 17:00 UTC sudah hari berikutnya di WIB)', () {
    expect(tanggalWib(DateTime.utc(2026, 12, 4, 16, 59)), '2026-12-04');
    expect(tanggalWib(DateTime.utc(2026, 12, 4, 17, 0)), '2026-12-05');
    expect(tanggalWib(DateTime.utc(2026, 12, 31, 18, 0)), '2027-01-01');
  });

  test('RingkasanHarian: tierDitutup dari headers[] (km akhir menutup header Tier itu); tanpa headers jatuh ke laporan lama', () {
    final r = RingkasanHarian({
      'laporan': [],
      'tiang': [],
      'headers': [
        {'headerId': 'h1', 'tier': 'Tier 1', 'kmAwal': 1, 'kmAkhir': 5, 'ditutup': true},
        {'headerId': 'h2', 'tier': 'Tier 2', 'kmAwal': 7, 'ditutup': false},
      ],
    });
    expect([r.tierDitutup('Tier 1'), r.tierDitutup('Tier 2')], [true, false]);
    final lama = RingkasanHarian({'laporan': [{'penyulang': 'A', 'tier': 'Tier 1', 'ditutupPada': 'x'}], 'tiang': []});
    expect([lama.tierDitutup('Tier 1'), lama.tierDitutup('Tier 2')], [true, false]);
  });

  test('pesan galat untuk petugas tetap tersedia untuk kode yang masih dikirim server', () {
    for (final k in ['KM_AWAL_BELUM_ADA', 'KM_AKHIR_KURANG', 'LAPORAN_KOSONG', 'LAPORAN_SUDAH_DIKIRIM', 'ANTREAN_BELUM_KOSONG']) {
      expect(pesanInspeksiTiang(k), isNotNull, reason: k);
    }
    expect(pesanInspeksiTiang('KM_AWAL_BELUM_ADA'), contains('km awal'));
  });
}
