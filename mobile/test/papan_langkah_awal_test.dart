import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:sisi_row/core/api_client.dart';
import 'package:sisi_row/core/sesi.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_api.dart';
import 'package:sisi_row/features/tiang/tiang_api.dart';
import 'package:sisi_row/features/tiang/tiket_tiang.dart';

// 11 Des 2026: langkah sebelum simpanInspeksiTiang pada kiriman Tier 1 alur History Tiang (foto terbaru + usulan) lewat server tiang palsu.

Sesi _sesi() => Sesi(
      token: 'a' * 64,
      profil: {'userId': 'u-1', 'role': 'PETUGAS', 'jenisTim': 'INSPEKSI_JARINGAN'},
      menu: const [],
      offlineSampai: DateTime.utc(2030),
    );

void main() {
  late Directory dir;
  late List<Map<String, dynamic>> diterima;
  late String Function(String aksi) balas;
  late PapanApi api;

  setUp(() {
    dir = Directory.systemTemp.createTempSync('langkah_awal');
    diterima = [];
    balas = (_) => jsonEncode({'ok': true, 'data': {}});
    final tiket = TiketTiang((s) async => (tiket: 'tiket', sampai: DateTime.now().toUtc().add(const Duration(hours: 8))));
    final tiang = TiangApi(
      alamat: () => 'https://contoh.id/sisi-api',
      tiket: tiket,
      lama: ApiClient(),
      client: MockClient((req) async {
        final b = jsonDecode(req.body) as Map<String, dynamic>;
        diterima.add(b);
        final isi = balas('${b['action']}');
        return http.Response(isi, jsonDecode(isi)['ok'] == true ? 200 : 409);
      }),
    );
    api = PapanApi(ApiClient(), _sesi(), tiangApi: tiang);
  });

  tearDown(() {
    try {
      dir.deleteSync(recursive: true);
    } on FileSystemException {
      // dibersihkan OS
    }
  });

  String foto(String nama) {
    final f = File('${dir.path}/$nama.jpg')..writeAsBytesSync([0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3]);
    return f.path;
  }

  Map<String, dynamic> kiriman({bool fotoBaru = true, bool usulan = false, String koordinat = ''}) => {
        'idLokal': 'abc-123',
        'tiangId': 'T1',
        'penyulang': 'PNY-A',
        'tier': 'Tier 1',
        'hasil': 'BAIK',
        'item': [],
        if (fotoBaru) '_fotoBaru': {'TIANG': foto('tiang'), 'KEPALA': foto('kepala')},
        if (koordinat.isNotEmpty) '_fotoKoordinat': koordinat,
        if (koordinat.isNotEmpty) '_fotoAkurasi': 7.26,
        if (usulan) '_usulan': {'tiangId': 'T1', 'alasan': 'ukuran salah', 'ukuranTiang': '11 Meter 200 daN'},
      };

  test('kiriman tanpa foto terbaru / usulan lewat apa adanya (APK lama + tiang lama tidak berubah)', () async {
    final r = await api.kirimLangkahAwal({'idLokal': 'x', 'tiangId': 'T1', 'tier': 'Tier 2'});
    expect(r, {'idLokal': 'x', 'tiangId': 'T1', 'tier': 'Tier 2'});
    expect(diterima, isEmpty);
  });

  test('tiang terverifikasi: foto dikirim dulu (opId turunan idLokal, tanpa titik), lalu usulan; kunci internal dibuang, wajibFotoTerbaru menyala', () async {
    final r = await api.kirimLangkahAwal(kiriman(usulan: true));
    expect(diterima.map((x) => x['action']), ['kirimFotoTiangPetugas', 'kirimUsulanTiang']);
    final f = diterima[0]['data'] as Map<String, dynamic>;
    expect(f['opId'], 'FT-abc-123');
    expect(f['tiangId'], 'T1');
    expect(f.containsKey('koordinat'), isFalse, reason: 'titik tiang terverifikasi tidak ditimpa foto');
    expect((f['foto'] as Map).keys, containsAll(['TIANG', 'KEPALA']));
    expect(((f['foto'] as Map)['TIANG'] as Map).keys, containsAll(['sha256', 'ukuranByte', 'data']));
    final u = diterima[1]['data'] as Map<String, dynamic>;
    expect([u['opId'], u['tiangId'], u['alasan'], u['ukuranTiang']], ['US-abc-123', 'T1', 'ukuran salah', '11 Meter 200 daN']);
    expect(r.keys.where((k) => k.startsWith('_')), isEmpty);
    expect(r['wajibFotoTerbaru'], true);
    expect(r['item'], isEmpty);
  });

  test('tiang belum terverifikasi: titik GPS + akurasi ikut kirimFotoTiangPetugas', () async {
    await api.kirimLangkahAwal(kiriman(koordinat: '-2.500000, 106.400000'));
    final f = diterima.single['data'] as Map<String, dynamic>;
    expect([f['koordinat'], f['sumberKoordinat'], f['akurasiM']], ['-2.500000, 106.400000', 'GPS', 7.3]);
    expect(diterima.single['action'], 'kirimFotoTiangPetugas');
  });

  test('11 Des 2026: tiang belum terverifikasi mengirim sirkuit (penyulang awal) ke kirimFotoTiangPetugas; kunci internal tidak ke server; tanpa kunci = tanpa sirkuit', () async {
    final sirkuit = [
      {'penyulang': 'PNY-A', 'sectionId': 'sec1', 'segmenId': 'sg1'},
      {'penyulang': 'PNY-B', 'sectionId': 'sec2', 'segmenId': 'sg2'},
    ];
    final r = await api.kirimLangkahAwal({...kiriman(koordinat: '-2.5, 106.4'), '_penyulangAwal': sirkuit});
    final f = diterima.single['data'] as Map<String, dynamic>;
    expect(f['sirkuit'], sirkuit);
    expect(r.containsKey('_penyulangAwal'), isFalse);
    expect(r.containsKey('sirkuit'), isFalse);
    expect(PapanApi.kunciLangkahAwal, contains('_penyulangAwal'));
    diterima.clear();
    await api.kirimLangkahAwal(kiriman());
    expect((diterima.single['data'] as Map).containsKey('sirkuit'), isFalse, reason: 'tiang terverifikasi tidak mengirim sirkuit');
    diterima.clear();
    await api.kirimLangkahAwal({...kiriman(), '_penyulangAwal': <Map<String, String>>[]});
    expect((diterima.single['data'] as Map).containsKey('sirkuit'), isFalse, reason: 'daftar kosong tidak dikirim');
  });

  test('antrean offline membawa _penyulangAwal apa adanya (JSON bolak-balik) lalu kirimLangkahAwal memakainya', () async {
    final sirkuit = [
      {'penyulang': 'PNY-A', 'sectionId': 'sec1', 'segmenId': 'sg1'},
    ];
    final tersimpan = jsonDecode(jsonEncode({...kiriman(), '_penyulangAwal': sirkuit})) as Map<String, dynamic>;
    await api.kirimLangkahAwal(tersimpan);
    expect((diterima.single['data'] as Map)['sirkuit'], sirkuit);
  });

  test('USULAN_TANPA_PERUBAHAN diabaikan; galat lain (validasi / jaringan) dilempar supaya kiriman tetap di antrean atau ditandai', () async {
    balas = (aksi) => aksi == 'kirimUsulanTiang' ? jsonEncode({'ok': false, 'kode': 'USULAN_TANPA_PERUBAHAN'}) : jsonEncode({'ok': true, 'data': {}});
    final r = await api.kirimLangkahAwal(kiriman(usulan: true));
    expect(r['wajibFotoTerbaru'], true);
    balas = (aksi) => jsonEncode({'ok': false, 'kode': 'TIANG_BELUM_TERVERIFIKASI'});
    await expectLater(api.kirimLangkahAwal(kiriman(usulan: true)), throwsA(isA<ApiException>().having((e) => e.kode, 'kode', 'TIANG_BELUM_TERVERIFIKASI')));
  });

  test('foto hilang dari HP = FOTO_HILANG; tanpa pintu server tiang = tetap menunggu (SERVER_SIBUK, dianggap sementara)', () async {
    final k = kiriman();
    File((k['_fotoBaru'] as Map)['TIANG'] as String).deleteSync();
    await expectLater(api.kirimLangkahAwal(k), throwsA(isA<ApiException>().having((e) => e.kode, 'kode', 'FOTO_HILANG')));
    final tanpa = PapanApi(ApiClient(), _sesi());
    await expectLater(tanpa.kirimLangkahAwal(kiriman()), throwsA(isA<ApiException>().having((e) => e.kode, 'kode', 'SERVER_SIBUK')));
  });
}
