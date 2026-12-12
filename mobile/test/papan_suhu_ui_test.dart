import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/core/api_client.dart';
import 'package:sisi_row/core/sesi.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_api.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_model.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_suhu_screen.dart';
import 'package:sisi_row/features/inspeksi_tiang/suhu_model.dart';
import 'package:sisi_row/features/tiang/tiang_model.dart';

final _sesi = Sesi(
  token: 't',
  profil: const {'userId': 'u1', 'username': 'ij01', 'role': 'PETUGAS', 'jenisTim': 'INSPEKSI_JARINGAN', 'timId': 'tim1', 'timNama': 'INSPEKSI 01'},
  menu: const [
    {'kode': 'OPS_INSJAR_INPUT', 'aksi': 'UBAH'}
  ],
  offlineSampai: DateTime(2030),
);

class _ApiPalsu extends PapanApi {
  _ApiPalsu(this.terbukaPalsu) : super(ApiClient(), _sesi);
  final List<TemuanTerbuka> terbukaPalsu;
  @override
  Future<List<TemuanTerbuka>> terbuka(List<String> tiangIds) async => terbukaPalsu;
}

MasterPapan _master() => MasterPapan({
      'checklist': [],
      'jenisTemuan': [],
      'batasSuhu': [
        {'komponen': 'ISOLATOR', 'nama': 'Isolator', 'dtWaspadaC': 10, 'dtKritisC': 25},
        {'komponen': 'ARRESTER', 'nama': 'Arrester', 'perluPeralatan': 'Arrester', 'dtWaspadaC': 10, 'dtKritisC': 25},
        {'komponen': 'SAMBUNGAN', 'nama': 'Sambungan', 'dtWaspadaC': 10, 'dtKritisC': 25},
        {'komponen': 'JOINT', 'nama': 'Joint', 'dtWaspadaC': 10, 'dtKritisC': 25},
      ],
      'jenisSambungan': [],
    });

Future<void> _buka(WidgetTester tester, {List<Tiang> daftar = const [], String induk = ''}) async {
  tester.view.physicalSize = const Size(360 * 3, 1400 * 3);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(MaterialApp(
    home: PapanSuhuScreen(
      sesi: _sesi,
      api: _ApiPalsu(const []),
      tiang: Tiang({'tiangId': 't1', 'nama': 'PLS0001', 'nomorTiang': 'PLS0001', 'statusVerifikasi': 'TERVERIFIKASI', 'sirkuit': [{'sirkuitId': 's1', 'penyulang': 'PNY-A', 'indukTiangId': induk}]}),
      penyulang: 'PNY-A',
      master: _master(),
      daftar: daftar,
    ),
  ));
  await tester.pump();
  await tester.pump();
}

void main() {
  testWidgets('S23: kartu Isolator dengan kotak Fasa R/S/T, dT otomatis, foto termal wajib bila waspada, Arrester lewat tombol aktif', (tester) async {
    await _buka(tester);
    expect(tester.takeException(), isNull);
    expect(find.byKey(const ValueKey('komp-ISOLATOR')), findsOneWidget);
    expect(find.text('Fasa R'), findsOneWidget);
    expect(find.text('Fasa S'), findsOneWidget);
    expect(find.text('Fasa T'), findsOneWidget);
    expect(find.byKey(const ValueKey('komp-ARRESTER')), findsNothing, reason: 'bawaan mati');
    await tester.enterText(find.byKey(const ValueKey('suhu-ISOLATOR-R')), '50');
    await tester.enterText(find.byKey(const ValueKey('suhu-ISOLATOR-S')), '32');
    await tester.enterText(find.byKey(const ValueKey('suhu-ISOLATOR-T')), '30');
    await tester.pump();
    expect(find.text('ΔT +20 °C'), findsOneWidget);
    expect(find.text('Waspada'), findsOneWidget);
    expect(find.byKey(const ValueKey('foto-ISOLATOR-R')), findsOneWidget);
    expect(find.textContaining('foto termal (wajib, waspada)'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('aktif-ARRESTER')));
    await tester.pump();
    expect(find.byKey(const ValueKey('komp-ARRESTER')), findsOneWidget);
    expect(find.text('1/6 titik lengkap'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('S23: Sambungan di tiang = kartu dengan fasa R/S/T + kotak suhu; centang "tidak ada sambungan" hilang; beban terisi', (tester) async {
    await _buka(tester);
    expect(find.byKey(const ValueKey('tanpa-sambungan')), findsOneWidget);
    await tester.ensureVisible(find.byKey(const ValueKey('tambah-sambungan')));
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('tambah-sambungan')));
    await tester.pump();
    expect(find.byKey(const ValueKey('tanpa-sambungan')), findsNothing);
    expect(find.text('Sambungan 1'), findsOneWidget);
    expect(find.text('Jenis *'), findsOneWidget);
    expect(find.text('Fasa yang ada *'), findsOneWidget);
    expect(find.byKey(const ValueKey('suhu-SAMBUNGAN-R')), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('fasa-1-S')));
    await tester.tap(find.byKey(const ValueKey('fasa-1-T')));
    await tester.pump();
    expect(find.byKey(const ValueKey('suhu-SAMBUNGAN-S')), findsNothing);
    expect(find.byKey(const ValueKey('acuan-1')), findsOneWidget, reason: 'satu fasa = acuan konduktor');
    await tester.ensureVisible(find.byKey(const ValueKey('tambah-joint')));
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('tambah-joint')));
    await tester.pump();
    expect(find.text('Joint 1'), findsOneWidget);
    expect(find.text('Gawang dari *'), findsOneWidget);
    expect(find.text('Pilih fasa yang ada sambungannya.'), findsOneWidget);
    await tester.ensureVisible(find.byKey(const ValueKey('beban')));
    await tester.enterText(find.byKey(const ValueKey('beban')), '120');
    await tester.tap(find.byKey(const ValueKey('hapus-samb-2')));
    await tester.pump();
    expect(find.text('Joint 1'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('S23: Joint memakai dropdown Gawang "hulu → ini" / "ini → hilir" dari daftar tiang jalur', (tester) async {
    Tiang n(String id, String nomor, String induk) => Tiang({'tiangId': id, 'nama': nomor, 'nomorTiang': nomor, 'statusVerifikasi': 'TERVERIFIKASI', 'sirkuit': [{'sirkuitId': 's$id', 'penyulang': 'PNY-A', 'indukTiangId': induk}]});
    await _buka(tester, induk: 'h', daftar: [n('h', 'B0070', ''), n('b', 'B0072', 't1')]);
    await tester.ensureVisible(find.byKey(const ValueKey('tambah-joint')));
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('tambah-joint')));
    await tester.pump();
    expect(find.byKey(const ValueKey('gawang-1')), findsOneWidget);
    expect(find.text('Gawang dari *'), findsNothing);
    await tester.ensureVisible(find.byKey(const ValueKey('gawang-1')));
    await tester.tap(find.byKey(const ValueKey('gawang-1')));
    await tester.pumpAndSettle();
    expect(find.text('B0070 → PLS0001'), findsWidgets);
    expect(find.text('PLS0001 → B0072'), findsWidgets);
    await tester.tap(find.text('PLS0001 → B0072').last);
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });

  test('S11 Tier 2: muatTersimpan mengisi kartu komponen + kartu sambungan + beban; foto lama cukup', () {
    final p = PapanSuhu(batas: [
      {'komponen': 'ISOLATOR', 'dtWaspadaC': 10, 'dtKritisC': 25},
      {'komponen': 'SAMBUNGAN', 'dtWaspadaC': 10, 'dtKritisC': 25},
    ]);
    final n = p.muatTersimpan([
      {'komponen': 'ISOLATOR', 'fasa': 'R', 'suhuC': 50, 'adaFoto': true},
      {'komponen': 'ISOLATOR', 'fasa': 'S', 'suhuC': 32},
      {'komponen': 'ISOLATOR', 'fasa': 'T', 'suhuC': 30},
      {'komponen': 'SAMBUNGAN', 'fasa': 'R', 'suhuC': 41, 'acuanC': 30, 'sumberAcuan': 'KONDUKTOR', 'jenisSambunganId': 'js1', 'titikKe': 1, 'adaFoto': true},
      {'komponen': 'LAIN', 'fasa': 'R', 'suhuC': 1},
    ], beban: 120);
    expect(n, 4);
    expect(p.titikKomponen('ISOLATOR').map((t) => t.suhuC), [50, 32, 30]);
    expect(p.titikKomponen('ISOLATOR').first.fotoServer, isTrue);
    expect(p.grupSamb.single.jenisSambunganId, 'js1');
    expect(p.grupSamb.single.acuanKonduktorC, 30);
    expect(p.bebanA, 120);
    expect(p.statusKomponen('ISOLATOR'), 'WASPADA');
    expect(p.kekurangan, isEmpty, reason: 'foto waspada ada di server');
  });
}
