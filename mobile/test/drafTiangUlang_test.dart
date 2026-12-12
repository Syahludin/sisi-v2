import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/tiang/draf_tiang.dart';

void main() {
  test('draf yang ditolak validasi server dicoba ulang sekali otomatis', () {
    final x = {
      'status': 'perluDiperbaiki',
      'pesan': 'Isian "statusVerifikasi" tidak dikenal.',
      'galat': [
        {'field': 'sirkuit.0.statusVerifikasi', 'pesan': 'tidak dikenal'}
      ]
    };
    expect(DrafTiang.bolehUlangDraf(x), isTrue, reason: 'belum pernah dicoba');
    x['coba'] = 1;
    expect(DrafTiang.bolehUlangDraf(x), isFalse, reason: 'sudah dicoba sekali, jangan berulang');
  });

  test('draf yang gagal karena foto / induk tidak diulang otomatis', () {
    expect(DrafTiang.bolehUlangDraf({'status': 'perluDiperbaiki', 'pesan': 'Foto tidak terbaca.', 'galat': []}), isFalse);
    expect(DrafTiang.bolehUlangDraf({'status': 'perluDiperbaiki', 'pesan': 'Induknya (draf yang dihapus) tidak ada lagi.', 'galat': []}), isFalse);
    expect(DrafTiang.bolehUlangDraf({'status': 'perluDiperbaiki', 'pesan': 'Foto belum terkonfirmasi server.', 'galat': []}), isFalse);
    expect(DrafTiang.bolehUlangDraf({'status': 'perluDiperbaiki', 'pesan': 'Ditolak.', 'galat': []}), isFalse, reason: 'tanpa galat isian');
  });
}
