import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/wo/wo_bantu.dart';
import 'package:sisi_row/features/wo/wo_foto_server.dart';

Future<Map<String, dynamic>> _gagal(Map<String, dynamic> d, {Duration? timeout}) async =>
    throw Exception('offline');

void main() {
  test('namaUnduhFotoWo: kode temuan + P<n> + slot, aman untuk nama berkas', () {
    expect(namaUnduhFotoWo('TJR.0032', pekerjaan: 1, slot: 'SEBELUM'), 'TJR.0032_P1_SEBELUM');
    expect(namaUnduhFotoWo('TJR-0032/A', slot: 'tiang'), 'TJR-0032A_TIANG');
    expect(namaUnduhFotoWo('', pekerjaan: 2, slot: 'sesudah'), 'WO_P2_SESUDAH');
  });

  testWidgets('foto pekerjaan punya tombol unduh (GambarServerWoUnduh)', (t) async {
    await t.pumpWidget(MaterialApp(
      home: Scaffold(
        body: SizedBox(
          width: 160,
          height: 120,
          child: GambarServerWoUnduh(
            data: const {'temuanId': 'tm1', 'tlId': 'tl1', 'slot': 'SEBELUM'},
            muat: _gagal,
            nama: 'TJR0032_P1_SEBELUM',
          ),
        ),
      ),
    ));
    await t.pump();
    expect(find.byKey(const ValueKey('unduh-kerja-tl1-SEBELUM')), findsOneWidget);
  });

  testWidgets('foto temuan/tiang punya tombol unduh dengan nama dari kode temuan', (t) async {
    await t.pumpWidget(MaterialApp(
      home: Scaffold(
        body: SizedBox(
          width: 360,
          height: 200,
          child: FotoTemuanWo(
            t: const {'temuanId': 'tm1', 'kodeTemuan': 'TJR.0032', 'foto': {'TEMUAN': 'x.jpg', 'TIANG': 'y.jpg'}},
            muat: _gagal,
          ),
        ),
      ),
    ));
    await t.pump();
    expect(find.byKey(const ValueKey('unduh-foto-tm1-TEMUAN')), findsOneWidget);
    expect(find.byKey(const ValueKey('unduh-foto-tm1-TIANG')), findsOneWidget);
  });
}
