import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/tiang/pilih_tiang.dart';

void main() {
  final isi = <OpsiTiang>[
    ('1', 'TBL002', 'TBL002 · 40 m'),
    ('2', 'TBL001', 'TBL001 · 10 m'),
    ('3', 'PLS010', 'PLS010'),
    ('4', '', 'tanpa nama'),
  ];

  test('susunBarisPilihTiang: kelompok abjad, LAINNYA terakhir, urutan masuk dipertahankan', () {
    final b = susunBarisPilihTiang(isi, '');
    expect([for (final x in b) x.judul ? 'J:${x.teks}' : x.id], ['J:PLS · 1 tiang', '3', 'J:TBL · 2 tiang', '1', '2', 'J:LAINNYA · 1 tiang', '4']);
  });

  test('susunBarisPilihTiang: cari tanpa beda huruf besar, kelompok tanpa hasil hilang', () {
    final b = susunBarisPilihTiang(isi, 'tbl001');
    expect([for (final x in b) x.judul ? 'J:${x.teks}' : x.id], ['J:TBL · 1 tiang', '2']);
    expect(susunBarisPilihTiang(isi, 'zzz'), isEmpty);
  });

  testWidgets('5000 tiang: lembar pilih terbuka cepat (daftar bertahap), cari dan pilih jalan', (t) async {
    final banyak = <OpsiTiang>[
      for (var i = 0; i < 5000; i++) ('id$i', 'TBL${i.toString().padLeft(4, '0')}', 'TBL${i.toString().padLeft(4, '0')} · $i m')
    ];
    String? dipilih;
    await t.pumpWidget(MaterialApp(
      home: Scaffold(
        body: StatefulBuilder(
          builder: (c, setState) =>
              PilihTiangField(label: 'Pilih Tiang Hulu', nilai: dipilih ?? '', pilihan: banyak, onPilih: (v) => setState(() => dipilih = v)),
        ),
      ),
    ));
    final mulai = DateTime.now();
    await t.tap(find.text('Pilih'));
    await t.pumpAndSettle();
    final lama = DateTime.now().difference(mulai);
    expect(find.text('Cari nama tiang'), findsOneWidget);
    expect(find.text('TBL · 5000 tiang'), findsOneWidget);
    // hanya yang terlihat yang dibuat (bukan 5000 ListTile)
    expect(find.byType(ListTile).evaluate().length, lessThan(40));
    expect(lama, lessThan(const Duration(seconds: 2)));

    await t.enterText(find.byType(TextField), 'tbl4999');
    await t.pumpAndSettle();
    await t.tap(find.text('TBL4999 · 4999 m'));
    await t.pumpAndSettle();
    expect(dipilih, 'id4999');
    expect(find.text('TBL4999 · 4999 m'), findsOneWidget); // tampil di kolom
  });

  testWidgets('nilai di luar pilihan (hulu belum terverifikasi) tampil dengan labelNilaiAsing; Pilih kosong mengosongkan', (t) async {
    String nilai = 'x9';
    await t.pumpWidget(MaterialApp(
      home: Scaffold(
        body: StatefulBuilder(
          builder: (c, setState) => PilihTiangField(
              label: 'Hulu',
              nilai: nilai,
              pilihan: isi,
              labelNilaiAsing: 'ZZZ001 (Belum Terverifikasi)',
              kosong: 'Pilih tiang hulu',
              onPilih: (v) => setState(() => nilai = v)),
        ),
      ),
    ));
    expect(find.text('ZZZ001 (Belum Terverifikasi)'), findsOneWidget);
    await t.tap(find.text('ZZZ001 (Belum Terverifikasi)'));
    await t.pumpAndSettle();
    await t.tap(find.text('Pilih tiang hulu').last);
    await t.pumpAndSettle();
    expect(nilai, '');
  });
}
