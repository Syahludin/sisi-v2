import 'dart:io';

import 'package:flutter/material.dart';
import 'package:sisi_row/theme/app_colors.dart';
import 'package:flutter/services.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/core/api_client.dart';
import 'package:sisi_row/core/deps.dart';
import 'package:sisi_row/core/sesi.dart';
import 'package:sisi_row/core/sync_controller.dart';
import 'package:sisi_row/features/hartek/hartek_store.dart';
import 'package:sisi_row/features/inspeksi_tiang/km_tier_model.dart' show tanggalWib;
import 'package:sisi_row/features/insjar/insjar_screen.dart';
import 'package:sisi_row/features/insjar/insjar_store.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_periksa_screen.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_suhu_screen.dart';
import 'package:sisi_row/features/tiang/draf_tiang.dart';
import 'package:sisi_row/features/tiang/tiang_api.dart';
import 'package:sisi_row/features/tiang/tiket_tiang.dart';

// Rilis R1.7 (4 Des 2026): tes UI JALUR NYATA lewat InsJarScreen (layar induk). Yang dipalsukan HANYA: ApiClient (jawaban server),
// gudang HP di memori (pola GudangHartek di tes lain; tanpa sqflite), SyncController (memanggil kirim/tarik InsJar yang sama
// seperti _sinkronInsJar, tanpa segel/master), dan folder path_provider.

final _sesi = Sesi(
  token: 't',
  profil: const {'userId': 'ujiinsjar', 'username': 'ij01', 'role': 'PETUGAS', 'jenisTim': 'INSPEKSI_JARINGAN', 'timId': 'tim1', 'timNama': 'INSPEKSI 01'},
  menu: const [
    {'kode': 'OPS_INSJAR_INPUT', 'aksi': 'UBAH'}
  ],
  offlineSampai: DateTime(2030),
);

/// Server InsJar palsu: header disimpan seperti PHP (km akhir > km awal, hari yang sama, satu header per Tier).
class _Server extends ApiClient {
  final List<Map<String, dynamic>> headers = [];
  final List<(String, Map<String, dynamic>)> panggilan = [];
  bool putus = false;

  /// true = server belum menerima header (km awal masih antre di HP): data harian tanpa header.
  bool harianKosong = false;

  /// true = getTiangInspeksi gagal (server 500): daftar harus menampilkan galat + Coba lagi, bukan loader tanpa akhir.
  bool jalurGagal = false;

  /// true = server lama (1.0.98): getTiangInspeksi tanpa parameter menjawab jalur saja, tanpa kunci penyulang (cadangan jaringan pilihan).
  bool penyulangLama = false;

  /// Tiang untuk daftar Inspeksi Tiang (Tier 1 / Tier 2 dipilih dari ketukan tiang); dipilah per penyulang lewat getTiangInspeksi.
  final List<Map<String, dynamic>> tiang = [
    {'tiangId': 'T1', 'nama': 'TP-1', 'nomorTiang': 'PLS0001', 'statusVerifikasi': 'TERVERIFIKASI', 'sirkuit': [{'penyulang': 'PLG1', 'sectionId': 'S1'}]},
    {
      'tiangId': 'T5', 'nama': 'TP-5', 'nomorTiang': 'PLS0005', 'statusVerifikasi': 'TERVERIFIKASI', 'lat': -3.002, 'lng': 106.002,
      'sirkuit': [{'penyulang': 'PLG1', 'sectionId': 'S1'}, {'penyulang': 'PLG2', 'sectionId': 'S2'}],
    },
  ];

  /// true = getTiangInspeksi {semua} gagal karena tanpa sinyal (simpanan HP harus tetap tampil).
  bool semuaPutus = false;

  List<Map<String, dynamic>> kirim(String aksi) => [for (final p in panggilan) if (p.$1 == aksi) p.$2];

  @override
  Future<Map<String, dynamic>> call(String action, {String? token, Map<String, dynamic> data = const {}, Duration timeout = const Duration(seconds: 60)}) async {
    panggilan.add((action, data));
    if (putus) throw const SocketException('putus');
    switch (action) {
      case 'buatHeaderInsJar':
        final h = {
          'headerId': 'srv-${headers.length + 1}',
          'kodeHeader': 'IJR-${headers.length + 1}',
          'tier': '${data['tier']}',
          'kmAwal': data['kmAwal'],
          'kmAkhir': null,
          'kendala': '',
          'revision': 1,
          'ditutup': false,
        };
        headers.add(h);
        return {...h, 'duplikat': false};
      case 'ubahHeaderInsJar':
        final h = headers.firstWhere((x) => x['headerId'] == data['headerId']);
        if (data['kmAkhir'] != null) {
          if ((data['kmAkhir'] as num) <= (h['kmAwal'] as num)) throw ApiException('KM_AKHIR_KURANG');
          h['kmAkhir'] = data['kmAkhir'];
          h['kendala'] = data['kendala'] ?? '';
          h['ditutup'] = true;
        }
        return {...h, 'duplikat': false};
      case 'getInsJarHarian':
        return {'tanggal': tanggalWib(), 'header': headers.isEmpty ? null : headers.first, 'headers': headers, 'laporan': [], 'tiang': []};
      case 'getInspeksiTiangHarian':
        final hs = harianKosong ? <Map<String, dynamic>>[] : headers;
        return {'tanggal': tanggalWib(), 'header': hs.isEmpty ? null : hs.first, 'headers': hs, 'laporan': [], 'tiang': []};
      case 'getPilihanTiang':
        return {
          'jalur': [],
          'konstruksi': [],
          'jaringan': penyulangLama ? [{'sectionId': 'S1', 'penyulang': 'PLG1', 'section': 'SEC1'}] : [],
          'segmen': [],
          'switching': [],
        };
      case 'getTiangJalur':
        // server asli: getTiangJalur khusus admin, petugas ditolak 403 (bug 1.0.98: layar daftar memanggilnya)
        throw ApiException('HTTP_403');
      case 'getTiangInspeksi':
        if (jalurGagal) throw ApiException('HTTP_500');
        if (data['semua'] == true) {
          // rilis 1.0.98+277: seluruh tiang sekali; versi sama = tidakBerubah (simpanan HP dipakai)
          if (semuaPutus) throw const SocketException('tanpa sinyal');
          if (penyulangLama) return {'jalur': []};
          if (data['versi'] == 'v1') return {'semua': true, 'versi': 'v1', 'tidakBerubah': true};
          return {'semua': true, 'versi': 'v1', 'tiang': [for (final x in tiang) x]};
        }
        if (data['penyulang'] == null) {
          // petugas: daftar penyulang, TANPA jalur (rilis 1.0.99); server lama hanya menjawab jalur kosong
          return penyulangLama
              ? {'jalur': []}
              : {
                  'jalur': [],
                  'penyulang': [
                    {'nama': 'PLG1', 'jumlah': 2},
                    {'nama': 'PLG2', 'jumlah': 1},
                  ],
                };
        }
        final p = '${data['penyulang']}';
        return {
          'penyulang': p,
          'tiang': [
            for (final x in tiang)
              if ([for (final s in (x['sirkuit'] as List)) (s as Map)['penyulang']].contains(p)) x,
          ],
        };
    }
    return {};
  }
}

/// Gudang HP di memori (salinan op dikembalikan, seperti sqflite; lihat insdu_store_test.dart).
class _Gudang implements GudangHartek {
  final docs = <String, String>{};
  final antre = <OpHartek>[];
  var _id = 0;

  OpHartek _salin(OpHartek o) =>
      OpHartek(id: o.id, userId: o.userId, tanggal: o.tanggal, aksi: o.aksi, target: o.target, data: {...o.data}, status: o.status, galat: o.galat);

  @override
  Future<String?> bacaDoc(String userId, String tanggal) async => docs['$userId|$tanggal'];
  @override
  Future<void> tulisDoc(String userId, String tanggal, String json) async => docs['$userId|$tanggal'] = json;
  @override
  Future<void> hapusDoc(String userId, String tanggal) async => docs.remove('$userId|$tanggal');
  @override
  Future<List<OpHartek>> ops(String userId) async => [
        for (final o in antre)
          if (o.userId == userId) _salin(o)
      ];
  @override
  Future<int> tambahOp(OpHartek op) async {
    op.id = ++_id;
    antre.add(_salin(op));
    return op.id;
  }

  @override
  Future<void> ubahOp(OpHartek op) async {
    final i = antre.indexWhere((o) => o.id == op.id);
    if (i >= 0) antre[i] = _salin(op);
  }

  @override
  Future<void> aturStatusOp(int id, String status, String? galat) async {
    for (final o in antre) {
      if (o.id == id) {
        o.status = status;
        o.galat = galat;
      }
    }
  }

  @override
  Future<void> hapusOp(int id) async => antre.removeWhere((o) => o.id == id);
  @override
  Future<void> bersihkan(String userId, String sebelumTanggal) async {}
  @override
  Future<({String json, DateTime diambil})?> bacaMaster(String kunci) async => null;
  @override
  Future<void> tulisMaster(String kunci, String json) async {}
}

/// Pengirim palsu: menjalankan langkah kirim + tarik InsJar yang sama dengan SyncController._sinkronInsJar.
class _SyncPalsu implements SyncController {
  _SyncPalsu(this.insjar);
  final InsJarStore insjar;
  @override
  String? pesan;
  @override
  Future<void> sinkron() async {
    try {
      await insjar.kirim(_sesi);
      await insjar.tarik(_sesi);
    } catch (_) {
      // offline: data tetap di HP (sama seperti SyncController)
    }
  }

  @override
  dynamic noSuchMethod(Invocation i) => throw UnimplementedError('SyncController.${i.memberName}');
}

class _DepsInsJar implements Deps {
  _DepsInsJar(this.api) {
    insjar = InsJarStore(gudang, (s, aksi, data) => api.call(aksi, token: s.token, data: data));
    syncCtl = _SyncPalsu(insjar);
  }
  final _Gudang gudang = _Gudang();
  @override
  final _Server api;
  @override
  late final InsJarStore insjar;
  @override
  late final SyncController syncCtl;
  // Inspeksi Tiang (layar induk yang dibuka dari ikon peta): API tiang lewat server palsu yang sama (alamat kosong = jalur lama)
  @override
  late final TiangApi tiangApi = TiangApi(alamat: () => '', tiket: TiketTiang.dariApi(api), lama: api);
  @override
  late final DrafTiang drafTiang = DrafTiang(gudang, tiangApi);
  @override
  dynamic noSuchMethod(Invocation i) => throw UnimplementedError('Deps.${i.memberName} dipakai layar: tambahkan ke palsu');
}

void main() {
  late Directory dir;
  late _Server server;
  late _DepsInsJar deps;

  setUp(() {
    server = _Server();
    deps = _DepsInsJar(server);
    dir = Directory.systemTemp.createTempSync('insjar_ui');
    TestWidgetsFlutterBinding.ensureInitialized();
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(const MethodChannel('plugins.flutter.io/path_provider'), (c) async => dir.path);
    // GPS hangat (Gps.mulaiHangat) memanggil plugin geolocator: kanal OS dijawab GPS hidup + izin diberi (tanpa perangkat).
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(const MethodChannel('flutter.baseflow.com/geolocator'), (c) async {
      return switch (c.method) {
        'isLocationServiceEnabled' => true,
        'checkPermission' || 'requestPermission' => 3,
        _ => null,
      };
    });
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(const MethodChannel('flutter.baseflow.com/geolocator_updates'), (c) async => null);
  });
  tearDown(() async {
    // simpanan HP ditulis di latar (tanpa ditunggu layar): beri waktu selesai sebelum folder dihapus (Windows mengunci berkas)
    await Future<void>.delayed(const Duration(milliseconds: 300));
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(const MethodChannel('plugins.flutter.io/path_provider'), null);
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(const MethodChannel('flutter.baseflow.com/geolocator'), null);
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(const MethodChannel('flutter.baseflow.com/geolocator_updates'), null);
    // Windows: berkas simpanan/peta kadang masih terbuka sesaat; folder sementara ini dibiarkan (bukan asersi tes)
    try {
      dir.deleteSync(recursive: true);
    } on FileSystemException {
      // dibersihkan OS / pembersihan temp berikutnya
    }
  });

  /// Antrean dan penyimpanan memakai Future nyata: beri waktu nyata antar pump, baru tunggu animasi selesai.
  Future<void> tenang(WidgetTester t) async {
    for (var i = 0; i < 20; i++) {
      await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 50)));
      await t.pump(const Duration(milliseconds: 100));
    }
    await t.pumpAndSettle();
  }

  /// Buka Inspeksi Jaringan dari layar induk (tombol), lebar 360 px.
  Future<void> buka(WidgetTester t) async {
    t.view.physicalSize = const Size(360 * 3, 900 * 3);
    t.view.devicePixelRatio = 3;
    addTearDown(t.view.reset);
    await t.pumpWidget(MaterialApp(
      home: Builder(
        builder: (c) => Scaffold(
          body: Center(
              child: ElevatedButton(
                  onPressed: () => Navigator.push(c, MaterialPageRoute<void>(builder: (_) => InsJarScreen(deps: deps, sesi: _sesi))),
                  child: const Text('Buka Inspeksi Jaringan'))),
        ),
      ),
    ));
    await t.tap(find.text('Buka Inspeksi Jaringan'));
    await tenang(t);
  }

  /// Isi form "Mulai inspeksi" (tier + km awal) lalu simpan lewat tombol di form.
  Future<void> mulai(WidgetTester t, {String tier = '', String km = ''}) async {
    await t.tap(find.text('Mulai inspeksi hari ini'));
    await tenang(t);
    if (tier.isNotEmpty) {
      await t.tap(find.text(tier).first);
      await tenang(t);
    }
    if (km.isNotEmpty) {
      await t.enterText(find.byType(TextField).first, km);
      await tenang(t);
    }
  }

  Future<void> kirimForm(WidgetTester t) async {
    await t.tap(find.text('Mulai inspeksi').last);
    await tenang(t);
  }

  Future<List<Map<String, dynamic>>> headerLokal(WidgetTester t) async {
    final d = await t.runAsync(() => deps.insjar.doc(_sesi));
    return [for (final h in (d!['headers'] as List)) Map<String, dynamic>.from(h as Map)];
  }

  testWidgets('(a) hari ini belum ada header: kartu Mulai inspeksi, tanpa koordinat, tanpa ikon peta / fact_check', (t) async {
    await buka(t);
    expect(find.text('Mulai inspeksi hari ini'), findsOneWidget);
    expect(find.textContaining('oordinat'), findsNothing);
    expect(find.byIcon(Icons.add_location_alt_outlined), findsNothing);
    expect(find.byIcon(Icons.fact_check_outlined), findsNothing);
    expect(t.takeException(), isNull);
  });

  testWidgets('(b) form Mulai inspeksi: Tier dan KM awal; kosong / bukan angka / negatif ditolak tanpa simpan', (t) async {
    await buka(t);
    await mulai(t);
    expect(find.textContaining('Tier inspeksi'), findsOneWidget);
    expect(find.textContaining('KM awal (odometer)'), findsOneWidget);
    await kirimForm(t);
    expect(find.textContaining('wajib diisi'), findsWidgets);
    await t.enterText(find.byType(TextField).first, 'abc');
    await tenang(t);
    await kirimForm(t);
    expect(find.textContaining('Masukkan angka'), findsWidgets);
    await t.enterText(find.byType(TextField).first, '-5');
    await tenang(t);
    await kirimForm(t);
    expect(find.textContaining('Isi antara'), findsWidgets);
    expect(deps.gudang.antre, isEmpty);
    expect(server.kirim('buatHeaderInsJar'), isEmpty);
    expect(t.takeException(), isNull);
  });

  /// Isi KM pulang satu Tier lewat kartunya (tombol "Isi KM pulang" pertama) dengan [kmAkhir].
  Future<void> isiKmPulang(WidgetTester t, String kmAkhir) async {
    await t.tap(find.text('Isi KM pulang').first);
    await tenang(t);
    await t.enterText(find.byType(TextField).first, kmAkhir);
    await tenang(t);
    await t.tap(find.text('Simpan KM akhir & tutup Tier').last);
    await tenang(t);
  }

  testWidgets('(c) simpan km awal Tier 1: kartu Tier 1 Berjalan, ikon peta tampil, header lokal Tier 1 km 12340', (t) async {
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    expect(find.text('Tier 1'), findsWidgets);
    expect(find.textContaining('· Berjalan'), findsOneWidget);
    expect(find.byIcon(Icons.add_location_alt_outlined), findsWidgets);
    final h = await headerLokal(t);
    expect(h, hasLength(1));
    expect([h.first['tier'], h.first['kmAwal']], ['Tier 1', 12340]);
    expect(t.takeException(), isNull);
  });

  testWidgets('(d) tiap Tier sekali per hari: Tier 1 dan Tier 2 bebas urutan di hari yang sama; Tier yang sudah ada tidak muncul lagi', (t) async {
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    expect(find.text('Mulai Tier 1'), findsNothing, reason: 'Tier 1 sudah ada hari ini');
    expect(find.text('Mulai Tier 2'), findsOneWidget, reason: 'Tier 2 boleh walau Tier 1 belum ditutup');
    expect(find.byKey(const ValueKey('satu-tier-per-hari')), findsNothing);
    await t.tap(find.text('Mulai Tier 2'));
    await tenang(t);
    await t.enterText(find.byType(TextField).first, '12400');
    await tenang(t);
    await kirimForm(t);
    final h = await headerLokal(t);
    expect([for (final x in h) x['tier']], ['Tier 1', 'Tier 2']);
    expect(find.text('Mulai Tier 1'), findsNothing);
    expect(find.text('Mulai Tier 2'), findsNothing, reason: 'tiap Tier sekali per hari');
    expect(t.takeException(), isNull);
  });

  testWidgets('(e) KM pulang: km akhir <= km awal ditolak; km akhir lebih besar menutup Tier itu saja', (t) async {
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    await t.tap(find.text('Isi KM pulang').first);
    await tenang(t);
    await t.enterText(find.byType(TextField).first, '12000');
    await tenang(t);
    await t.tap(find.text('Simpan KM akhir & tutup Tier').last);
    await tenang(t);
    expect(find.text('KM akhir harus lebih besar dari KM awal'), findsOneWidget);
    expect(find.textContaining('· Ditutup'), findsNothing);
    await t.enterText(find.byType(TextField).first, '12500');
    await tenang(t);
    await t.tap(find.text('Simpan KM akhir & tutup Tier').last);
    await tenang(t);
    expect(find.textContaining('· Ditutup'), findsOneWidget);
    final h = await headerLokal(t);
    expect([for (final x in h) [x['tier'], x['ditutup'] == true]], [['Tier 1', true]]);
    expect(t.takeException(), isNull);
  });

  testWidgets('(f) tanpa sinyal: km awal tetap tersimpan di HP dan kartu tampil', (t) async {
    server.putus = true;
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    expect(find.textContaining('· Berjalan'), findsOneWidget);
    final h = await headerLokal(t);
    expect([h.length, h.first['kmAwal']], [1, 12340]);
    expect(t.takeException(), isNull);
  });

  testWidgets('(g) header lama tanpa Tier (server) tampil sebagai "Tanpa Tier (laporan lama)"', (t) async {
    server.headers.add({'headerId': 'srv-lama', 'kodeHeader': 'IJR-0', 'tier': '', 'kmAwal': 1000, 'kmAkhir': null, 'kendala': '', 'revision': 1, 'ditutup': false});
    await buka(t);
    expect(find.text('Tanpa Tier (laporan lama)'), findsOneWidget);
    expect(find.text('Daftar Tiang'), findsNothing);
    expect(t.takeException(), isNull);
  });
  testWidgets('(h) tanpa luapan di 360 px: keadaan kosong, satu kartu Tier, dan Tier ditutup', (t) async {
    await buka(t);
    expect(t.takeException(), isNull, reason: 'keadaan kosong');
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    expect(t.takeException(), isNull, reason: 'satu kartu Tier');
    await isiKmPulang(t, '12500');
    expect(t.takeException(), isNull, reason: 'Tier ditutup');
  });

  // ---------- H5: ikon peta membuka Inspeksi Tiang untuk Tier header itu (tanpa alur km lama) ----------

  /// Ketuk ikon peta (Daftar Tiang) pertama di layar induk.
  Future<void> bukaDaftarTiang(WidgetTester t) async {
    await t.tap(find.byIcon(Icons.add_location_alt_outlined).first);
    await tenang(t);
  }

  testWidgets('H5 (a) ikon peta membuka Inspeksi Tiang Tier itu; tidak ada alur km / pilih Tier di dalamnya', (t) async {
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    await bukaDaftarTiang(t);
    expect(find.text('Inspeksi Tiang · Tier 1'), findsOneWidget);
    expect(find.text('Km Akhir'), findsNothing);
    expect(find.text('KM awal belum diisi'), findsNothing);
    expect(find.textContaining('PLS0001'), findsWidgets);
    expect(t.takeException(), isNull);
  });

  testWidgets('H5 (a2) jalur gagal dimuat (server 500): tampil galat + Coba lagi, bukan loader tanpa akhir; Coba lagi berhasil memuat daftar', (t) async {
    server.jalurGagal = true;
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    await bukaDaftarTiang(t);
    // tiang gagal diunduh dan belum ada simpanan di HP (5 Des 2026): pesan "belum ada di HP" + Coba lagi (tanpa kata "Jalur")
    expect(find.text('Data tiang belum ada di HP. Sambungkan internet sekali untuk mengunduh.'), findsOneWidget);
    expect(find.text('Coba lagi'), findsOneWidget);
    expect(find.textContaining('PLS0001'), findsNothing);
    server.jalurGagal = false;
    await t.tap(find.text('Coba lagi'));
    await tenang(t);
    expect(find.textContaining('PLS0001'), findsWidgets);
    expect(t.takeException(), isNull);
  });

  testWidgets('H5 (b) ketuk tiang Tier 1 membuka Papan Periksa', (t) async {
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    await bukaDaftarTiang(t);
    await t.tap(find.textContaining('PLS0001').first);
    await tenang(t);
    await t.tap(find.text('Tier 1 · Visual'));
    await tenang(t);
    expect(find.byType(PapanPeriksaScreen), findsOneWidget);
    expect(t.takeException(), isNull);
  });

  testWidgets('H5 (c) ketuk tiang Tier 2 membuka Papan Suhu', (t) async {
    server.headers.add({'headerId': 'srv-t2', 'kodeHeader': 'IJR-T2', 'tier': 'Tier 2', 'kmAwal': 5000, 'kmAkhir': null, 'kendala': '', 'revision': 1, 'ditutup': false});
    await buka(t);
    await bukaDaftarTiang(t);
    await t.tap(find.textContaining('PLS0001').first);
    await tenang(t);
    await t.tap(find.text('Tier 2 · ThermoVision'));
    await tenang(t);
    expect(find.byType(PapanSuhuScreen), findsOneWidget);
    expect(find.textContaining('Data Tiang hanya di Inspeksi Tier 1'), findsNothing);
    expect(t.takeException(), isNull);
  });

  testWidgets('H5 (d) dua Tier berjalan: ikon peta meminta pilih Tier dulu (lembar "Daftar tiang Tier mana?")', (t) async {
    server.headers.add({'headerId': 'srv-t1', 'kodeHeader': 'IJR-T1', 'tier': 'Tier 1', 'kmAwal': 1000, 'kmAkhir': null, 'kendala': '', 'revision': 1, 'ditutup': false});
    server.headers.add({'headerId': 'srv-t2', 'kodeHeader': 'IJR-T2', 'tier': 'Tier 2', 'kmAwal': 5000, 'kmAkhir': null, 'kendala': '', 'revision': 1, 'ditutup': false});
    await buka(t);
    await bukaDaftarTiang(t);
    expect(find.text('Daftar tiang Tier mana?'), findsOneWidget);
    expect(find.text('Tier 1'), findsWidgets);
    expect(find.text('Tier 2'), findsWidgets);
    expect(t.takeException(), isNull);
  });

  testWidgets('H5 (gerbang) header Tier ada di server tanpa km awal: kartu "KM awal belum diisi", daftar tiang tidak tampil', (t) async {
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    server.headers.first['kmAwal'] = null;
    await bukaDaftarTiang(t);
    expect(find.text('KM awal belum diisi'), findsOneWidget);
    expect(find.text('Isi KM awal di kartu utama Inspeksi Jaringan dulu.'), findsOneWidget);
    expect(find.textContaining('PLS0001'), findsNothing);
    expect(find.text('Kembali'), findsOneWidget);
    expect(t.takeException(), isNull);
  });

  testWidgets('H11 (b) km awal masih antre (header belum sampai server): daftar tetap tampil + spanduk, tidak digerbang', (t) async {
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    server.harianKosong = true;
    await bukaDaftarTiang(t);
    expect(find.text('KM awal belum diisi'), findsNothing);
    expect(find.text('KM awal menunggu dikirim; data tiang akan menunggu di antrean'), findsOneWidget);
    expect(find.textContaining('PLS0001'), findsWidgets);
    expect(t.takeException(), isNull);
  });

  testWidgets('H7 tab Peta memuat tiang terverifikasi (hijau) dan menunggu verifikasi (orange); tanpa koordinat dihitung; tab Daftar kembali', (t) async {
    server.tiang[0]
      ..['lat'] = -3.0
      ..['lng'] = 106.0;
    server.tiang.add({'tiangId': 'T2', 'nama': 'TP-2', 'nomorTiang': 'PLS0002', 'statusVerifikasi': 'DATA_AWAL', 'lat': -3.001, 'lng': 106.001, 'sirkuit': [{'penyulang': 'PLG1', 'sectionId': 'S1'}]});
    server.tiang.add({'tiangId': 'T3', 'nama': 'TP-3', 'nomorTiang': 'PLS0003', 'statusVerifikasi': 'TERVERIFIKASI', 'sirkuit': [{'penyulang': 'PLG1', 'sectionId': 'S1'}]});
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    await bukaDaftarTiang(t);
    expect(t.takeException(), isNull, reason: 'H7 setelah buka daftar');
    await t.tap(find.widgetWithText(Tab, 'Peta'));
    await tenang(t);
    expect(t.takeException(), isNull, reason: 'H7 setelah tab Peta');
    expect(find.text('Biru = posisi Anda'), findsOneWidget);
    expect(find.text('1 tiang tanpa koordinat tidak tampil'), findsOneWidget);
    final tepi = [for (final c in t.widgetList<CircleLayer>(find.byType(CircleLayer))) ...c.circles];
    expect(tepi.where((c) => c.color == const Color(0xFFEA7A0B)), hasLength(1), reason: 'PLS0002 menunggu verifikasi = orange');
    // 5 Des 2026: T5 (PLS0005, terverifikasi, berkoordinat) ikut dalam fake, jadi dua pin hijau
    expect(tepi.where((c) => c.color == AppColors.success600), hasLength(2), reason: 'PLS0001 dan PLS0005 terverifikasi = hijau');
    await t.tap(find.widgetWithText(Tab, 'Daftar'));
    await tenang(t);
    expect(find.textContaining('PLS0001'), findsWidgets);
    expect(t.takeException(), isNull);
  });

  // ---------- H8: ketuk tiang nyata (terverifikasi dan belum) lewat InsJarScreen ----------

  testWidgets('H8 (a) tiang terverifikasi: Papan Periksa terbuka tanpa kunci Data Tiang', (t) async {
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    await bukaDaftarTiang(t);
    await t.tap(find.textContaining('PLS0001').first);
    await tenang(t);
    await t.tap(find.text('Tier 1 · Visual'));
    await tenang(t);
    expect(find.byType(PapanPeriksaScreen), findsOneWidget);
    expect(find.text('Papan Periksa terkunci sampai Data Tiang diisi.'), findsNothing);
    expect(find.text('Isi Data Tiang'), findsNothing);
    expect(t.takeException(), isNull);
  });

  testWidgets('H11 (d) tiang DATA_AWAL (menunggu verifikasi, aturan v19): Papan Periksa TERBUKA, tidak terkunci', (t) async {
    server.tiang[0]['statusVerifikasi'] = 'DATA_AWAL';
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    await bukaDaftarTiang(t);
    await t.tap(find.textContaining('PLS0001').first);
    await tenang(t);
    await t.tap(find.text('Tier 1 · Visual'));
    await tenang(t);
    expect(find.byType(PapanPeriksaScreen), findsOneWidget);
    expect(find.text('Papan Periksa terkunci sampai Data Tiang diisi.'), findsNothing);
    expect(t.takeException(), isNull);
  });

  testWidgets('H8 (b) tiang belum ada data (BELUM): tetap bisa masuk; Data Tiang terbuka, Data Inspeksi terkunci; "Isi Data Tiang" membuka form', (t) async {
    // BELUM = tanpa data (papanTerbuka false). DATA_AWAL dibuka papannya menurut kode (lihat pertanyaan H8).
    server.tiang[0]['statusVerifikasi'] = 'BELUM';
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    await bukaDaftarTiang(t);
    await t.tap(find.textContaining('PLS0001').first);
    await tenang(t);
    await t.tap(find.text('Tier 1 · Visual'));
    await tenang(t);
    expect(find.byType(PapanPeriksaScreen), findsOneWidget);
    // 11 Des 2026: tiang belum terverifikasi = kartu 1 Foto & Titik Tiang (2 foto + GPS), Data Inspeksi (nomor 2) terkunci sampai foto diambil
    expect(find.text('Foto & Titik Tiang'), findsOneWidget);
    expect(t.takeException(), isNull);
  });

  testWidgets('6 Des 2026: tiang tanpa data awal / penyulang tetap bisa dimasuki Tier 1; Data Inspeksi terkunci sampai Data Tiang terisi', (t) async {
    server.tiang[0]['statusVerifikasi'] = 'BELUM';
    server.tiang[0]['sirkuit'] = <dynamic>[];
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    await bukaDaftarTiang(t);
    await t.tap(find.textContaining('PLS0001').first);
    await tenang(t);
    expect(find.textContaining('belum punya data awal'), findsOneWidget);
    await t.tap(find.byKey(const ValueKey('masuk-tanpa-data-awal')));
    await tenang(t);
    expect(find.byType(PapanPeriksaScreen), findsOneWidget);
    expect(find.text('Foto & Titik Tiang'), findsOneWidget);
    expect(t.takeException(), isNull);
  });

  testWidgets('H8 (c) tiang belum ada data di Tier 2: Papan Suhu terbuka; aturan Data Tiang tetap (hanya dicatat)', (t) async {
    server.tiang[0]['statusVerifikasi'] = 'BELUM';
    server.headers.add({'headerId': 'srv-t2', 'kodeHeader': 'IJR-T2', 'tier': 'Tier 2', 'kmAwal': 5000, 'kmAkhir': null, 'kendala': '', 'revision': 1, 'ditutup': false});
    await buka(t);
    await bukaDaftarTiang(t);
    await t.tap(find.textContaining('PLS0001').first);
    await tenang(t);
    await t.tap(find.text('Tier 2 · ThermoVision'));
    await tenang(t);
    expect(find.byType(PapanSuhuScreen), findsOneWidget);
    expect(t.takeException(), isNull);
  });

  testWidgets('H5 (e) Inspeksi Tiang tanpa luapan di 360 px (kartu Tier + daftar)', (t) async {
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    await bukaDaftarTiang(t);
    expect(find.text('Inspeksi Tiang · Tier 1'), findsOneWidget);
    expect(t.takeException(), isNull);
  });

  // ---------- 1.0.99: daftar tiang per PENYULANG (satu pilihan "Penyulang", tanpa "Jalur") ----------

  /// Buka dropdown Penyulang di layar Inspeksi Tiang (setelah ikon peta ditekan).
  Future<void> bukaDropdownPenyulang(WidgetTester t) async {
    await t.tap(find.byType(DropdownButtonFormField<String>));
    await tenang(t);
  }

  testWidgets('P (a) pemilih "Penyulang" berisi dua penyulang dari server; tidak ada teks "Jalur" di layar', (t) async {
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    await bukaDaftarTiang(t);
    expect(find.text('Penyulang'), findsOneWidget);
    expect(find.textContaining('Jalur'), findsNothing);
    await bukaDropdownPenyulang(t);
    expect(find.text('PLG1 · 2 tiang'), findsWidgets);
    expect(find.text('PLG2 · 1 tiang'), findsOneWidget);
    expect(t.takeException(), isNull);
  });

  testWidgets('P (b) pilihan awal "Semua" (v29): semua tiang tampil, termasuk tiang penyulang lain', (t) async {
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    await bukaDaftarTiang(t);
    expect(find.text('Semua (2 tiang)'), findsOneWidget);
    expect(find.textContaining('PLS0001'), findsWidgets);
    expect(find.textContaining('PLS0005'), findsWidgets);
    expect(t.takeException(), isNull);
  });

  testWidgets('P (c) memilih PLG2 memuat tiang PLG2 saja', (t) async {
    server.tiang.add({'tiangId': 'T9', 'nama': 'TP-9', 'nomorTiang': 'PLS0009', 'statusVerifikasi': 'TERVERIFIKASI', 'sirkuit': [{'penyulang': 'PLG2', 'sectionId': 'S2'}]});
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    await bukaDaftarTiang(t);
    await bukaDropdownPenyulang(t);
    await t.tap(find.text('PLG2 · 2 tiang'));
    await tenang(t);
    expect(find.textContaining('PLS0009'), findsWidgets);
    expect(find.textContaining('PLS0005'), findsWidgets);
    expect(find.textContaining('PLS0001'), findsNothing);
    expect(t.takeException(), isNull);
  });

  testWidgets('P (d) tanpa tiang sama sekali: "Belum ada tiang." (Semua)', (t) async {
    // rilis 1.0.99 punya pesan "penyulang tanpa tiang"; sejak data HP (5 Des 2026) penyulang selalu punya tiang
    server.tiang.clear();
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    await bukaDaftarTiang(t);
    expect(find.text('Belum ada tiang.'), findsOneWidget);
    expect(find.textContaining('PLS0001'), findsNothing);
    expect(t.takeException(), isNull);
  });

  testWidgets('P (f) layar penyulang tanpa luapan di 360 px, dropdown terbuka', (t) async {
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    await bukaDaftarTiang(t);
    await bukaDropdownPenyulang(t);
    expect(t.takeException(), isNull);
  });

  testWidgets('P (g) server lama (tanpa kunci penyulang): penyulang dari cadangan getPilihanTiang.jaringan', (t) async {
    server.penyulangLama = true;
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    await bukaDaftarTiang(t);
    // nama dari cadangan (tanpa jumlah): dropdown dan kepala kartu penyulang sama-sama menampilkan PLG1
    expect(find.text('PLG1'), findsWidgets);
    expect(find.textContaining('PLS0001'), findsWidgets);
    expect(t.takeException(), isNull);
  });

  // ---------- 1.0.99 (J4): satu pintu inspeksi; kartu Tier tanpa input penyulang / temuan manual ----------

  testWidgets('J4 (a) (diubah 6 Des 2026) angka Penyulang / Temuan / Total Tiang bisa diketuk: tiga layar BACA SAJA berbeda, bukan Rincian lama / form', (t) async {
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    expect(find.text('Penyulang'), findsOneWidget);
    expect(find.text('Temuan'), findsOneWidget);
    await t.tap(find.text('Penyulang'));
    await tenang(t);
    expect(find.text('Penyulang · Tier 1'), findsOneWidget, reason: 'kartu per penyulang');
    expect(find.byKey(const ValueKey('rincian-penyulang')), findsOneWidget);
    await t.tap(find.byTooltip('Kembali').last);
    await tenang(t);
    await t.tap(find.text('Temuan'));
    await tenang(t);
    expect(find.text('Temuan · Tier 1'), findsOneWidget, reason: 'temuan per jenis');
    expect(find.byKey(const ValueKey('rincian-temuan')), findsOneWidget);
    expect(find.byKey(const ValueKey('rincian-penyulang')), findsNothing, reason: 'beda dengan summary penyulang');
    await t.tap(find.byTooltip('Kembali').last);
    await tenang(t);
    await t.tap(find.text('Total Tiang'));
    await tenang(t);
    expect(find.text('Data terisi hari ini'), findsOneWidget);
    expect(find.text('Rincian'), findsNothing);
    expect(find.text('Simpan'), findsNothing);
    await t.tap(find.byTooltip('Kembali').last);
    await tenang(t);
    expect(find.text('Laporan Utama'), findsOneWidget);
    expect(t.takeException(), isNull);
  });

  testWidgets('J4 (b) tidak ada "Tambah penyulang" maupun tombol "Tambah temuan" di mana pun', (t) async {
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    expect(find.text('Tambah penyulang'), findsNothing);
    expect(find.byTooltip('Tambah temuan'), findsNothing);
    expect(t.takeException(), isNull);
  });

  testWidgets('J4 (c) tidak ada tombol Kembali di halaman utama (tidak ada halaman anak)', (t) async {
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    expect(find.byIcon(Icons.arrow_back_rounded), findsNothing);
    expect(t.takeException(), isNull);
  });

  testWidgets('J4 (d) kartu Tier menampilkan angka Penyulang, Temuan, dan Total Tiang', (t) async {
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    expect(find.text('Penyulang'), findsOneWidget);
    expect(find.text('Temuan'), findsOneWidget);
    expect(find.text('Total Tiang'), findsOneWidget);
    expect(t.takeException(), isNull);
  });

  testWidgets('J4 (e) kartu Tier tanpa luapan di 360 px, dengan tombol Daftar Tiang dan Isi KM pulang', (t) async {
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    expect(find.text('Isi KM pulang'), findsOneWidget);
    expect(find.text('Daftar Tiang'), findsOneWidget);
    expect(t.takeException(), isNull);
  });
  // ---------- 5 Des 2026 (L3): daftar tiang offline-first, pilihan "Semua", peta semua titik, perbarui data tiang ----------

  testWidgets('L3 (a) layar dibuka: pilihan "Semua (N tiang)" terpilih, semua tiang tampil termasuk yang tanpa penyulang, tanpa luapan 360 px', (t) async {
    server.tiang.add({'tiangId': 'T4', 'nama': 'TP-4', 'nomorTiang': 'PLS0004', 'statusVerifikasi': 'DATA_AWAL', 'sirkuit': []});
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    await bukaDaftarTiang(t);
    expect(find.text('Semua (3 tiang)'), findsOneWidget);
    expect(find.textContaining('PLS0001'), findsWidgets);
    expect(find.textContaining('PLS0004'), findsWidgets, reason: 'tiang tanpa penyulang tetap tampil');
    expect(t.takeException(), isNull);
  });

  testWidgets('L3 (b) memilih penyulang menyaring; kembali ke "Semua" menampilkan semua', (t) async {
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    await bukaDaftarTiang(t);
    await bukaDropdownPenyulang(t);
    await t.tap(find.text('PLG2 · 1 tiang'));
    await tenang(t);
    expect(find.textContaining('PLS0005'), findsWidgets);
    expect(find.textContaining('PLS0001'), findsNothing);
    await bukaDropdownPenyulang(t);
    await t.tap(find.text('Semua (2 tiang)').last);
    await tenang(t);
    expect(find.textContaining('PLS0001'), findsWidgets);
    expect(find.textContaining('PLS0005'), findsWidgets);
    expect(t.takeException(), isNull);
  });

  testWidgets('L3 (c) offline: simpanan HP ada + server putus = daftar tampil dari HP, tanpa loader abadi', (t) async {
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    await bukaDaftarTiang(t);
    await tenang(t);
    expect(find.textContaining('PLS0001'), findsWidgets);
    // server tanpa sinyal saat diperbarui: simpanan HP tetap tampil, tanpa loader dan tanpa pesan "belum ada"
    server.semuaPutus = true;
    await t.tap(find.byTooltip('Perbarui data tiang'));
    await tenang(t);
    expect(find.text('Tidak ada sinyal, memakai data di HP.'), findsOneWidget);
    expect(find.textContaining('PLS0001'), findsWidgets);
    // daftar tampil (bukan loader): tombol segarkan di header selalu memuat ikon SisiLoader, jadi yang diuji daftarnya
    expect(find.text('Data tiang belum ada di HP. Sambungkan internet sekali untuk mengunduh.'), findsNothing);
    expect(t.takeException(), isNull);
  });

  testWidgets('L3 (d) tanpa simpanan dan server putus: "Data tiang belum ada di HP..." + Coba lagi, lalu Coba lagi memuat', (t) async {
    server.semuaPutus = true;
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    await bukaDaftarTiang(t);
    expect(find.text('Data tiang belum ada di HP. Sambungkan internet sekali untuk mengunduh.'), findsOneWidget);
    expect(find.text('Coba lagi'), findsOneWidget);
    server.semuaPutus = false;
    await t.tap(find.text('Coba lagi'));
    await tenang(t);
    expect(find.textContaining('PLS0001'), findsWidgets);
    expect(t.takeException(), isNull);
  });

  testWidgets('L3 (e) tab Peta memuat semua titik berkoordinat walau penyulang dipilih (dua tiang berkoordinat)', (t) async {
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    await bukaDaftarTiang(t);
    await bukaDropdownPenyulang(t);
    await t.tap(find.text('PLG2 · 1 tiang'));
    await tenang(t);
    await t.tap(find.text('Peta'));
    await tenang(t);
    // T5 saja yang berkoordinat di dalam fake (T1 tanpa koordinat)
    expect(t.widget<CircleLayer>(find.byType(CircleLayer)).circles.length, 1);
    expect(find.text('1 tiang berkoordinat'), findsOneWidget);
    expect(find.text('Biru = posisi Anda'), findsOneWidget);
    expect(t.takeException(), isNull);
  });

  testWidgets('L3 (f) tombol "Perbarui data tiang" memanggil tanpa versi dan melapor SnackBar', (t) async {
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    await bukaDaftarTiang(t);
    await tenang(t);
    await t.tap(find.byTooltip('Perbarui data tiang'));
    await tenang(t);
    expect(server.kirim('getTiangInspeksi').last['semua'], true);
    expect(server.kirim('getTiangInspeksi').last.containsKey('versi'), isFalse);
    expect(find.text('Data tiang diperbarui (2 tiang)'), findsOneWidget);
    expect(t.takeException(), isNull);
  });

  testWidgets('R4 (a) kartu ringkasan ada lagi (6 Des 2026) dan bisa diketuk ke layar baca saja; cari dan penyulang satu baris', (t) async {
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    await bukaDaftarTiang(t);
    await tenang(t);
    expect(find.byKey(const ValueKey('kartu-ringkasan')), findsOneWidget);
    await t.tap(find.byKey(const ValueKey('kartu-ringkasan')));
    await tenang(t);
    expect(find.text('Data terisi hari ini'), findsOneWidget);
    expect(find.text('Belum ada tiang yang diisi hari ini.'), findsOneWidget);
    expect(find.text('Simpan'), findsNothing, reason: 'baca saja');
    await t.tap(find.byTooltip('Kembali').last);
    await tenang(t);
    final cari = t.getRect(find.widgetWithText(TextField, 'Cari tiang'));
    final pilih = t.getRect(find.byType(DropdownButtonFormField<String>));
    expect((cari.center.dy - pilih.center.dy).abs(), lessThan(8), reason: 'satu baris');
    expect(t.takeException(), isNull);
  });

  testWidgets('R4 (b) kolom cari menyaring daftar menurut nomor tiang, hapus mengembalikan semua', (t) async {
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    await bukaDaftarTiang(t);
    await tenang(t);
    expect(find.textContaining('PLS0001'), findsWidgets);
    await t.enterText(find.widgetWithText(TextField, 'Cari tiang'), 'pls0005');
    await t.pump();
    expect(find.textContaining('PLS0005'), findsWidgets);
    expect(find.textContaining('PLS0001'), findsNothing);
    await t.enterText(find.widgetWithText(TextField, 'Cari tiang'), 'zzz');
    await t.pump();
    expect(find.text('Tidak ada tiang yang cocok.'), findsOneWidget);
    await t.tap(find.byTooltip('Hapus pencarian'));
    await t.pump();
    expect(find.textContaining('PLS0001'), findsWidgets);
    expect(t.takeException(), isNull);
  });

  testWidgets('R4 (c) tiang belum terverifikasi dikelompokkan 3 huruf nomor tiang (PLS), terverifikasi per penyulang', (t) async {
    server.tiang.add({'tiangId': 'T4', 'nama': 'TP-4', 'nomorTiang': 'PLS0004', 'statusVerifikasi': 'DATA_AWAL', 'sirkuit': []});
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    await bukaDaftarTiang(t);
    await tenang(t);
    await bukaDropdownPenyulang(t);
    expect(find.text('PLS · 1 tiang'), findsOneWidget);
    expect(find.text('PLG1 · 2 tiang'), findsOneWidget);
    expect(t.takeException(), isNull);
  });

  testWidgets('R4 (d) layar 360x640: daftar tiang (di bawah tab) memakai paling sedikit 55% tinggi layar', (t) async {
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    t.view.physicalSize = const Size(360 * 3, 640 * 3);
    await bukaDaftarTiang(t);
    await tenang(t);
    final area = t.getRect(find.byType(TabBarView));
    expect(area.height / 640, greaterThanOrEqualTo(.55), reason: 'tinggi daftar ${area.height} dari 640');
    expect(t.takeException(), isNull);
  });

  testWidgets('R5 saringan status: chip dengan jumlah, Perlu verifikasi menyaring, Tutup semua / Buka semua', (t) async {
    server.tiang.add({'tiangId': 'T4', 'nama': 'TP-4', 'nomorTiang': 'PLS0004', 'statusVerifikasi': 'DATA_AWAL', 'sirkuit': []});
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    await bukaDaftarTiang(t);
    await tenang(t);
    expect(find.text('Semua (3)'), findsOneWidget);
    expect(find.text('Belum diinspeksi (3)'), findsOneWidget);
    expect(find.text('Perlu verifikasi (1)'), findsOneWidget);
    expect(find.text('Tertahan di HP (0)'), findsNothing);
    await t.ensureVisible(find.byKey(const ValueKey('saring-verifikasi')));
    await t.pump();
    await t.tap(find.byKey(const ValueKey('saring-verifikasi')));
    await t.pump();
    expect(find.textContaining('PLS0004'), findsWidgets);
    expect(find.textContaining('PLS0001'), findsNothing);
    await t.ensureVisible(find.byKey(const ValueKey('saring-semua')));
    await t.pump();
    await t.tap(find.byKey(const ValueKey('saring-semua')));
    await t.pump();
    expect(find.textContaining('PLS0001'), findsWidgets);
    await t.ensureVisible(find.text('Tutup semua'));
    await t.pump();
    await t.tap(find.text('Tutup semua'));
    await t.pump();
    expect(find.textContaining('PLS0001'), findsNothing);
    expect(find.text('PLG1'), findsOneWidget, reason: 'kepala kelompok tetap tampil');
    await t.ensureVisible(find.text('Buka semua'));
    await t.pump();
    await t.tap(find.text('Buka semua'));
    await t.pump();
    expect(find.textContaining('PLS0001'), findsWidgets);
    expect(t.takeException(), isNull);
  });

  testWidgets('R5 S19: tombol "Tiang tidak ada di daftar" ada di akhir daftar untuk petugas inspeksi dan membuka form tiang baru', (t) async {
    await buka(t);
    await mulai(t, tier: 'Tier 1', km: '12340');
    await kirimForm(t);
    await bukaDaftarTiang(t);
    await tenang(t);
    final tombol = find.byKey(const ValueKey('tiang-baru'));
    await t.ensureVisible(tombol);
    await t.pump();
    expect(find.text('＋ Tiang tidak ada di daftar'), findsOneWidget);
    await t.tap(tombol);
    await tenang(t);
    expect(find.text('Kirim Data Awal'), findsWidgets, reason: 'form Data Tiang mode petugas terbuka');
    expect(t.takeException(), isNull);
  });
}
