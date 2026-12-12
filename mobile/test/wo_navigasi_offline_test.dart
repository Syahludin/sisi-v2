import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';
import 'package:sisi_row/core/peta_offline.dart';
import 'package:sisi_row/features/wo/wo_peta_tim.dart';

final _wo = <String, dynamic>{
  'temuanId': 't1',
  'kodeTemuan': 'TJR.0031',
  'jenisTemuan': 'Pohon dekat jaringan',
  'penyulang': 'Palas',
  'koordinat': '-3.00000, 106.45000',
  'lat': -3.0,
  'lng': 106.45,
  'statusWo': 'BARU',
};

void main() {
  setUp(ModeOffline.reset);

  Future<void> pasang(WidgetTester t, StreamController<({LatLng titik, double akurasi})> pos) async {
    await t.pumpWidget(MaterialApp(
      home: Scaffold(
        body: SingleChildScrollView(
          child: PetaWoTim(
            daftar: [_wo],
            pilihId: 't1',
            onLihatDetail: (_) {},
            onNavigasi: (_) {},
            ambilPosisi: () async => null,
            alirPosisi: pos.stream,
          ),
        ),
      ),
    ));
  }

  testWidgets('posisi berkala: titik petugas + jarak di kartu diperbarui tiap kiriman (tanpa panel navigasi)', (t) async {
    final pos = StreamController<({LatLng titik, double akurasi})>();
    await pasang(t, pos);
    await t.pump();
    expect(find.byKey(const ValueKey('wo-jarak-petugas')), findsNothing);
    pos.add((titik: const LatLng(-3.004, 106.4458), akurasi: 8));
    await t.pump();
    await t.pump();
    expect(find.byKey(const ValueKey('wo-jarak-petugas')), findsOneWidget);
    final j1 = t.widget<Text>(find.byKey(const ValueKey('wo-jarak-petugas'))).data;
    pos.add((titik: const LatLng(-3.0001, 106.4501), akurasi: 5));
    await t.pump();
    await t.pump();
    expect(t.widget<Text>(find.byKey(const ValueKey('wo-jarak-petugas'))).data, isNot(j1));
    expect(find.byKey(const ValueKey('wo-panel-navigasi')), findsNothing);
    await pos.close();
    await t.pumpWidget(const SizedBox());
  });

  testWidgets('tombol layar penuh hanya tampil bila onLayarPenuh diisi', (t) async {
    var n = 0;
    await t.pumpWidget(MaterialApp(home: Scaffold(body: SingleChildScrollView(child: PetaWoTim(daftar: [_wo], pilihId: '', onLihatDetail: (_) {}, onNavigasi: (_) {}, ambilPosisi: () async => null, tinggi: 500, onLayarPenuh: () => n++)))));
    await t.tap(find.byKey(const ValueKey('wo-layar-penuh')));
    expect(n, 1);
    await t.pumpWidget(MaterialApp(home: Scaffold(body: SingleChildScrollView(child: PetaWoTim(daftar: [_wo], pilihId: '', onLihatDetail: (_) {}, onNavigasi: (_) {}, ambilPosisi: () async => null, penuh: true)))));
    expect(find.byKey(const ValueKey('wo-layar-penuh')), findsNothing);
  });

  testWidgets('offline: tombol Navigasi (Google Maps) disembunyikan + chip OFFLINE; online lagi = tombol kembali', (t) async {
    final pos = StreamController<({LatLng titik, double akurasi})>();
    await pasang(t, pos);
    await t.pump();
    expect(find.byKey(const ValueKey('wo-navigasi')), findsOneWidget);
    expect(find.byKey(const ValueKey('wo-chip-offline')), findsNothing);
    ModeOffline.tandaiGagal();
    await t.pump();
    expect(find.byKey(const ValueKey('wo-navigasi')), findsNothing);
    expect(find.byKey(const ValueKey('wo-chip-offline')), findsOneWidget);
    expect(find.byKey(const ValueKey('wo-lihat-detail')), findsOneWidget);
    ModeOffline.tandaiBerhasil();
    await t.pump();
    expect(find.byKey(const ValueKey('wo-navigasi')), findsOneWidget);
    await pos.close();
    await t.pumpWidget(const SizedBox());
  });
}
