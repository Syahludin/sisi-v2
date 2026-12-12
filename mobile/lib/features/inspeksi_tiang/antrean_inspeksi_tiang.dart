import 'dart:async';
import 'dart:convert';
import 'dart:io';

import '../../core/api_client.dart';

/// Antrean kirim inspeksi tiang (aturan offline H, spec realisasi-tiang): simpan ke berkas HP lebih dulu, kirim saat ada sinyal.
/// - Kiriman ulang memakai `idLokal` yang sama (server idempoten). Simpan ulang tiang + penyulang + tier yang sama menimpa isi antrean (H6).
/// - H4 (3 Des 2026): DATA dikirim lebih dulu tanpa foto (`fotoMenyusul`), lalu tiap foto diunggah terpisah dengan kunci baris yang sama
///   (`tiangRealisasiId` dari jawaban server + item / titik). Baris yang datanya sudah masuk tetapi fotonya belum = "foto belum lengkap".
/// - Baris yang gagal 3 kali tetap di HP bertanda galat dan tidak dihapus otomatis (H9).
class ItemAntreanIns {
  ItemAntreanIns({required this.data, List<Map<String, dynamic>>? foto, this.dataTerkirim = false, Map<String, dynamic>? hasil, this.percobaan = 0, this.galat = ''})
      : foto = foto ?? [],
        hasil = hasil ?? {};
  final Map<String, dynamic> data;

  /// Foto menyusul: {jenis: TEMUAN | THERMAL, itemId?, jenisTemuanId?, titik?, path, terkirim}.
  final List<Map<String, dynamic>> foto;
  bool dataTerkirim;

  /// Jawaban simpanInspeksiTiang (kode tiang, jumlah temuan, tiangRealisasiId untuk foto).
  Map<String, dynamic> hasil;
  int percobaan;
  String galat;

  String get idLokal => '${data['idLokal']}';
  String get kunci => '${data['tiangId']}|${data['penyulang']}|${data['tier']}';
  String get tiangId => '${data['tiangId']}';
  String get penyulang => '${data['penyulang']}';
  String get tier => '${data['tier']}';
  bool get macet => percobaan >= 3;
  int get fotoSisa => foto.where((f) => f['terkirim'] != true).length;

  /// Data sudah di server, foto masih menunggu.
  bool get fotoBelumLengkap => dataTerkirim && fotoSisa > 0;

  Map<String, dynamic> toJson() => {'data': data, 'foto': foto, 'dataTerkirim': dataTerkirim, 'hasil': hasil, 'percobaan': percobaan, 'galat': galat};
  static ItemAntreanIns dariJson(Map<String, dynamic> j) => ItemAntreanIns(
        data: Map<String, dynamic>.from(j['data'] as Map),
        foto: [for (final f in (j['foto'] as List? ?? const [])) if (f is Map) Map<String, dynamic>.from(f)],
        dataTerkirim: j['dataTerkirim'] == true,
        hasil: j['hasil'] is Map ? Map<String, dynamic>.from(j['hasil'] as Map) : null,
        percobaan: (j['percobaan'] as num?)?.toInt() ?? 0,
        galat: '${j['galat'] ?? ''}',
      );
}

typedef HasilKirimIns = ({int terkirim, int gagal, bool putus, Map<String, Map<String, dynamic>> hasil});

/// Galat jaringan / server sementara: kirim ulang nanti. Selain itu (validasi, aturan) = gagal tetap, tidak diulang tanpa perubahan.
bool galatSementara(Object e) {
  // KM_AWAL_BELUM_ADA: km awal Tier masih belum sampai server, tiang tetap di antrean
  if (e is ApiException) return e.kode.startsWith('HTTP_5') || e.kode == 'RESPON_BUKAN_JSON' || e.kode == 'SERVER_SIBUK' || e.kode == 'GPS_TIDAK_SIAP' || e.kode == 'KM_AWAL_BELUM_ADA';
  return true; // SocketException, TimeoutException, ClientException, ...
}

class AntreanInspeksiTiang {
  AntreanInspeksiTiang(this._berkas);
  final File _berkas;
  Future<void> _rantai = Future<void>.value();

  Future<T> _kunci<T>(Future<T> Function() f) {
    final c = Completer<T>();
    _rantai = _rantai.then((_) async {
      try {
        c.complete(await f());
      } catch (e, s) {
        c.completeError(e, s);
      }
    });
    return c.future;
  }

  /// Isi antrean dibaca; item km awal Tier versi 1.0.97 (jenis 'KM', kini tidak dikenal) dibuang sekali saat dibaca (tanpa galat).
  Future<List<ItemAntreanIns>> _baca() async {
    if (!await _berkas.exists()) return [];
    try {
      final j = jsonDecode(await _berkas.readAsString());
      final l = [for (final x in (j as List)) ItemAntreanIns.dariJson(Map<String, dynamic>.from(x as Map))];
      return [for (final x in l) if (x.data['jenis'] != 'KM') x];
    } catch (_) {
      return [];
    }
  }

  Future<void> _tulis(List<ItemAntreanIns> l) async {
    await _berkas.parent.create(recursive: true);
    final tmp = File('${_berkas.path}.tmp');
    await tmp.writeAsString(jsonEncode([for (final x in l) x.toJson()]), flush: true);
    await tmp.rename(_berkas.path);
  }

  Future<List<ItemAntreanIns>> daftar() => _kunci(_baca);

  Future<int> jumlah() async => (await daftar()).length;

  /// Tambah; antrean yang sama kuncinya ditimpa (isi terbaru, percobaan diulang dari nol). [foto] = foto menyusul baris ini.
  Future<void> tambah(Map<String, dynamic> data, {List<Map<String, dynamic>> foto = const []}) => _kunci(() async {
        final l = await _baca();
        final baru = ItemAntreanIns(data: data, foto: [for (final f in foto) {...f, 'terkirim': false}]);
        final i = l.indexWhere((x) => x.kunci == baru.kunci);
        if (i >= 0) {
          l[i] = baru;
        } else {
          l.add(baru);
        }
        await _tulis(l);
      });

  /// Masih ada isian [tier] untuk [penyulang] di antrean (data atau fotonya): tombol Kirim Laporan menunggu antrean kosong (H7).
  Future<bool> adaUntuk(String penyulang, String tier) async => (await daftar()).any((x) => x.penyulang == penyulang && x.tier == tier);

  /// Masih ada isian Tier [tier] di antrean (inspeksi penyulang mana pun): tombol Tier menunggu antrean Tier itu kosong.
  Future<bool> adaUntukTier(String tier) async => (await daftar()).any((x) => x.tier == tier);

  /// Isi antrean untuk tiang [tiangId] (tanda di daftar tiang: menunggu kirim / foto belum lengkap / gagal).
  Future<List<ItemAntreanIns>> untukTiang(String tiangId) async => [for (final x in await daftar()) if (x.tiangId == tiangId) x];

  Future<void> buang(String idLokal) => _kunci(() async => _tulis([for (final x in await _baca()) if (x.idLokal != idLokal) x]));

  Future<void> _ubah(ItemAntreanIns item, void Function(ItemAntreanIns x) f) => _kunci(() async {
        final l = await _baca();
        for (final x in l) {
          if (x.kunci == item.kunci && x.idLokal == item.idLokal) f(x);
        }
        await _tulis(l);
      });

  /// Kirim berurutan. Per baris: data lewat [kirimData] (jawaban server disimpan), lalu tiap foto lewat [kirimFoto] dengan
  /// `tiangRealisasiId` jawaban itu. Galat jaringan menghentikan putaran (sisa menunggu), galat aturan menandai baris.
  /// [hanya] = kirim satu baris saja (layar simpan). Hasil: jawaban server per idLokal yang datanya terkirim di putaran ini.
  Future<HasilKirimIns> kirim(Future<Map<String, dynamic>?> Function(Map<String, dynamic> data) kirimData,
      {Future<void> Function(Map<String, dynamic> foto, String tiangRealisasiId)? kirimFoto, String? hanya}) async {
    var ok = 0, gagal = 0;
    final hasil = <String, Map<String, dynamic>>{};
    for (final item in await daftar()) {
      if (hanya != null && item.idLokal != hanya) continue;
      if (item.macet) {
        gagal++;
        continue;
      }
      try {
        if (!item.dataTerkirim) {
          final r = await kirimData(item.data) ?? const <String, dynamic>{};
          item
            ..dataTerkirim = true
            ..hasil = Map<String, dynamic>.from(r);
          hasil[item.idLokal] = item.hasil;
          await _ubah(item, (x) => x
            ..dataTerkirim = true
            ..hasil = item.hasil
            ..galat = '');
        }
        final idBaris = '${item.hasil['tiangRealisasiId'] ?? item.idLokal}';
        for (var i = 0; i < item.foto.length; i++) {
          final f = item.foto[i];
          if (f['terkirim'] == true) continue;
          if (kirimFoto == null) break;
          await kirimFoto(f, idBaris);
          f['terkirim'] = true;
          await _ubah(item, (x) {
            if (i < x.foto.length) x.foto[i]['terkirim'] = true;
          });
        }
        if (kirimFoto != null || item.foto.isEmpty) {
          await _kunci(() async => _tulis([for (final x in await _baca()) if (x.idLokal != item.idLokal || x.kunci != item.kunci) x]));
          ok++;
        }
      } catch (e) {
        if (galatSementara(e)) return (terkirim: ok, gagal: gagal, putus: true, hasil: hasil);
        gagal++;
        await _ubah(item, (x) {
          x.percobaan++;
          x.galat = e is ApiException ? e.kode : '$e';
        });
      }
    }
    return (terkirim: ok, gagal: gagal, putus: false, hasil: hasil);
  }
}
