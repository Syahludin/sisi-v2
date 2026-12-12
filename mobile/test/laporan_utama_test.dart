import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/core/api_client.dart';
import 'package:sisi_row/core/sesi.dart';
import 'package:sisi_row/features/inspeksi_tiang/laporan_utama_screen.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_api.dart';

// H11 (a): Laporan Utama membaca km per Tier dari headers[] (server), bukan dari km lama (KmHari).
// Yang dipalsukan HANYA ApiClient (jawaban server); layar induk LaporanUtamaScreen dibuka sungguhan.

final _sesi = Sesi(
  token: 't',
  profil: const {'userId': 'ujiLaporan', 'username': 'ij01', 'role': 'PETUGAS', 'jenisTim': 'INSPEKSI_JARINGAN', 'timId': 'tim1', 'timNama': 'INSPEKSI 01'},
  menu: const [],
  offlineSampai: DateTime(2030),
);

class _ServerHarian extends ApiClient {
  _ServerHarian(this.headers);
  final List<Map<String, dynamic>> headers;

  final List<Map<String, dynamic>> laporan = [];
  final List<Map<String, dynamic>> tiang = [];
  Map<String, dynamic>? isian;

  @override
  Future<Map<String, dynamic>> call(String action, {String? token, Map<String, dynamic> data = const {}, Duration timeout = const Duration(seconds: 60)}) async {
    if (action == 'getInspeksiTiangHarian') {
      return {'tanggal': '2026-12-05', 'header': null, 'headers': headers, 'laporan': laporan, 'tiang': tiang};
    }
    if (action == 'getIsianInspeksiTiang' && isian != null) return isian!;
    return {};
  }
}

void main() {
  testWidgets('Laporan Utama: km Tier dari headers[], tanpa tombol Km Akhir', (tester) async {
    final server = _ServerHarian([
      {'headerId': 'h1', 'kodeHeader': 'IJR-1', 'tier': 'Tier 1', 'kmAwal': 12340, 'kmAkhir': 12400, 'kendala': '', 'revision': 2, 'ditutup': true},
    ]);
    await tester.pumpWidget(MaterialApp(
      home: LaporanUtamaScreen(sesi: _sesi, api: PapanApi(server, _sesi)),
    ));
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 200)));
    await tester.pump();

    expect(find.text('Tier 1 · Visual'), findsOneWidget);
    expect(find.text('Tier 2 · ThermoVision'), findsOneWidget);
    expect(find.textContaining('km 12340 → 12400'), findsOneWidget);
    expect(find.text('Belum dimulai'), findsOneWidget);
    expect(find.text('Ditutup · km 12340 → 12400'), findsOneWidget);
    expect(find.text('Km Akhir'), findsNothing);
  });

  testWidgets('R5 S22: ringkasan hari ini, kartu penyulang x/n tiang + bilah, temuan merah, baris Tier 1 / Tier 2, catatan, tombol kembali', (tester) async {
    tester.view.physicalSize = const Size(360, 900);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final server = _ServerHarian(const [])
      ..laporan.add({'realisasiId': 'r1', 'kodeRealisasi': 'RL1', 'penyulang': 'Bikang', 'tier': 'Tier 1', 'totalTiang': 2, 'jumlahTemuan': 1, 'ditutupPada': '2026-12-05T09:00:00Z', 'kmAwal': 100, 'kmAkhir': 110, 'panjangKm': 1.5, 'statusPanjang': 'SELESAI'})
      ..tiang.addAll([
        {'tiangId': 'a', 'penyulang': 'Bikang', 'tier': '1', 'hasil': 'PERLU_PERBAIKAN', 'jumlahTemuan': 2},
        {'tiangId': 'b', 'penyulang': 'Bikang', 'tier': '1', 'hasil': 'BAIK', 'jumlahTemuan': 0},
      ]);
    await tester.pumpWidget(MaterialApp(
      home: LaporanUtamaScreen(sesi: _sesi, api: PapanApi(server, _sesi), totalTiang: const {'Bikang': 8}),
    ));
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 200)));
    await tester.pump();
    expect(find.byKey(const ValueKey('ringkasan-hari-ini')), findsOneWidget);
    expect(find.text('Ringkasan hari ini'), findsOneWidget);
    expect(find.text('1/1'), findsOneWidget, reason: 'laporan terkirim');
    expect(find.text('Penyulang Bikang'), findsOneWidget);
    expect(find.text('2/8 tiang'), findsOneWidget);
    expect(find.byKey(const ValueKey('bilah-Bikang')), findsOneWidget);
    expect(find.text('✓ Tier 1 · Visual'), findsOneWidget);
    expect(find.textContaining('panjang 1.50 km'), findsOneWidget);
    expect(find.text('Tier 2 · ThermoVision'), findsWidgets);
    expect(find.text('belum ada inspeksi tersimpan'), findsOneWidget, reason: 'Tier 2 belum ada');
    expect(find.text('Per penyulang'), findsOneWidget);
    await tester.scrollUntilVisible(find.textContaining('dikirim terpisah', findRichText: true), 200, scrollable: find.byType(Scrollable).first);
    expect(find.textContaining('dikirim terpisah', findRichText: true), findsOneWidget);
    expect(find.text('Kembali ke Daftar Tiang'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('6 Des 2026: Ringkasan hari ini bisa diketuk; layar baca saja memuat tiang terisi per Tier + penyulang, tanpa tombol simpan', (tester) async {
    tester.view.physicalSize = const Size(360, 900);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final server = _ServerHarian(const [])
      ..tiang.addAll([
        {'tiangRealisasiId': 'r-a', 'tiangId': 'a', 'nomorTiang': 'BIK0001', 'penyulang': 'Bikang', 'tier': '1', 'hasil': 'PERLU_PERBAIKAN', 'jumlahTemuan': 2},
        {'tiangRealisasiId': 'r-b', 'tiangId': 'b', 'nomorTiang': 'BIK0002', 'penyulang': 'Bikang', 'tier': '1', 'hasil': 'BAIK', 'jumlahTemuan': 0},
      ]);
    await tester.pumpWidget(MaterialApp(home: LaporanUtamaScreen(sesi: _sesi, api: PapanApi(server, _sesi))));
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 200)));
    await tester.pump();
    expect(find.text('Ketuk untuk melihat data yang sudah diisi'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('ringkasan-hari-ini')));
    await tester.pumpAndSettle();
    expect(find.text('Data terisi hari ini'), findsOneWidget);
    expect(find.byKey(const ValueKey('data-hari-ini')), findsOneWidget);
    expect(find.text('BIK0001'), findsOneWidget);
    expect(find.text('Ada temuan · 2 temuan'), findsOneWidget);
    expect(find.text('Baik'), findsOneWidget);
    expect(find.text('Simpan'), findsNothing);
    await tester.tap(find.byKey(const ValueKey('hari-r-a')));
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 200)));
    await tester.pumpAndSettle();
    expect(find.text('BIK0001 · Bikang'), findsWidgets, reason: 'layar baca terbuka (isian server tidak ada = pesan)');
    expect(tester.takeException(), isNull);
  });

  testWidgets('6 Des 2026: rincian satu tiang = layar penuh dengan tombol Kembali + header identitas (nomor, penyulang, section, segmen, sisi jalan)', (tester) async {
    tester.view.physicalSize = const Size(360, 900);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final server = _ServerHarian(const [])
      ..tiang.add({'tiangRealisasiId': 'r-a', 'tiangId': 'a', 'nomorTiang': 'BIK0001', 'penyulang': 'Bikang', 'tier': '1', 'hasil': 'BAIK', 'jumlahTemuan': 0})
      ..isian = {
        'ada': true,
        'tiangRealisasiId': 'r-a',
        'hasil': 'BAIK',
        'ditutup': false,
        'item': [],
        'identitas': {'nomorTiang': 'BIK0001', 'penyulang': 'Bikang', 'section': 'A - B', 'segmen': 'C - D', 'sisiJalan': 'KIRI', 'tier': 'Tier 1', 'jam': '09:14:00'},
      };
    await tester.pumpWidget(MaterialApp(home: LaporanUtamaScreen(sesi: _sesi, api: PapanApi(server, _sesi))));
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 200)));
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('ringkasan-hari-ini')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('hari-r-a')));
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 200)));
    await tester.pumpAndSettle();
    expect(find.text('DETAIL TIANG · HANYA LIHAT'), findsOneWidget);
    expect(find.byIcon(Icons.arrow_back_rounded), findsOneWidget, reason: 'tombol kembali ada');
    final id = find.byKey(const ValueKey('identitas-tiang'));
    expect(id, findsOneWidget);
    for (final t in ['BIK0001', 'Bikang', 'A - B', 'C - D', 'Kiri']) {
      expect(find.descendant(of: id, matching: find.text(t)), findsOneWidget, reason: t);
    }
    await tester.tap(find.byIcon(Icons.arrow_back_rounded));
    await tester.pumpAndSettle();
    expect(find.text('Data terisi hari ini'), findsOneWidget, reason: 'kembali ke daftar tiang terisi');
    expect(tester.takeException(), isNull);
  });
}
