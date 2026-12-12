import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/inspeksi_tiang/daftar_model.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_model.dart';
import 'package:sisi_row/features/tiang/tiang_model.dart';

Tiang _t(String id, String induk, {List<String> peny = const ['PNY-A'], String status = 'TERVERIFIKASI', double? lat, double? lng, Map<String, dynamic> lain = const {}}) => Tiang({
      'tiangId': id,
      'nama': id,
      'statusVerifikasi': status,
      'lat': lat,
      'lng': lng,
      ...lain,
      'sirkuit': [for (final p in peny) {'sirkuitId': '$id-$p', 'penyulang': p, 'indukTiangId': induk}],
    });

RingkasanHarian _h(List<Map<String, dynamic>> tiang) => RingkasanHarian({'laporan': [], 'tiang': tiang});

void main() {
  final tiang = [_t('a', ''), _t('b', 'a'), _t('c', 'b'), _t('d', 'a')];

  test('kelompok per penyulang, nomor jalur berurutan, Berikutnya = tiang pertama yang belum', () {
    final d = DaftarInspeksi(tiang: tiang, harian: _h([
      {'tiangId': 'a', 'penyulang': 'PNY-A', 'tier': '1', 'hasil': 'BAIK', 'jumlahTemuan': 0},
      {'tiangId': 'b', 'penyulang': 'PNY-A', 'tier': '1', 'hasil': 'PERLU_PERBAIKAN', 'jumlahTemuan': 2},
    ]));
    final k = d.kelompok.single;
    expect(k.tiang.map((x) => x.tiang.id), ['a', 'b', 'c', 'd']);
    expect(k.tiang.map((x) => x.urutan), [1, 2, 3, 4]);
    expect(k.tiang.map((x) => x.hasil), [HasilHariIni.baik, HasilHariIni.temuan, HasilHariIni.belum, HasilHariIni.belum]);
    expect(k.tiang.where((x) => x.berikutnya).map((x) => x.tiang.id), ['c']);
    expect([d.total, d.diinspeksi, d.denganTemuan], [4, 2, 1]);
    expect(k.progres, 0.5);
  });

  test('tiang dua penyulang dihitung dua kali; hasil pin dari semua penyulangnya', () {
    final dua = [_t('a', '', peny: ['PNY-A', 'PNY-B'])];
    final d = DaftarInspeksi(tiang: dua, harian: _h([
      {'tiangId': 'a', 'penyulang': 'PNY-A', 'tier': '1', 'hasil': 'BAIK'},
    ]));
    expect(d.kelompok.map((k) => k.nama), ['PNY-A', 'PNY-B']);
    expect(d.total, 2);
    expect(d.diinspeksi, 1);
    expect(d.hasilTiang('a'), HasilHariIni.belum, reason: 'satu penyulang belum = pin belum');
    expect(d.kelompok.first.tiang.single.tanda, '2 penyulang');
  });

  test('tidak ditemukan dihitung hanya bila pernah diinspeksi; Tier 2 saja belum dihitung', () {
    final d = DaftarInspeksi(tiang: tiang, harian: _h([
      {'tiangId': 'a', 'penyulang': 'PNY-A', 'tier': '', 'hasil': 'TIDAK_DITEMUKAN', 'dihitung': true},
      {'tiangId': 'b', 'penyulang': 'PNY-A', 'tier': '', 'hasil': 'TIDAK_DITEMUKAN', 'dihitung': false},
      {'tiangId': 'c', 'penyulang': 'PNY-A', 'tier': '2', 'hasil': 'BAIK'},
    ]));
    final h = {for (final x in d.kelompok.single.tiang) x.tiang.id: x.hasil};
    expect(h['a'], HasilHariIni.tidakDitemukan);
    expect(h['b'], HasilHariIni.tidakDihitung);
    expect(h['c'], HasilHariIni.tier2Saja);
    expect(d.diinspeksi, 1);
  });

  test('tanda terpenting: tertahan > cek admin > n terbuka > perubahan data', () {
    final t = [
      _t('a', ''),
      _t('b', 'a', lain: {'perluCekLapangan': true}),
      _t('c', 'b'),
      _t('d', 'c', lain: {'usulan': {'oleh': 'x'}}),
    ];
    final d = DaftarInspeksi(
      tiang: t,
      terbuka: [TemuanTerbuka({'tiangId': 'c', 'penyulang': 'PNY-A', 'itemId': '01'}), TemuanTerbuka({'tiangId': 'a', 'penyulang': 'PNY-B', 'itemId': '05'})],
      bersama: {'05'},
      tertahan: {'a'},
    );
    final tanda = {for (final x in d.kelompok.single.tiang) x.tiang.id: x.tanda};
    expect(tanda, {'a': 'Tertahan di HP', 'b': 'Cek admin', 'c': '1 terbuka', 'd': 'Ada perubahan data'});
  });

  test('peta v29: semua tiang berkoordinat (terverifikasi dan belum); tanpa koordinat dihitung tidakDiPeta', () {
    final t = [
      _t('a', '', lat: -3.0, lng: 106.0),
      _t('b', 'a', status: 'DATA_AWAL', lat: -3.0, lng: 106.1),
      _t('c', 'b'),
    ];
    final d = DaftarInspeksi(tiang: t);
    expect(d.tiangPeta.map((x) => x.id), ['a', 'b']);
    expect(d.tidakDiPeta, 1);
    expect(d.perluVerifikasi, 1);
  });

  test('kelompok: belum terverifikasi = 3 huruf nomor tiang; terverifikasi = nama penyulang (BEN0001 di Bikang masuk Bikang)', () {
    Tiang n(String id, String nomor, String status, List<String> peny) => Tiang({
          'tiangId': id,
          'nama': id,
          'nomorTiang': nomor,
          'statusVerifikasi': status,
          'sirkuit': [for (final p in peny) {'sirkuitId': '$id-$p', 'penyulang': p, 'indukTiangId': ''}],
        });
    final a = n('a', 'BEN0001', 'BELUM', []);
    final b = n('b', 'BEN0002', 'DATA_AWAL', ['Bikang']);
    final c = n('c', 'BEN0003', 'TERVERIFIKASI', ['Bikang']);
    final dua = n('d', 'PLS0001', 'TERVERIFIKASI', ['Palas', 'Bikang']);
    final pendek = n('e', 'P1', 'BELUM', []);
    final kosong = Tiang({'tiangId': 'f', 'nama': '', 'statusVerifikasi': 'BELUM'});
    expect(kelompokTiang(a), ['BEN']);
    expect(kelompokTiang(b), ['BEN'], reason: 'data awal belum terverifikasi admin: tetap kelompok kode');
    expect(kelompokTiang(c), ['Bikang']);
    expect(kelompokTiang(dua), ['Palas', 'Bikang']);
    expect(kelompokTiang(pendek), ['P1']);
    expect(kelompokTiang(kosong), ['Lainnya']);
    final d = DaftarInspeksi(tiang: [a, b, c, dua, pendek, kosong]);
    expect({for (final k in d.kelompok) k.nama: k.tiang.map((x) => x.tiang.id).toList()}, {
      'Bikang': ['c', 'd'],
      'BEN': ['a', 'b'],
      'Lainnya': ['f'],
      'P1': ['e'],
      'Palas': ['d'],
    });
    expect(d.kelompok.firstWhere((k) => k.nama == 'BEN').dariKode, isTrue);
    expect(d.kelompok.firstWhere((k) => k.nama == 'Bikang').dariKode, isFalse);
  });

  test('saring kelompok; mode server lama memakai nama penyulang saja', () {
    final t = [..._t2(), _t('z', '', peny: [])];
    final d = DaftarInspeksi(tiang: t);
    expect(d.saring('PNY-B').single.nama, 'PNY-B');
    expect(d.saring(null).length, 3);
    final lama = DaftarInspeksi(tiang: t, perPenyulang: true);
    expect(lama.total, 2);
    expect(lama.saring(null).length, 3);
  });

  test('tiang tanpa nama nomor memakai nama; labelVerifikasi', () {
    expect(labelVerifikasi(_t('a', '')), 'Terverifikasi');
    expect(labelVerifikasi(_t('a', '', status: 'DATA_AWAL')), 'Menunggu verifikasi');
    expect(labelVerifikasi(_t('a', '', status: 'BELUM')), 'Belum');
    expect(labelVerifikasi(_t('a', '', lain: {'usulan': {}})), 'Perubahan menunggu admin');
  });

  test('warna status tiang: merah (temuan) > orange (menunggu verifikasi) > abu (belum ada data) > hijau (terverifikasi)', () {
    expect(warnaTiang(_t('a', ''), adaTemuan: true), WarnaTiang.merah);
    expect(warnaTiang(_t('a', ''), adaTemuan: false), WarnaTiang.hijau);
    expect(warnaTiang(_t('a', '', status: 'DATA_AWAL')), WarnaTiang.orange);
    expect(warnaTiang(_t('a', '', status: 'DATA_AWAL'), adaTemuan: true), WarnaTiang.merah, reason: 'temuan menang atas menunggu verifikasi');
    expect(warnaTiang(_t('a', '', status: 'BELUM')), WarnaTiang.abu);
    expect(warnaTiang(_t('a', '', lain: {'usulan': {'oleh': 'x'}})), WarnaTiang.orange, reason: 'perubahan menunggu admin = orange');
    final d = DaftarInspeksi(
      tiang: [_t('a', ''), _t('b', 'a', status: 'DATA_AWAL'), _t('c', 'b', status: 'BELUM'), _t('d', 'c')],
      harian: _h([{'tiangId': 'd', 'penyulang': 'PNY-A', 'tier': '1', 'hasil': 'PERLU_PERBAIKAN', 'jumlahTemuan': 1}]),
      terbuka: [TemuanTerbuka({'tiangId': 'a', 'penyulang': 'PNY-A', 'itemId': '01'})],
    );
    final w = {for (final x in d.kelompok.expand((k) => k.tiang)) x.tiang.id: x.warna};
    expect(w, {'a': WarnaTiang.merah, 'b': WarnaTiang.orange, 'c': WarnaTiang.abu, 'd': WarnaTiang.merah});
  });
}

List<Tiang> _t2() => [_t('x', '', peny: ['PNY-A']), _t('y', '', peny: ['PNY-B'])];
