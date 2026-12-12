import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/wo/wo_bantu.dart';

/// KPI zona hijau WO tim (spec 2026-11-21-hijau-mengalir §9): baru > 0 = angka perhatian.
void main() {
  test('kpiWoTim: baru / dikerjakan / selesai, baru > 0 = perhatian', () {
    final k = kpiWoTim(2, 1, 5);
    expect(k.map((x) => x.label), ['Baru', 'Dikerjakan', 'Selesai']);
    expect(k.map((x) => x.nilai), ['2', '1', '5']);
    expect(k.map((x) => x.bahaya), [true, false, false]);
    expect(k.map((x) => x.sub), ['belum dimulai', 'di lapangan', 'sudah dilaporkan']);
    expect(kpiWoTim(0, 0, 0).first.bahaya, isFalse);
  });
}
