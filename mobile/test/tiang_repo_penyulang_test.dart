import 'dart:convert';
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:sisi_row/core/api_client.dart';
import 'package:sisi_row/core/sesi.dart';
import 'package:sisi_row/features/hartek/hartek_store.dart' show GudangHartek;
import 'package:sisi_row/features/tiang/draf_tiang.dart';
import 'package:sisi_row/features/tiang/tiang_api.dart';
import 'package:sisi_row/features/tiang/tiang_repository.dart';
import 'package:sisi_row/features/tiang/tiket_tiang.dart';

// Rilis 1.0.99 (5 Des 2026): repositori tiang per penyulang lewat TiangApi (Hostinger, server palsu MockClient). Folder path_provider dipalsukan.

class _Gudang implements GudangHartek {
  final Map<String, String> isi = {};
  @override
  Future<({String json, DateTime diambil})?> bacaMaster(String kunci) async =>
      isi[kunci] == null ? null : (json: isi[kunci]!, diambil: DateTime.now());
  @override
  Future<void> tulisMaster(String kunci, String json) async => isi[kunci] = json;
  @override
  dynamic noSuchMethod(Invocation i) => throw UnimplementedError('${i.memberName}');
}

Sesi _sesi() => Sesi(
      token: 'a' * 64,
      profil: {'userId': 'u-1', 'role': 'PETUGAS', 'jenisTim': 'INSPEKSI_JARINGAN'},
      menu: const [],
      offlineSampai: DateTime.utc(2030),
    );

Map<String, dynamic> _tiang(String id, String penyulang) => {
      'tiangId': id,
      'nama': 'TP-$id',
      'nomorTiang': 'PLS000$id',
      'statusVerifikasi': 'TERVERIFIKASI',
      'sirkuit': [
        {'penyulang': penyulang, 'sectionId': 'S1'}
      ],
    };

void main() {
  late Directory dir;
  late bool serverGagal;
  late Map<String, dynamic> jawaban;
  late List<Map<String, dynamic>> diterima;
  late TiangRepository repo;

  setUp(() {
    dir = Directory.systemTemp.createTempSync('tiang_pny');
    TestWidgetsFlutterBinding.ensureInitialized();
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(const MethodChannel('plugins.flutter.io/path_provider'), (c) async => dir.path);
    serverGagal = false;
    diterima = [];
    jawaban = {
      'penyulang': [
        {'nama': 'PLG1', 'jumlah': 2},
        {'nama': 'PLG2', 'jumlah': 1},
      ],
    };
    final tiket = TiketTiang((s) async => (tiket: 'tiket', sampai: DateTime.now().toUtc().add(const Duration(hours: 8))));
    final api = TiangApi(
      alamat: () => 'https://contoh.id/sisi-api',
      tiket: tiket,
      lama: ApiClient(),
      client: MockClient((req) async {
        final b = jsonDecode(req.body) as Map<String, dynamic>;
        diterima.add(b);
        if (serverGagal) throw const SocketException('tanpa sinyal');
        final data = b['data'] as Map<String, dynamic>? ?? {};
        final isi = data['penyulang'] == null
            ? jawaban
            : {
                'penyulang': data['penyulang'],
                'tiang': [_tiang('1', '${data['penyulang']}')],
              };
        return http.Response(jsonEncode({'ok': true, 'data': isi}), 200);
      }),
    );
    repo = TiangRepository(api, draf: DrafTiang(_Gudang(), api));
  });

  tearDown(() async {
    // simpanan HP ditulis di latar (tanpa ditunggu): beri waktu selesai sebelum folder dihapus
    await Future<void>.delayed(const Duration(milliseconds: 300));
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(const MethodChannel('plugins.flutter.io/path_provider'), null);
    try {
      dir.deleteSync(recursive: true);
    } on FileSystemException {
      // dibersihkan OS / pembersihan temp berikutnya
    }
  });

  test('daftar penyulang terbentuk dari jawaban server dan disimpan sebagai cadangan', () async {
    final daftar = await repo.penyulangInspeksi(_sesi());
    expect([for (final p in daftar) '${p.nama}:${p.jumlah}'], ['PLG1:2', 'PLG2:1']);
    expect(diterima.single['action'], 'getTiangInspeksi');
    expect(diterima.single['data'], isEmpty, reason: 'tanpa parameter = daftar penyulang');
  });

  test('server gagal: daftar penyulang dari cache di HP', () async {
    await repo.penyulangInspeksi(_sesi());
    await Future<void>.delayed(const Duration(milliseconds: 50));
    serverGagal = true;
    final daftar = await repo.penyulangInspeksi(_sesi());
    expect([for (final p in daftar) p.nama], ['PLG1', 'PLG2']);
  });

  test('server gagal tanpa cache: galat diteruskan', () async {
    serverGagal = true;
    await expectLater(repo.penyulangInspeksi(_sesi()), throwsA(isA<SocketException>()));
  });

  test('server lama tanpa kunci penyulang: daftar kosong', () async {
    jawaban = {'jalur': []};
    final daftar = await repo.penyulangInspeksi(_sesi());
    expect(daftar, isEmpty);
  });

  test('tiang per penyulang dikirim dengan parameter penyulang dan tersimpan dengan nama berkas aman', () async {
    final tiang = await repo.tiangInspeksiPenyulang(_sesi(), 'PNY A.1');
    expect(tiang.map((t) => t.id), ['1']);
    expect(diterima.single['action'], 'getTiangInspeksi');
    expect(diterima.single['data'], {'penyulang': 'PNY A.1'});
    await Future<void>.delayed(const Duration(milliseconds: 800));
    final berkas = Directory('${dir.path}${Platform.pathSeparator}verifikasi_tiang').listSync().map((f) => f.path.split(Platform.pathSeparator).last);
    expect(berkas, contains('u-1_inspeksi_pny_PNY_A_1.json'));
    final lokal = await repo.tiangInspeksiPenyulangLokal(_sesi(), 'PNY A.1');
    expect(lokal?.map((t) => t.id), ['1']);
    expect(await repo.tiangInspeksiPenyulangLokal(_sesi(), 'PNY-LAIN'), isNull);
  });
}
