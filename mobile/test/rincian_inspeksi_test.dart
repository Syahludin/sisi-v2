// 6 Des 2026: layar rincian dari angka ringkasan kartu Tier: per penyulang (temuan dikelompokkan per jenis di tiap penyulang) dan per temuan
// (dikelompokkan per JENIS temuan lintas penyulang). Data dari simpanan HP, jadi tanpa sinyal tetap tampil.
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/insjar/rincian_inspeksi_screen.dart';

List<Map<String, dynamic>> _real() => [
      {
        'penyulang': 'Palas', 'section': 'ACR Palas - LBS Delas', 'totalTiang': 12,
        'temuan': [
          {'kodeTemuan': 'T-001', 'jenisTemuan': 'Top Ties Lepas dari SUTM', 'nomorTiang': 'PLS0007', 'deskripsi': 'Top Ties - lepas'},
          {'kodeTemuan': 'T-002', 'jenisTemuan': 'Top Ties Lepas dari SUTM', 'nomorTiang': 'PLS0009', 'deskripsi': ''},
          {'kodeTemuan': 'T-003', 'jenisTemuan': 'Isolator Pecah', 'nomorTiang': 'PLS0011', 'deskripsi': ''},
        ],
      },
      {
        'penyulang': 'Bikang', 'section': '', 'totalTiang': 5,
        'temuan': [
          {'kodeTemuan': 'T-010', 'jenisTemuan': 'Top Ties Lepas dari SUTM', 'nomorTiang': 'BIK0003', 'deskripsi': ''},
        ],
      },
      {'penyulang': 'Gantung', 'totalTiang': 3, 'temuan': []},
    ];

void main() {
  testWidgets('rincian per penyulang: satu kartu per penyulang, temuan dikelompokkan per jenis di tiap kartu, penyulang tanpa temuan bertanda', (t) async {
    t.view.physicalSize = const Size(360, 900);
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.reset);
    var lihat = 0;
    await t.pumpWidget(MaterialApp(home: RincianPenyulangScreen(tier: 'Tier 1', realisasi: _real(), onLihatTiang: () => lihat++)));
    await t.pump();
    expect(find.text('Penyulang · Tier 1'), findsOneWidget);
    expect(find.byKey(const ValueKey('kartu-pny-Palas')), findsOneWidget);
    expect(find.byKey(const ValueKey('kartu-pny-Bikang')), findsOneWidget);
    expect(find.text('3 temuan'), findsOneWidget, reason: 'Palas');
    expect(find.text('Tanpa temuan'), findsOneWidget, reason: 'Gantung');
    expect(find.text('Top Ties Lepas dari SUTM'), findsNWidgets(2), reason: 'satu kelompok jenis di Palas dan satu di Bikang');
    expect(find.text('PLS0007'), findsOneWidget);
    await t.scrollUntilVisible(find.byKey(const ValueKey('lihat-tiang-terisi')), 300, scrollable: find.byType(Scrollable).first);
    await t.tap(find.byKey(const ValueKey('lihat-tiang-terisi')));
    expect(lihat, 1);
    expect(t.takeException(), isNull);
  });

  testWidgets('rincian temuan: dikelompokkan per JENIS lintas penyulang, terbanyak dulu, tiap baris memuat tiang + penyulang', (t) async {
    t.view.physicalSize = const Size(360, 900);
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.reset);
    await t.pumpWidget(MaterialApp(home: RincianTemuanScreen(tier: 'Tier 1', realisasi: _real())));
    await t.pump();
    expect(find.text('Temuan · Tier 1'), findsOneWidget);
    expect(find.byKey(const ValueKey('jenis-Top Ties Lepas dari SUTM')), findsOneWidget);
    expect(find.byKey(const ValueKey('jenis-Isolator Pecah')), findsOneWidget);
    expect(find.text('3 temuan'), findsOneWidget, reason: 'Top Ties: 2 di Palas + 1 di Bikang');
    expect(find.text('BIK0003'), findsOneWidget);
    expect(find.text('Bikang'), findsOneWidget, reason: 'pil penyulang pada baris temuan Bikang');
    final atas = t.getTopLeft(find.byKey(const ValueKey('jenis-Top Ties Lepas dari SUTM'))).dy;
    final bawah = t.getTopLeft(find.byKey(const ValueKey('jenis-Isolator Pecah'))).dy;
    expect(atas, lessThan(bawah), reason: 'jenis terbanyak di atas');
    expect(find.text('Palas'), findsNWidgets(3), reason: 'pil penyulang tiap temuan Palas');
    expect(t.takeException(), isNull);
  });

  testWidgets('rincian temuan kosong: pesan hijau, tanpa galat', (t) async {
    await t.pumpWidget(MaterialApp(home: RincianTemuanScreen(tier: 'Tier 2', realisasi: [{'penyulang': 'Palas', 'totalTiang': 4, 'temuan': []}])));
    await t.pump();
    expect(find.text('Belum ada temuan pada Tier ini.'), findsOneWidget);
    expect(t.takeException(), isNull);
  });
}
