import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:sisi_row/core/api_client.dart';
import 'package:sisi_row/core/versi.dart';
import 'package:sisi_row/features/hartek/hartek_store.dart' show GudangHartek;
import 'package:sisi_row/features/inspeksi/alamat_inspeksi.dart';
import 'package:sisi_row/features/inspeksi/inspeksi_api.dart';
import 'package:sisi_row/features/tiang/tiang_api.dart' show GalatValidasi;

/// Gudang master dalam memori (kunci -> json).
class _Gudang implements GudangHartek {
  final Map<String, String> master = {};
  @override
  dynamic noSuchMethod(Invocation i) {
    if (i.memberName == #bacaMaster) {
      final k = i.positionalArguments.first as String;
      return Future.value(master.containsKey(k) ? (json: master[k]!, diambil: DateTime.now()) : null);
    }
    if (i.memberName == #tulisMaster) {
      master[i.positionalArguments[0] as String] = i.positionalArguments[1] as String;
      return Future.value();
    }
    return super.noSuchMethod(i);
  }
}

/// Apps Script palsu: getTiketApi -> tiket; aksi lain dicatat (jalur lama).
class _Lama extends ApiClient {
  _Lama() : super(client: MockClient((_) async => http.Response('{}', 200)));
  final List<String> dipanggil = [];
  int tiketDiminta = 0;
  @override
  Future<Map<String, dynamic>> call(String action, {String? token, Map<String, dynamic> data = const {}, Duration timeout = const Duration(seconds: 60)}) async {
    if (action == 'getTiketApi') {
      tiketDiminta++;
      return {'tiket': 'tkt$tiketDiminta', 'sampai': DateTime.now().toUtc().add(const Duration(hours: 8)).toIso8601String()};
    }
    dipanggil.add(action);
    return {'lama': true};
  }

  /// Jalur mundur baca foto Drive: dicatat terpisah; galat bisa disuruh.
  final List<({String aksi, String? token, Map<String, dynamic> data, Duration timeout})> appsScript = [];
  Object? galatAppsScript;
  Map<String, dynamic> jawabAppsScript = {'slot': 'TEMUAN', 'mime': 'image/jpeg', 'kecil': true, 'ukuranByte': 3, 'data': '/9j/'};
  @override
  Future<Map<String, dynamic>> callAppsScript(String action, {String? token, Map<String, dynamic> data = const {}, Duration timeout = const Duration(seconds: 60)}) async {
    appsScript.add((aksi: action, token: token, data: data, timeout: timeout));
    if (galatAppsScript != null) throw galatAppsScript!;
    return jawabAppsScript;
  }
}

http.Response _ok(Object data) => http.Response(jsonEncode({'ok': true, 'data': data}), 200, headers: {'content-type': 'application/json'});

void main() {
  group('kAksiInspeksi', () {
    test('memuat aksi Hartek, Inspeksi Jaringan / Gardu, temuan admin, dan WO; bukan aksi lain', () {
      for (final a in ['buatHeaderHartek', 'simpanPgHartek', 'getInsJarHarian', 'simpanTemuanInsJar', 'uploadFotoInsJar', 'getInsDuHarian', 'uploadFotoInsDu', 'simpanTemuanInspeksi', 'uploadFotoTemuanInspeksi', 'getWoTim', 'uploadFotoWo', 'selesaiWo', 'getWoAdmin', 'putuskanWoGanda']) {
        expect(kAksiInspeksi, contains(a), reason: a);
      }
      for (final a in ['getTiketApi', 'login', 'getVerifikasiTiang', 'simpanVerifikasiTiang', 'getKoreksiTabel', 'unduhFotoZip', 'getP0WoYandal', 'ping']) {
        expect(kAksiInspeksi, isNot(contains(a)), reason: a);
      }
    });
  });

  group('AlamatInspeksi', () {
    test('mengingat alamat dari ping, bersih (https saja, tanpa garis miring akhir); kosong = jalur lama; kunci terpisah dari tiang', () async {
      final g = _Gudang();
      final a = AlamatInspeksi(g);
      await a.muat();
      expect(a.nilai, '');
      await a.perbarui('https://contoh.id/sisi-api/');
      expect(a.nilai, 'https://contoh.id/sisi-api');
      expect(g.master.keys, ['inspeksi_api_url']);
      await a.perbarui(null);
      expect(a.nilai, 'https://contoh.id/sisi-api', reason: 'tanpa info server = tetap');
      final b = AlamatInspeksi(g);
      await b.muat();
      expect(b.nilai, 'https://contoh.id/sisi-api', reason: 'diingat sesudah restart tanpa sinyal');
      await b.perbarui('');
      expect(b.nilai, '');
      await b.perbarui('http://tidak-aman');
      expect(b.nilai, '');
    });

    test('InfoVersi membaca inspeksiApi dari ping (https saja)', () {
      final i = InfoVersi.dariJson({'server': '1.0.85', 'minimum': '1.0.80', 'inspeksiApi': 'https://contoh.id/api/'});
      expect(i!.inspeksiApi, 'https://contoh.id/api');
      expect(InfoVersi.dariJson({'server': '1.0.85', 'inspeksiApi': 'http://x'})!.inspeksiApi, '');
      expect(InfoVersi.dariJson({'server': '1.0.85'})!.inspeksiApi, '');
    });
  });

  group('ApiClient + pengarah inspeksi', () {
    InspeksiApi buat(_Lama lama, String alamat, MockClient klien) => InspeksiApi(alamat: () => alamat, lama: lama, client: klien);

    test('aksi inspeksi + alamat terisi -> inspeksi.php (POST {action, data}, X-SiSi-Tiket); alamat kosong atau aksi lain -> jalur lama', () async {
      final diminta = <http.Request>[];
      final klien = MockClient((r) async { diminta.add(r); return _ok({'headerId': 'h1'}); });
      final lama = _Lama();
      final api = ApiClient(client: MockClient((_) async => http.Response('{}', 200)));
      var alamat = 'https://contoh.id/sisi-api';
      final pintu = InspeksiApi(alamat: () => alamat, lama: lama, client: klien);
      api.pengarah = pintu;

      final r = await api.call('buatHeaderHartek', token: 'T1', data: {'headerId': 'h1'});
      expect(r, {'headerId': 'h1'});
      expect(diminta.single.url.toString(), 'https://contoh.id/sisi-api/inspeksi.php');
      expect(diminta.single.headers['X-SiSi-Tiket'], 'tkt1');
      expect(jsonDecode(diminta.single.body), {'action': 'buatHeaderHartek', 'data': {'headerId': 'h1'}});
      expect(lama.dipanggil, isEmpty);

      alamat = '';
      expect(pintu.menangani('buatHeaderHartek'), isFalse);
      expect(pintu.menangani('getTiketApi'), isFalse);
      alamat = 'https://contoh.id/sisi-api';
      expect(pintu.menangani('getTiketApi'), isFalse);
      expect(pintu.menangani('getWoTim'), isTrue);
    });

    test('temuan Laporan C4A (simpanTemuanInspeksi + c4aId) dan ubahTemuanInspeksi tetap ke Apps Script; temuan admin biasa + foto ke inspeksi.php', () {
      final pintu = buat(_Lama(), 'https://contoh.id/api', MockClient((_) async => _ok({})));
      expect(pintu.menangani('simpanTemuanInspeksi', {'c4aId': 'a1b2c3d4', 'uniqueid': '11223344'}), isFalse);
      expect(pintu.menangani('simpanTemuanInspeksi', {'jenisTemuanId': 'jt1'}), isTrue);
      expect(pintu.menangani('simpanTemuanInspeksi'), isTrue);
      expect(pintu.menangani('ubahTemuanInspeksi', {'temuanId': 'x'}), isFalse, reason: 'tidak ada di kAksiInspeksi: Apps Script menerusnya ke Hostinger');
      expect(pintu.menangani('uploadFotoTemuanInspeksi', {'c4aId': 'a1b2c3d4'}), isTrue);
    });

    test('422 menghasilkan GalatValidasi dengan semua field; kode lain jadi ApiException; tiket ditolak sekali = minta baru lalu ulang', () async {
      var n = 0;
      final klien = MockClient((r) async {
        n++;
        if (n == 1) return http.Response(jsonEncode({'ok': false, 'kode': 'TIKET_KEDALUWARSA'}), 401);
        if (n == 2) return http.Response(jsonEncode({'ok': false, 'kode': 'DATA_TIDAK_VALID', 'galat': [{'field': 'jenisId', 'pesan': 'wajib'}, {'field': 'jumlah', 'pesan': 'salah'}]}), 422);
        return http.Response(jsonEncode({'ok': false, 'kode': 'KONFLIK_REVISION'}), 409);
      });
      final lama = _Lama();
      final pintu = buat(lama, 'https://contoh.id/api', klien);
      await expectLater(pintu.panggil('simpanPekerjaanWo', 'T1', {}), throwsA(isA<GalatValidasi>().having((e) => e.galat.map((g) => g.field).toList(), 'field', ['jenisId', 'jumlah'])));
      expect(lama.tiketDiminta, 2, reason: 'tiket ditolak sekali: tiket baru diminta');
      await expectLater(pintu.panggil('mulaiWo', 'T1', {}), throwsA(isA<ApiException>().having((e) => e.kode, 'kode', 'KONFLIK_REVISION')));
    });

    test('kirim ulang antrean (data sama) mengirim isi sama persis; jaringan putus dilempar apa adanya', () async {
      final badan = <String>[];
      var putus = true;
      final klien = MockClient((r) async {
        badan.add(r.body);
        if (putus) throw http.ClientException('putus');
        return _ok({'duplikat': true});
      });
      final pintu = buat(_Lama(), 'https://contoh.id/api', klien);
      final data = {'idBaris': 'id-1', 'temuanId': 't1', 'koordinat': '-2.9, 106.5'};
      await expectLater(pintu.panggil('simpanPekerjaanWo', 'T1', data), throwsA(isA<http.ClientException>()));
      putus = false;
      final r = await pintu.panggil('simpanPekerjaanWo', 'T1', data);
      expect(r['duplikat'], true);
      expect(badan.length, 2);
      expect(badan[0], badan[1], reason: 'id baris sama = server mengenali kiriman ulang (idempoten), tanpa opId tambahan yang akan ditolak validasi');
    });

    test('foto: jawaban memuat sha256 sama = diterima; beda = ApiException FOTO_TIDAK_SAMA (foto lokal tetap); tanpa sha256 di jawaban = diterima (foto lama di Drive)', () async {
      var jawab = <String, dynamic>{};
      final klien = MockClient((r) async => _ok(jawab));
      final pintu = buat(_Lama(), 'https://contoh.id/api', klien);
      final kirim = {'tlId': 't', 'slot': 'SEBELUM', 'sha256': 'abc', 'ukuranByte': 3, 'data': 'AAAA'};
      jawab = {'status': 'OK', 'sha256': 'abc'};
      expect((await pintu.panggil('uploadFotoWo', 'T1', kirim))['status'], 'OK');
      jawab = {'status': 'DUPLIKAT', 'sha256': 'LAIN'};
      await expectLater(pintu.panggil('uploadFotoWo', 'T1', kirim), throwsA(isA<ApiException>().having((e) => e.kode, 'kode', 'FOTO_TIDAK_SAMA')));
      jawab = {'status': 'DUPLIKAT', 'sha256': ''};
      expect((await pintu.panggil('uploadFotoInsJar', 'T1', kirim))['status'], 'DUPLIKAT');
      jawab = {'status': 'OK'};
      expect((await pintu.panggil('uploadFotoInsDu', 'T1', kirim))['status'], 'OK');
      jawab = {'sha256': 'beda'};
      expect((await pintu.panggil('getWoTim', 'T1', {'sha256': 'abc'}))['sha256'], 'beda', reason: 'hanya aksi upload foto yang diperiksa');
    });

    test('tanpa pengarah atau tanpa token, ApiClient memakai jalur lama (tidak menyentuh inspeksi.php)', () async {
      var kena = false;
      final pintu = buat(_Lama(), 'https://contoh.id/api', MockClient((_) async { kena = true; return _ok({}); }));
      expect(pintu.menangani('getWoTim'), isTrue);
      final api = ApiClient(client: MockClient((_) async => http.Response(jsonEncode({'ok': true, 'env': 'staging', 'data': {'jalur': 'lama'}}), 200)));
      expect(api.pengarah, isNull);
      api.pengarah = pintu;
      // tanpa token (mis. login) tidak diarahkan, meski aksinya sama
      try { await api.call('getWoTim', data: {}); } catch (_) {/* env uji tidak cocok: yang dicek hanya inspeksi.php tidak dipanggil */}
      expect(kena, isFalse);
    });
  });

  group('baca foto yang hanya di Drive (jawaban sumber drive)', () {
    const drive = {'temuanId': 't1', 'slot': 'TEMUAN', 'sumber': 'drive', 'fileId': 'F1', 'link': 'https://drive.google.com/x'};
    InspeksiApi buat(_Lama lama, MockClient klien) => InspeksiApi(alamat: () => 'https://contoh.id/api', lama: lama, client: klien);

    test('kAksiBacaFoto = semua getFoto* di kAksiInspeksi (WO + temuan) dan hanya itu', () {
      expect(kAksiBacaFoto, {'getFotoTemuanInsJar', 'getFotoTemuanInspeksi', 'getFotoTemuanInsDu', 'getFotoWoAdmin', 'getFotoWoPindah', 'getFotoWoGanda', 'getFotoPetaTemuan', 'getFotoWoTim'});
      expect(kAksiBacaFoto.difference(kAksiInspeksi), isEmpty);
      expect(kAksiInspeksi.where((a) => a.startsWith('getFoto')).toSet(), kAksiBacaFoto);
    });

    test('sumber drive -> SATU panggilan ulang lewat Apps Script (token, data, timeout sama) dan hasilnya yang dikembalikan', () async {
      final lama = _Lama();
      var n = 0;
      final pintu = buat(lama, MockClient((r) async { n++; return _ok(drive); }));
      final data = {'temuanId': 't1', 'slot': 'TEMUAN', 'ukuran': 'PENUH'};
      final r = await pintu.panggil('getFotoWoAdmin', 'T1', data, const Duration(seconds: 90));
      expect(n, 1, reason: 'inspeksi.php hanya sekali (tanpa loop)');
      expect(lama.appsScript.length, 1);
      expect(lama.appsScript.single.aksi, 'getFotoWoAdmin');
      expect(lama.appsScript.single.token, 'T1');
      expect(lama.appsScript.single.data, data);
      expect(lama.appsScript.single.timeout, const Duration(seconds: 90));
      expect(r['data'], '/9j/');
      expect(r['mime'], 'image/jpeg');
    });

    test('setiap aksi baca foto ikut jalur mundur', () async {
      final lama = _Lama();
      final pintu = buat(lama, MockClient((_) async => _ok(drive)));
      for (final a in kAksiBacaFoto) {
        expect((await pintu.panggil(a, 'T1', {'temuanId': 't1', 'slot': 'TEMUAN'}))['data'], '/9j/', reason: a);
      }
      expect(lama.appsScript.map((x) => x.aksi).toSet(), kAksiBacaFoto);
    });

    test('jawaban normal (ada data) tidak memicu Apps Script; sumber drive tapi sudah ada data juga tidak', () async {
      final lama = _Lama();
      final pintu = buat(lama, MockClient((_) async => _ok({'slot': 'TEMUAN', 'mime': 'image/jpeg', 'data': 'AAAA'})));
      expect((await pintu.panggil('getFotoWoAdmin', 'T1', {}))['data'], 'AAAA');
      final p2 = buat(lama, MockClient((_) async => _ok({'sumber': 'drive', 'data': 'BBBB'})));
      expect((await p2.panggil('getFotoWoTim', 'T1', {}))['data'], 'BBBB');
      expect(lama.appsScript, isEmpty);
    });

    test('aksi yang bukan baca foto tidak memicu, walau jawaban memuat sumber drive', () async {
      final lama = _Lama();
      final pintu = buat(lama, MockClient((_) async => _ok(drive)));
      final r = await pintu.panggil('getWoTim', 'T1', {});
      expect(r['sumber'], 'drive');
      expect(lama.appsScript, isEmpty);
    });

    test('galat Apps Script dilempar sebagai ApiException (kode server), tanpa panggilan ketiga', () async {
      final lama = _Lama()..galatAppsScript = ApiException('FOTO_TIDAK_ADA');
      final pintu = buat(lama, MockClient((_) async => _ok(drive)));
      await expectLater(pintu.panggil('getFotoTemuanInspeksi', 'T1', {}), throwsA(isA<ApiException>().having((e) => e.kode, 'kode', 'FOTO_TIDAK_ADA')));
      expect(lama.appsScript.length, 1);
    });

    test('lewat ApiClient.call: pengarah dipakai sekali, Apps Script TANPA pengarah (tidak kembali ke InspeksiApi)', () async {
      final lama = _Lama();
      var n = 0;
      final pintu = buat(lama, MockClient((_) async { n++; return _ok(drive); }));
      final api = ApiClient(client: MockClient((_) async => http.Response('{}', 200)))..pengarah = pintu;
      // panggilan lewat ApiClient yang sama dengan pengarah terpasang; callAppsScript tidak boleh memanggil pengarah
      var pengarahKena = 0;
      api.pengarah = _Hitung(pintu, () => pengarahKena++);
      try { await api.callAppsScript('getFotoWoAdmin', token: 'T1', data: {}); } catch (_) {/* env uji: yang dicek hanya pengarah tidak dipanggil */}
      expect(pengarahKena, 0);
      expect(n, 0);
    });
  });
}

/// Pengarah pembungkus: menghitung berapa kali [menangani] ditanyakan.
class _Hitung implements PengarahApi {
  _Hitung(this._d, this.kena);
  final PengarahApi _d;
  final void Function() kena;
  @override
  bool menangani(String aksi, [Map<String, dynamic>? data]) { kena(); return _d.menangani(aksi, data); }
  @override
  Future<Map<String, dynamic>> panggil(String aksi, String token, Map<String, dynamic> data, [Duration timeout = const Duration(seconds: 60)]) => _d.panggil(aksi, token, data, timeout);
}
