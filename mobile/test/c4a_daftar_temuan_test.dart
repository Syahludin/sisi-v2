import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/c4a/c4a_bagian.dart';
import 'package:sisi_row/features/c4a/c4a_daftar_temuan.dart';

Map<String, dynamic> hasil({
  String jenis = 'Pohon Tumbang',
  String jenisId = 'JT01',
  String koordinat = '-2.9820, 106.4546',
  String nomorTiang = '',
  String deskripsi = '',
}) =>
    {
      'data': {'jenisTemuanId': jenisId, 'koordinat': koordinat, 'deskripsi': deskripsi},
      'tampil': {'jenisTemuan': jenis, 'nomorTiang': nomorTiang, 'koordinat': koordinat},
      'foto': <String, String>{},
    };

void main() {
  const bagian = PilihanBagianC4A(itemId: '07', fasa: 'R', teks: 'ROW · R · Jalan');

  test('kunci duplikat = itemId|jenisTemuanId', () {
    expect(kunciTemuanC4A('07', 'JT01'), '07|JT01');
    final e = ItemDaftarC4A(hasil: hasil(), bagian: bagian);
    expect(e.kunci, '07|JT01');
    expect(e.jenisNama, 'Pohon Tumbang');
    expect(e.koordinat, '-2.9820, 106.4546');
  });

  test('koordinatTeksC4A: baca dua angka, tolak teks lain', () {
    expect(koordinatTeksC4A('-2.9820, 106.4546')?.lat, closeTo(-2.982, 1e-9));
    expect(koordinatTeksC4A(' 1 , 2 ')?.lng, 2);
    expect(koordinatTeksC4A(''), isNull);
    expect(koordinatTeksC4A('a, b'), isNull);
    expect(koordinatTeksC4A('1;2'), isNull);
  });

  test('peringatanDekatC4A: jenis sama dalam 10 m diwarnai, beda jenis / jauh tidak', () {
    const lama = [LokasiTemuanC4A(jenisId: 'JT01', lat: -2.9821, lng: 106.4546, kode: 'C4A.0019')];
    final x = peringatanDekatC4A(lama, jenisId: 'JT01', lat: -2.98205, lng: 106.4546);
    expect(x?.kode, 'C4A.0019');
    expect(peringatanDekatC4A(lama, jenisId: 'JT02', lat: -2.98205, lng: 106.4546), isNull);
    expect(peringatanDekatC4A(lama, jenisId: 'JT01', lat: -2.99, lng: 106.4546), isNull); // ~880 m
  });

  test('deskripsiUiWC4A: jenis · bagian · tiang (atau koordinat) · keterangan', () {
    expect(deskripsiUiWC4A(jenisNama: 'Isolator Pecah', bagian: 'R · Jalan', nomorTiang: 'PALAS.0001.C0215.B0071', keterangan: 'retak 2 keping'),
        'Isolator Pecah · R · Jalan · Tiang PALAS.0001.C0215.B0071 · retak 2 keping');
    expect(deskripsiUiWC4A(jenisNama: 'ROW', koordinat: '-2.98, 106.45'), 'ROW · Tanpa tiang · -2.98, 106.45');
  });

  testWidgets('daftar temuan: tambah 2, hapus 1, simpan mengembalikan sisa', (t) async {
    List<ItemDaftarC4A>? dikembalikan;
    var n = 0;
    await t.pumpWidget(MaterialApp(
      home: Builder(
        builder: (c) => Scaffold(
          body: TextButton(
            onPressed: () async {
              dikembalikan = await Navigator.push<List<ItemDaftarC4A>>(
                c,
                MaterialPageRoute(
                  builder: (_) => DaftarTemuanC4AScreen(
                    onTambah: (terkunci) async {
                      n++;
                      // kunci daftar yang sudah ada harus terlihat pemanggil (bagian/jenis tidak boleh kembar)
                      expect(terkunci.isEmpty, n == 1);
                      return ItemDaftarC4A(
                        hasil: hasil(jenis: 'Temuan $n', jenisId: 'JT0$n', nomorTiang: 'PALAS.0001', deskripsi: 'ket $n'),
                        bagian: PilihanBagianC4A(itemId: '0$n', fasa: '', teks: 'Bagian $n'),
                      );
                    },
                  ),
                ),
              );
            },
            child: const Text('buka'),
          ),
        ),
      ),
    ));
    await t.tap(find.text('buka'));
    await t.pumpAndSettle();
    expect(find.text('Simpan Temuan'), findsOneWidget);

    await t.tap(find.byKey(const ValueKey('c4a-daftar-tambah')));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const ValueKey('c4a-daftar-tambah')));
    await t.pumpAndSettle();
    expect(find.text('Simpan Temuan (2)'), findsOneWidget);

    await t.tap(find.byKey(const ValueKey('c4a-daftar-hapus-0')));
    await t.pumpAndSettle();
    expect(find.text('Simpan Temuan (1)'), findsOneWidget);

    await t.tap(find.byKey(const ValueKey('c4a-daftar-simpan')));
    await t.pumpAndSettle();
    expect(dikembalikan?.length, 1);
    expect(dikembalikan?.single.keterangan, 'ket 2');
    expect(dikembalikan?.single.kunci, '02|JT02');
  });
}
