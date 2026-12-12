import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_model.dart';

// R1.7 (4 Des 2026): RingkasanHarian membaca headers[] per Tier, tanpa km lama (KmHari) untuk tierDitutup.
void main() {
  Map<String, dynamic> header(String id, String tier, {bool ditutup = false}) => {
        'headerId': id,
        'kodeHeader': 'IJR-$id',
        'tier': tier,
        'kmAwal': 12340,
        'kmAkhir': ditutup ? '12500' : null,
        'kendala': '',
        'revision': 1,
        'ditutup': ditutup,
      };

  test('dua header: Tier 1 ditutup, Tier 2 berjalan', () {
    final r = RingkasanHarian({
      'tanggal': '2026-12-04',
      'headers': [header('h1', 'Tier 1', ditutup: true), header('h2', 'Tier 2')],
    });
    expect(r.headers.map((h) => h.tier).toList(), ['Tier 1', 'Tier 2']);
    expect(r.headers.first.kmAwal, 12340.0);
    expect(r.headers.first.kmAkhir, 12500.0);
    expect(r.headers.last.kmAkhir, isNull);
    expect(r.tierDitutup('Tier 1'), isTrue);
    expect(r.tierDitutup('Tier 2'), isFalse);
    expect(r.headerTier('Tier 2')?.headerId, 'h2');
  });

  test('jawaban lama tanpa headers tidak error dan tidak ditutup', () {
    final r = RingkasanHarian({'tanggal': '2026-12-04', 'header': null, 'laporan': [], 'tiang': []});
    expect(r.headers, isEmpty);
    expect(r.headerTier('Tier 1'), isNull);
    expect(r.tierDitutup('Tier 1'), isFalse);
  });

  test('headerTier untuk Tier yang tidak ada = null', () {
    final r = RingkasanHarian({
      'headers': [header('h1', 'Tier 1')],
    });
    expect(r.headerTier('Tier 3'), isNull);
  });

  test('header lama tanpa Tier (tier kosong) tidak dianggap Tier 1 atau Tier 2', () {
    final r = RingkasanHarian({
      'headers': [header('h0', '')],
    });
    expect(r.headers.single.tier, '');
    expect(r.headerTier('Tier 1'), isNull);
    expect(r.tierDitutup('Tier 1'), isFalse);
  });

  test('tierDitutup jatuh ke laporan terkirim bila header tidak ditutup tetapi laporan Tier itu sudah dikirim', () {
    final r = RingkasanHarian({
      'headers': [header('h1', 'Tier 1')],
      'laporan': [
        {'realisasiId': 'r1', 'penyulang': 'PNY-A', 'tier': 'Tier 2', 'ditutupPada': '2026-12-04T10:00:00Z'},
      ],
    });
    expect(r.tierDitutup('Tier 1'), isFalse);
    expect(r.tierDitutup('Tier 2'), isTrue);
  });
}
