import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/core/api_client.dart';
import 'package:sisi_row/core/sesi.dart';
import 'package:sisi_row/features/inspeksi_tiang/hasil_tersimpan_screen.dart';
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

/// API palsu: mencatat kiriman berurutan; kiriman ke-[gagalKe] (0-based) dibuat gagal.
class _ApiSimpan extends PapanApi {
  _ApiSimpan({this.gagalKe = -1}) : super(ApiClient(), _sesi);
  final int gagalKe;
  final List<Map<String, dynamic>> kiriman = [];

  @override
  Future<IsianTersimpan?> isianTersimpan(String tiangId, String penyulang, {String tier = 'Tier 1'}) async => null;
  @override
  Future<List<TemuanTerbuka>> terbuka(List<String> tiangIds) async => const [];
  @override
  Future<Map<String, dynamic>> simpanAntre(Map<String, dynamic> data, List<Map<String, dynamic>> foto) async {
    kiriman.add(data);
    if (kiriman.length - 1 == gagalKe) throw ApiException('ITEM_BELUM_LENGKAP');
    return {};
  }
}

/// Tiang dengan koordinat verifikasi (tanpa GPS) dan satu sirkuit per penyulang.
Tiang _tiang(List<String> penyulang) => Tiang({
      'tiangId': 't1',
      'nama': 'PLS0001',
      'nomorTiang': 'PLS0001.C0001',
      'statusVerifikasi': 'TERVERIFIKASI',
      'lat': -3.1,
      'lng': 106.5,
      'sirkuit': [for (final p in penyulang) {'penyulang': p, 'sirkuitId': 's-$p'}],
    });

MasterPapan _master() => MasterPapan({
      'checklist': [
        {'itemId': '01', 'kelompok': 'Isolator', 'label': 'Isolator Fasa R', 'fasa': 'R', 'fasaNama': 'Jalan', 'tier': '1'},
        {'itemId': '02', 'kelompok': 'Isolator', 'label': 'Isolator Fasa S', 'fasa': 'S', 'fasaNama': 'Tengah', 'tier': '1'},
        {'itemId': '08', 'kelompok': 'ROW', 'label': 'ROW Antar Gawang', 'tier': '1', 'dipakaiBersama': true},
      ],
      'jenisTemuan': [
        {'jenisTemuanId': 'j3', 'nama': 'Rabas', 'kelompok': 'ROW', 'item': ['08'], 'tier': '1', 'pakaiJumlah': false},
      ],
    });

/// Buka layar papan (didorong dari tombol "buka", seperti daftar tiang); hasil pop ditampung di [hasil].
Future<void> _buka(WidgetTester tester, _ApiSimpan api, List<Map<String, dynamic>?> hasil) async {
  tester.view.physicalSize = const Size(360 * 3, 3000 * 3);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(MaterialApp(
    home: Builder(
      builder: (c) => Scaffold(
        body: TextButton(
          onPressed: () async {
            hasil[0] = await Navigator.push<Map<String, dynamic>>(
              c,
              MaterialPageRoute(builder: (_) => PapanPeriksaScreen(sesi: _sesi, api: api, tiang: _tiang(const ['PNY-A', 'PNY-B']), penyulang: '', master: _master())),
            );
          },
          child: const Text('buka'),
        ),
      ),
    ),
  ));
  await tester.tap(find.text('buka'));
  await tester.pump();
  // ukur jarak (Gps.sampelPertama, batas 25 dtk) dibiarkan selesai agar tidak ada timer yang tertinggal
  await tester.pump(const Duration(seconds: 30));
  await tester.pump();
}

/// Centang dua penyulang, isi sisa kotak dengan Tidak Dicek (semua kotak lengkap).
Future<void> _isiLengkap(WidgetTester tester) async {
  await tester.tap(find.byKey(const ValueKey('pilih-PNY-A')));
  await tester.pump();
  await tester.tap(find.byKey(const ValueKey('pilih-PNY-B')));
  await tester.pump();
  await tester.tap(find.text('Sisa yang belum: Tidak Dicek'));
  await tester.pump();
}

void main() {
  testWidgets('simpan dua penyulang: dua kiriman berurutan, idLokal sendiri per penyulang, hasil dibawa ke layar Tersimpan', (tester) async {
    final api = _ApiSimpan();
    final hasil = <Map<String, dynamic>?>[null];
    await _buka(tester, api, hasil);
    await _isiLengkap(tester);
    final simpan = find.text('Simpan Hasil Inspeksi');
    await tester.ensureVisible(simpan);
    await tester.tap(simpan);
    await tester.pump();
    await tester.pump();
    await tester.pump();

    expect(api.kiriman, hasLength(2));
    expect(api.kiriman[0]['penyulang'], 'PNY-A');
    expect(api.kiriman[1]['penyulang'], 'PNY-B');
    expect(api.kiriman[0]['idLokal'], isNot(api.kiriman[1]['idLokal']));
    expect(api.kiriman[0]['tier'], 'Tier 1');
    expect(api.kiriman[0]['koordinat'], '-3.100000, 106.500000', reason: 'koordinat dari data verifikasi tiang, tanpa GPS');
    expect(api.kiriman[0]['item'], hasLength(3));

    final kirim = hasil[0]!['gabungan'] as List<KirimPenyulang>;
    expect(kirim.map((k) => k.penyulang), ['PNY-A', 'PNY-B']);
    expect(kirim.every((k) => !k.gagal), isTrue);
    expect(tester.takeException(), isNull);
  });

  testWidgets('kiriman ke-2 gagal: kiriman ke-1 tetap masuk, galat tercatat untuk penyulang itu', (tester) async {
    final api = _ApiSimpan(gagalKe: 1);
    final hasil = <Map<String, dynamic>?>[null];
    await _buka(tester, api, hasil);
    await _isiLengkap(tester);
    final simpan = find.text('Simpan Hasil Inspeksi');
    await tester.ensureVisible(simpan);
    await tester.tap(simpan);
    await tester.pump();
    await tester.pump();
    await tester.pump();

    expect(api.kiriman, hasLength(2));
    final kirim = hasil[0]!['gabungan'] as List<KirimPenyulang>;
    expect(kirim[0].gagal, isFalse);
    expect(kirim[1].gagal, isTrue);
    expect(kirim[1].galat, 'Masih ada item Papan Periksa yang belum dipilih.');
    expect(tester.takeException(), isNull);
  });
}
