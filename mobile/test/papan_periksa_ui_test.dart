import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/core/api_client.dart';
import 'package:sisi_row/core/sesi.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_api.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_model.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_periksa_screen.dart';
import 'package:sisi_row/features/tiang/tiang_model.dart';

final _sesi = Sesi(
  token: 't',
  profil: const {'userId': 'u1', 'username': 'ij01', 'role': 'PETUGAS', 'jenisTim': 'INSPEKSI_JARINGAN', 'timId': 'tim1', 'timNama': 'INSPEKSI 01'},
  menu: const [
    {'kode': 'OPS_INSJAR_INPUT', 'aksi': 'UBAH'}
  ],
  offlineSampai: DateTime(2030),
);

class _ApiPalsu extends PapanApi {
  _ApiPalsu(this.terbukaPalsu, {this.tersimpan}) : super(ApiClient(), _sesi);
  final List<TemuanTerbuka> terbukaPalsu;
  final IsianTersimpan? tersimpan;

  @override
  Future<IsianTersimpan?> isianTersimpan(String tiangId, String penyulang, {String tier = 'Tier 1'}) async => tersimpan;
  @override
  Future<List<TemuanTerbuka>> terbuka(List<String> tiangIds) async => terbukaPalsu;
}

MasterPapan _master() => MasterPapan({
      'checklist': [
        {'itemId': '01', 'kelompok': 'Isolator', 'label': 'Isolator Fasa R', 'fasa': 'R', 'fasaNama': 'Jalan', 'tier': '1'},
        {'itemId': '02', 'kelompok': 'Isolator', 'label': 'Isolator Fasa S', 'fasa': 'S', 'fasaNama': 'Tengah', 'tier': '1'},
        {'itemId': '08', 'kelompok': 'ROW', 'label': 'ROW Antar Gawang', 'tier': '1', 'dipakaiBersama': true},
      ],
      'jenisTemuan': [
        {'jenisTemuanId': 'j1', 'nama': 'Isolator Pecah', 'kelompok': 'Isolator', 'tier': '1', 'pakaiJumlah': true, 'satuan': 'Buah'},
        {'jenisTemuanId': 'j3', 'nama': 'Rabas', 'kelompok': 'ROW', 'item': ['08'], 'tier': '1'},
      ],
    });

Future<void> _buka(WidgetTester tester, {List<TemuanTerbuka> terbuka = const [], IsianTersimpan? tersimpan}) async {
  tester.view.physicalSize = const Size(360 * 3, 1500 * 3);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(MaterialApp(
    home: PapanPeriksaScreen(
      sesi: _sesi,
      api: _ApiPalsu(terbuka, tersimpan: tersimpan),
      tiang: Tiang({'tiangId': 't1', 'nama': 'PLS0001', 'nomorTiang': 'PLS0001.C0001', 'statusVerifikasi': 'TERVERIFIKASI', 'sirkuit': const []}),
      penyulang: 'PNY-A',
      master: _master(),
    ),
  ));
  await tester.pump();
  await tester.pump();
}

void main() {
  testWidgets('Papan Periksa 360 px: ubin per item, Sisa Baik, lembar bawah Ada Temuan, tombol simpan menyebut jumlah yang belum lengkap', (tester) async {
    await _buka(tester);
    expect(tester.takeException(), isNull);
    expect(find.text('Simpan Tier 1 (3 belum lengkap)'), findsOneWidget);
    expect(find.text('0/2 terisi'), findsOneWidget);
    expect(find.text('ketuk untuk isi'), findsNWidgets(3), reason: 'tiga ubin item belum diisi');
    await tester.tap(find.text('Sisa Baik').first);
    await tester.pump();
    expect(find.text('2/2 terisi'), findsOneWidget);
    expect(find.text('Simpan Tier 1 (1 belum lengkap)'), findsOneWidget);
    expect(find.text('Baik'), findsNWidgets(4), reason: 'dua ubin Baik + angka rekap + legenda diagram');
    await tester.scrollUntilVisible(find.text('ROW Antar Gawang').first, 200, scrollable: find.byType(Scrollable).first);
    await tester.pump();
    await tester.tap(find.text('ketuk untuk isi'));
    await tester.pumpAndSettle();
    expect(find.text('Simpan & Berikutnya ›'), findsNothing, reason: 'tidak ada item lain yang belum diisi');
    await tester.tap(find.text('Ada Temuan').last);
    await tester.pump();
    expect(find.text('Tambah temuan'), findsOneWidget);
    await tester.tap(find.text('Tambah temuan'));
    await tester.pump();
    expect(find.text('Jenis temuan *'), findsOneWidget);
    expect(find.byKey(const ValueKey('foto-temuan')), findsOneWidget);
    expect(find.byKey(const ValueKey('foto-tiang')), findsNothing, reason: 'M4: foto tiang tidak diambil di HP');
    await tester.tap(find.text('Simpan'));
    await tester.pumpAndSettle();
    expect(find.text('1 baru'), findsOneWidget);
    expect(find.text('Simpan Tier 1 (1 belum lengkap)'), findsOneWidget, reason: 'jenis Rabas tunggal langsung terpilih, tinggal foto temuan');
    await tester.tap(find.text('Simpan Tier 1 (1 belum lengkap)'));
    await tester.pump();
    expect(find.textContaining('Rabas: foto temuan wajib'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('temuan terbuka tampil terkunci di lembar item: Baik dan Tidak Dicek tidak bisa dipilih, item otomatis Ada Temuan', (tester) async {
    await _buka(tester, terbuka: [
      TemuanTerbuka({'temuanId': 'x', 'kodeTemuan': 'TJR.0003', 'penyulang': 'PNY-A', 'itemId': '01', 'jenisTemuanId': 'j1', 'jenisTemuan': 'Isolator Pecah', 'statusWo': 'TERKIRIM'}),
    ]);
    expect(find.text('1 lama'), findsOneWidget, reason: 'ubin item terkunci langsung Ada Temuan');
    expect(find.byIcon(Icons.lock_outline_rounded), findsOneWidget, reason: 'gembok di ubin');
    await tester.tap(find.text('1 lama'));
    await tester.pumpAndSettle();
    expect(find.textContaining('TJR.0003'), findsOneWidget);
    expect(find.byIcon(Icons.lock_outline_rounded), findsNWidgets(2), reason: 'gembok ubin + kartu terkunci');
    await tester.tap(find.text('Baik').last);
    await tester.pump();
    await tester.tap(find.text('Simpan'));
    await tester.pumpAndSettle();
    expect(find.text('Simpan Tier 1 (2 belum lengkap)'), findsOneWidget, reason: 'item terkunci sudah Ada Temuan; Baik ditolak');
    expect(tester.takeException(), isNull);
  });

  testWidgets('R5: banner temuan lama, "Sisa yang belum: Tidak Dicek", baris status footer', (tester) async {
    await _buka(tester, terbuka: [
      TemuanTerbuka({'temuanId': 'x', 'kodeTemuan': 'TJR.0003', 'penyulang': 'PNY-A', 'itemId': '01', 'jenisTemuanId': 'j1', 'jenisTemuan': 'Isolator Pecah', 'statusWo': 'TERKIRIM'}),
    ]);
    expect(find.text('🔒 1 temuan lama belum ditindaklanjuti'), findsOneWidget);
    expect(find.text('Periksa 1/3'), findsOneWidget, reason: 'item terkunci otomatis Ada Temuan = sudah diperiksa');
    expect(find.text('0 temuan baru'), findsOneWidget);
    final tombol = find.text('Sisa yang belum: Tidak Dicek');
    await tester.scrollUntilVisible(tombol, 300, scrollable: find.byType(Scrollable).first);
    await tester.ensureVisible(tombol);   // tombol kini di dalam kartu 2: pastikan tidak terpotong bar simpan
    await tester.pump();
    await tester.tap(tombol);
    await tester.pump();
    expect(find.text('Periksa 3/3'), findsOneWidget);
    expect(find.text('Simpan Tier 1'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('lembar item: Simpan & Berikutnya melompat ke item berikutnya yang belum diisi; ketuk diagram membuka lembar item', (tester) async {
    await _buka(tester);
    await tester.tap(find.text('ketuk untuk isi').first);
    await tester.pumpAndSettle();
    expect(find.text('Isolator Fasa R (Jalan)'), findsOneWidget);
    expect(find.text('item 1 dari 3', skipOffstage: false), findsNothing);
    expect(find.textContaining('item 1 dari 3'), findsOneWidget);
    await tester.tap(find.text('Baik').last);
    await tester.pump();
    await tester.tap(find.text('Simpan & Berikutnya ›'));
    await tester.pumpAndSettle();
    expect(find.text('Isolator Fasa S (Tengah)'), findsOneWidget, reason: 'lembar item kedua terbuka');
    await tester.tap(find.text('Tidak Dicek').last);
    await tester.pump();
    await tester.tap(find.text('Simpan'));
    await tester.pumpAndSettle();
    expect(find.text('Periksa 2/3'), findsOneWidget);
    // ketuk diagram: Isolator R di viewBox (78, 48)
    final diagram = find.byKey(const ValueKey('diagram-tiang'));
    await tester.ensureVisible(diagram);
    await tester.pump();
    final skala = tester.getSize(diagram).width / 340;
    await tester.tapAt(tester.getTopLeft(diagram) + Offset(78 * skala, 48 * skala));
    await tester.pumpAndSettle();
    expect(find.text('Isolator Fasa R (Jalan)'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('S11: isian tersimpan hari ini dimuat; temuan milik baris sendiri tidak mengunci item; banner tampil; foto lama cukup', (tester) async {
    await _buka(
      tester,
      terbuka: [TemuanTerbuka({'temuanId': 'x1', 'kodeTemuan': 'RL-TJR.1', 'penyulang': 'PNY-A', 'itemId': '01', 'jenisTemuanId': 'j1', 'jenisTemuan': 'Isolator Pecah', 'statusWo': ''})],
      tersimpan: IsianTersimpan([
        {'itemId': '01', 'status': 'ADA_TEMUAN', 'temuan': [{'temuanId': 'x1', 'kodeTemuan': 'RL-TJR.1', 'jenisTemuanId': 'j1', 'jumlah': 2, 'fotoServer': ['TEMUAN', 'TIANG']}]},
        {'itemId': '02', 'status': 'BAIK', 'temuan': []},
        {'itemId': '08', 'status': 'TIDAK_DICEK', 'temuan': []},
      ]),
    );
    await tester.pump();
    expect(find.byKey(const ValueKey('banner-dimuat')), findsOneWidget);
    expect(find.byKey(const ValueKey('banner-temuan-lama')), findsNothing, reason: 'temuan sendiri bukan temuan lama orang lain');
    expect(find.text('Periksa 3/3'), findsOneWidget);
    expect(find.text('Simpan Tier 1'), findsOneWidget, reason: 'lengkap, foto lama tetap di server');
    expect(tester.takeException(), isNull);
  });
}
