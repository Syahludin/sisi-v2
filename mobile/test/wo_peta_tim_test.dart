import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';
import 'package:sisi_row/core/peta_tile.dart';
import 'package:sisi_row/features/wo/wo_bantu.dart';
import 'package:sisi_row/features/wo/wo_peta_tim.dart';

Map<String, dynamic> wo(String kode, String status, {String? koord = '-3.00412, 106.45210', String penyulang = 'Palas'}) => {
      'temuanId': 'id-$kode',
      'kodeTemuan': kode,
      'jenisTemuan': 'Pohon dekat jaringan',
      'penyulang': penyulang,
      'section': 'PMT Palas - ACR Palas',
      'koordinat': koord ?? '',
      'wo': {'status': status},
    };

void main() {
  test('warna titik: baru merah, dikerjakan biru, selesai hijau', () {
    expect(PetaWoTim.warnaStatus(StatusWo.terkirim), PetaWoTim.warnaBaru);
    expect(PetaWoTim.warnaStatus(StatusWo.dikerjakan), PetaWoTim.warnaKerja);
    expect(PetaWoTim.warnaStatus(StatusWo.selesai), const Color(0xFF1F6B45));
  });

  testWidgets('kartu titik: kode, jenis, penyulang · section, tombol Lihat Detail + Navigasi', (t) async {
    var detail = 0, nav = 0;
    await t.pumpWidget(MaterialApp(
      home: Scaffold(
        body: KartuTitikWo(t: wo('TJR.0031', StatusWo.terkirim), onLihatDetail: () => detail++, onNavigasi: () => nav++),
      ),
    ));
    expect(find.text('TJR.0031'), findsOneWidget);
    expect(find.text('Pohon dekat jaringan'), findsOneWidget);
    expect(find.textContaining('Palas · PMT Palas'), findsOneWidget);
    expect(find.text('Baru'), findsOneWidget);
    await t.tap(find.byKey(const ValueKey('wo-lihat-detail')));
    await t.tap(find.byKey(const ValueKey('wo-navigasi')));
    expect((detail, nav), (1, 1));
  });

  testWidgets('kartu titik: status selesai memakai label Selesai', (t) async {
    await t.pumpWidget(MaterialApp(
      home: Scaffold(body: KartuTitikWo(t: wo('TJR.0051', StatusWo.selesai), onLihatDetail: () {}, onNavigasi: () {})),
    ));
    expect(find.text('Selesai'), findsOneWidget);
    expect(find.text('Baru'), findsNothing);
  });

  test('teks jarak: meter di bawah 1 km, km di atasnya', () {
    expect(PetaWoTim.teksJarak(0), '0 m');
    expect(PetaWoTim.teksJarak(240), '240 m');
    expect(PetaWoTim.teksJarak(999.4), '999 m');
    expect(PetaWoTim.teksJarak(1000), '1.0 km');
    expect(PetaWoTim.teksJarak(2450), '2.5 km');
    expect(PetaWoTim.teksJarak(15400), '15 km');
    expect(PetaWoTim.teksJarak(double.nan), '-');
  });

  test('batas zoom: peta jalan 19 (batas ubin OSM), citra Esri 18', () {
    expect(PetaWoTim.zoomMaks(false), 19);
    expect(PetaWoTim.zoomMaks(true), 18);
    expect(PetaWoTim.urlTile(false), PetaTile.alamat(PetaTile.diingat));
    expect(PetaWoTim.urlTile(true), contains('World_Imagery'));
  });

  testWidgets('peta: tombol citra satelit menukar tampilan dan kembali ke peta jalan', (t) async {
    await t.pumpWidget(MaterialApp(
      home: Scaffold(
        body: PetaWoTim(
          daftar: [wo('TJR.0031', StatusWo.terkirim)],
          onLihatDetail: (_) {},
          onNavigasi: (_) {},
          ambilPosisi: () async => null,
        ),
      ),
    ));
    await t.pump();
    expect(find.byIcon(Icons.satellite_alt_rounded), findsOneWidget);
    await t.tap(find.byKey(const ValueKey('wo-peta-satelit')));
    await t.pump();
    expect(find.byIcon(Icons.map_rounded), findsOneWidget);
    await t.tap(find.byKey(const ValueKey('wo-peta-satelit')));
    await t.pump();
    expect(find.byIcon(Icons.satellite_alt_rounded), findsOneWidget);
  });

  testWidgets('kartu titik: jarak dari titik petugas tampil bila posisi ada', (t) async {
    await t.pumpWidget(MaterialApp(
      home: Scaffold(
        body: KartuTitikWo(
          t: wo('TJR.0031', StatusWo.terkirim),
          posisi: const LatLng(-3.00512, 106.45210),
          onLihatDetail: () {},
          onNavigasi: () {},
        ),
      ),
    ));
    expect(find.byKey(const ValueKey('wo-jarak-petugas')), findsOneWidget);
    expect(find.textContaining('dari titik Anda'), findsOneWidget);
    expect(find.textContaining('111 m'), findsOneWidget);
  });

  testWidgets('peta: titik posisi petugas tampil dari GPS (pembaca palsu)', (t) async {
    await t.pumpWidget(MaterialApp(
      home: Scaffold(
        body: PetaWoTim(
          daftar: [wo('TJR.0031', StatusWo.terkirim)],
          pilihId: 'id-TJR.0031',
          onLihatDetail: (_) {},
          onNavigasi: (_) {},
          ambilPosisi: () async => const LatLng(-3.00512, 106.45210),
        ),
      ),
    ));
    await t.pump();
    await t.pump();
    expect(find.byKey(const ValueKey('wo-titik-petugas')), findsOneWidget);
    expect(find.text('Anda'), findsOneWidget);
    expect(find.textContaining('dari titik Anda'), findsOneWidget);
  });

  testWidgets('peta: GPS gagal hanya memunculkan pita, titik WO tetap ada', (t) async {
    await t.pumpWidget(MaterialApp(
      home: Scaffold(
        body: PetaWoTim(
          daftar: [wo('TJR.0031', StatusWo.terkirim)],
          onLihatDetail: (_) {},
          onNavigasi: (_) {},
          ambilPosisi: () async => null,
        ),
      ),
    ));
    await t.pump();
    expect(find.byKey(const ValueKey('wo-titik-petugas')), findsNothing);
    expect(find.textContaining('Posisi petugas belum aktif'), findsOneWidget);
  });

  testWidgets('peta: tanpa WO berkoordinat menampilkan pesan + spanduk WO tanpa koordinat', (t) async {
    var keDaftar = 0;
    await t.pumpWidget(MaterialApp(
      home: Scaffold(
        body: PetaWoTim(
          daftar: const [],
          onLihatDetail: (_) {},
          onNavigasi: (_) {},
          jumlahTanpaTitik: 2,
          onLihatDaftar: () => keDaftar++,
          ambilPosisi: () async => null,
        ),
      ),
    ));
    expect(find.text('Tidak ada WO berkoordinat pada filter ini.'), findsOneWidget);
    expect(find.textContaining('2 WO tanpa koordinat'), findsOneWidget);
    await t.tap(find.byKey(const ValueKey('wo-tanpa-titik')));
    expect(keDaftar, 1);
  });
}
