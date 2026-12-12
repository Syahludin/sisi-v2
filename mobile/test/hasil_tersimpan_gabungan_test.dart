import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/core/api_client.dart';
import 'package:sisi_row/features/inspeksi_tiang/hasil_tersimpan_screen.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_model.dart';

Map<String, dynamic> _master() => {
      'checklist': [
        {'itemId': '01', 'kelompok': 'Isolator', 'label': 'Isolator Fasa R', 'fasa': 'R', 'fasaNama': 'Jalan', 'tier': '1'},
        {'itemId': '02', 'kelompok': 'Isolator', 'label': 'Isolator Fasa S', 'fasa': 'S', 'fasaNama': 'Tengah', 'tier': '1'},
        {'itemId': '08', 'kelompok': 'ROW', 'label': 'ROW Antar Gawang', 'tier': '1', 'dipakaiBersama': true},
      ],
      'jenisTemuan': [
        {'jenisTemuanId': 'j3', 'nama': 'Rabas', 'kelompok': 'ROW', 'item': ['08'], 'tier': '', 'pakaiJumlah': false},
      ],
    };

/// Temuan Rabas pada item 08 (kriteria Digabung) di penyulang [p].
void _temuanRow(PapanGabungan g, String p) {
  final papan = g.papan[p]!;
  final row = papan.item.firstWhere((i) => i.itemId == '08');
  final t = papan.tambahTemuan(row);
  t.fotoPath = '/foto/$p.jpg';
}

RingkasSimpan _ringkas(String p, {List<RingkasTemuan> temuan = const [], bool antre = false, int temuanItem = 0, int digabungBertemuan = 0}) => RingkasSimpan(
      nomor: 'PLS0001.C0001',
      penyulang: p,
      diperiksa: 3,
      total: 3,
      temuan: temuan,
      antre: antre,
      menimpa: false,
      baik: 2,
      temuanItem: temuanItem,
      tidakDicek: 0,
      digabungBertemuan: digabungBertemuan,
    );

Future<void> _buka(WidgetTester t, List<KirimPenyulang> kiriman) async {
  t.view.physicalSize = const Size(360, 1600);
  t.view.devicePixelRatio = 1;
  addTearDown(t.view.reset);
  await t.pumpWidget(MaterialApp(home: HasilTersimpanGabunganScreen(nomor: 'PLS0001.C0001', kiriman: kiriman)));
  await t.pump();
}

void main() {
  test('RingkasSimpan.dari kiriman ke-1 mencatat temuan Digabung; kiriman ke-2 (tanpaGabungan) tidak menghitung temuan gabungan', () {
    final g = PapanGabungan(master: MasterPapan(_master()), peralatan: {'PNY-A': const {}, 'PNY-B': const {}});
    _temuanRow(g, 'PNY-A');
    g.bagikan('PNY-A', '08');

    final k1 = RingkasSimpan.dari(g.papan['PNY-A']!, nomor: 'N', penyulang: 'PNY-A', jawab: const {});
    expect(k1.temuan, hasLength(1));
    expect(k1.temuan.first.digabung, isTrue);
    expect(k1.digabungBertemuan, 0);

    final k2 = RingkasSimpan.dari(g.papan['PNY-B']!, nomor: 'N', penyulang: 'PNY-B', jawab: const {}, tanpaGabungan: true);
    expect(k2.temuan, isEmpty, reason: 'temuan gabungan hanya dicatat di kiriman ke-1');
    expect(k2.digabungBertemuan, 1, reason: 'statusnya tetap tercatat untuk catatan layar');
    expect(k2.temuanItem, 1);
  });

  test('KirimPenyulang: galat server memakai pesan kode; galat umum tidak menjatuhkan aplikasi', () async {
    final a = KirimPenyulang(penyulang: 'PNY-A', kirim: () => Future.error(ApiException('ITEM_BELUM_LENGKAP')));
    await a.jalankan();
    expect(a.gagal, isTrue);
    expect(a.galat, 'Masih ada item Papan Periksa yang belum dipilih.');

    final b = KirimPenyulang(penyulang: 'PNY-B', kirim: () => Future.error(StateError('x')));
    await b.jalankan();
    expect(b.galat, 'Gagal menyimpan. Periksa sinyal lalu coba lagi.');
  });

  testWidgets('layar gabungan: hero, angka total, kartu per kiriman, catatan Digabung kiriman ke-1 dan ke-2', (t) async {
    final k1 = KirimPenyulang(penyulang: 'PNY-A', kirim: () async => _ringkas('PNY-A', temuan: const [RingkasTemuan(jenis: 'Rabas', bagian: 'ROW Antar Gawang', jumlah: 1, adaFoto: true, digabung: true)], temuanItem: 1));
    final k2 = KirimPenyulang(penyulang: 'PNY-B', kirim: () async => _ringkas('PNY-B', antre: true, digabungBertemuan: 1));
    await k1.jalankan();
    await k2.jalankan();
    await _buka(t, [k1, k2]);

    expect(find.text('2 penyulang tersimpan'), findsOneWidget);
    expect(find.text('Kiriman 1 · PNY-A'), findsOneWidget);
    expect(find.text('Kiriman 2 · PNY-B'), findsOneWidget);
    expect(find.text('🔗 Digabung'), findsOneWidget);
    expect(find.textContaining('Temuan kriteria Digabung dicatat sekali di kiriman ini'), findsOneWidget);
    expect(find.textContaining('1 item Digabung yang bertemuan ikut tercatat statusnya saja'), findsOneWidget);
    expect(find.text('Status kirim: Menunggu sinyal'), findsOneWidget);
    expect(find.text('Status kirim: Terkirim'), findsOneWidget);
    expect(find.text('Kembali ke Daftar'), findsOneWidget);
    expect(t.takeException(), isNull);
  });

  testWidgets('kiriman gagal: galat per penyulang dan Kirim ulang tanpa mengisi lagi', (t) async {
    var panggil = 0;
    final k1 = KirimPenyulang(penyulang: 'PNY-A', kirim: () async => _ringkas('PNY-A'));
    final k2 = KirimPenyulang(
      penyulang: 'PNY-B',
      kirim: () async {
        panggil++;
        if (panggil == 1) throw ApiException('TANGGAL_DI_LUAR_BATAS');
        return _ringkas('PNY-B');
      },
    );
    await k1.jalankan();
    await k2.jalankan();
    await _buka(t, [k1, k2]);

    expect(find.text('1 penyulang tersimpan'), findsOneWidget);
    expect(find.text('1 kiriman gagal, kirim ulang di bawah.'), findsOneWidget);
    expect(find.text('Hari sudah berganti. Data hanya bisa dicatat pada hari yang sama.'), findsOneWidget);
    await t.tap(find.text('Kirim ulang'));
    await t.pumpAndSettle();
    expect(panggil, 2);
    expect(find.text('2 penyulang tersimpan'), findsOneWidget);
    expect(find.text('Kirim ulang'), findsNothing);
    expect(t.takeException(), isNull);
  });
}
