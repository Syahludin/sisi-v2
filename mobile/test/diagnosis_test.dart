import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/core/api_client.dart';
import 'package:sisi_row/core/diagnosis.dart';

class _ApiPalsu extends ApiClient {
  _ApiPalsu(this.jawab);
  Map<String, dynamic> Function(Map<String, dynamic> data) jawab;
  final panggilan = <Map<String, dynamic>>[];

  @override
  Future<Map<String, dynamic>> call(String action,
      {String? token,
      Map<String, dynamic> data = const {},
      Duration timeout = const Duration(seconds: 60)}) async {
    expect(action, 'laporDiagnosis');
    panggilan.add(data);
    return {'ok': true, 'data': jawab(data)};
  }
}

class _ApiPalsuGagal extends ApiClient {
  _ApiPalsuGagal(this.galat);
  final Object galat;

  @override
  Future<Map<String, dynamic>> call(String action,
      {String? token,
      Map<String, dynamic> data = const {},
      Duration timeout = const Duration(seconds: 60)}) async {
    throw galat;
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  late Directory tmp;
  late Diagnosis d;
  var keluar = <Map<String, Object?>>[];
  final sekarang = DateTime(2026, 11, 25, 8, 0, 0);

  Map<String, Object?> catatan(int alasan, int waktuMs,
          {int pentingnya = 100, String ket = '', int pid = 7}) =>
      {
        'alasan': alasan,
        'waktuMs': waktuMs,
        'pid': pid,
        'pentingnya': pentingnya,
        'keterangan': ket
      };

  setUp(() async {
    tmp = await Directory.systemTemp.createTemp('diagnosis_');
    keluar = [];
    const kanal = MethodChannel('sisi/diagnosis');
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(kanal, (c) async {
      return {
        'model': 'samsung SM-S918B',
        'android': '14 (API 34)',
        'keluar': keluar
      };
    });
    d = Diagnosis(
        folder: () async => tmp, kanal: kanal, sekarang: () => sekarang);
  });
  tearDown(() async => tmp.delete(recursive: true));

  test('jejak: berurutan, dibatasi 60 baris terakhir, tanpa melempar',
      () async {
    for (var i = 0; i < 70; i++) {
      await d.catatPeristiwa('p$i');
    }
    final j = await d.jejak();
    expect(j.length, Diagnosis.maksJejak);
    expect(j.first, endsWith('p10'));
    expect(j.last, endsWith('p69'));
    expect(j.last, startsWith('25/11 08:00:00'));
  });

  test('layanan latar: bawaan menyala, pilihan tersimpan', () async {
    expect(await d.layananLatarAktif(), isTrue);
    await d.aturLayananLatar(false);
    expect(await d.layananLatarAktif(), isFalse);
    await d.aturLayananLatar(true);
    expect(await d.layananLatarAktif(), isTrue);
  });

  test(
      'alasan keluar: pertama kali tidak menuduh riwayat lama; berikutnya hanya yang tak wajar dan baru',
      () async {
    keluar = [catatan(4, 1000, ket: 'lama')];
    expect(await d.periksaKeluar(), 0,
        reason: 'belum ada patokan: riwayat lama diabaikan');
    keluar = [
      catatan(4, 5000,
          ket: 'ForegroundServiceDidNotStartInTimeException', pid: 11),
      catatan(10, 6000), // USER_REQUESTED: wajar
      catatan(2, 7000, pentingnya: 400), // disapu / dibersihkan di latar: wajar
      catatan(3, 8000, pentingnya: 100), // LOW_MEMORY: wajar
      catatan(2, 9000,
          pentingnya: 100, pid: 12), // dibunuh saat terlihat: tak wajar
      catatan(4, 1000, ket: 'lama'),
    ];
    expect(await d.periksaKeluar(), 2);
    final t = await d.tertunda();
    expect(t.map((k) => k.kunci), ['k-5000-11', 'k-9000-12']);
    expect(
        t.first.alasan, 'CRASH: ForegroundServiceDidNotStartInTimeException');
    expect(t.first.model, 'samsung SM-S918B');
    expect(d.menunggu.value, 2);
    expect(await d.periksaKeluar(), 0,
        reason: 'catatan yang sama tidak diproses dua kali');
  });

  test(
      'galat Dart: kejadian yang sama dalam sehari hanya sekali, antrean maks 5',
      () async {
    await d.catatGalat(StateError('x'), null);
    await d.catatGalat(StateError('x'), null);
    expect((await d.tertunda()).length, 1);
    for (var i = 0; i < 8; i++) {
      await d.catatGalat(StateError('beda $i'), null);
    }
    expect((await d.tertunda()).length, Diagnosis.maksTertunda);
  });

  test(
      'kirim: hasil dibedakan (terkirim / duplikat / terlalu sering); isi tanpa data pribadi',
      () async {
    keluar = [];
    await d.periksaKeluar();
    await d.catatPeristiwa('sesi mulai');
    await d.catatGalat(StateError('x'), null);
    final k = (await d.tertunda()).single;
    final api =
        _ApiPalsu((_) => {'diterima': false, 'alasan': 'terlalu_sering'});
    expect(await d.kirim(api, 'tok', k), HasilKirim.terlaluSering);
    expect((await d.tertunda()).length, 1,
        reason: 'batas per jam = tertunda, bukan gagal: kejadian tetap disimpan');
    api.jawab = (_) => {'diterima': false, 'alasan': 'duplikat'};
    expect(await d.kirim(api, 'tok', k), HasilKirim.duplikat);
    expect(await d.tertunda(), isEmpty,
        reason: 'duplikat = server sudah memegang kejadian');
    expect(api.panggilan.first.keys.toSet(),
        {'kunci', 'waktu', 'model', 'android', 'versiApp', 'alasan', 'jejak'});

    await d.catatGalat(StateError('y'), null);
    final k2 = (await d.tertunda()).single;
    api.jawab = (_) => {'diterima': true};
    expect(await d.kirim(api, 'tok', k2), HasilKirim.terkirim);
    expect(await d.tertunda(), isEmpty);
  });

  test('kirim: sebab kegagalan disebut, bukan selalu "periksa sinyal"',
      () async {
    await d.catatGalat(StateError('z'), null);
    final k = (await d.tertunda()).single;
    expect(await d.kirim(_ApiPalsuGagal(ApiException('SESI_KEDALUWARSA')), 'tok', k),
        HasilKirim.sesiHabis);
    expect(await d.kirim(_ApiPalsuGagal(ApiException('UPDATE_APLIKASI_DULU')), 'tok', k),
        HasilKirim.wajibUpdate);
    expect(await d.kirim(_ApiPalsuGagal(ApiException('AKSES_DITOLAK')), 'tok', k),
        HasilKirim.galatServer);
    expect(await d.kirim(_ApiPalsuGagal(const SocketException('putus')), 'tok', k),
        HasilKirim.tanpaSinyal);
    expect((await d.tertunda()).length, 1,
        reason: 'semua gagal: kejadian tetap di antrean');
    expect(HasilKirim.terkirim.diterimaServer, isTrue);
    expect(HasilKirim.terlaluSering.diterimaServer, isFalse);
  });

  test('kejadianManual: kunci per jam supaya tekan berulang tidak memakan kuota',
      () async {
    await d.catatPeristiwa('sesi mulai');
    final a = await d.kejadianManual();
    final b = await d.kejadianManual();
    expect(a.kunci, b.kunci);
    expect(a.kunci, 'm-2026112508');
    expect(a.jejak, isNotEmpty);
  });

  test(
      'tandaiDitanya: dialog tidak menanyakan lagi, kejadian tetap ada untuk menu Diagnosis',
      () async {
    await d.catatGalat(StateError('x'), null);
    expect(d.menunggu.value, 1);
    await d.tandaiDitanya();
    expect(d.menunggu.value, 0);
    expect((await d.tertunda()).single.ditanya, isTrue);
  });

  test(
      'takWajar: crash / ANR selalu; SIGNALED dan EXIT_SELF hanya saat app terlihat',
      () {
    KeluarApp k(int a, int p) =>
        KeluarApp(alasan: a, waktuMs: 1, pid: 1, pentingnya: p, keterangan: '');
    for (final a in [4, 5, 6, 7, 9]) {
      expect(k(a, 400).takWajar, isTrue);
    }
    expect(k(2, 100).takWajar, isTrue);
    expect(k(2, 400).takWajar, isFalse);
    expect(k(1, 200).takWajar, isTrue);
    for (final a in [3, 10, 11, 14, 16]) {
      expect(k(a, 100).takWajar, isFalse);
    }
  });
}
