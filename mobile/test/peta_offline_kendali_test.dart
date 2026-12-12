import 'dart:convert';
import 'dart:io';

import 'package:crypto/crypto.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:sisi_row/core/peta_offline_kendali.dart';
import 'package:sisi_row/core/unduh_peta.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:sisi_row/features/settings/peta_offline_screen.dart';

const _url = 'https://contoh.id/peta-staging/bangka/manifest.json';
final _osm = List<int>.generate(3000, (i) => i % 251), _sat = List<int>.generate(2000, (i) => (i * 3) % 251);

Map<String, dynamic> _l(String id, String nama, List<int> isi, int zMaks) => {
      'id': id, 'nama': nama, 'versi': '1', 'berkas': '$id-1.mbtiles', 'ukuran': isi.length,
      'sha256': sha256.convert(isi).toString(), 'zoomMin': 10, 'zoomMaks': zMaks, 'zoomTampil': 16, 'atribusi': 'uji',
    };

/// Server palsu: manifest + dua berkas; [unduhan] mencatat berkas yang diminta.
MockClient _server(List<String> unduhan) => MockClient((req) async {
      final n = req.url.pathSegments.last;
      if (n == 'manifest.json') {
        return http.Response(jsonEncode({'wilayah': 'Pulau Bangka', 'versi': '1', 'lapisan': [_l('osm', 'Peta jalan (OSM)', _osm, 16), _l('satelit', 'Satelit (Sentinel-2 2016)', _sat, 14)]}), 200);
      }
      unduhan.add(n);
      return http.Response.bytes(n.startsWith('osm') ? _osm : _sat, 200);
    });

void main() {
  late Directory tmp;
  setUp(() async {
    tmp = await Directory.systemTemp.createTemp('sisi_peta_kendali');
    PengunduhPeta.buka = (id, berkas, zMaks, zMin) async {};
  });
  tearDown(() async => tmp.delete(recursive: true));

  KendaliPetaOffline buat(List<String> unduhan, {required bool wifi}) => KendaliPetaOffline(
        folder: () async => tmp,
        pengunduh: PengunduhPeta(klien: _server(unduhan), folder: () async => tmp),
        adaWifi: () async => wifi,
      );

  test('alamat dari ping + Wi-Fi: manifest diambil lalu kedua lapisan diunduh otomatis, sekali per jalannya app', () async {
    final unduhan = <String>[];
    final k = buat(unduhan, wifi: true);
    await k.mulai();
    await k.aturUrl(_url);
    expect(unduhan, ['osm-1.mbtiles', 'satelit-1.mbtiles']);
    expect(k.terpasang, 2);
    expect(k.perluUnduh, isFalse);
    await k.aturUrl(_url);
    expect(unduhan.length, 2, reason: 'tidak diunduh ulang');
  });

  test('tanpa Wi-Fi: tidak mengunduh, tawaran [Nanti] [Pakai data] muncul; Pakai data = unduh', () async {
    final unduhan = <String>[];
    final k = buat(unduhan, wifi: false);
    await k.mulai();
    await k.aturUrl(_url);
    expect(unduhan, isEmpty);
    expect(k.tawarkanData, isTrue);
    expect(k.sisaByte, _osm.length + _sat.length);
    await k.unduhSemua(pakaiData: true);
    expect(unduhan.length, 2);
    expect(k.tawarkanData, isFalse);
  });

  test('setelan "Unduh otomatis" dimatikan: hanya manifest, tidak mengunduh; setelan + manifest diingat sesudah app dibuka lagi', () async {
    final unduhan = <String>[];
    final k = buat(unduhan, wifi: true);
    await k.mulai();
    await k.aturSetelan(otomatis: false, wifiSaja: false);
    await k.aturUrl(_url);
    expect(unduhan, isEmpty);
    expect(k.manifest!.lapisan.length, 2);
    final k2 = buat(unduhan, wifi: true);
    await k2.mulai();
    expect([k2.url, k2.otomatis, k2.wifiSaja, k2.manifest?.wilayah], [_url, false, false, 'Pulau Bangka']);
  });

  testWidgets('kartu Peta Offline (seperti Master Data): Belum -> Tersinkron (penanda lengkap); gagal = merah + Gagal sinkron + Coba Ulang', (t) async {
    final unduhan = <String>[];
    final k = buat(unduhan, wifi: true);
    k.jam = () => DateTime(2026, 12, 10, 21, 30);
    await t.runAsync(() async {
      await k.mulai();
      await k.aturSetelan(otomatis: false);
      await k.aturUrl(_url);
    });
    await initializeDateFormatting('id_ID');
    await t.pumpWidget(MaterialApp(home: Scaffold(body: DownloadPetaOfflineCard(kendali: k))));
    await t.pump();
    expect(t.widget<Text>(find.byKey(const Key('petaKeterangan'))).data, startsWith('Belum tersinkron'));
    expect(find.byKey(const Key('petaDownload')), findsOneWidget);
    await t.runAsync(() => k.unduhSemua());
    await t.pump();
    expect(k.lengkap, isTrue);
    expect(t.widget<Text>(find.byKey(const Key('petaKeterangan'))).data, 'Tersinkron 10 Des 2026, 21:30 · Pulau Bangka · 0.0 MB');
    // gagal: server putus untuk versi baru
    await t.runAsync(() => k.hapus('satelit'));
    final k2 = KendaliPetaOffline(folder: () async => tmp, pengunduh: PengunduhPeta(klien: MockClient((r) async {
      if (r.url.pathSegments.last == 'manifest.json') return _server(<String>[]).send(r).then(http.Response.fromStream);
      throw const SocketException('putus');
    }), folder: () async => tmp), adaWifi: () async => true);
    k2.jam = () => DateTime(2026, 12, 10, 21, 42);
    await t.runAsync(() async {
      await k2.mulai();
      await k2.unduhSemua();
    });
    await t.pumpWidget(MaterialApp(home: Scaffold(body: DownloadPetaOfflineCard(kendali: k2))));
    await t.pump();
    expect(t.widget<Text>(find.byKey(const Key('petaKeterangan'))).data, startsWith('Gagal sinkron 10 Des 2026, 21:42'));
    expect(find.byKey(const Key('petaCobaUlang')), findsOneWidget);
    expect(find.byKey(const Key('petaDownload')), findsNothing);
    // penanda gagal diingat sesudah app dibuka lagi
    final k3 = buat(<String>[], wifi: true);
    await t.runAsync(k3.mulai);
    expect(k3.gagalPada, DateTime(2026, 12, 10, 21, 42));
  });

  testWidgets('Beranda: bilah tawaran tanpa Wi-Fi tampil; Nanti = hilang', (t) async {
    final k = buat(<String>[], wifi: false);
    await t.runAsync(() async {
      await k.mulai();
      await k.aturUrl(_url);
    });
    await t.pumpWidget(MaterialApp(home: Scaffold(body: BilahUnduhPeta(kendali: k))));
    expect(find.byKey(const Key('tawaranPetaData')), findsOneWidget);
    await t.tap(find.text('Nanti'));
    await t.pump();
    expect(find.byKey(const Key('tawaranPetaData')), findsNothing);
  });
}
