import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/inspeksi_tiang/daftar_model.dart';
import 'package:sisi_row/features/inspeksi_tiang/daftar_widgets.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_model.dart';
import 'package:sisi_row/features/tiang/tiang_model.dart';

Tiang _t(String id, String induk) => Tiang({
      'tiangId': id,
      'nama': id,
      'statusVerifikasi': 'TERVERIFIKASI',
      'sirkuit': [{'sirkuitId': id, 'penyulang': 'PNY-A', 'indukTiangId': induk}],
    });

void main() {
  testWidgets('kartu penyulang + jalur tiang pada lebar 360 px', (tester) async {
    tester.view.physicalSize = const Size(360, 800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final d = DaftarInspeksi(
      tiang: [_t('a', ''), _t('b', 'a'), _t('c', 'b')],
      harian: RingkasanHarian({'laporan': [], 'tiang': [{'tiangId': 'a', 'penyulang': 'PNY-A', 'tier': '1', 'hasil': 'BAIK'}, {'tiangId': 'b', 'penyulang': 'PNY-A', 'tier': '1', 'hasil': 'PERLU_PERBAIKAN'}]}),
    );
    TiangDaftar? diketuk;
    var buka = true;
    await tester.pumpWidget(MaterialApp(
      home: Scaffold(
        body: StatefulBuilder(builder: (c, set) => ListView(children: [
          KartuPenyulangDaftar(kelompok: d.kelompok.single, terbuka: buka, onToggle: () => set(() => buka = !buka), onTiang: (t) => diketuk = t),
        ])),
      ),
    ));
    expect(find.text('2/3'), findsOneWidget);
    expect(find.text('Berikutnya'), findsOneWidget);
    expect(find.textContaining('Ada temuan'), findsOneWidget);
    await tester.tap(find.text('c'));
    expect(diketuk?.tiang.id, 'c');
    await tester.tap(find.text('PNY-A'));
    await tester.pump();
    expect(find.text('Berikutnya'), findsNothing);
  });

  testWidgets('peta: ribuan tiang diringkas paling banyak maksPin pin, tidak galat', (tester) async {
    tester.view.physicalSize = const Size(360, 640);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final banyak = [
      for (var i = 0; i < 5000; i++)
        Tiang({'tiangId': 't$i', 'nama': 'BEN${i.toString().padLeft(4, '0')}', 'statusVerifikasi': 'BELUM', 'lat': -3.0 + (i % 100) * 0.0005, 'lng': 106.0 + (i ~/ 100) * 0.0005}),
    ];
    final d = DaftarInspeksi(tiang: banyak);
    var diketuk = 0;
    await tester.pumpWidget(MaterialApp(home: Scaffold(body: PetaInspeksiTiang(daftar: d, idTerpilih: null, onTiang: (_) => diketuk++))));
    await tester.pump();
    expect(tester.takeException(), isNull);
    final lapis = tester.widget<CircleLayer>(find.byType(CircleLayer));
    expect(lapis.circles.length, lessThanOrEqualTo(PetaInspeksiTiang.maksPin));
    expect(lapis.circles, isNotEmpty);
    expect(find.textContaining('diringkas'), findsOneWidget);
  });

  testWidgets('peta: ketuk pin menampilkan kartu pin; Pilih tiang ini memanggil onTiang; Tutup menutup kartu', (tester) async {
    tester.view.physicalSize = const Size(360, 640);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final d = DaftarInspeksi(tiang: [Tiang({'tiangId': 'p1', 'nama': 'BEN0001', 'nomorTiang': 'BEN0001', 'statusVerifikasi': 'BELUM', 'lat': -3.0, 'lng': 106.0})]);
    Tiang? dipilih;
    await tester.pumpWidget(MaterialApp(home: Scaffold(body: PetaInspeksiTiang(daftar: d, idTerpilih: null, onTiang: (t) => dipilih = t))));
    await tester.pump();
    expect(find.byKey(const ValueKey('kartu-pin')), findsNothing);
    // satu tiang = kamera di tiangnya; ketuk tengah peta
    await tester.tapAt(tester.getCenter(find.byType(FlutterMap)));
    await tester.pump(const Duration(milliseconds: 600)); // peta menunggu kemungkinan ketuk ganda
    expect(find.byKey(const ValueKey('kartu-pin')), findsOneWidget);
    expect(find.text('BEN0001'), findsOneWidget);
    expect(find.text('Posisi Anda belum terdeteksi'), findsOneWidget);
    await tester.tap(find.text('Pilih tiang ini'));
    expect(dipilih?.id, 'p1');
    await tester.tap(find.byTooltip('Tutup'));
    await tester.pump();
    expect(find.byKey(const ValueKey('kartu-pin')), findsNothing);
  });
}
