import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_model.dart';

Map<String, dynamic> _master() => {
      'checklist': [
        {'itemId': '01', 'kelompok': 'Isolator', 'label': 'Isolator Fasa R', 'fasa': 'R', 'fasaNama': 'Jalan', 'tier': '1'},
        {'itemId': '02', 'kelompok': 'Isolator', 'label': 'Isolator Fasa S', 'fasa': 'S', 'fasaNama': 'Tengah', 'tier': '1'},
        {'itemId': '08', 'kelompok': 'ROW', 'label': 'ROW Antar Gawang', 'tier': '1', 'dipakaiBersama': true},
      ],
      'jenisTemuan': [
        {'jenisTemuanId': 'j1', 'nama': 'Isolator Pecah (Fasa R)', 'kelompok': 'Isolator', 'item': [], 'tier': '1', 'pakaiJumlah': true, 'satuan': 'Buah'},
        {'jenisTemuanId': 'j3', 'nama': 'Rabas', 'kelompok': 'ROW', 'item': ['08'], 'tier': '', 'pakaiJumlah': false},
      ],
    };

PapanGabungan _gabungan() => PapanGabungan(
      master: MasterPapan(_master()),
      peralatan: {'PNY-A': const {}, 'PNY-B': const {}},
    );

/// Temuan ROW (Rabas) dengan kedua foto di penyulang [p] pada item 08.
void _temuanRow(PapanGabungan g, String p) {
  final papan = g.papan[p]!;
  final row = papan.item.firstWhere((i) => i.itemId == '08');
  final t = papan.tambahTemuan(row);
  t.fotoPath = '/foto/$p.jpg';
}

void main() {
  test('bagikan menyalin status dan temuan kriteria dipakai bersama ke penyulang lain (salinan, bukan objek sama)', () {
    final g = _gabungan();
    _temuanRow(g, 'PNY-A');
    g.bagikan('PNY-A', '08');
    final a = g.papan['PNY-A']!.isian['08']!, b = g.papan['PNY-B']!.isian['08']!;
    expect(b.status, StatusItem.adaTemuan);
    expect(b.temuan, hasLength(1));
    expect(b.temuan.first.jenisTemuanId, 'j3');
    expect(b.temuan.first.fotoPath, '/foto/PNY-A.jpg');
    expect(identical(a.temuan.first, b.temuan.first), isFalse);
  });

  test('item per penyulang (Isolator) tidak ikut disalin', () {
    final g = _gabungan();
    final a = g.papan['PNY-A']!;
    a.pilih(a.item.firstWhere((i) => i.itemId == '01'), StatusItem.baik);
    g.bagikan('PNY-A', '01');
    expect(g.papan['PNY-B']!.isian['01']!.status, isNull);
  });

  test('rekap total dan belum per penyulang menjumlahkan semua penyulang terpilih', () {
    final g = _gabungan();
    final a = g.papan['PNY-A']!, b = g.papan['PNY-B']!;
    a.pilih(a.item.firstWhere((i) => i.itemId == '01'), StatusItem.baik);
    a.pilih(a.item.firstWhere((i) => i.itemId == '02'), StatusItem.baik);
    b.pilih(b.item.firstWhere((i) => i.itemId == '01'), StatusItem.tidakDicek);
    expect(g.rekapTotal, (baik: 2, temuan: 0, tidakDicek: 1, belum: 3));
    expect(g.belumPerPenyulang, {'PNY-A': 1, 'PNY-B': 2});
  });

  test('kiriman ke-1 membawa temuan kriteria gabungan, kiriman ke-2 tidak (status tetap)', () {
    final g = _gabungan();
    for (final p in g.urutan) {
      final papan = g.papan[p]!;
      papan.pilih(papan.item.firstWhere((i) => i.itemId == '01'), StatusItem.baik);
      papan.pilih(papan.item.firstWhere((i) => i.itemId == '02'), StatusItem.baik);
    }
    _temuanRow(g, 'PNY-A');
    g.bagikan('PNY-A', '08');

    final k1 = g.payload(0).firstWhere((m) => m['itemId'] == '08');
    final k2 = g.payload(1).firstWhere((m) => m['itemId'] == '08');
    expect((k1['temuan'] as List), hasLength(1));
    expect(k2['status'], 'ADA_TEMUAN');
    expect(k2['temuan'], isEmpty, reason: 'temuan gabungan hanya di kiriman pertama');
  });

  test('foto temuan gabungan hanya ikut kiriman pertama', () {
    final g = _gabungan();
    _temuanRow(g, 'PNY-A');
    g.bagikan('PNY-A', '08');
    expect(g.fotoMenyusul(0).where((f) => f['itemId'] == '08'), isNotEmpty);
    expect(g.fotoMenyusul(1), isEmpty);
  });

  test('Sisa Baik di satu penyulang untuk kategori gabungan ikut ke penyulang lain', () {
    final g = _gabungan();
    final n = g.sisaBaik('PNY-A', 'ROW');
    expect(n, 1);
    expect(g.papan['PNY-B']!.isian['08']!.status, StatusItem.baik);
  });
}
