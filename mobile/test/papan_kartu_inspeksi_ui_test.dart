import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/core/api_client.dart';
import 'package:sisi_row/core/sesi.dart';
import 'package:sisi_row/features/inspeksi_tiang/diagram_tiang.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_api.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_model.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_periksa_screen.dart';
import 'package:sisi_row/features/tiang/tiang_model.dart';

/// Kartu 2 "Data Inspeksi" pembungkus (11 Des 2026): pilih penyulang, sorotan, Indikator Tiang, Komponen Inspeksi,
/// minimize / Buka semua / Tutup semua, dan indikator kepala tiang bertingkat mengikuti jumlah penyulang terpilih.

final _sesi = Sesi(
  token: 't',
  profil: const {'userId': 'u1', 'username': 'ij01', 'role': 'PETUGAS', 'jenisTim': 'INSPEKSI_JARINGAN', 'timId': 'tim1', 'timNama': 'INSPEKSI 01'},
  menu: const [
    {'kode': 'OPS_INSJAR_INPUT', 'aksi': 'UBAH'}
  ],
  offlineSampai: DateTime(2030),
);

class _ApiPalsu extends PapanApi {
  _ApiPalsu() : super(ApiClient(), _sesi);

  @override
  Future<IsianTersimpan?> isianTersimpan(String tiangId, String penyulang, {String tier = 'Tier 1'}) async => null;
  @override
  Future<List<TemuanTerbuka>> terbuka(List<String> tiangIds) async => const [];
}

Tiang _tiang(List<String> penyulang) => Tiang({
      'tiangId': 't1',
      'nama': 'PLS0001',
      'nomorTiang': 'PLS0001.C0001',
      'statusVerifikasi': 'TERVERIFIKASI',
      'sirkuit': [for (final p in penyulang) {'penyulang': p, 'sirkuitId': 's-$p'}],
    });

/// Isolator R/S/T + Travers + Top Ties per penyulang (5 kotak); ROW, Akar, Kondisi Tiang, Skur dipakai bersama (4 kotak).
MasterPapan _master() => MasterPapan({
      'checklist': [
        for (final (id, k, label, f) in const [
          ('01', 'Isolator', 'Isolator Fasa R', 'R'),
          ('02', 'Isolator', 'Isolator Fasa S', 'S'),
          ('03', 'Isolator', 'Isolator Fasa T', 'T'),
          ('09', 'Perlengkapan', 'Travers', ''),
          ('10', 'Perlengkapan', 'Top Ties', ''),
          ('07', 'ROW', 'ROW Antar Gawang', ''),
          ('08', 'Akar Merambat', 'Akar Merambat', ''),
          ('16', 'Tiang', 'Kondisi Tiang', ''),
          ('17', 'Tiang', 'Skur / Guy Wire', ''),
        ])
          {
            'itemId': id,
            'kelompok': k,
            'label': label,
            'fasa': f,
            'fasaNama': f == 'R' ? 'Jalan' : f == 'S' ? 'Tengah' : f == 'T' ? 'Hutan' : '',
            'tier': '1',
            'dipakaiBersama': const ['07', '08', '16', '17'].contains(id),
          },
      ],
      'jenisTemuan': [],
    });

Future<void> _buka(WidgetTester tester, List<String> penyulang) async {
  tester.view.physicalSize = const Size(360 * 3, 2400 * 3);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(MaterialApp(
    home: PapanPeriksaScreen(sesi: _sesi, api: _ApiPalsu(), tiang: _tiang(penyulang), penyulang: '', master: _master()),
  ));
  await tester.pump();
  await tester.pump();
}

Future<void> _centang(WidgetTester tester, String p) async {
  await tester.tap(find.byKey(ValueKey('pilih-$p')));
  await tester.pump();
}

Finder _traves() => find.byWidgetPredicate((w) => w.key is ValueKey<String> && (w.key as ValueKey<String>).value.startsWith('traves-'));

Color _warna(WidgetTester tester, String kunci) => tester.widget<SasaranDiagram>(find.byKey(ValueKey(kunci))).warna;

void main() {
  testWidgets('minimize kartu 2 menyembunyikan pilihan, sorotan, dan kedua sub-bagian; subjudul memuat nama penyulang + progres', (tester) async {
    await _buka(tester, const ['PNY-A', 'PNY-B']);
    await _centang(tester, 'PNY-A');
    await _centang(tester, 'PNY-B');
    expect(find.byKey(const ValueKey('pilih-penyulang')), findsOneWidget);
    expect(find.byKey(const ValueKey('sorotan-penyulang')), findsOneWidget);
    expect(find.text('Indikator Tiang'), findsOneWidget);
    expect(find.text('Komponen Inspeksi'), findsOneWidget);
    await tester.tap(find.text('Data Inspeksi'));
    await tester.pump();
    expect(find.byKey(const ValueKey('pilih-penyulang')), findsNothing);
    expect(find.byKey(const ValueKey('sorotan-penyulang')), findsNothing);
    expect(find.text('Indikator Tiang'), findsNothing);
    expect(find.text('Komponen Inspeksi'), findsNothing);
    expect(find.text('Buka semua'), findsNothing);
    expect(find.text('PNY-A + PNY-B · Tier 1 · Visual · 0/14 terisi'), findsOneWidget);
    expect(find.text('Simpan Hasil Inspeksi'), findsOneWidget, reason: 'bar simpan tidak ikut tersembunyi');
    await tester.tap(find.text('Data Inspeksi'));
    await tester.pump();
    expect(find.byKey(const ValueKey('pilih-penyulang')), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('2 penyulang tanpa bawaan: papan tidak tampil sampai dicentang; 1 = papan tunggal; 2 = papan gabungan', (tester) async {
    await _buka(tester, const ['PNY-A', 'PNY-B']);
    expect(find.text('PILIH PENYULANG YANG DIINSPEKSI'), findsOneWidget);
    expect(find.text('Pilih penyulang yang diinspeksi dulu.'), findsOneWidget);
    expect(find.byKey(const ValueKey('sorotan-penyulang')), findsNothing);
    expect(find.byType(DiagramTiang), findsNothing);
    expect(find.byType(DiagramTingkat), findsNothing);
    expect(find.text('Inspeksi Lebih dari 1 Penyulang'), findsNothing, reason: 'saklar multi dihapus');
    await _centang(tester, 'PNY-A');
    expect(find.text('⚡ PENYULANG YANG DIINSPEKSI'), findsOneWidget);
    expect(find.byType(DiagramTiang), findsOneWidget);
    expect(find.byType(DiagramTingkat), findsNothing);
    expect(find.text('Simpan Tier 1 (5 belum lengkap)'), findsNothing, reason: 'papan 1 penyulang berisi 9 kotak');
    expect(find.textContaining('Simpan Tier 1'), findsOneWidget);
    await _centang(tester, 'PNY-B');
    expect(find.text('⚡ INSPEKSI 2 PENYULANG SEKALIGUS'), findsOneWidget);
    expect(find.textContaining('diisi sekali untuk semua penyulang'), findsOneWidget);
    expect(find.byType(DiagramTiang), findsNothing);
    expect(find.byType(DiagramTingkat), findsOneWidget);
    expect(find.text('Simpan Hasil Inspeksi'), findsOneWidget);
    await _centang(tester, 'PNY-A');
    expect(find.byType(DiagramTiang), findsOneWidget, reason: 'kembali ke papan tunggal PNY-B');
    await _centang(tester, 'PNY-B');
    expect(find.text('Pilih penyulang yang diinspeksi dulu.'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Pilih semua / Kosongkan; maksimal 3; satu penyulang di tiang otomatis terpilih tanpa kartu pilihan', (tester) async {
    await _buka(tester, const ['PNY-A', 'PNY-B', 'PNY-C', 'PNY-D']);
    await tester.tap(find.byKey(const ValueKey('pilih-semua')));
    await tester.pump();
    expect(find.byType(DiagramTingkat), findsOneWidget);
    expect(_traves(), findsNWidgets(3));
    await _centang(tester, 'PNY-D');
    expect(find.text('Maksimal 3 penyulang sekaligus'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('pilih-kosong')));
    await tester.pump();
    expect(find.byType(DiagramTingkat), findsNothing);
    expect(find.text('Pilih penyulang yang diinspeksi dulu.'), findsOneWidget);
  });

  testWidgets('tiang 1 penyulang: otomatis terpilih, kartu pilihan tidak tampil, sorotan satu penyulang + diagram biasa', (tester) async {
    await _buka(tester, const ['PNY-A']);
    expect(find.byKey(const ValueKey('pilih-penyulang')), findsNothing);
    expect(find.text('⚡ PENYULANG YANG DIINSPEKSI'), findsOneWidget);
    expect(find.byType(DiagramTiang), findsOneWidget);
    expect(find.byType(DiagramTingkat), findsNothing);
  });

  testWidgets('Buka semua / Tutup semua mengatur kedua sub-bagian dan semua kartu kategori; klik satu kategori hanya mengubah kategori itu', (tester) async {
    await _buka(tester, const ['PNY-A', 'PNY-B']);
    await _centang(tester, 'PNY-A');
    await _centang(tester, 'PNY-B');
    expect(find.text('Penyulang PNY-A'), findsNWidgets(2), reason: 'Isolator + Perlengkapan terbuka');
    await tester.tap(find.text('Isolator'));
    await tester.pump();
    expect(find.text('Penyulang PNY-A'), findsOneWidget, reason: 'hanya Isolator yang menutup');
    await tester.tap(find.text('Tutup semua'));
    await tester.pump();
    expect(find.byType(DiagramTingkat), findsNothing);
    expect(find.text('Komponen Inspeksi'), findsOneWidget);
    expect(find.text('Isolator'), findsNothing, reason: 'sub-bagian Komponen ikut tertutup');
    await tester.tap(find.text('Komponen Inspeksi'));
    await tester.pump();
    expect(find.text('Isolator'), findsOneWidget);
    expect(find.text('Perlengkapan'), findsOneWidget);
    expect(find.text('Penyulang PNY-A'), findsNothing, reason: 'semua kategori tertutup oleh Tutup semua');
    await tester.tap(find.text('Buka semua'));
    await tester.pump();
    expect(find.byType(DiagramTingkat), findsOneWidget);
    expect(find.text('Penyulang PNY-A'), findsNWidgets(2), reason: 'semua kategori terbuka lagi');
    expect(tester.takeException(), isNull);
  });

  testWidgets('Tutup semua / Buka semua pada papan 1 penyulang: kartu kategori ikut', (tester) async {
    await _buka(tester, const ['PNY-A']);
    expect(find.text('Sisa Baik'), findsNWidgets(5), reason: 'lima kategori terbuka');
    await tester.tap(find.text('Tutup semua'));
    await tester.pump();
    expect(find.byType(DiagramTiang), findsNothing);
    await tester.tap(find.text('Komponen Inspeksi'));
    await tester.pump();
    expect(find.text('Sisa Baik'), findsNothing, reason: 'kategori tertutup');
    expect(find.text('Isolator'), findsOneWidget);
    await tester.tap(find.text('Isolator'));
    await tester.pump();
    expect(find.text('Sisa Baik'), findsOneWidget);
    await tester.tap(find.text('Buka semua'));
    await tester.pump();
    expect(find.text('Sisa Baik'), findsNWidgets(5));
    expect(find.byType(DiagramTiang), findsOneWidget);
  });

  testWidgets('Indikator Tiang bisa diminimize dan keterangan n/m diperiksa', (tester) async {
    await _buka(tester, const ['PNY-A', 'PNY-B']);
    await _centang(tester, 'PNY-A');
    await _centang(tester, 'PNY-B');
    expect(find.text('0/14 diperiksa'), findsOneWidget);
    expect(find.text('5 kategori'), findsOneWidget);
    await tester.tap(find.text('Indikator Tiang'));
    await tester.pump();
    expect(find.byType(DiagramTingkat), findsNothing);
    expect(find.text('Komponen Inspeksi'), findsOneWidget);
    expect(find.text('Isolator'), findsOneWidget, reason: 'sub-bagian Komponen tetap terbuka');
    await tester.tap(find.text('Indikator Tiang'));
    await tester.pump();
    expect(find.byType(DiagramTingkat), findsOneWidget);
  });

  testWidgets('indikator kepala tiang: jumlah traves mengikuti jumlah penyulang terpilih (1 diagram lama, 2 dan 3 bertingkat)', (tester) async {
    await _buka(tester, const ['PNY-A', 'PNY-B', 'PNY-C']);
    await _centang(tester, 'PNY-A');
    expect(find.byType(DiagramTiang), findsOneWidget);
    expect(_traves(), findsNothing);
    await _centang(tester, 'PNY-B');
    expect(find.byType(DiagramTingkat), findsOneWidget);
    expect(_traves(), findsNWidgets(2));
    expect(find.byKey(const ValueKey('traves-0')), findsOneWidget);
    expect(find.byKey(const ValueKey('traves-1')), findsOneWidget);
    for (final f in ['R', 'S', 'T']) {
      expect(find.byKey(ValueKey('isolator-0-$f')), findsOneWidget);
      expect(find.byKey(ValueKey('isolator-1-$f')), findsOneWidget);
      expect(find.byKey(ValueKey('top-ties-1-$f')), findsOneWidget);
    }
    await _centang(tester, 'PNY-C');
    expect(_traves(), findsNWidgets(3));
    expect(find.byKey(const ValueKey('traves-2')), findsOneWidget);
    expect(find.textContaining('traves'), findsNothing, reason: 'tidak ada chip "n traves"');
    expect(find.text('Semua penyulang (digabung)'), findsOneWidget);
    for (final p in ['PNY-A', 'PNY-B', 'PNY-C']) {
      expect(find.byKey(ValueKey('rekap-$p')), findsOneWidget);
    }
    expect(tester.takeException(), isNull);
  });

  testWidgets('warna tiap tingkat mengikuti status papan penyulangnya; tiang/ROW/Skur/Akar dari isian gabungan', (tester) async {
    await _buka(tester, const ['PNY-A', 'PNY-B']);
    await _centang(tester, 'PNY-A');
    await _centang(tester, 'PNY-B');
    expect(_warna(tester, 'traves-0'), warnaBagian(null));
    expect(_warna(tester, 'isolator-0-R'), warnaBagian(null));
    expect(_warna(tester, 'tiang'), warnaBagian(null));
    // Sisa Baik di kategori Isolator penyulang pertama: hanya isolator tingkat 1 menjadi hijau
    await tester.tap(find.text('✓ Sisa Baik (3)').first);
    await tester.pump();
    expect(_warna(tester, 'isolator-0-R'), warnaBagian(StatusItem.baik));
    expect(_warna(tester, 'isolator-0-T'), warnaBagian(StatusItem.baik));
    expect(_warna(tester, 'isolator-1-R'), warnaBagian(null), reason: 'tingkat 2 belum diisi');
    expect(_warna(tester, 'traves-0'), warnaBagian(null));
    // Tidak Dicek untuk semua sisa: semua bagian abu
    await tester.ensureVisible(find.text('Sisa yang belum: Tidak Dicek'));
    await tester.pump();
    await tester.tap(find.text('Sisa yang belum: Tidak Dicek'));
    await tester.pump();
    expect(_warna(tester, 'isolator-1-S'), warnaBagian(StatusItem.tidakDicek));
    expect(_warna(tester, 'traves-1'), warnaBagian(StatusItem.tidakDicek));
    expect(_warna(tester, 'tiang'), warnaBagian(StatusItem.tidakDicek));
    expect(_warna(tester, 'row'), warnaBagian(StatusItem.tidakDicek));
    expect(_warna(tester, 'isolator-0-R'), warnaBagian(StatusItem.baik), reason: 'yang sudah Baik tidak berubah');
    expect(tester.takeException(), isNull);
  });

  testWidgets('ketuk traves tingkat 2 membuka lembar item Travers milik penyulang itu', (tester) async {
    await _buka(tester, const ['PNY-A', 'PNY-B']);
    await _centang(tester, 'PNY-A');
    await _centang(tester, 'PNY-B');
    await tester.ensureVisible(find.byKey(const ValueKey('traves-1')));
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('traves-1')));
    await tester.pumpAndSettle();
    expect(find.byType(BottomSheet), findsOneWidget);
    expect(find.text('Travers'), findsWidgets);
    expect(tester.takeException(), isNull);
  });
}
