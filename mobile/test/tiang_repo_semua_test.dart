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

// Rilis 1.0.98+277 (5 Des 2026, L2): simpanan lokal seluruh tiang inspeksi, versi, tidakBerubah, server lama. Server palsu lewat MockClient.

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

Map<String, dynamic> _tiang(String id) => {
      'tiangId': id,
      'nama': 'TP-$id',
      'nomorTiang': 'PLS000$id',
      'statusVerifikasi': 'TERVERIFIKASI',
      'sirkuit': [
        {'penyulang': 'PLG1', 'sectionId': 'S1'}
      ],
    };

void main() {
  late Directory dir;
  late bool serverGagal;
  late bool serverLama;
  late String versiServer;
  late List<Map<String, dynamic>> diterima;
  late TiangRepository repo;

  setUp(() {
    dir = Directory.systemTemp.createTempSync('tiang_semua');
    TestWidgetsFlutterBinding.ensureInitialized();
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(const MethodChannel('plugins.flutter.io/path_provider'), (c) async => dir.path);
    serverGagal = false;
    serverLama = false;
    versiServer = 'v1';
    diterima = [];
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
        if (serverLama) return http.Response(jsonEncode({'ok': true, 'data': {'jalur': []}}), 200);
        if (data['semua'] != true) return http.Response(jsonEncode({'ok': true, 'data': {'penyulang': []}}), 200);
        if (data['versi'] == versiServer) {
          return http.Response(jsonEncode({'ok': true, 'data': {'semua': true, 'versi': versiServer, 'tidakBerubah': true}}), 200);
        }
        return http.Response(
          jsonEncode({'ok': true, 'data': {'semua': true, 'versi': versiServer, 'tiang': [_tiang('1'), _tiang('2')]}}),
          200,
        );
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

  test('unduh pertama menyimpan seluruh tiang dan versinya', () async {
    final tiang = await repo.tiangInspeksiSemua(_sesi());
    expect(tiang.map((t) => t.id), ['1', '2']);
    expect(diterima.single['data'], {'semua': true}, reason: 'belum ada versi tersimpan');
    await Future<void>.delayed(const Duration(milliseconds: 800));
    final lokal = await repo.tiangInspeksiSemuaLokal(_sesi());
    expect(lokal?.map((t) => t.id), ['1', '2']);
    expect(await repo.tiangInspeksiDiperbarui(_sesi()), isNotNull);
  });

  test('panggilan kedua mengirim versi dan menerima tidakBerubah: memakai simpanan lokal', () async {
    await repo.tiangInspeksiSemua(_sesi());
    await Future<void>.delayed(const Duration(milliseconds: 800));
    final kedua = await repo.tiangInspeksiSemua(_sesi());
    expect(diterima.last['data'], {'semua': true, 'versi': 'v1'});
    expect(kedua.map((t) => t.id), ['1', '2']);
  });

  test('versi berubah di server: daftar baru diunduh dan simpanan diganti', () async {
    await repo.tiangInspeksiSemua(_sesi());
    await Future<void>.delayed(const Duration(milliseconds: 800));
    versiServer = 'v2';
    await repo.tiangInspeksiSemua(_sesi());
    await Future<void>.delayed(const Duration(milliseconds: 800));
    final lokal = await repo.tiangInspeksiSemuaLokal(_sesi());
    expect(lokal?.length, 2);
    expect(diterima.last['data'], {'semua': true, 'versi': 'v1'}, reason: 'versi lama dikirim, server menjawab daftar baru');
  });

  test('paksa:true tidak mengirim versi', () async {
    await repo.tiangInspeksiSemua(_sesi());
    await Future<void>.delayed(const Duration(milliseconds: 800));
    await repo.tiangInspeksiSemua(_sesi(), paksa: true);
    expect(diterima.last['data'], {'semua': true});
  });

  test('gagal jaringan: simpanan lokal tetap ada untuk ditampilkan layar', () async {
    await repo.tiangInspeksiSemua(_sesi());
    await Future<void>.delayed(const Duration(milliseconds: 800));
    serverGagal = true;
    await expectLater(repo.tiangInspeksiSemua(_sesi()), throwsA(isA<SocketException>()));
    expect((await repo.tiangInspeksiSemuaLokal(_sesi()))?.length, 2);
  });

  test('tanpa simpanan dan gagal jaringan: galat diteruskan', () async {
    serverGagal = true;
    await expectLater(repo.tiangInspeksiSemua(_sesi()), throwsA(isA<SocketException>()));
    expect(await repo.tiangInspeksiSemuaLokal(_sesi()), isNull);
    expect(await repo.tiangInspeksiDiperbarui(_sesi()), isNull);
  });

  test('server lama tanpa kunci semua: SERVER_LAMA', () async {
    serverLama = true;
    await expectLater(
      repo.tiangInspeksiSemua(_sesi()),
      throwsA(isA<ApiException>().having((e) => e.kode, 'kode', 'SERVER_LAMA')),
    );
  });
}
