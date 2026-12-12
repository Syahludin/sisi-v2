import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/inspeksi_tiang/hasil_tersimpan_screen.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_model.dart';

void main() {
  RingkasSimpan ringkas({List<RingkasTemuan> temuan = const [], bool antre = false}) => RingkasSimpan(
        nomor: 'BEN0001',
        penyulang: 'Bikang',
        diperiksa: 17,
        total: 17,
        temuan: temuan,
        antre: antre,
        menimpa: true,
        ditautkan: const ['TJR.0003'],
      );

  Future<bool?> buka(WidgetTester t, RingkasSimpan r, {String berikutnya = ''}) async {
    t.view.physicalSize = const Size(360, 640);
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.reset);
    bool? hasil;
    await t.pumpWidget(MaterialApp(
      home: Builder(
        builder: (c) => Scaffold(
          body: Center(
            child: TextButton(
              onPressed: () async => hasil = await Navigator.push<bool>(c, MaterialPageRoute(builder: (_) => HasilTersimpanScreen(ringkas: r, berikutnya: berikutnya))),
              child: const Text('buka'),
            ),
          ),
        ),
      ),
    ));
    await t.tap(find.text('buka'));
    await t.pumpAndSettle();
    return hasil;
  }

  testWidgets('hasil Baik: kartu hijau, data lama ditimpa, tombol Lanjut mengembalikan true', (t) async {
    await buka(t, ringkas(), berikutnya: 'BEN0002');
    expect(find.text('Tiang dalam keadaan baik'), findsOneWidget);
    expect(find.text('Data lama ditimpa'), findsOneWidget);
    expect(find.text('17/17'), findsOneWidget);
    expect(find.text('Ditautkan ke TJR.0003'), findsOneWidget);
    expect(find.text('Lanjut: BEN0002 ›'), findsOneWidget);
    await t.tap(find.text('Lanjut: BEN0002 ›'));
    await t.pumpAndSettle();
    expect(find.text('buka'), findsOneWidget);
    expect(t.takeException(), isNull);
  });

  testWidgets('hasil ada temuan + antre: daftar temuan baru tampil; tanpa tiang berikutnya tidak ada tombol Lanjut', (t) async {
    await buka(
      t,
      ringkas(temuan: const [RingkasTemuan(jenis: 'Isolator Pecah', bagian: 'Isolator Fasa R (Jalan)', jumlah: 2, adaFoto: true)], antre: true),
    );
    expect(find.text('Ada 1 temuan baru'), findsOneWidget);
    expect(find.text('Isolator Pecah'), findsOneWidget);
    expect(find.textContaining('jumlah 2'), findsOneWidget);
    expect(find.textContaining('Menunggu dikirim'), findsOneWidget);
    expect(find.textContaining('Lanjut:'), findsNothing);
    expect(find.byIcon(Icons.photo_camera_outlined), findsOneWidget);
    expect(t.takeException(), isNull);
  });

  test('RingkasSimpan.dari membaca temuan baru dari papan', () {
    final master = MasterPapan({
      'checklist': [
        {'itemId': '01', 'kelompok': 'Isolator', 'label': 'Isolator Fasa R', 'fasa': 'R', 'fasaNama': 'Jalan', 'tier': '1'},
        {'itemId': '08', 'kelompok': 'ROW', 'label': 'ROW Antar Gawang', 'tier': '1', 'dipakaiBersama': true},
      ],
      'jenisTemuan': [
        {'jenisTemuanId': 'j1', 'nama': 'Isolator Pecah', 'kelompok': 'Isolator', 'item': [], 'tier': '1', 'pakaiJumlah': true},
      ],
    });
    final p = PapanPeriksa(master: master, penyulang: 'PNY-A');
    p.pilih(p.item.first, StatusItem.adaTemuan);
    final k = p.tambahTemuan(p.item.first)..jumlah = 3;
    expect(k.jenisTemuanId, 'j1');
    final r = RingkasSimpan.dari(p, nomor: 'T1', penyulang: 'PNY-A', jawab: {'antre': true, 'ditautkan': ['TJR.1']});
    expect(r.adaTemuan, isTrue);
    expect(r.temuan.single.jenis, 'Isolator Pecah');
    expect(r.temuan.single.jumlah, 3);
    expect(r.temuan.single.bagian, 'Isolator Fasa R (Jalan)');
    expect([r.diperiksa, r.total], [1, 2]);
    expect(r.antre, isTrue);
    expect(r.menimpa, isFalse);
    expect(r.ditautkan, ['TJR.1']);
  });

  testWidgets('S25 sebagian tersimpan: banner tertahan, Pilih Data yang Dipakai mengembalikan "pilih"', (t) async {
    t.view.physicalSize = const Size(360, 640);
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.reset);
    Object? hasil;
    const r = RingkasSimpan(nomor: 'BEN0001', penyulang: 'Bikang', diperiksa: 17, total: 17, temuan: [], antre: false, menimpa: false, tertahan: true, tiangId: 'a');
    await t.pumpWidget(MaterialApp(
      home: Builder(
        builder: (c) => TextButton(onPressed: () async => hasil = await Navigator.push<Object?>(c, MaterialPageRoute(builder: (_) => const HasilTersimpanScreen(ringkas: r, berikutnya: 'BEN0002'))), child: const Text('buka')),
      ),
    ));
    await t.tap(find.text('buka'));
    await t.pumpAndSettle();
    expect(find.text('Sebagian tersimpan'), findsOneWidget);
    expect(find.byKey(const ValueKey('banner-tertahan')), findsOneWidget);
    expect(find.text('Nanti saja (tetap di HP)'), findsOneWidget);
    await t.tap(find.text('Pilih Data yang Dipakai ›'));
    await t.pumpAndSettle();
    expect(hasil, 'pilih');
    expect(t.takeException(), isNull);
  });

  test('S10 RingkasSimpan.dari memakai temuan dari server (kode TJR), hanya yang baru', () {
    final master = MasterPapan({
      'checklist': [
        {'itemId': '01', 'kelompok': 'Isolator', 'label': 'Isolator Fasa R', 'fasa': 'R', 'fasaNama': 'Jalan', 'tier': '1'},
      ],
      'jenisTemuan': [],
    });
    final p = PapanPeriksa(master: master, penyulang: 'PNY-A');
    final r = RingkasSimpan.dari(p, nomor: 'T1', penyulang: 'PNY-A', jawab: {
      'temuan': [
        {'kodeTemuan': 'RL1-TJR.0007', 'itemId': '01', 'jenisTemuan': 'Isolator Pecah', 'jumlah': 3.0, 'baru': true},
        {'kodeTemuan': 'RL1-TJR.0002', 'itemId': '01', 'jenisTemuan': 'Isolator Retak', 'jumlah': 1.0, 'baru': false},
      ],
    });
    expect(r.temuan.length, 1);
    expect(r.temuan.single.kode, 'RL1-TJR.0007');
    expect(r.temuan.single.jenis, 'Isolator Pecah');
    expect(r.temuan.single.bagian, 'Isolator Fasa R (Jalan)');
    expect(r.temuan.single.jumlah, 3);
  });
}
