import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/core/api_client.dart';
import 'package:sisi_row/core/sesi.dart';
import 'package:sisi_row/features/inspeksi_tiang/diagram_tiang.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_api.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_model.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_periksa_screen.dart';
import 'package:sisi_row/features/tiang/tiang_model.dart';
import 'package:sisi_row/theme/app_colors.dart';

final _sesi = Sesi(
  token: 't',
  profil: const {'userId': 'u1', 'username': 'ij01', 'role': 'PETUGAS', 'jenisTim': 'INSPEKSI_JARINGAN', 'timId': 'tim1', 'timNama': 'INSPEKSI 01'},
  menu: const [
    {'kode': 'OPS_INSJAR_INPUT', 'aksi': 'UBAH'}
  ],
  offlineSampai: DateTime(2030),
);

class _ApiPalsu extends PapanApi {
  _ApiPalsu(this.terbukaPalsu) : super(ApiClient(), _sesi);
  final List<TemuanTerbuka> terbukaPalsu;
  final List<Map<String, dynamic>> kiriman = [];

  @override
  Future<IsianTersimpan?> isianTersimpan(String tiangId, String penyulang, {String tier = 'Tier 1'}) async => null;
  @override
  Future<List<TemuanTerbuka>> terbuka(List<String> tiangIds) async => terbukaPalsu;
  @override
  Future<Map<String, dynamic>> simpanAntre(Map<String, dynamic> data, List<Map<String, dynamic>> foto) async {
    kiriman.add(data);
    return {};
  }
}

/// Tiang dengan satu sirkuit per penyulang (urut sirkuit = urut daftar penyulang).
/// [koordinat]: koordinat verifikasi tiang (kiriman tanpa GPS); tanpa itu simpan meminta GPS.
Tiang _tiang(List<String> penyulang, {bool koordinat = false}) => Tiang({
      'tiangId': 't1',
      'nama': 'PLS0001',
      'nomorTiang': 'PLS0001.C0001',
      'statusVerifikasi': 'TERVERIFIKASI',
      if (koordinat) 'lat': -3.1,
      if (koordinat) 'lng': 106.5,
      'sirkuit': [for (final p in penyulang) {'penyulang': p, 'sirkuitId': 's-$p'}],
    });

/// Isolator (R, S) per penyulang; ROW (item 08) kriteria dipakai bersama = kategori Digabung.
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

Future<_ApiPalsu> _buka(WidgetTester tester, {List<String> penyulang = const ['PNY-A', 'PNY-B'], List<TemuanTerbuka> terbuka = const [], bool koordinat = false}) async {
  tester.view.physicalSize = const Size(360 * 3, 3000 * 3);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  final api = _ApiPalsu(terbuka);
  await tester.pumpWidget(MaterialApp(
    home: PapanPeriksaScreen(
      sesi: _sesi,
      api: api,
      tiang: _tiang(penyulang, koordinat: koordinat),
      penyulang: '',
      master: _master(),
    ),
  ));
  await tester.pump();
  await tester.pump();
  return api;
}

/// Centang penyulang [pilih] di kartu "Pilih penyulang yang diinspeksi" (saklar multi sudah dihapus: >= 2 dicentang = papan gabungan).
Future<void> _saklarDan(WidgetTester tester, List<String> pilih) async {
  for (final p in pilih) {
    await tester.tap(find.byKey(ValueKey('pilih-$p')));
    await tester.pump();
  }
}

void main() {
  testWidgets('tiang 1 penyulang: tanpa kartu pilihan dan tanpa saklar, papan tunggal otomatis', (tester) async {
    await _buka(tester, penyulang: const ['PNY-A']);
    expect(find.text('Inspeksi Lebih dari 1 Penyulang'), findsNothing);
    expect(find.byKey(const ValueKey('pilih-penyulang')), findsNothing);
    expect(find.text('Simpan Tier 1 (3 belum lengkap)'), findsOneWidget, reason: 'mode satu penyulang tidak berubah');
    expect(tester.takeException(), isNull);
  });

  testWidgets('centang penyulang: baris jadi kotak centang bernomor, petunjuk sampai 2 dipilih, diagram bertingkat menggantikan diagram tiang, tombol simpan dan sub header berubah', (tester) async {
    await _buka(tester);
    expect(find.text('Inspeksi Lebih dari 1 Penyulang'), findsNothing, reason: 'saklar multi dihapus');
    expect(find.text('PNY-A'), findsOneWidget, reason: 'satu baris pilihan; belum ada sorotan');
    expect(find.byIcon(Icons.check_box_outline_blank_rounded), findsNWidgets(2));
    await _saklarDan(tester, ['PNY-A']);
    expect(find.byIcon(Icons.check_box_rounded), findsOneWidget);
    expect(find.byIcon(Icons.check_box_outline_blank_rounded), findsOneWidget);
    expect(find.text('1 penyulang: papan inspeksi satu penyulang.'), findsOneWidget, reason: 'baru 1 penyulang dicentang');
    expect(find.byType(DiagramTiang), findsOneWidget, reason: 'satu penyulang masih memakai papan biasa');
    await tester.tap(find.byKey(const ValueKey('pilih-PNY-B')));
    await tester.pump();
    expect(find.text('1 penyulang: papan inspeksi satu penyulang.'), findsNothing);
    expect(find.byType(DiagramTiang), findsNothing, reason: 'mode lebih dari 1 penyulang memakai diagram bertingkat');
    expect(find.byType(DiagramTingkat), findsOneWidget);
    expect(find.text('Penyulang PNY-A + PNY-B'), findsOneWidget);
    expect(find.text('Simpan Hasil Inspeksi'), findsOneWidget);
    expect(find.text('Sisa yang belum: Tidak Dicek'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('maksimal 3 penyulang sekaligus', (tester) async {
    await _buka(tester, penyulang: const ['PNY-A', 'PNY-B', 'PNY-C', 'PNY-D']);
    await _saklarDan(tester, ['PNY-A', 'PNY-B', 'PNY-C', 'PNY-D']);
    expect(find.byIcon(Icons.check_box_rounded), findsNWidgets(3));
    expect(find.byIcon(Icons.check_box_outline_blank_rounded), findsOneWidget, reason: 'penyulang ke-4 ditolak');
    expect(find.text('Maksimal 3 penyulang sekaligus'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('satu kartu per kategori: kategori biasa per penyulang, kategori Digabung satu kartu; panah mengetuk = menutup lalu membuka', (tester) async {
    await _buka(tester);
    await _saklarDan(tester, ['PNY-A', 'PNY-B']);
    expect(find.text('Penyulang PNY-A'), findsOneWidget);
    expect(find.text('Penyulang PNY-B'), findsOneWidget);
    expect(find.text('Semua penyulang · PNY-A + PNY-B'), findsOneWidget);
    expect(find.text('🔗 Digabung'), findsOneWidget, reason: 'hanya kategori ROW yang digabung');
    expect(find.text('✓ Sisa Baik (2)'), findsNWidgets(2), reason: 'tombol per penyulang di Isolator');
    expect(find.byIcon(Icons.expand_more_rounded), findsNWidgets(2), reason: 'satu panah per kategori (Isolator, ROW)');
    await tester.tap(find.text('Isolator'));
    await tester.pump();
    expect(find.text('Penyulang PNY-A'), findsNothing, reason: 'kategori tertutup');
    expect(find.text('Penyulang PNY-B'), findsNothing);
    final putar = tester.widget<AnimatedRotation>(find.ancestor(of: find.byIcon(Icons.expand_more_rounded).first, matching: find.byType(AnimatedRotation)));
    expect(putar.turns, -.25, reason: 'panah berputar saat tertutup');
    await tester.tap(find.text('Isolator'));
    await tester.pump();
    expect(find.text('Penyulang PNY-A'), findsOneWidget, reason: 'kategori terbuka lagi');
    expect(tester.takeException(), isNull);
  });

  testWidgets('kriteria Digabung: isi di penyulang pertama ikut ke penyulang lain setelah saklar mengecilkan pilihan', (tester) async {
    await _buka(tester);
    await _saklarDan(tester, ['PNY-A', 'PNY-B']);
    await tester.scrollUntilVisible(find.text('ROW Antar Gawang'), 200, scrollable: find.byType(Scrollable).first);
    await tester.tap(find.text('ROW Antar Gawang'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Baik').last);
    await tester.pump();
    await tester.tap(find.text('Simpan'));
    await tester.pumpAndSettle();
    // lepas PNY-A: papan tunggal PNY-B tampil dan ROW sudah Baik (disalin dari penyulang pertama)
    await tester.tap(find.byKey(const ValueKey('pilih-PNY-A')));
    await tester.pumpAndSettle();
    expect(find.text('Baik'), findsWidgets);
    expect(find.text('ketuk untuk isi'), findsNWidgets(2), reason: 'Isolator R dan S milik PNY-B belum diisi');
    expect(tester.takeException(), isNull);
  });

  testWidgets('simpan tidak lengkap: pesan per penyulang, kategori yang berisi kotak kosong terbuka', (tester) async {
    final api = await _buka(tester);
    await _saklarDan(tester, ['PNY-A', 'PNY-B']);
    await tester.tap(find.text('Isolator'));
    await tester.pump();
    expect(find.text('Penyulang PNY-A'), findsNothing);
    final simpan = find.text('Simpan Hasil Inspeksi');
    await tester.ensureVisible(simpan);
    await tester.tap(simpan);
    await tester.pumpAndSettle();
    expect(find.text('Belum lengkap: PNY-A 3 kotak · PNY-B 3 kotak'), findsWidgets);
    expect(find.text('Penyulang PNY-A'), findsOneWidget, reason: 'kategori Isolator dibuka lagi');
    expect(
      find.byWidgetPredicate((w) => w is Container && w.decoration is BoxDecoration && (w.decoration as BoxDecoration).border?.top.color == AppColors.red600),
      findsWidgets,
      reason: 'kotak kosong diberi bingkai merah',
    );
    expect(api.kiriman, isEmpty, reason: 'tidak ada kiriman bila belum lengkap');
    expect(tester.takeException(), isNull);
  });

  testWidgets('simpan lengkap: dua kiriman berurutan dengan idLokal sendiri; kiriman ke-2 tanpa temuan gabungan', (tester) async {
    final api = await _buka(tester, koordinat: true, terbuka: [
      TemuanTerbuka({'temuanId': 'x', 'kodeTemuan': 'TJR.0004', 'penyulang': 'PNY-A', 'itemId': '08', 'jenisTemuanId': 'j3', 'jenisTemuan': 'Rabas', 'statusWo': 'TERKIRIM'}),
    ]);
    // ukur jarak (Gps.sampelPertama, batas 25 dtk) dibiarkan selesai agar tidak ada timer yang tertinggal (seperti tes M3)
    await tester.pump(const Duration(seconds: 30));
    await tester.pump();
    await _saklarDan(tester, ['PNY-A', 'PNY-B']);
    // Isolator R dan S tiap penyulang diisi Baik; ROW (Digabung) sudah Ada Temuan dari temuan terbuka
    await tester.tap(find.text('✓ Sisa Baik (2)').first);
    await tester.pump();
    await tester.tap(find.text('✓ Sisa Baik (2)').first);
    await tester.pump();
    final simpan = find.text('Simpan Hasil Inspeksi');
    await tester.ensureVisible(simpan);
    await tester.tap(simpan);
    await tester.pumpAndSettle();

    expect(api.kiriman, hasLength(2));
    expect(api.kiriman[0]['penyulang'], 'PNY-A');
    expect(api.kiriman[1]['penyulang'], 'PNY-B');
    expect(api.kiriman[0]['idLokal'], isNot(api.kiriman[1]['idLokal']));
    final row2 = (api.kiriman[1]['item'] as List).firstWhere((i) => i['itemId'] == '08') as Map;
    expect(row2['status'], StatusItem.adaTemuan.kode, reason: 'item Digabung tetap Ada Temuan di kiriman ke-2');
    expect(row2['temuan'], isEmpty, reason: 'kiriman ke-2 tanpa temuan Digabung; server memakai temuan terbuka yang sudah ada');
    expect(tester.takeException(), isNull);
  });
}
