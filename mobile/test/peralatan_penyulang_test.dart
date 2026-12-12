import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/tiang/tiang_model.dart';

Tiang _t(List<Map<String, dynamic>> sirkuit, {List<String> alatTiang = const []}) => Tiang({'tiangId': 't1', 'nama': 't1', 'peralatanNama': alatTiang, 'sirkuit': sirkuit});

void main() {
  test('nama master peralatan dicocokkan menurut makna ke kategori master inspeksi (Arrester / Switching)', () {
    expect(kategoriPeralatan(['Lightning Arrester']), containsAll(['Arrester', 'Lightning Arrester']));
    expect(kategoriPeralatan(['LA']), contains('Arrester'));
    for (final n in ['LBS', 'Load Break Switch', 'Recloser', 'Sectionalizer', 'ABSW', 'Pemisah (DS)', 'Switching']) {
      expect(kategoriPeralatan([n]), contains('Switching'), reason: n);
    }
    expect(kategoriPeralatan(['GSW', 'IGSW', 'Lainnya']), isNot(anyOf(contains('Arrester'), contains('Switching'))));
    expect(kategoriPeralatan(['Trafo Distribusi']), contains('Gardu'));
    expect(kategoriPeralatan([' ', '']), isEmpty);
  });

  test('peralatan per penyulang: Switching dari switching_di_tiang walau tanpa nama peralatan', () {
    final t = _t([
      {'penyulang': 'A', 'peralatanNama': ['Arrester'], 'adaSwitching': false},
      {'penyulang': 'B', 'peralatanNama': <String>[], 'switchingDiTiang': 'SWC-0001'},
      {'penyulang': 'C', 'peralatanNama': <String>[]},
    ]);
    expect(t.peralatanPenyulang('A'), {'Arrester'});
    expect(t.peralatanPenyulang('B'), {'Switching'});
    expect(t.peralatanPenyulang('C'), isEmpty);
  });

  test('server lama tanpa peralatan per sirkuit = peralatan tiang (perilaku lama); sirkuit baru menang', () {
    final lama = _t([{'penyulang': 'A'}], alatTiang: ['Lightning Arrester']);
    expect(lama.peralatanPenyulang('A'), contains('Arrester'));
    final baru = _t([{'penyulang': 'A', 'peralatanNama': <String>[]}], alatTiang: ['Lightning Arrester']);
    expect(baru.peralatanPenyulang('A'), isEmpty, reason: 'data per penyulang menggantikan data tiang');
    expect(baru.peralatanPenyulang('Z'), contains('Arrester'), reason: 'penyulang tak dikenal jatuh ke peralatan tiang');
  });
}
