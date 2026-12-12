import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:crypto/crypto.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:sisi_row/core/unduh_peta.dart';

const _url = 'https://contoh.id/peta-staging/bangka/manifest.json';

List<int> _isi(int n) => List<int>.generate(n, (i) => (i * 7) % 251);

LapisanPeta _lapisan(List<int> isi, {String versi = '2026.12', String? sha}) => LapisanPeta.dariJson({
      'id': 'osm',
      'nama': 'Peta jalan (OSM)',
      'versi': versi,
      'berkas': 'osm-$versi.mbtiles',
      'ukuran': isi.length,
      'sha256': sha ?? sha256.convert(isi).toString(),
      'zoomMin': 10,
      'zoomMaks': 16,
      'zoomTampil': 16,
      'atribusi': '© OpenStreetMap contributors',
    })!;

/// Server palsu: melayani berkas [isi], mendukung Range; [putusSesudah] = koneksi pertama putus sesudah N byte.
class _Server {
  _Server(this.isi, {this.putusSesudah});
  final List<int> isi;
  int? putusSesudah;
  final range = <String?>[];

  MockClient klien() => MockClient.streaming((req, _) async {
        range.add(req.headers['Range']);
        final m = RegExp(r'bytes=(\d+)-').firstMatch(req.headers['Range'] ?? '');
        final dari = m == null ? 0 : int.parse(m.group(1)!);
        final sisa = isi.sublist(dari);
        final ctl = StreamController<List<int>>();
        final putus = putusSesudah;
        putusSesudah = null;
        scheduleMicrotask(() async {
          if (putus != null) {
            ctl.add(sisa.sublist(0, putus));
            ctl.addError(const SocketException('sinyal putus'));
          } else {
            for (var i = 0; i < sisa.length; i += 1000) {
              ctl.add(sisa.sublist(i, i + 1000 > sisa.length ? sisa.length : i + 1000));
            }
          }
          await ctl.close();
        });
        return http.StreamedResponse(ctl.stream, m == null ? 200 : 206, contentLength: sisa.length);
      });
}

void main() {
  late Directory tmp;
  final dibuka = <String>[];
  setUp(() async {
    tmp = await Directory.systemTemp.createTemp('sisi_peta_unduh');
    dibuka.clear();
    PengunduhPeta.buka = (id, berkas, zMaks, zMin) async => dibuka.add('$id:${berkas.split(Platform.pathSeparator).last}:$zMaks');
  });
  tearDown(() async => tmp.delete(recursive: true));

  test('manifest: lapisan tidak sah (jalur ../, sha salah bentuk, ukuran 0) dibuang; kosong = MANIFEST_PETA_SALAH', () {
    final ok = _lapisan(_isi(10));
    expect(ok.berkas, 'osm-2026.12.mbtiles');
    expect(LapisanPeta.dariJson({'id': 'osm', 'berkas': '../x.mbtiles', 'ukuran': 5, 'sha256': 'a' * 64, 'zoomMaks': 16}), isNull);
    expect(LapisanPeta.dariJson({'id': 'osm', 'berkas': 'x.mbtiles', 'ukuran': 5, 'sha256': 'xyz', 'zoomMaks': 16}), isNull);
    expect(LapisanPeta.dariJson({'id': 'osm', 'berkas': 'x.mbtiles', 'ukuran': 0, 'sha256': 'a' * 64, 'zoomMaks': 16}), isNull);
    expect(() => ManifestPeta.dariJson({'lapisan': []}), throwsFormatException);
    expect(PengunduhPeta.alamatBerkas(_url, ok).toString(), 'https://contoh.id/peta-staging/bangka/osm-2026.12.mbtiles');
  });

  test('ambilManifest: jawaban server dibaca, ukuran total dijumlah', () async {
    final isi = _isi(10);
    final l = _lapisan(isi);
    final klien = MockClient((req) async => http.Response(
        jsonEncode({'wilayah': 'Pulau Bangka', 'versi': '2026.12', 'lapisan': [
          {'id': l.id, 'berkas': l.berkas, 'ukuran': l.ukuran, 'sha256': l.sha256, 'zoomMaks': 16, 'versi': l.versi}
        ]}),
        200));
    final m = await PengunduhPeta(klien: klien, folder: () async => tmp).ambilManifest(_url);
    expect([m.wilayah, m.lapisan.length, m.ukuranTotal], ['Pulau Bangka', 1, 10]);
  });

  test('unduh terputus di tengah: sisa diminta dengan Range dari byte terakhir, bukan dari awal; lalu terpasang', () async {
    final isi = _isi(25000);
    final l = _lapisan(isi);
    final srv = _Server(isi, putusSesudah: 9000);
    final u = PengunduhPeta(klien: srv.klien(), folder: () async => tmp);
    await expectLater(u.unduh(_url, l), throwsA(isA<SocketException>()));
    final st = await u.status(l);
    expect([st.keadaan, st.diterima], [KeadaanLapisan.sebagian, 9000]);
    expect(dibuka, isEmpty, reason: 'berkas setengah jadi tidak pernah dipakai');
    var terakhir = 0;
    await u.unduh(_url, l, kemajuan: (n, t) => terakhir = n);
    expect(srv.range, [null, 'bytes=9000-']);
    expect(terakhir, 25000);
    expect(File('${tmp.path}/osm-2026.12.mbtiles').readAsBytesSync(), isi);
    expect(File('${tmp.path}/osm-2026.12.mbtiles.part').existsSync(), isFalse);
    expect((await u.status(l)).keadaan, KeadaanLapisan.terpasang);
    expect(dibuka, ['osm:osm-2026.12.mbtiles:16']);
  });

  test('sha256 tidak cocok: PETA_RUSAK, sisa unduhan dibuang, lapisan tidak dibuka', () async {
    final isi = _isi(5000);
    final l = _lapisan(isi, sha: 'f' * 64);
    final u = PengunduhPeta(klien: _Server(isi).klien(), folder: () async => tmp);
    await expectLater(u.unduh(_url, l), throwsA(predicate((e) => '$e' == 'PETA_RUSAK')));
    expect(File('${tmp.path}/osm-2026.12.mbtiles.part').existsSync(), isFalse);
    expect(dibuka, isEmpty);
    expect((await u.status(l)).keadaan, KeadaanLapisan.belum);
  });

  test('versi baru: berkas versi lama dihapus sesudah yang baru lolos; status lama = perluPerbarui', () async {
    final lama = _isi(3000), baru = _isi(4000);
    final u1 = PengunduhPeta(klien: _Server(lama).klien(), folder: () async => tmp);
    await u1.unduh(_url, _lapisan(lama, versi: '2026.11'));
    final lBaru = _lapisan(baru);
    final u2 = PengunduhPeta(klien: _Server(baru).klien(), folder: () async => tmp);
    final st = await u2.status(lBaru);
    expect([st.keadaan, st.versiTerpasang], [KeadaanLapisan.perluPerbarui, '2026.11']);
    await u2.unduh(_url, lBaru);
    expect(File('${tmp.path}/osm-2026.11.mbtiles').existsSync(), isFalse);
    expect(File('${tmp.path}/osm-2026.12.mbtiles').existsSync(), isTrue);
  });

  test('pasangYangAda membuka lapisan terpasang tanpa jaringan; hapus membersihkan berkas + catatan', () async {
    final isi = _isi(2000);
    final l = _lapisan(isi);
    final u = PengunduhPeta(klien: _Server(isi).klien(), folder: () async => tmp);
    await u.unduh(_url, l);
    dibuka.clear();
    expect(await PengunduhPeta(klien: MockClient((_) async => throw const SocketException('x')), folder: () async => tmp).pasangYangAda(), ['osm']);
    expect(dibuka, ['osm:osm-2026.12.mbtiles:16']);
    await u.hapus(l);
    expect(tmp.listSync(), isEmpty);
    expect((await u.status(l)).keadaan, KeadaanLapisan.belum);
  });
}
