import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/inspeksi_tiang/diagram_tiang.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_model.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_periksa_screen.dart' show gayaKelompok;

Map<String, dynamic> _master() => {
      'checklist': [
        for (final (id, k, label, f) in const [
          ('01', 'Isolator', 'Isolator Fasa R', 'R'),
          ('02', 'Isolator', 'Isolator Fasa S', 'S'),
          ('03', 'Isolator', 'Isolator Fasa T', 'T'),
          ('04', 'Andongan', 'Andongan Fasa R', 'R'),
          ('05', 'Andongan', 'Andongan Fasa S', 'S'),
          ('06', 'Andongan', 'Andongan Fasa T', 'T'),
          ('11', 'Konduktor', 'Konduktor Fasa R', 'R'),
          ('12', 'Konduktor', 'Konduktor Fasa S', 'S'),
          ('13', 'Konduktor', 'Konduktor Fasa T', 'T'),
          ('07', 'ROW', 'ROW Antar Gawang', ''),
          ('08', 'Akar Merambat', 'Akar Merambat', ''),
          ('09', 'Perlengkapan', 'Travers', ''),
          ('10', 'Perlengkapan', 'Top Ties', ''),
          ('14', 'Perlengkapan', 'Arrester Fasa R', 'R'),
          ('16', 'Tiang', 'Kondisi Tiang', ''),
          ('17', 'Tiang', 'Skur / Guy Wire', ''),
          ('18', 'Lain-lain', 'Benda Asing & Sarang', ''),
        ])
          {'itemId': id, 'kelompok': k, 'label': label, 'fasa': f, 'fasaNama': f == 'R' ? 'Jalan' : f == 'S' ? 'Tengah' : f == 'T' ? 'Hutan' : '', 'perluPeralatan': id == '14' ? 'Arrester' : '', 'tier': '1'},
      ],
      'jenisTemuan': [],
    };

void main() {
  PapanPeriksa papan({Set<String> alat = const {}}) => PapanPeriksa(master: MasterPapan(_master()), penyulang: 'PNY-A', peralatanPenyulang: alat);

  Future<List<String>> pasang(WidgetTester t, PapanPeriksa p, List<Offset> ketuk) async {
    t.view.physicalSize = const Size(400, 600);
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.reset);
    final dipilih = <String>[];
    await t.pumpWidget(MaterialApp(
      home: Scaffold(body: Center(child: SizedBox(width: 364, child: DiagramTiang(papan: p, nomor: 'BEN0001', onKetuk: (i) => dipilih.add(i.itemId))))),
    ));
    final asal = t.getTopLeft(find.byKey(const ValueKey('diagram-tiang')));
    for (final k in ketuk) {
      await t.tapAt(asal + k);
    }
    return dipilih;
  }

  testWidgets('diagram tiang: bagian diketuk memberi item yang benar; tempat kosong tidak', (t) async {
    final dipilih = await pasang(t, papan(alat: {'arrester'}), const [
      Offset(170, 140), // tiang
      Offset(170, 48), // isolator S
      Offset(262, 48), // isolator T
      Offset(198, 66), // travers
      Offset(42, 80), // arrester R
      Offset(12, 150), // kosong
    ]);
    expect(dipilih, ['16', '02', '03', '09', '14']);
    expect(t.takeException(), isNull);
    expect(find.textContaining('KEPALA TIANG BEN0001'), findsOneWidget);
    expect(find.text('0/17 diperiksa'), findsOneWidget, reason: 'arrester R ikut karena penyulang punya Arrester');
  });

  testWidgets('diagram tiang: Arrester tidak digambar (tidak bisa diketuk) bila penyulang tanpa Arrester; warna mengikuti isian', (t) async {
    final p = papan();
    p.isian['16']!.status = StatusItem.adaTemuan;
    p.isian['01']!.status = StatusItem.baik;
    final dipilih = await pasang(t, p, const [Offset(42, 80), Offset(170, 140)]);
    expect(dipilih, ['16']);
    expect(warnaBagian(null), isNot(warnaBagian(StatusItem.baik)));
    expect({warnaBagian(StatusItem.baik), warnaBagian(StatusItem.adaTemuan), warnaBagian(StatusItem.tidakDicek), warnaBagian(null)}.length, 4);
    expect(t.takeException(), isNull);
  });

  test('warna dan ikon kelompok berbeda per kelompok (mockup WARNA_KEL)', () {
    final nama = ['Isolator', 'Andongan', 'Konduktor', 'ROW', 'Akar Merambat', 'Perlengkapan', 'Tiang', 'Lain-lain'];
    expect({for (final n in nama) gayaKelompok(n).warna}.length, nama.length);
    expect({for (final n in nama) gayaKelompok(n).ikon}.length, nama.length);
    expect(gayaKelompok('isolator').warna, gayaKelompok('Isolator').warna);
  });
}
