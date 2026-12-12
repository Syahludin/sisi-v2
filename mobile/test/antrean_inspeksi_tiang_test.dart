import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/core/api_client.dart';
import 'package:sisi_row/features/inspeksi_tiang/antrean_inspeksi_tiang.dart';

Map<String, dynamic> _d(String id, {String tiang = 't1', String peny = 'PNY-A', String tier = 'Tier 1'}) => {'idLokal': id, 'tiangId': tiang, 'penyulang': peny, 'tier': tier};

void main() {
  late Directory dir;
  late AntreanInspeksiTiang a;
  setUp(() {
    dir = Directory.systemTemp.createTempSync('antre_ins');
    a = AntreanInspeksiTiang(File('${dir.path}/a.json'));
  });
  tearDown(() => dir.deleteSync(recursive: true));

  test('H11: item km awal lama (jenis KM) di berkas dibuang saat dibaca; item tiang tetap ada', () async {
    final berkas = File('${dir.path}/a.json');
    await berkas.writeAsString(jsonEncode([
      {'data': {'idLokal': 'k1', 'jenis': 'KM', 'tier': 'Tier 1', 'kmAwal': 12340}, 'foto': [], 'dataTerkirim': false, 'hasil': {}, 'percobaan': 0, 'galat': ''},
      {'data': _d('i1'), 'foto': [], 'dataTerkirim': false, 'hasil': {}, 'percobaan': 0, 'galat': ''},
    ]));
    final l = await AntreanInspeksiTiang(berkas).daftar();
    expect(l.map((x) => x.idLokal), ['i1']);
  });

  test('tambah menyimpan ke berkas (tahan restart); kunci sama menimpa isi antrean', () async {
    await a.tambah(_d('1'));
    await a.tambah(_d('2', tiang: 't2'));
    await a.tambah({..._d('3'), 'keterangan': 'baru'});
    final baru = AntreanInspeksiTiang(File('${dir.path}/a.json'));
    final l = await baru.daftar();
    expect(l.map((x) => x.idLokal), ['3', '2']);
    expect(l.first.data['keterangan'], 'baru');
    expect(await baru.adaUntuk('PNY-A', 'Tier 1'), isTrue);
    expect(await baru.adaUntuk('PNY-B', 'Tier 1'), isFalse);
    expect(await baru.adaUntuk('PNY-A', 'Tier 2'), isFalse);
  });

  test('kirim: berhasil dihapus; galat jaringan menghentikan putaran dan sisa tetap; galat aturan menandai baris, 3 kali = macet tapi tidak dihapus', () async {
    await a.tambah(_d('1'));
    await a.tambah(_d('2', tiang: 't2'));
    await a.tambah(_d('3', tiang: 't3'));
    final kirim = <String>[];
    var r = await a.kirim((d) async {
      if (d['idLokal'] == '2') throw const SocketException('putus');
      kirim.add('${d['idLokal']}');
      return null;
    });
    expect([r.terkirim, r.gagal, r.putus, kirim], [1, 0, true, ['1']]);
    expect((await a.daftar()).map((x) => x.idLokal), ['2', '3']);
    for (var i = 0; i < 4; i++) {
      r = await a.kirim((d) async {
        if (d['idLokal'] == '2') throw ApiException('FIELD_WAJIB');
        return null;
      });
    }
    final l = await a.daftar();
    expect(l.map((x) => x.idLokal), ['2'], reason: 'yang sah terkirim, yang ditolak tetap di HP');
    expect([l.first.percobaan, l.first.galat, l.first.macet], [3, 'FIELD_WAJIB', true]);
    expect(r.gagal, 1);
    await a.buang('2');
    expect(await a.jumlah(), 0);
  });

  test('galatSementara: jaringan / 5xx sementara, galat aturan tetap', () {
    expect(galatSementara(const SocketException('x')), isTrue);
    expect(galatSementara(ApiException('HTTP_503')), isTrue);
    expect(galatSementara(ApiException('LAPORAN_SUDAH_DIKIRIM')), isFalse);
    expect(galatSementara(ApiException('DATA_TIDAK_VALID')), isFalse);
  });
}
