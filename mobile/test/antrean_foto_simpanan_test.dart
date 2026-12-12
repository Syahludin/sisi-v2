import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/core/api_client.dart';
import 'package:sisi_row/features/inspeksi_tiang/antrean_inspeksi_tiang.dart';
import 'package:sisi_row/features/inspeksi_tiang/simpanan_inspeksi.dart';

void main() {
  late Directory dir;
  setUp(() => dir = Directory.systemTemp.createTempSync('foto_ins'));
  tearDown(() => dir.deleteSync(recursive: true));

  test('foto dikirim terpisah SESUDAH data, memakai tiangRealisasiId jawaban server; gagal sinyal di foto = data tidak dikirim ulang', () async {
    final a = AntreanInspeksiTiang(File('${dir.path}/a.json'));
    await a.tambah({'idLokal': 'L1', 'tiangId': 't1', 'penyulang': 'P', 'tier': 'Tier 1'}, foto: [
      {'jenis': 'TEMUAN', 'itemId': '01', 'path': '/f1.jpg'},
      {'jenis': 'THERMAL', 'titik': {'komponen': 'ISOLATOR'}, 'path': '/f2.jpg'},
    ]);
    var kirimData = 0;
    final urutan = <String>[];
    var putus = true;
    Future<Map<String, dynamic>?> data(Map<String, dynamic> d) async {
      kirimData++;
      urutan.add('data');
      return {'tiangRealisasiId': 'R9'};
    }

    Future<void> foto(Map<String, dynamic> f, String id) async {
      if (f['path'] == '/f2.jpg' && putus) throw const SocketException('putus');
      urutan.add('${f['jenis']}@$id');
    }

    final r = await a.kirim(data, kirimFoto: foto);
    expect([r.putus, r.terkirim], [true, 0]);
    final sisa = (await a.daftar()).single;
    expect([sisa.dataTerkirim, sisa.fotoSisa, sisa.fotoBelumLengkap], [true, 1, true]);
    // layar daftar tiang menyebut foto belum lengkap lewat untukTiang
    expect((await a.untukTiang('t1')).single.fotoBelumLengkap, isTrue);
    expect(await a.adaUntuk('P', 'Tier 1'), isTrue, reason: 'Kirim Laporan tetap menunggu foto');

    putus = false;
    final r2 = await a.kirim(data, kirimFoto: foto);
    expect(r2.terkirim, 1);
    expect(kirimData, 1, reason: 'data tidak dikirim ulang');
    expect(urutan, ['data', 'TEMUAN@R9', 'THERMAL@R9']);
    expect(await a.daftar(), isEmpty);
  });

  test('hasil data tanpa foto menyusul langsung selesai dan keluar dari antrean', () async {
    final a = AntreanInspeksiTiang(File('${dir.path}/b.json'));
    await a.tambah({'idLokal': 'L2', 'tiangId': 't2', 'penyulang': 'P', 'tier': 'Tier 2'});
    final r = await a.kirim((d) async => {'tiangRealisasiId': 'R1'}, kirimFoto: (f, id) async {});
    expect([r.terkirim, r.hasil['L2']?['tiangRealisasiId']], [1, 'R1']);
    expect(await a.jumlah(), 0);
  });

  test('foto yang ditolak server menandai baris (foto sisa tetap), bukan membuang data', () async {
    final a = AntreanInspeksiTiang(File('${dir.path}/c.json'));
    await a.tambah({'idLokal': 'L3', 'tiangId': 't3', 'penyulang': 'P', 'tier': 'Tier 1'}, foto: [{'jenis': 'TEMUAN', 'path': '/x.jpg'}]);
    final r = await a.kirim((d) async => {'tiangRealisasiId': 'R3'}, kirimFoto: (f, id) async => throw ApiException('FOTO_DITOLAK'));
    expect(r.gagal, 1);
    final x = (await a.daftar()).single;
    expect([x.dataTerkirim, x.galat, x.fotoSisa], [true, 'FOTO_DITOLAK', 1]);
  });

  test('simpanan lokal: tulis / baca per akun, berkas rusak = null, berlaku hanya hari yang sama', () async {
    final s1 = SimpananInspeksi(dir, 'u1'), s2 = SimpananInspeksi(dir, 'u2');
    expect(await s1.baca('master'), isNull);
    await s1.tulis('master', {'a': 1, '_tanggal': tanggalHariIni()});
    expect((await s1.baca('master'))!['a'], 1);
    expect(await s2.baca('master'), isNull, reason: 'akun lain tidak melihat simpanan akun ini');
    await s1.tulis('terbuka_JLR 1', {'x': 2});
    expect((await s1.baca('terbuka_JLR 1'))!['x'], 2);
    final rusak = dir.listSync().whereType<File>().firstWhere((f) => f.path.contains('master'));
    await rusak.writeAsString('{bukan json');
    expect(await s1.baca('master'), isNull);
    final h = DateTime(2026, 12, 4, 7);
    expect(tanggalHariIni(h), '2026-12-04');
    expect(berlakuHariIni({'_tanggal': '2026-12-04'}, h), isTrue);
    expect(berlakuHariIni({'_tanggal': '2026-12-03'}, h), isFalse);
    expect(berlakuHariIni(null, h), isFalse);
  });

  test('H6: KM_AWAL_BELUM_ADA sementara (tiang tetap di antrean); LAPORAN_SUDAH_DIKIRIM tidak', () {
    expect(galatSementara(ApiException('KM_AWAL_BELUM_ADA')), isTrue);
    expect(galatSementara(ApiException('LAPORAN_SUDAH_DIKIRIM')), isFalse);
  });
}
