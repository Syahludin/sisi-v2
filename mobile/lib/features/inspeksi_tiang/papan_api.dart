import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';

import '../../core/api_client.dart';
import '../../core/sesi.dart';
import '../hartek/foto_lapangan.dart';
import '../tiang/tiang_api.dart';
import 'antrean_inspeksi_tiang.dart';
import 'papan_model.dart';
import 'simpanan_inspeksi.dart';
import 'suhu_model.dart';

/// Pintu ke aksi inspeksi tiang di `inspeksi.php` (Hostinger). Aksi terdaftar di `kAksiInspeksi` supaya [InspeksiApi] mengarahkannya ke PHP.
class PapanApi {
  PapanApi(this._api, this._sesi, {TiangApi? tiangApi}) : _tiangApi = tiangApi;
  final ApiClient _api;
  final Sesi _sesi;

  /// Pintu ke server tiang (kirimFotoTiangPetugas / kirimUsulanTiang). null = kiriman yang membawa foto terbaru / usulan tidak bisa dikirim
  /// dari instans ini dan tetap di antrean (kirim ulang dari layar Inspeksi Tiang).
  final TiangApi? _tiangApi;

  /// Master Papan Periksa disimpan di memori selama aplikasi hidup (berubah hanya bila admin mengubah sheet) dan di berkas HP.
  static MasterPapan? _master;

  /// Temuan terbuka terakhir per tiang (memori): Papan Periksa tetap terbuka tanpa sinyal.
  static final Map<String, List<TemuanTerbuka>> _terbukaTiang = {};

  SimpananInspeksi? _simpanan;
  Future<SimpananInspeksi?> _lokal() async {
    try {
      return _simpanan ??= await SimpananInspeksi.buka(_sesi.userId);
    } catch (_) {
      return null; // tanpa penyimpanan (mis. uji widget): jalan tanpa simpanan lokal
    }
  }

  Future<Map<String, dynamic>> _panggil(String aksi, Map<String, dynamic> data, {int detik = 60}) =>
      _api.call(aksi, token: _sesi.token, data: data, timeout: Duration(seconds: detik));

  /// Tulis simpanan HP tanpa menunggu (gagal tidak menghentikan layar).
  void _simpanLokal(String nama, Map<String, dynamic> j) => unawaited(() async {
        await (await _lokal())?.tulis(nama, j);
      }());

  /// Master: memori -> server (disimpan ke HP) -> simpanan HP bila tanpa sinyal.
  Future<MasterPapan> master({bool paksa = false}) async {
    if (!paksa && _master != null) return _master!;
    try {
      final j = await _panggil('getMasterInspeksiTiang', const {});
      _simpanLokal('master', j);
      return _master = MasterPapan(j);
    } catch (e) {
      final j = await (await _lokal())?.baca('master');
      if (j == null || !galatSementara(e)) rethrow;
      return _master = MasterPapan(j);
    }
  }

  /// Data hari ini: server (disimpan bertanggal) -> simpanan HP hari yang sama bila tanpa sinyal.
  Future<RingkasanHarian> harian() async {
    try {
      final j = await _panggil('getInspeksiTiangHarian', const {});
      _simpanLokal('harian', {...j, '_tanggal': tanggalHariIni()});
      return RingkasanHarian(j);
    } catch (e) {
      final j = await (await _lokal())?.baca('harian');
      if (!berlakuHariIni(j) || !galatSementara(e)) rethrow;
      return RingkasanHarian(j!);
    }
  }

  Future<List<TemuanTerbuka>> terbuka(List<String> tiangIds) async {
    final r = await _panggil('getTemuanTerbukaTiang', {'tiangIds': tiangIds});
    final l = [for (final x in (r['temuan'] as List? ?? const [])) if (x is Map) TemuanTerbuka(Map<String, dynamic>.from(x))];
    for (final id in tiangIds) {
      _terbukaTiang[id] = [for (final t in l) if (t.tiangId == id) t];
    }
    return l;
  }

  /// Isian Tier 1 satu tiang pada satu penyulang yang sudah tersimpan hari ini (S11); null = belum ada / tanpa sinyal (Papan dibuka kosong seperti biasa).
  final Map<String, Uint8List> _fotoServer = {};

  /// Miniatur foto temuan yang sudah di server (slot TEMUAN / TIANG), untuk ditampilkan lagi sesudah foto lokal HP dihapus (6 Des 2026).
  /// null = tidak ada / tanpa sinyal / foto hanya di Drive.
  Future<Uint8List?> fotoTemuan(String temuanId, String slot) async {
    final k = '$temuanId|$slot';
    final ada = _fotoServer[k];
    if (ada != null) return ada;
    try {
      final r = await _panggil('getFotoTemuanInsJar', {'temuanId': temuanId, 'slot': slot, 'ukuran': 'KECIL'}, detik: 30);
      final d = r['data'];
      if (d is! String || d.isEmpty) return null;
      return _fotoServer[k] = base64Decode(d);
    } catch (_) {
      return null;
    }
  }

  Future<IsianTersimpan?> isianTersimpan(String tiangId, String penyulang, {String tier = 'Tier 1'}) async {
    try {
      final r = await _panggil('getIsianInspeksiTiang', {'tiangId': tiangId, 'penyulang': penyulang, 'tier': tier}, detik: 20);
      if (r['ada'] != true) return null;
      return IsianTersimpan([for (final x in (r['item'] as List? ?? const [])) if (x is Map) Map<String, dynamic>.from(x)],
          ditutup: r['ditutup'] == true,
          suhu: [for (final x in (r['suhu'] as List? ?? const [])) if (x is Map) Map<String, dynamic>.from(x)],
          bebanA: r['bebanA'] is num ? (r['bebanA'] as num).toDouble() : double.tryParse('${r['bebanA'] ?? ''}'),
          tanpaSambungan: r['tanpaSambungan'] == true,
          identitas: r['identitas'] is Map ? Map<String, dynamic>.from(r['identitas'] as Map) : const {});
    } catch (_) {
      return null;
    }
  }

  /// Temuan terbuka seluruh tiang satu jalur (maks 300 per panggilan), disimpan ke HP per jalur [kode] (aturan H1).
  /// Tanpa sinyal = simpanan terakhir jalur itu; tidak pernah ada = galat diteruskan.
  Future<List<TemuanTerbuka>> terbukaJalur(String kode, List<String> tiangIds) async {
    try {
      final l = <TemuanTerbuka>[];
      for (var i = 0; i < tiangIds.length; i += 300) {
        l.addAll(await terbuka(tiangIds.sublist(i, i + 300 > tiangIds.length ? tiangIds.length : i + 300)));
      }
      _simpanLokal('terbuka_$kode', {'temuan': [for (final t in l) t.json]});
      return l;
    } catch (e) {
      final j = await (await _lokal())?.baca('terbuka_$kode');
      if (j == null || !galatSementara(e)) rethrow;
      final l = [for (final x in (j['temuan'] as List? ?? const [])) if (x is Map) TemuanTerbuka(Map<String, dynamic>.from(x))];
      for (final id in tiangIds) {
        _terbukaTiang[id] = [for (final t in l) if (t.tiangId == id) t];
      }
      return l;
    }
  }

  /// Temuan terbuka satu tiang: server bila ada sinyal, selain itu yang terakhir dimuat (daftar jalur pagi hari).
  Future<List<TemuanTerbuka>> terbukaTiang(String tiangId) async {
    try {
      return await terbuka([tiangId]);
    } catch (e) {
      final ada = _terbukaTiang[tiangId];
      if (ada == null || !galatSementara(e)) rethrow;
      return ada;
    }
  }

  /// Simpan satu tiang lewat antrean HP (aturan H2/H4): data lebih dulu tanpa foto, lalu tiap foto. Hasil = jawaban server, atau
  /// `{antre: true}` bila tanpa sinyal (dikirim otomatis nanti); `fotoMenunggu` = foto yang belum terkirim. Galat aturan dilempar
  /// dan baris dibuang dari antrean (petugas memperbaikinya di layar).
  Future<Map<String, dynamic>> simpanAntre(Map<String, dynamic> data, List<Map<String, dynamic>> foto) async {
    final a = await antrean(_sesi);
    final id = '${data['idLokal']}';
    await a.tambah({...data, if (foto.isNotEmpty) 'fotoMenyusul': true}, foto: foto);
    final r = await a.kirim(kirimAntre, kirimFoto: kirimFoto, hanya: id);
    final sisa = [for (final x in await a.daftar()) if (x.idLokal == id) x];
    if (r.putus && !r.hasil.containsKey(id)) return {'antre': true};
    if (sisa.isNotEmpty && !sisa.first.dataTerkirim) {
      final galat = sisa.first.galat;
      await a.buang(id);
      throw ApiException(galat.isEmpty ? 'GAGAL' : galat);
    }
    return {...?r.hasil[id], if (sisa.isNotEmpty) 'fotoMenunggu': sisa.first.fotoSisa};
  }

  /// Kirim semua antrean (latar / tombol Kirim sekarang).
  Future<HasilKirimIns> kirimSemuaAntrean() async => (await antrean(_sesi)).kirim(kirimAntre, kirimFoto: kirimFoto);

  /// Unggah satu foto menyusul untuk baris [tiangRealisasiId].
  Future<void> kirimFoto(Map<String, dynamic> f, String tiangRealisasiId) async {
    final b = await FotoLapangan.baca('${f['path']}');
    if (b == null) throw ApiException('FOTO_HILANG');
    final r = await _panggil(
        'unggahFotoInspeksiTiang',
        {
          'tiangRealisasiId': tiangRealisasiId,
          'jenis': f['jenis'],
          if (f['slot'] != null) 'slot': f['slot'],
          if (f['itemId'] != null) 'itemId': f['itemId'],
          if (f['jenisTemuanId'] != null) 'jenisTemuanId': f['jenisTemuanId'],
          if (f['titik'] is Map) 'titik': f['titik'],
          'foto': FotoLapangan.isiKirim(b),
        },
        detik: 120);
    // temuan dobel yang ditautkan ke temuan lama tidak punya baris sendiri: foto dilewati, tidak diulang
    if (r['diterima'] == false && r['alasan'] != 'TEMUAN_TIDAK_ADA' && r['alasan'] != 'TITIK_TIDAK_ADA') throw ApiException('FOTO_DITOLAK');
  }

  /// Simpan satu tiang. [foto] = path berkas foto temuan -> isian kirim; dibaca di sini supaya model tetap murni.
  Future<Map<String, dynamic>> simpan(Map<String, dynamic> data, PapanPeriksa? papan) async {
    if (papan == null) return _panggil('simpanInspeksiTiang', data, detik: 120);
    final foto = <String, Map<String, dynamic>>{};
    for (final x in papan.isian.values) {
      for (final t in x.temuan) {
        final path = t.fotoPath;
        if (path.isEmpty || foto.containsKey(path)) continue;
        final b = await FotoLapangan.baca(path);
        if (b == null) throw ApiException('FOTO_HILANG');
        foto[path] = FotoLapangan.isiKirim(b);
      }
    }
    return _panggil('simpanInspeksiTiang', {...data, 'item': papan.payloadItem(foto: (p) => foto[p])}, detik: 120);
  }

  /// Bentuk kiriman Tier 1 untuk antrean: foto berupa `{fotoPath}` (dibaca saat benar-benar dikirim).
  Map<String, dynamic> bentukAntre(Map<String, dynamic> data, PapanPeriksa papan) => {...data, 'item': papan.payloadItem(foto: (path) => {'fotoPath': path})};

  Map<String, dynamic> bentukAntreSuhu(Map<String, dynamic> data, PapanSuhu suhu) => {...data, 'suhu': suhu.payload()};

  /// Kirim satu isi antrean inspeksi tiang: ganti `{fotoPath}` dengan isi foto, lalu simpan.
  Future<Map<String, dynamic>> kirimAntre(Map<String, dynamic> awal) async {
    final data = await kirimLangkahAwal(awal);
    final item = <Map<String, dynamic>>[];
    for (final i in (data['item'] as List? ?? const [])) {
      final temuan = <Map<String, dynamic>>[];
      for (final t in (i['temuan'] as List? ?? const [])) {
        final tm = Map<String, dynamic>.from(t as Map);
        final f = tm['foto'];
        if (f is Map) {
          final isi = <String, dynamic>{};
          for (final slot in const ['TEMUAN', 'TIANG']) {
            final x = f[slot];
            if (x is! Map) continue;
            if (x['fotoPath'] == null) {
              isi[slot] = x;
              continue;
            }
            final b = await FotoLapangan.baca('${x['fotoPath']}');
            if (b == null) throw ApiException('FOTO_HILANG');
            isi[slot] = FotoLapangan.isiKirim(b);
          }
          tm['foto'] = isi;
        }
        temuan.add(tm);
      }
      item.add({...Map<String, dynamic>.from(i as Map), 'temuan': temuan});
    }
    return _panggil('simpanInspeksiTiang', {...data, if (item.isNotEmpty) 'item': item}, detik: 120);
  }

  /// Kunci kiriman antrean yang bukan isian server: foto terbaru tiang, titik foto, dan usulan perubahan Data Tiang (11 Des 2026).
  /// `_penyulangAwal` (11 Des 2026) = penyulang tiang belum terverifikasi dari kartu 1, dikirim sebagai `sirkuit` bersama foto.
  static const kunciLangkahAwal = ['_fotoBaru', '_fotoKoordinat', '_fotoAkurasi', '_usulan', '_penyulangAwal'];

  /// Langkah sebelum `simpanInspeksiTiang` pada kiriman Tier 1 yang membawa foto terbaru / usulan (alur History Tiang), semuanya idempoten
  /// lewat opId turunan `idLokal` (kiriman ulang aman): (1) kirimFotoTiangPetugas (foto terbaru menggantikan acuan foto db tiang),
  /// (2) kirimUsulanTiang bila ada komponen Tidak sama (USULAN_TANPA_PERUBAHAN diabaikan). Mengembalikan isian siap kirim ke server
  /// (kunci internal dibuang; `wajibFotoTerbaru` menyala bila foto ikut dikirim). Galat jaringan dilempar apa adanya (kiriman tetap di antrean).
  Future<Map<String, dynamic>> kirimLangkahAwal(Map<String, dynamic> data) async {
    final foto = data['_fotoBaru'], usul = data['_usulan'];
    final bersih = {for (final e in data.entries) if (!kunciLangkahAwal.contains(e.key)) e.key: e.value};
    final adaFoto = foto is Map && foto.isNotEmpty;
    if (!adaFoto && usul is! Map) return bersih;
    final ta = _tiangApi;
    if (ta == null) throw ApiException('SERVER_SIBUK');
    final idLokal = '${data['idLokal']}', tiangId = '${data['tiangId']}';
    if (adaFoto) {
      final paket = <String, Map<String, dynamic>>{};
      for (final e in foto.entries) {
        final b = await FotoLapangan.baca('${e.value}');
        if (b == null) throw ApiException('FOTO_HILANG');
        paket['${e.key}'] = FotoLapangan.isiKirim(b);
      }
      final koordinat = '${data['_fotoKoordinat'] ?? ''}'.trim();
      final akurasi = data['_fotoAkurasi'];
      final sirkuit = data['_penyulangAwal'];
      await ta.panggil(
          _sesi,
          'kirimFotoTiangPetugas',
          {
            'opId': 'FT-$idLokal',
            'tiangId': tiangId,
            if (koordinat.isNotEmpty) ...{
              'koordinat': koordinat,
              'sumberKoordinat': 'GPS',
              if (akurasi is num) 'akurasiM': double.parse(akurasi.toStringAsFixed(1)),
            },
            if (sirkuit is List && sirkuit.isNotEmpty) 'sirkuit': sirkuit,
            'foto': paket,
          },
          timeout: const Duration(seconds: 120));
    }
    if (usul is Map) {
      try {
        await ta.panggil(_sesi, 'kirimUsulanTiang', {...Map<String, dynamic>.from(usul), 'opId': 'US-$idLokal'}, timeout: const Duration(seconds: 90));
      } on ApiException catch (e) {
        if (e.kode != 'USULAN_TANPA_PERUBAHAN') rethrow;
      }
    }
    return {...bersih, if (adaFoto) 'wajibFotoTerbaru': true};
  }

  /// Antrean kirim per akun, di folder data aplikasi (bertahan setelah aplikasi ditutup).
  static Future<AntreanInspeksiTiang> antrean(Sesi s) async {
    final dir = await getApplicationSupportDirectory();
    return AntreanInspeksiTiang(File(p.join(dir.path, 'antrean_inspeksi_tiang_${s.userId.replaceAll(RegExp(r'[^0-9A-Za-z_-]'), '')}.json')));
  }

}

/// Pesan untuk petugas dari kode galat server (kode lain = null, pemanggil memakai pesan umum).
String? pesanInspeksiTiang(String kode) => switch (kode) {
      'LAPORAN_SUDAH_DIKIRIM' => 'Tier ini sudah ditutup (km akhir diisi), data tidak bisa diubah lagi.',
      'ITEM_PUNYA_TEMUAN_TERBUKA' => 'Ada item yang masih punya temuan terbuka. Muat ulang tiang ini lalu coba lagi.',
      'ITEM_BELUM_LENGKAP' => 'Masih ada item Papan Periksa yang belum dipilih.',
      'JENIS_TEMUAN_TIDAK_VALID' => 'Jenis temuan tidak cocok dengan item. Pilih ulang jenisnya.',
      'TITIK_BELUM_DIJAWAB' => 'Jawab dulu apakah titik sambungan ini sama dengan temuan lama.',
      'KM_AWAL_BELUM_ADA' => 'Isi km awal Tier ini dulu (menu Inspeksi Tiang, pilih Tier).',
      'LAPORAN_KOSONG' => 'Belum ada tiang yang diinspeksi pada Tier ini, jadi Tier belum bisa ditutup.',
      'KM_AKHIR_KURANG' => 'Km akhir harus lebih besar dari km awal.',
      'KM_BEDA_HARI' => 'Km akhir hanya bisa diisi pada hari yang sama dengan km awal. Hubungi admin untuk koreksi.',
      'ANTREAN_BELUM_KOSONG' => 'Masih ada data Tier ini yang menunggu dikirim. Tunggu sampai terkirim, lalu isi km akhir.',
      'FOTO_HILANG' => 'Berkas foto tidak ada lagi di HP. Ambil ulang fotonya.',
      'FOTO_TERBARU_BELUM_ADA' => 'Foto Tiang dan Foto Konstruksi terbaru belum terkirim. Ambil kedua foto lalu simpan lagi.',
      'DATA_TIDAK_VALID' => 'Isian ditolak server (Data Tiang yang diubah belum lengkap). Periksa isian lalu simpan lagi.',
      'USULAN_TANPA_PERUBAHAN' => 'Tidak ada perubahan data tiang yang perlu diusulkan.',
      'FIELD_WAJIB' => 'Ada isian wajib yang masih kosong.',
      'BUKAN_MILIK_TIM' => 'Tiang ini sudah diinspeksi tim lain hari ini.',
      'TANGGAL_DI_LUAR_BATAS' => 'Hari sudah berganti. Data hanya bisa dicatat pada hari yang sama.',
      _ => null,
    };

/// Isi kiriman dasar satu tiang (tanpa item / suhu).
Map<String, dynamic> dasarSimpanTiang({
  required String idLokal,
  required String tiangId,
  required String nomorTiang,
  required String penyulang,
  required String tier,
  required String hasil,
  String section = '',
  String sectionId = '',
  String segmen = '',
  String segmenId = '',
  int? urutanJalur,
  String? koordinat,
  double? akurasiM,
  String sumberKoordinat = 'GPS',
  String keterangan = '',
  String alasanTidakDitemukan = '',
  String statusVerifikasiTiang = '',
  bool penghubung = false,
  bool adaPerubahanData = false,
  Map<String, dynamic> tambahan = const {},
}) =>
    {
      ...tambahan,
      'idLokal': idLokal,
      'tiangId': tiangId,
      if (nomorTiang.isNotEmpty) 'nomorTiang': nomorTiang,
      'penyulang': penyulang,
      'tier': tier,
      'hasil': hasil,
      if (section.isNotEmpty) 'section': section,
      if (sectionId.isNotEmpty) 'sectionId': sectionId,
      if (segmen.isNotEmpty) 'segmen': segmen,
      if (segmenId.isNotEmpty) 'segmenId': segmenId,
      if (urutanJalur != null) 'urutanJalur': urutanJalur,
      if (koordinat != null) 'koordinat': koordinat,
      if (akurasiM != null) 'akurasiM': double.parse(akurasiM.toStringAsFixed(1)),
      if (koordinat != null) 'sumberKoordinat': sumberKoordinat,
      if (keterangan.trim().isNotEmpty) 'keterangan': keterangan.trim(),
      if (alasanTidakDitemukan.trim().isNotEmpty) 'alasanTidakDitemukan': alasanTidakDitemukan.trim(),
      if (statusVerifikasiTiang.isNotEmpty) 'statusVerifikasiTiang': statusVerifikasiTiang,
      if (penghubung) 'penghubung': true,
      if (adaPerubahanData) 'adaPerubahanData': true,
    };

/// Hasil tiang dari isi Papan Periksa: ada item Ada Temuan = PERLU_PERBAIKAN, selain itu BAIK.
String hasilDariPapan(PapanPeriksa p) => p.rekap.temuan > 0 ? 'PERLU_PERBAIKAN' : 'BAIK';
