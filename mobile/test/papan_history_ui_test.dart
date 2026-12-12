import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:flutter/services.dart';
import 'package:sisi_row/core/api_client.dart';
import 'package:sisi_row/core/sesi.dart';
import 'package:sisi_row/features/hartek/hartek_store.dart' show GudangHartek;
import 'package:sisi_row/features/inspeksi_tiang/data_tiang_model.dart' show KomponenCek;
import 'package:sisi_row/features/inspeksi_tiang/history_tiang_kartu.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_api.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_model.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_periksa_screen.dart';
import 'package:sisi_row/features/tiang/draf_tiang.dart';
import 'package:sisi_row/features/tiang/tiang_api.dart';
import 'package:sisi_row/features/tiang/tiang_model.dart';
import 'package:sisi_row/features/tiang/tiang_repository.dart';
import 'package:sisi_row/features/tiang/tiket_tiang.dart';

// 11 Des 2026: kartu 1 History Tiang / Foto & Titik, kartu 2 Data Tiang (Sama / Tidak sama), kartu Data Inspeksi bernomor 3 / 2 dan terkunci
// sampai syarat awal terpenuhi; kiriman antrean membawa foto terbaru + usulan.

final _sesi = Sesi(
  token: 't',
  profil: const {'userId': 'u1', 'username': 'ij01', 'role': 'PETUGAS', 'jenisTim': 'INSPEKSI_JARINGAN', 'timId': 'tim1', 'timNama': 'INSPEKSI 01'},
  menu: const [
    {'kode': 'OPS_INSJAR_INPUT', 'aksi': 'UBAH'}
  ],
  offlineSampai: DateTime(2030),
);

class _Gudang implements GudangHartek {
  @override
  dynamic noSuchMethod(Invocation i) => throw UnimplementedError('${i.memberName}');
}

class _RepoPalsu extends TiangRepository {
  // ignore: use_super_parameters
  _RepoPalsu(TiangApi api) : super(api, draf: DrafTiang(_Gudang(), api));

  @override
  Future<List<int>> foto(Sesi s, String tiangId, String slot) async => base64Decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==');
}

class _ApiPalsu extends PapanApi {
  _ApiPalsu() : super(ApiClient(), _sesi);
  final List<Map<String, dynamic>> antre = [];

  @override
  Future<IsianTersimpan?> isianTersimpan(String tiangId, String penyulang, {String tier = 'Tier 1'}) async => null;
  @override
  Future<List<TemuanTerbuka>> terbuka(List<String> tiangIds) async => const [];
  @override
  Future<Map<String, dynamic>> simpanAntre(Map<String, dynamic> data, List<Map<String, dynamic>> foto) async {
    antre.add(data);
    return {'antre': true};
  }
}

MasterPapan _master() => MasterPapan({
      'checklist': [
        {'itemId': '01', 'kelompok': 'Isolator', 'label': 'Isolator Fasa R', 'fasa': 'R', 'fasaNama': 'Jalan', 'tier': '1'},
        {'itemId': '08', 'kelompok': 'ROW', 'label': 'ROW Antar Gawang', 'tier': '1', 'dipakaiBersama': true},
      ],
      'jenisTemuan': [
        {'jenisTemuanId': 'j1', 'nama': 'Isolator Pecah', 'kelompok': 'Isolator', 'tier': '1', 'pakaiJumlah': true, 'satuan': 'Buah'},
      ],
    });

final _pilihan = PilihanTiang.dariJson({
  'jaringan': [
    {'sectionId': 'sec1', 'penyulang': 'PNY-A', 'section': 'Section 1'},
    {'sectionId': 'sec2', 'penyulang': 'PNY-B', 'section': 'Section B'},
  ],
  'segmen': [
    {'segmenId': 'sg1', 'nama': 'Segmen A', 'penyulang': 'PNY-A', 'sectionId': 'sec1'},
    {'segmenId': 'sg2', 'nama': 'Segmen B', 'penyulang': 'PNY-B', 'sectionId': 'sec2'},
  ],
  'konstruksi': [
    {'konstruksiId': 'k1', 'kode': 'TM-1'},
  ],
  'peralatan': [
    {'peralatanId': 'gsw', 'nama': 'GSW', 'tingkat': 'TIANG'},
    {'peralatanId': 'arr', 'nama': 'Arrester', 'tingkat': 'PENYULANG'},
  ],
});

Map<String, dynamic> _tiangTerverifikasi() => {
      'tiangId': 't1',
      'nama': 'PLS0001',
      'nomorTiang': 'PLS0001.C0001.B0001',
      'statusVerifikasi': 'TERVERIFIKASI',
      'lat': -2.5,
      'lng': 106.4,
      'jenisTiang': 'BETON',
      'ukuranTiang': '12 Meter 200 daN',
      'sisiJalan': 'KANAN',
      'peralatan': ['gsw'],
      'foto': {'TIANG': true, 'KEPALA': true},
      'fotoTiangPada': '2026-12-03T03:00:00.000Z',
      'sirkuit': [
        {
          'sirkuitId': 's1',
          'penyulang': 'PNY-A',
          'posisi': 'ATAS',
          'konstruksiId': 'k1',
          'sectionId': 'sec1',
          'segmenId': 'sg1',
          'indukTiangId': 't0',
          'indukStatus': 'BENAR',
          'peranTitik': 'biasa',
          'switchingKeterangan': 'Tidak ada switching',
          'jenisKabel': 'AAAC',
          'ukuranMm2': 70,
          'peralatan': ['arr']
        }
      ],
    };

late Directory _dir;
late _ApiPalsu _api;

Future<void> _buka(WidgetTester tester, Map<String, dynamic> tiang) async {
  tester.view.physicalSize = const Size(360 * 3, 1800 * 3);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  final tiket = TiketTiang((s) async => (tiket: 'tiket', sampai: DateTime.now().toUtc().add(const Duration(hours: 8))));
  final tiangApi = TiangApi(alamat: () => 'https://contoh.id/sisi-api', tiket: tiket, lama: ApiClient(), client: MockClient((req) async => http.Response(jsonEncode({'ok': true, 'data': {}}), 200)));
  _api = _ApiPalsu();
  await tester.runAsync(() async {
    await tester.pumpWidget(MaterialApp(
      home: PapanPeriksaScreen(
        sesi: _sesi,
        api: _api,
        tiang: Tiang(tiang),
        penyulang: 'PNY-A',
        master: _master(),
        repo: _RepoPalsu(tiangApi),
        pilihan: _pilihan,
      ),
    ));
    await Future<void>.delayed(const Duration(milliseconds: 200));
  });
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 100));
}

Future<void> _gulir(WidgetTester tester, Finder f) async {
  for (var i = 0; i < 60 && f.evaluate().isEmpty; i++) {
    await tester.drag(find.byType(Scrollable).first, const Offset(0, -200));
    await tester.pump();
  }
  await tester.ensureVisible(f.first);
  await tester.pump();
}

Future<void> _pilihDropdown(WidgetTester tester, int blok, String label, String teks) async {
  final dd = find.descendant(of: find.byKey(ValueKey('blok-penyulang-$blok')), matching: find.widgetWithText(DropdownButtonFormField<String>, label));
  await _gulir(tester, dd);
  await tester.tap(dd);
  await tester.pumpAndSettle();
  await tester.tap(find.text(teks).last);
  await tester.pumpAndSettle();
}

void main() {
  setUp(() {
    _dir = Directory.systemTemp.createTempSync('history_ui');
    TestWidgetsFlutterBinding.ensureInitialized();
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(const MethodChannel('plugins.flutter.io/path_provider'), (c) async => _dir.path);
    for (final kanal in const ['flutter.baseflow.com/geolocator_updates', 'flutter.baseflow.com/geolocator']) {
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(MethodChannel(kanal), (c) async => null);
    }
    int n = 0;
    ambilFotoTiangUji = (slot) async {
      final f = File('${_dir.path}/${slot}_${n++}.jpg')..writeAsBytesSync([0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3, 4]);
      return f.path;
    };
  });

  tearDown(() async {
    ambilFotoTiangUji = null;
    await Future<void>.delayed(const Duration(milliseconds: 100));
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(const MethodChannel('plugins.flutter.io/path_provider'), null);
    try {
      _dir.deleteSync(recursive: true);
    } on FileSystemException {
      // dibersihkan OS
    }
  });

  testWidgets('tiang terverifikasi 360 px: kartu 1 History Tiang, 2 Data Tiang, Data Inspeksi bernomor 3 dan terkunci; foto lama punya keterangan tanggal', (tester) async {
    await _buka(tester, _tiangTerverifikasi());
    expect(tester.takeException(), isNull);
    expect(find.text('History Tiang'), findsOneWidget);
    expect(find.text('Foto terbaru 0/2'), findsOneWidget);
    expect(find.text('Data Tiang'), findsOneWidget);
    expect(find.text('6 komponen belum dijawab'), findsOneWidget);
    expect(find.textContaining('Sebelumnya · 3 Des 2026'), findsOneWidget, reason: 'foto tiang lama bertanggal');
    expect(find.textContaining('Sebelumnya · foto asli'), findsOneWidget, reason: 'foto konstruksi belum pernah diganti');
    expect(find.text('Koordinat (data tiang)'), findsOneWidget);
    expect(find.text('-2.500000, 106.400000'), findsOneWidget);
    final kartu = find.byKey(const ValueKey('kartu-data-inspeksi'));
    await _gulir(tester, kartu);
    expect(find.descendant(of: kartu, matching: find.text('3')), findsOneWidget);
    expect(find.textContaining('Terkunci · lengkapi foto dan Data Tiang dulu'), findsOneWidget);
    expect(find.textContaining('Belum lengkap: Foto terbaru'), findsOneWidget, reason: 'bar simpan menyebut yang kurang');
    expect(find.text('ketuk untuk isi'), findsNothing, reason: 'ubin item tidak tampil selama terkunci');
  });

  testWidgets('kartu bisa dilipat dan terbuka secara default', (tester) async {
    await _buka(tester, _tiangTerverifikasi());
    expect(find.text('Koordinat (data tiang)'), findsOneWidget);
    await tester.tap(find.text('History Tiang'));
    await tester.pump();
    expect(find.text('Koordinat (data tiang)'), findsNothing);
    await tester.tap(find.text('History Tiang'));
    await tester.pump();
    expect(find.text('Koordinat (data tiang)'), findsOneWidget);
    expect(find.byKey(const ValueKey('cek-fisik')), findsOneWidget);
    await tester.tap(find.text('Data Tiang'));
    await tester.pump();
    expect(find.byKey(const ValueKey('cek-fisik')), findsNothing);
  });

  testWidgets('foto terbaru dua-duanya + semua komponen Sama membuka Data Inspeksi; simpan membawa foto terbaru tanpa usulan', (tester) async {
    await _buka(tester, _tiangTerverifikasi());
    await tester.tap(find.byKey(const ValueKey('foto-baru-TIANG')));
    await tester.pump();
    expect(find.text('Foto terbaru 1/2'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('foto-baru-KEPALA')));
    await tester.pump();
    expect(find.text('Foto terbaru lengkap'), findsOneWidget);
    for (final k in KomponenCek.values) {
      await _gulir(tester, find.byKey(ValueKey('cek-${k.name}-sama')));
      await tester.tap(find.byKey(ValueKey('cek-${k.name}-sama')));
      await tester.pump();
    }
    expect(find.text('Semua sama'), findsOneWidget);
    await _gulir(tester, find.textContaining('Sisa Baik'));
    expect(find.text('Tier 1 · Visual'), findsOneWidget, reason: 'kartu Data Inspeksi terbuka');
    await tester.tap(find.textContaining('Sisa Baik').first);
    await tester.pump();
    await _gulir(tester, find.textContaining('Sisa Baik'));
    await tester.tap(find.textContaining('Sisa Baik').last);
    await tester.pump();
    final simpan = find.text('Simpan Tier 1');
    await _gulir(tester, simpan);
    await tester.tap(simpan);
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 100)));
    await tester.pump();
    expect(_api.antre, hasLength(1));
    final d = _api.antre.single;
    expect(d['wajibFotoTerbaru'], true);
    expect((d['_fotoBaru'] as Map).keys, containsAll(['TIANG', 'KEPALA']));
    expect(d.containsKey('_usulan'), isFalse, reason: 'semua Sama = tidak ada usulan');
    expect(d.containsKey('_fotoKoordinat'), isFalse, reason: 'titik tiang terverifikasi tidak ditimpa');
    expect(d['tier'], 'Tier 1');
    expect(d['adaPerubahanData'], isNull);
  });

  testWidgets('Tidak sama: dropdown data yang benar + Catatan Perubahan wajib; simpan membawa usulan dengan alasan = catatan', (tester) async {
    await _buka(tester, _tiangTerverifikasi());
    await tester.tap(find.byKey(const ValueKey('foto-baru-TIANG')));
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('foto-baru-KEPALA')));
    await tester.pump();
    for (final k in KomponenCek.values) {
      final beda = k == KomponenCek.sisi;
      final kunci = find.byKey(ValueKey('cek-${k.name}-${beda ? 'beda' : 'sama'}'));
      await _gulir(tester, kunci);
      await tester.tap(kunci);
      await tester.pump();
    }
    expect(find.text('Ada perubahan · menunggu verifikasi admin'), findsOneWidget);
    expect(find.text('Data yang benar'), findsOneWidget);
    expect(find.text('Koordinat (GPS HP, ikut usulan perubahan)'), findsOneWidget, reason: 'koordinat berganti ke GPS HP bila ada perubahan');
    // dropdown Sisi Tiang -> Kiri
    await _gulir(tester, find.text('Sisi Tiang').last);
    await tester.tap(find.widgetWithText(DropdownButtonFormField<String>, 'Sisi Tiang'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Kiri').last);
    await tester.pumpAndSettle();
    // catatan wajib: Data Inspeksi masih terkunci
    expect(find.text('Catatan Perubahan'), findsOneWidget);
    expect(find.textContaining('Terkunci · lengkapi foto dan Data Tiang dulu'), findsOneWidget);
    await tester.enterText(find.descendant(of: find.byKey(const ValueKey('cek-catatan')), matching: find.byType(TextFormField)), 'Sisi tiang di data salah');
    await tester.pump();
    await _gulir(tester, find.textContaining('Sisa Baik'));
    await tester.tap(find.textContaining('Sisa Baik').first);
    await tester.pump();
    await _gulir(tester, find.textContaining('Sisa Baik'));
    await tester.tap(find.textContaining('Sisa Baik').last);
    await tester.pump();
    final simpan = find.text('Simpan Tier 1');
    await _gulir(tester, simpan);
    await tester.tap(simpan);
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 100)));
    await tester.pump();
    expect(_api.antre, hasLength(1), reason: _api.antre.toString());
    final d = _api.antre.single;
    final u = d['_usulan'] as Map<String, dynamic>;
    expect([u['tiangId'], u['alasan'], u['sisiJalan'], u['ukuranTiang']], ['t1', 'Sisi tiang di data salah', 'KIRI', '12 Meter 200 daN']);
    expect(u['koordinat'], '-2.500000, 106.400000', reason: 'GPS HP belum ada di uji: titik tiang dipakai');
    expect(d['adaPerubahanData'], true);
  });

  testWidgets('tiang belum punya data: kartu 1 Foto & Titik Tiang (jumlah penyulang + foto), Data Inspeksi bernomor 2 terkunci sampai penyulang lengkap dan dua foto diambil', (tester) async {
    await _buka(tester, {'tiangId': 't9', 'nama': 'PLS0009', 'lat': -2.5, 'lng': 106.4, 'sirkuit': <Map<String, dynamic>>[]});
    expect(find.text('Foto & Titik Tiang'), findsOneWidget);
    expect(find.text('Belum lengkap · penyulang belum dipilih · Foto 0/2'), findsOneWidget);
    expect(find.text('Jumlah Penyulang yang diinspeksi'), findsOneWidget);
    expect(find.byKey(const ValueKey('bantuan-penyulang')), findsNothing, reason: 'kartu bantuan muncul setelah jumlah dipilih');
    expect(find.text('History Tiang'), findsNothing);
    expect(find.byKey(const ValueKey('foto-lama-TIANG')), findsNothing, reason: 'tanpa pembanding');
    final kartu = find.byKey(const ValueKey('kartu-data-inspeksi'));
    await _gulir(tester, kartu);
    expect(find.descendant(of: kartu, matching: find.text('2')), findsOneWidget);
    expect(find.text('Terkunci · lengkapi penyulang dan foto dulu'), findsOneWidget);
    await _gulir(tester, find.byKey(const ValueKey('foto-baru-TIANG')));
    await tester.tap(find.byKey(const ValueKey('foto-baru-TIANG')));
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('foto-baru-KEPALA')));
    await tester.pump();
    expect(find.text('Belum lengkap · penyulang belum dipilih · Foto 2/2'), findsOneWidget, reason: 'dua foto saja belum cukup');
    expect(find.text('Tier 1 · Visual'), findsNothing, reason: 'gerbang kartu 2 tetap terkunci tanpa penyulang');
    expect(find.textContaining('Belum lengkap: Jumlah penyulang'), findsOneWidget, reason: 'bar menyebut yang kurang');
    // jumlah 1 -> kartu bantuan; section aktif setelah penyulang, segmen setelah section
    await _gulir(tester, find.byKey(const ValueKey('jumlah-penyulang-awal')));
    await tester.tap(find.descendant(of: find.byKey(const ValueKey('jumlah-penyulang-awal')), matching: find.text('1')));
    await tester.pump();
    expect(find.byKey(const ValueKey('bantuan-penyulang')), findsOneWidget);
    expect(find.text('Bantuan Penyulang'), findsOneWidget);
    expect(find.text('Belum lengkap · 1 penyulang · Foto 2/2'), findsOneWidget);
    expect(find.text('Tier 1 · Visual'), findsNothing);
    await _pilihDropdown(tester, 0, 'Penyulang', 'PNY-A');
    await _pilihDropdown(tester, 0, 'Section', 'Section 1');
    expect(find.text('Tier 1 · Visual'), findsNothing, reason: 'segmen belum dipilih');
    await _pilihDropdown(tester, 0, 'Segmen', 'Segmen A');
    expect(find.text('Lengkap · 1 penyulang · Foto 2/2'), findsOneWidget);
    await _gulir(tester, find.text('Tier 1 · Visual'));
    expect(find.text('Tier 1 · Visual'), findsOneWidget);
    // 1 penyulang = otomatis terpilih, section + segmen dari isian kartu 1 (tanpa menunggu server)
    expect(find.textContaining('PNY-A · Section 1'), findsOneWidget);
    await _gulir(tester, find.textContaining('Sisa Baik'));
    await tester.tap(find.textContaining('Sisa Baik').first);
    await tester.pump();
    await _gulir(tester, find.textContaining('Sisa Baik'));
    await tester.tap(find.textContaining('Sisa Baik').last);
    await tester.pump();
    final simpan = find.text('Simpan Tier 1');
    await _gulir(tester, simpan);
    await tester.tap(simpan);
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 100)));
    await tester.pump();
    expect(_api.antre, hasLength(1), reason: _api.antre.toString());
    final d = _api.antre.single;
    expect(d['_penyulangAwal'], [
      {'penyulang': 'PNY-A', 'sectionId': 'sec1', 'segmenId': 'sg1'}
    ]);
    expect([d['penyulang'], d['sectionId'], d['segmen'], d['segmenId']], ['PNY-A', 'sec1', 'Segmen A', 'sg1']);
    expect((d['_fotoBaru'] as Map).keys, containsAll(['TIANG', 'KEPALA']));
    expect(d.containsKey('_usulan'), isFalse);
  });

  testWidgets('tiang belum punya data, 2 penyulang: penyulang tidak boleh kembar, blok belum lengkap merah + Belum lengkap saat dicoba; lengkap = pemilih penyulang Data Inspeksi terisi dari kartu 1', (tester) async {
    await _buka(tester, {'tiangId': 't9', 'nama': 'PLS0009', 'sirkuit': <Map<String, dynamic>>[]});
    await _gulir(tester, find.byKey(const ValueKey('foto-baru-TIANG')));
    await tester.tap(find.byKey(const ValueKey('foto-baru-TIANG')));
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('foto-baru-KEPALA')));
    await tester.pump();
    await _gulir(tester, find.byKey(const ValueKey('jumlah-penyulang-awal')));
    await tester.tap(find.descendant(of: find.byKey(const ValueKey('jumlah-penyulang-awal')), matching: find.text('2')));
    await tester.pump();
    expect(find.byKey(const ValueKey('blok-penyulang-0')), findsOneWidget);
    expect(find.byKey(const ValueKey('blok-penyulang-1')), findsOneWidget);
    expect(find.text('Belum lengkap · 2 penyulang · Foto 2/2'), findsOneWidget);
    await _pilihDropdown(tester, 0, 'Penyulang', 'PNY-A');
    // blok 2: PNY-A sudah dipakai blok 1, tidak ditawarkan
    final dd = find.descendant(of: find.byKey(const ValueKey('blok-penyulang-1')), matching: find.widgetWithText(DropdownButtonFormField<String>, 'Penyulang'));
    await _gulir(tester, dd);
    await tester.tap(dd);
    await tester.pumpAndSettle();
    expect(find.text('PNY-A'), findsOneWidget, reason: 'hanya nilai terpilih blok 1; di menu blok 2 tidak ditawarkan (kembar)');
    expect(find.text('PNY-B'), findsWidgets);
    await tester.tap(find.text('PNY-B').last);
    await tester.pumpAndSettle();
    // belum lengkap + dicoba: border merah + keterangan
    await tester.tap(find.byKey(const ValueKey('kartu-data-inspeksi')));
    await tester.pump();
    expect(find.text('Belum lengkap: Section, Segmen'), findsNWidgets(2));
    await _pilihDropdown(tester, 0, 'Section', 'Section 1');
    await _pilihDropdown(tester, 0, 'Segmen', 'Segmen A');
    expect(find.text('Belum lengkap: Section, Segmen'), findsOneWidget, reason: 'blok 1 lengkap, blok 2 belum');
    await _pilihDropdown(tester, 1, 'Section', 'Section B');
    await _pilihDropdown(tester, 1, 'Segmen', 'Segmen B');
    expect(find.text('Lengkap · 2 penyulang · Foto 2/2'), findsOneWidget);
    await _gulir(tester, find.text('Tier 1 · Visual'));
    // 2 penyulang: daftarPenyulang terisi dari kartu 1, penyulang dipilih di layar (tanpa bawaan)
    expect(find.byType(PemilihPenyulang), findsOneWidget);
    expect(tester.widget<PemilihPenyulang>(find.byType(PemilihPenyulang)).daftar, ['PNY-A', 'PNY-B']);
    expect(find.text('Pilih penyulang yang diinspeksi dulu.'), findsWidgets);
  });

  testWidgets('kartu 1 bisa diminimize: subjudul ringkas tetap tampil, isi (jumlah penyulang) disembunyikan', (tester) async {
    await _buka(tester, {'tiangId': 't9', 'nama': 'PLS0009', 'sirkuit': <Map<String, dynamic>>[]});
    expect(find.text('Jumlah Penyulang yang diinspeksi'), findsOneWidget);
    await tester.tap(find.text('Foto & Titik Tiang'));
    await tester.pump();
    expect(find.text('Jumlah Penyulang yang diinspeksi'), findsNothing);
    expect(find.text('Belum lengkap · penyulang belum dipilih · Foto 0/2'), findsOneWidget);
    await tester.tap(find.text('Foto & Titik Tiang'));
    await tester.pump();
    expect(find.text('Jumlah Penyulang yang diinspeksi'), findsOneWidget);
  });

  testWidgets('tanpa repo / pilihan (uji lama): kartu Data Tiang lama dan Data Inspeksi bernomor 2', (tester) async {
    tester.view.physicalSize = const Size(360 * 3, 1500 * 3);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    await tester.runAsync(() async {
      await tester.pumpWidget(MaterialApp(home: PapanPeriksaScreen(sesi: _sesi, api: _ApiPalsu(), tiang: Tiang(_tiangTerverifikasi()), penyulang: 'PNY-A', master: _master())));
      await Future<void>.delayed(const Duration(milliseconds: 200));
    });
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));
    expect(find.text('History Tiang'), findsNothing);
    expect(find.text('Data Tiang'), findsOneWidget);
    expect(find.text('Simpan Tier 1 (2 belum lengkap)'), findsOneWidget);
  });
}
