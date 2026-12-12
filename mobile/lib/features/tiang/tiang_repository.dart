import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';

import '../../core/api_client.dart';
import '../../core/sesi.dart';
import 'draf_tiang.dart';
import '../hartek/foto_lapangan.dart';
import 'peta_tiang.dart';
import 'tiang_api.dart';
import 'tiang_model.dart';

/// Verifikasi Tiang + Segmen: pintu ke server tiang (Hostinger; jalur mundur ke Apps Script lewat [TiangApi]). Pilihan isian dan tiap jalur
/// terakhir disimpan di HP per akun (tetap terbaca tanpa sinyal). Simpan = satu paket data + foto lewat [DrafTiang] (draf di HP lebih dulu).
class TiangRepository implements TiangLokal {
  TiangRepository(this._api, {required this.draf});
  final TiangApi _api;

  /// Draf tiang / segmen yang belum diterima server.
  final DrafTiang draf;

  static const menu = 'OPS_VERIFIKASI_TIANG';
  static bool boleh(Sesi s) => (s.role == 'ADMIN' || s.role == 'SUPER') && s.aksiMenu(menu) != null;
  static bool bolehUbah(Sesi s) => boleh(s) && s.aksiMenu(menu) == 'UBAH';

  /// Data awal tiang (petugas inspeksi jaringan): menu OPS_TIANG_DATA_AWAL dengan hak UBAH.
  static const menuDataAwal = 'OPS_TIANG_DATA_AWAL';
  static bool bolehKirimAwal(Sesi s) => s.role == 'PETUGAS' && s.aksiMenu(menuDataAwal) == 'UBAH';

  /// Tombol "Tiang tidak ada di daftar" di layar Inspeksi Tiang (5 Des 2026): petugas data awal ATAU petugas inspeksi jaringan (OPS_INSJAR_INPUT).
  static bool bolehTambahTiang(Sesi s) => s.role == 'PETUGAS' && (s.aksiMenu(menuDataAwal) == 'UBAH' || s.aksiMenu('OPS_INSJAR_INPUT') == 'UBAH');

  /// Panaskan tiket API (lihat [TiangApi.panaskan]); dipanggil saat layar tiang dibuka.
  Future<void> panaskan(Sesi s) => _api.panaskan(s);

  Future<Map<String, dynamic>> _panggil(Sesi s, String aksi, Map<String, dynamic> data, {int detik = 60}) =>
      _api.panggil(s, aksi, data, timeout: Duration(seconds: detik));

  Future<File> _berkas(Sesi s, String nama) async {
    final dir = Directory(p.join((await getApplicationDocumentsDirectory()).path, 'verifikasi_tiang'));
    if (!dir.existsSync()) await dir.create(recursive: true);
    return File(p.join(dir.path, '${s.userId.replaceAll(RegExp(r'[^0-9A-Za-z_-]'), '')}_$nama.json'));
  }

  Future<Map<String, dynamic>?> _baca(Sesi s, String nama) async {
    try {
      final f = await _berkas(s, nama);
      if (!f.existsSync()) return null;
      final j = jsonDecode(await f.readAsString());
      return j is Map ? Map<String, dynamic>.from(j) : null;
    } catch (_) {
      return null;
    }
  }

  Future<void> _tulis(Sesi s, String nama, Map<String, dynamic> j) async {
    try {
      final f = await _berkas(s, nama), tmp = File('${f.path}.tmp');
      await tmp.writeAsString(jsonEncode(j), flush: true);
      await tmp.rename(f.path);
    } catch (_) {
      // simpanan lokal hanya pelengkap
    }
  }

  Future<PilihanTiang?> pilihanLokal(Sesi s, {bool petugas = false}) async {
    final j = await _baca(s, petugas ? 'pilihan_awal' : 'pilihan');
    return j == null ? null : PilihanTiang.dariJson(j);
  }

  Future<PilihanTiang> pilihan(Sesi s, {bool petugas = false}) async {
    final j = await _panggil(s, petugas ? 'getPilihanTiang' : 'getVerifikasiTiang', const {});
    await draf.daftar(s.userId);
    // segmen draf yang belum diterima server tetap bisa dipilih di form tiang
    final belum = [for (final x in draf.segmenBelumDiServer(s.userId)) if (x['aktif'] != false) _ringkasSegmen(x)];
    if (belum.isNotEmpty) {
      final ids = {for (final b in belum) '${b['segmenId']}'};
      j['segmen'] = [
        for (final x in (j['segmen'] as List? ?? const []).whereType<Map<dynamic, dynamic>>())
          if (!ids.contains('${x['segmenId']}')) x,
        ...belum,
      ];
    }
    await _tulis(s, petugas ? 'pilihan_awal' : 'pilihan', j);
    return PilihanTiang.dariJson(j);
  }

  /// Antrean verifikasi (admin): data awal petugas + tiang baru yang menunggu, terlama dulu.
  Future<List<ItemAntrean>> antrean(Sesi s) async {
    final j = await _panggil(s, 'getAntrianTiang', const {});
    return [for (final x in (j['tiang'] as List? ?? const []).whereType<Map<dynamic, dynamic>>()) ItemAntrean(Map<String, dynamic>.from(x))];
  }

  /// Usulan nomor tiang dari server: { nomor?, sisip, terdekatId?, jarakM?, peringatan, kodeCabangBerikut? }.
  Future<Map<String, dynamic>> usulNomor(Sesi s, String tiangId) => _panggil(s, 'getUsulNomorTiang', {'tiangId': tiangId}, detik: 30);

  /// Satu tiang lengkap (sirkuit ikut) untuk mengisi form data awal.
  Future<Tiang?> tiangLengkap(Sesi s, String tiangId) async {
    final j = await _panggil(s, 'getTiangDataAwal', {'tiangId': tiangId}, detik: 60);
    final l = [for (final x in (j['tiang'] as List? ?? const []).whereType<Map<dynamic, dynamic>>()) Tiang(Map<String, dynamic>.from(x))];
    return l.isEmpty ? null : l.first;
  }

  /// Tiang yang boleh dikirim data awalnya (petugas): getTiangDataAwal, maks 300 baris per pencarian. Tiang Terverifikasi tampil, tidak bisa dikirim.
  Future<List<Tiang>> dataAwal(Sesi s, {String cari = '', String kode = ''}) async {
    final j = await _panggil(s, 'getTiangDataAwal', {if (cari.trim().isNotEmpty) 'cari': cari.trim(), if (kode.isNotEmpty) 'kode': kode}, detik: 60);
    return [for (final x in (j['tiang'] as List? ?? const []).whereType<Map<dynamic, dynamic>>()) Tiang(Map<String, dynamic>.from(x))];
  }

  static List<Tiang> _tiangDari(Map<String, dynamic> j) =>
      [for (final x in (j['tiang'] as List? ?? const []).whereType<Map<dynamic, dynamic>>()) Tiang(Map<String, dynamic>.from(x))];

  /// Seluruh tiang aktif (ringkas, ber-koordinat) untuk daftar berkelompok + peta data awal. Terakhir tersimpan di HP.
  Future<List<Tiang>?> dataAwalSemuaLokal(Sesi s) async {
    final j = await _baca(s, 'awal_semua');
    return j == null ? null : _tiangDari(j);
  }

  Future<List<Tiang>> dataAwalSemua(Sesi s) async {
    final j = await _panggil(s, 'getTiangDataAwal', {'semua': true}, detik: 120);
    // simpanan lokal ditulis sesudah layar tergambar (jsonEncode MB di utas utama membekukan satu frame): tidak ditunggu
    unawaited(Future<void>.delayed(const Duration(milliseconds: 600), () => _tulis(s, 'awal_semua', j)));
    return _tiangDari(j);
  }

  /// Peta Master Jaringan: tiang Terverifikasi + garis penyulang (menu OPS_MASTER_SWITCHING). Terakhir tersimpan di HP.
  Future<PetaTiang?> petaLokal(Sesi s) async {
    final j = await _baca(s, 'peta');
    return j == null ? null : PetaTiang.dariJson(j);
  }

  Future<PetaTiang> peta(Sesi s) async {
    final j = await _panggil(s, 'getPetaTiang', const {}, detik: 90);
    await _tulis(s, 'peta', j);
    return PetaTiang.dariJson(j);
  }

  Future<List<Tiang>?> jalurLokal(Sesi s, String kode) async {
    final j = await _baca(s, 'jalur_$kode');
    return j == null ? null : [for (final x in (j['tiang'] as List? ?? const []).whereType<Map<dynamic, dynamic>>()) Tiang(Map<String, dynamic>.from(x))];
  }

  Future<List<Tiang>> jalur(Sesi s, String kode) async {
    final j = await _panggil(s, 'getTiangJalur', {'kode': kode}, detik: 90);
    await draf.daftar(s.userId);
    final belum = draf.belumDiServer(s.userId, kode);
    if (belum.isNotEmpty) {
      // draf yang belum diterima server tetap tampil (bertanda draf) di atas data unduhan
      final ids = {for (final b in belum) '${b['tiangId']}'};
      j['tiang'] = [
        for (final x in (j['tiang'] as List? ?? const []).whereType<Map<dynamic, dynamic>>())
          if (!ids.contains('${x['tiangId']}')) x,
        ...belum,
      ];
    }
    await _tulis(s, 'jalur_$kode', j);
    return [for (final x in (j['tiang'] as List? ?? const []).whereType<Map<dynamic, dynamic>>()) Tiang(Map<String, dynamic>.from(x))];
  }

  /// 3 Des 2026: satu jalur LENGKAP untuk Inspeksi Tiang (petugas; getTiangJalur khusus admin). Disimpan di HP supaya daftar tiang
  /// dan Data Tiang tetap terbuka tanpa sinyal (aturan offline H1). Draf tiang yang belum diterima server ditandai di tiangnya.
  /// Daftar jalur (kode + jumlah tiang) untuk Inspeksi Tiang; tersimpan di HP.
  Future<List<Jalur>> jalurInspeksi(Sesi s) async {
    try {
      final j = await _panggil(s, 'getTiangInspeksi', const {}, detik: 60);
      await _tulis(s, 'inspeksi_jalur', j);
      return [for (final x in (j['jalur'] as List? ?? const []).whereType<Map<dynamic, dynamic>>()) Jalur(Map<String, dynamic>.from(x))];
    } catch (_) {
      final j = await _baca(s, 'inspeksi_jalur');
      if (j == null) rethrow;
      return [for (final x in (j['jalur'] as List? ?? const []).whereType<Map<dynamic, dynamic>>()) Jalur(Map<String, dynamic>.from(x))];
    }
  }

  Future<List<Tiang>?> tiangInspeksiLokal(Sesi s, String kode) async {
    final j = await _baca(s, 'inspeksi_$kode');
    return j == null ? null : _gabungDraf(s, _tiangDari(j));
  }

  /// Daftar penyulang untuk Inspeksi Tiang (getTiangInspeksi tanpa parameter); server lama tanpa kunci `penyulang` = daftar kosong.
  Future<List<PenyulangInspeksi>> penyulangInspeksi(Sesi s) async {
    try {
      final j = await _panggil(s, 'getTiangInspeksi', const {}, detik: 60);
      await _tulis(s, 'inspeksi_penyulang', j);
      return _penyulangDari(j);
    } catch (_) {
      final j = await _baca(s, 'inspeksi_penyulang');
      if (j == null) rethrow;
      return _penyulangDari(j);
    }
  }

  static List<PenyulangInspeksi> _penyulangDari(Map<String, dynamic> j) =>
      [for (final x in (j['penyulang'] as List? ?? const []).whereType<Map<dynamic, dynamic>>()) PenyulangInspeksi(Map<String, dynamic>.from(x))];

  /// Nama berkas cache per penyulang: karakter selain huruf, angka, `_` dan `-` diganti `_`.
  static String _aman(String nama) => nama.replaceAll(RegExp(r'[^0-9A-Za-z_-]'), '_');

  /// Semua tiang satu penyulang (urut hulu ke hilir dilakukan layar), disimpan di HP per penyulang.
  Future<List<Tiang>> tiangInspeksiPenyulang(Sesi s, String nama) async {
    final j = await _panggil(s, 'getTiangInspeksi', {'penyulang': nama}, detik: 90);
    unawaited(Future<void>.delayed(const Duration(milliseconds: 600), () => _tulis(s, 'inspeksi_pny_${_aman(nama)}', j)));
    return _gabungDraf(s, _tiangDari(j));
  }

  Future<List<Tiang>?> tiangInspeksiPenyulangLokal(Sesi s, String nama) async {
    final j = await _baca(s, 'inspeksi_pny_${_aman(nama)}');
    return j == null ? null : _gabungDraf(s, _tiangDari(j));
  }

  /// Simpanan lokal seluruh tiang inspeksi (5 Des 2026); null bila belum pernah diunduh.
  Future<List<Tiang>?> tiangInspeksiSemuaLokal(Sesi s) async {
    final j = await _baca(s, 'inspeksi_semua');
    return j == null ? null : _gabungDraf(s, _tiangDari(j));
  }

  /// Seluruh tiang aktif (terverifikasi dan belum) untuk simpanan HP. Versi tersimpan dikirim; server menjawab
  /// `tidakBerubah` bila data di HP masih sama, lalu simpanan lokal dipakai. [paksa] = unduh ulang tanpa versi.
  /// Server lama (tanpa kunci `semua`) melempar `SERVER_LAMA`.
  Future<List<Tiang>> tiangInspeksiSemua(Sesi s, {bool paksa = false}) async {
    final versi = paksa ? null : await _versiSemuaTersimpan(s);
    final j = await _panggil(s, 'getTiangInspeksi', {'semua': true, if (versi != null) 'versi': versi}, detik: 120);
    if (j['semua'] != true) throw ApiException('SERVER_LAMA');
    if (j['tidakBerubah'] == true) {
      final lokal = await tiangInspeksiSemuaLokal(s);
      return lokal ?? tiangInspeksiSemua(s, paksa: true);
    }
    // simpanan ditulis sesudah layar tergambar (lihat dataAwalSemua); versi ditulis sesudah data agar versi tak mendahului data
    unawaited(Future<void>.delayed(const Duration(milliseconds: 600), () async {
      await _tulis(s, 'inspeksi_semua', j);
      await _tulis(s, 'inspeksi_semua_versi', {'versi': '${j['versi'] ?? ''}'});
    }));
    return _gabungDraf(s, _tiangDari(j));
  }

  /// Versi data tiang yang terakhir diunduh (berkas ringan terpisah, supaya tidak membaca simpanan MB).
  Future<String?> _versiSemuaTersimpan(Sesi s) async {
    final v = (await _baca(s, 'inspeksi_semua_versi'))?['versi'];
    return v is String && v.isNotEmpty ? v : null;
  }

  /// Waktu simpanan seluruh tiang terakhir ditulis (untuk teks "Data tiang diperbarui ..."); null bila belum ada.
  Future<DateTime?> tiangInspeksiDiperbarui(Sesi s) async {
    try {
      final f = await _berkas(s, 'inspeksi_semua');
      return f.existsSync() ? f.lastModifiedSync() : null;
    } catch (_) {
      return null;
    }
  }

  Future<List<Tiang>> tiangInspeksi(Sesi s, String kode) async {
    final j = await _panggil(s, 'getTiangInspeksi', {'kode': kode}, detik: 90);
    unawaited(Future<void>.delayed(const Duration(milliseconds: 600), () => _tulis(s, 'inspeksi_$kode', j)));
    return _gabungDraf(s, _tiangDari(j));
  }

  /// Draf di HP menandai tiangnya: `draf` (status draf), `drafJenis`, `drafPesan`, dan status server asli (`statusServer`,
  /// `dataAwalOlehServer`). Data awal (TIANG_AWAL) tampil memakai isian HP (penyulang / peralatan dari form); usulan memakai data server
  /// (data lama berlaku sampai admin menyetujui).
  Future<List<Tiang>> _gabungDraf(Sesi s, List<Tiang> l) async {
    await draf.daftar(s.userId);
    return [for (final t in l) tandaiDrafSinkron(t, draf.drafTiang(s.userId, t.id))];
  }

  /// Satu tiang ditandai draf terkini (dipakai layar inspeksi sesudah form Data Tiang ditutup).
  Future<Tiang> tandaiDraf(Sesi s, Tiang t) async => (await _gabungDraf(s, [t])).first;

  /// Bentuk murni [_gabungDraf] untuk satu tiang (diuji tanpa berkas).
  static Tiang tandaiDrafSinkron(Tiang t, Map<String, dynamic>? x) {
    final base = Map<String, dynamic>.from(t.json);
    // tiang yang sudah pernah ditandai: kembalikan status server aslinya dulu
    if (base['statusServer'] != null) base['statusVerifikasi'] = base['statusServer'];
    if (base['dataAwalOlehServer'] != null) base['dataAwalOleh'] = base['dataAwalOlehServer'];
    for (final k in const ['draf', 'drafJenis', 'drafPesan', 'statusServer', 'dataAwalOlehServer']) {
      base.remove(k);
    }
    if (x == null) return Tiang(base);
    final jenis = '${x['jenis'] ?? ''}';
    final tampil = jenis == 'TIANG_AWAL' && x['tampil'] is Map ? Map<String, dynamic>.from(x['tampil'] as Map) : base;
    return Tiang({
      ...tampil,
      'statusServer': base['statusVerifikasi'] ?? 'BELUM',
      'dataAwalOlehServer': base['dataAwalOleh'] ?? '',
      'draf': '${x['status'] ?? ''}',
      'drafJenis': jenis,
      'drafPesan': '${x['pesan'] ?? ''}',
    });
  }

  /// Kirim usulan dari layar Pilih Data yang Dipakai: [data] = payload usulan lengkap (tiangId, alasan, versiHp, isian). Draf data awal
  /// tiang yang tertahan diganti draf usulan (ref sama), jadi data HP tidak hilang bila usulan juga belum terkirim.
  Future<HasilKirim> kirimUsulanData(Sesi s, Tiang server, Map<String, dynamic> data) async {
    final lama = draf.item(s.userId, server.id);
    final tampil = <String, dynamic>{
      ...server.json,
      'usulan': {'oleh': s.nama, 'pada': DateTime.now().toUtc().toIso8601String(), 'alasan': '${data['alasan'] ?? ''}', 'beda': const <String>[], 'data': data},
    };
    await draf.simpan(s, jenis: 'TIANG_USULAN', ref: server.id, kode: server.teks('kode'), data: data, tampil: tampil,
        asal: lama == null ? server.json : (lama['asal'] as Map?)?.cast<String, dynamic>());
    return draf.kirim(s, server.id);
  }

  /// Buang draf tiang [ref] (petugas memilih data server seluruhnya).
  Future<void> buangDraf(Sesi s, String ref) => draf.hapus(s, ref);

  /// Keputusan admin atas usulan perubahan tiang (SETUJU = diterapkan sebagai verifikasi admin, TOLAK = data tetap).
  Future<Tiang> putuskanUsulan(Sesi s, String tiangId, {required bool setuju, String catatan = ''}) async {
    final j = await _panggil(s, 'putuskanUsulanTiang',
        {'opId': DrafTiang.idSementara().replaceFirst('LOKAL-', 'USL-'), 'tiangId': tiangId, 'keputusan': setuju ? 'SETUJU' : 'TOLAK', if (catatan.trim().isNotEmpty) 'catatan': catatan.trim()});
    return Tiang(Map<String, dynamic>.from(j['tiang'] as Map));
  }

  /// Ganti / tambah / hapus satu tiang di berkas jalur [kode] di HP.
  Future<void> _ubahJalur(Sesi s, String kode, String hapusId, Map<String, dynamic>? baru) async {
    final j = await _baca(s, 'jalur_$kode');
    if (j == null && baru == null) return;
    final daftar = [for (final x in (j?['tiang'] as List? ?? const []).whereType<Map<dynamic, dynamic>>()) Map<String, dynamic>.from(x)];
    final id = baru == null ? hapusId : '${baru['tiangId']}';
    final k = daftar.indexWhere((x) => '${x['tiangId']}' == hapusId || '${x['tiangId']}' == id);
    if (baru == null) {
      if (k >= 0) daftar.removeAt(k);
    } else if (k >= 0) {
      daftar[k] = baru;
    } else {
      daftar.add(baru);
    }
    await _tulis(s, 'jalur_$kode', {'kode': kode, 'tiang': daftar});
  }

  /// Simpan verifikasi: draf lengkap (data + foto) ditulis ke HP, lalu SATU paket dikirim ke server. Hasil [HasilKirim]:
  /// [Terkirim] (daftar jalur sudah diperbarui dari jawaban server), [Ditolak] (draf tetap, semua masalah isian), [BelumTerkirim] (draf menunggu sinyal).
  Future<HasilKirim> simpanTiang(Sesi s, IsianTiang i, Map<String, String> foto, {required String kode}) async {
    final asal = i.tiang?.json;
    final ref = i.tiang?.id ?? DrafTiang.idSementara();
    if (i.usulan) {
      // 3 Des 2026: usulan perubahan (draf TIANG_USULAN): tampilan tiang tetap data lama + tanda usulan; foto tidak ikut usulan
      final lama = draf.item(s.userId, ref);
      final tampilUsul = <String, dynamic>{
        ...?asal,
        'usulan': {'oleh': s.nama, 'pada': DateTime.now().toUtc().toIso8601String(), 'alasan': i.alasan.trim(), 'beda': const <String>[], 'data': i.payload()},
      };
      await draf.simpan(s, jenis: 'TIANG_USULAN', ref: ref, kode: i.tiang?.teks('kode') ?? kode, data: i.payload(), tampil: tampilUsul,
          asal: lama == null ? asal : (lama['asal'] as Map?)?.cast<String, dynamic>());
      return draf.kirim(s, ref);
    }
    final awal = i.petugas;   // data awal petugas: draf jenis TIANG_AWAL, status tampil DATA_AWAL
    final k = uraiKoordinat(i.koordinat);
    final pakaiAset = i.dasarKoordinat == 'TERDAFTAR' && i.tiang?.latAset != null && i.tiang?.lngAset != null;
    final tampil = <String, dynamic>{
      ...?asal,
      'tiangId': ref,
      'nama': i.tiang?.nama ?? i.nama.trim(),
      'kode': i.tiang?.teks('kode').isNotEmpty == true ? i.tiang!.teks('kode') : kode,
      'revision': i.tiang?.revision ?? 0,
      'statusVerifikasi': awal ? 'DATA_AWAL' : i.status,
      if (awal && i.tiangBaru) ...{'kategoriTiang': i.kategori?.kode, 'kategoriLain': i.kategoriLain, 'refSebelumId': i.refSebelumId, 'refSesudahId': i.refSesudahId, 'perluReview': true},
      if (!i.hilang) ...{
        if (pakaiAset) ...{'lat': i.tiang!.latAset, 'lng': i.tiang!.lngAset} else if (k != null) ...{'lat': k.$1, 'lng': k.$2},
        // sumber dicatat agar membuka lagi draf menampilkan koordinat yang tadi diisi
        'sumberKoordinat': pakaiAset ? 'aset' : (i.sumberKoordinat == 'PETA' ? 'peta' : 'lapangan'),
        'jenisTiang': i.jenis,
        'ukuranTiang': i.ukuran,
        'sisiJalan': i.sisiJalan,
        'jumlahSirkuit': i.sirkuit.length,
        'sirkuit': [for (final x in i.sirkuit) {...x.payload(), 'statusVerifikasi': awal ? 'DATA_AWAL' : i.status}],
      },
      'kurang': <String>[],
      'foto': {
        ...(asal?['foto'] is Map ? asal!['foto'] as Map : const {}),
        for (final slot in foto.keys) slot: true,
      },
    };
    // draf sebelumnya untuk tiang ini (mis. "perlu diperbaiki") menjaga tampilan awal; yang pertama menentukan
    final lama = draf.item(s.userId, ref);
    await draf.simpan(s, jenis: awal ? 'TIANG_AWAL' : 'TIANG', ref: ref, kode: '${tampil['kode']}', data: i.payload(), tampil: tampil, asal: lama == null ? asal : (lama['asal'] as Map?)?.cast<String, dynamic>(), foto: foto);
    return draf.kirim(s, ref);
  }

  @override
  Future<void> terima(Sesi s, String refLama, Map<String, dynamic> tiang) => _ubahJalur(s, '${tiang['kode']}', refLama, tiang);

  @override
  Future<void> pulihkan(Sesi s, String ref, Map<String, dynamic>? asal, String kode) => _ubahJalur(s, kode, ref, asal);

  /// 10 Des 2026 (Ketua): form petugas = tiga isian. Foto tiang/konstruksi + titik dikirim langsung ke tiang yang sudah ada;
  /// server MENGGANTIKAN acuan foto db_Tiang (berkas lama tetap tersimpan) dan mencatat waktu + nama pengganti.
  Future<Map<String, dynamic>> kirimFotoTiang(Sesi s, {required String tiangId, required String koordinat, double? akurasiM, required Map<String, String> foto}) async {
    final paket = <String, Map<String, dynamic>>{};
    for (final e in foto.entries) {
      final berkas = File(e.value);
      if (!await berkas.exists()) throw Exception('Foto ${e.key} tidak ditemukan di HP.');
      paket[e.key] = FotoLapangan.isiKirim(await berkas.readAsBytes());
    }
    return _api.panggil(s, 'kirimFotoTiangPetugas', {
      'opId': 'FOTO-${tiangId.replaceAll(RegExp(r'[^0-9A-Za-z_-]'), '')}-${DateTime.now().millisecondsSinceEpoch}',
      'tiangId': tiangId,
      'koordinat': koordinat,
      if (akurasiM != null) 'akurasiM': double.parse(akurasiM.toStringAsFixed(1)),
      'sumberKoordinat': 'GPS',
      'foto': paket,
    }, timeout: const Duration(seconds: 90));
  }

  /// Thumbnail foto tiang dari server; terakhir berhasil diunduh disimpan di HP supaya tetap tampil tanpa sinyal.
  Future<List<int>> foto(Sesi s, String tiangId, String slot) async {
    final nama = 'foto_${tiangId.replaceAll(RegExp(r'[^0-9A-Za-z_-]'), '')}_$slot.jpg';
    try {
      final j = await _panggil(s, 'getFotoTiang', {'tiangId': tiangId, 'slot': slot, 'ukuran': 'KECIL'}, detik: 90);
      final b = base64Decode('${j['data'] ?? ''}');
      try {
        await (await _berkasFoto(s, nama)).writeAsBytes(b, flush: true);
      } catch (_) {
        // salinan di HP hanya pelengkap
      }
      return b;
    } catch (_) {
      try {
        final f = await _berkasFoto(s, nama);
        if (f.existsSync()) return await f.readAsBytes();
      } catch (_) {}
      rethrow;
    }
  }

  Future<File> _berkasFoto(Sesi s, String nama) async => File('${(await _berkas(s, 'x')).parent.path}${Platform.pathSeparator}${s.userId.replaceAll(RegExp(r'[^0-9A-Za-z_-]'), '')}_$nama');

  static Map<String, dynamic> _ringkasSegmen(Map<String, dynamic> x) =>
      {for (final k in const ['segmenId', 'nama', 'penyulang', 'sectionId']) k: x[k]};

  /// getSegmen: {segmen, jaringan, switching}; draf yang belum diterima server tetap tampil. Disimpan di HP.
  Future<Map<String, dynamic>> segmen(Sesi s) async {
    final j = await _panggil(s, 'getSegmen', const {});
    await draf.daftar(s.userId);
    final belum = draf.segmenBelumDiServer(s.userId);
    if (belum.isNotEmpty) {
      final ids = {for (final b in belum) '${b['segmenId']}'};
      j['segmen'] = [
        for (final x in (j['segmen'] as List? ?? const []).whereType<Map<dynamic, dynamic>>())
          if (!ids.contains('${x['segmenId']}')) x,
        ...belum,
      ];
    }
    await _tulis(s, 'segmen', j);
    return j;
  }

  /// Salinan getSegmen terakhir di HP (null = belum pernah diunduh).
  Future<Map<String, dynamic>?> segmenLokal(Sesi s) => _baca(s, 'segmen');

  /// Ganti / tambah / hapus satu segmen di salinan HP: daftar master segmen dan pilihan segmen form tiang.
  Future<void> _ubahSegmen(Sesi s, String hapusId, Map<String, dynamic>? baru) async {
    for (final (nama, ringkas) in const [('segmen', false), ('pilihan', true)]) {
      final j = await _baca(s, nama);
      if (j == null) continue;
      final daftar = [for (final x in (j['segmen'] as List? ?? const []).whereType<Map<dynamic, dynamic>>()) Map<String, dynamic>.from(x)];
      final id = baru == null ? hapusId : '${baru['segmenId']}';
      final k = daftar.indexWhere((x) => '${x['segmenId']}' == hapusId || '${x['segmenId']}' == id);
      final isi = baru == null ? null : (ringkas ? (baru['aktif'] == false ? null : _ringkasSegmen(baru)) : baru);
      if (isi == null) {
        if (k >= 0) daftar.removeAt(k);
      } else if (k >= 0) {
        daftar[k] = isi;
      } else {
        daftar.add(isi);
      }
      await _tulis(s, nama, {...j, 'segmen': daftar});
    }
  }

  /// Simpan segmen: draf ke HP lalu dikirim langsung (lihat [simpanTiang]).
  Future<HasilKirim> simpanSegmen(Sesi s, IsianSegmen i) async {
    final asal = i.asal?.d;
    final ref = i.asal?.id ?? DrafTiang.idSementara();
    final p = i.payload();
    final lengkap = i.kabelTanah && p['jenisKabel'] != null && p['ukuranMm2'] != null && p['panjangKabelM'] != null;
    final tampil = <String, dynamic>{
      ...?asal,
      // isian yang dikosongkan di form harus kosong juga di tampilan (payload tidak memuat isian kosong)
      for (final k in const ['jenisKabel', 'ukuranMm2', 'panjangKabelM', 'penghantarId', 'indukSegmenId', 'awalSwitchingId', 'akhirSwitchingId', 'segmenItb', 'catatan'])
        k: p[k] ?? '',
      ...p,
      'segmenId': ref,
      'revision': i.asal?.revision ?? 0,
      'aktif': i.aktif,
      'jenisSegmen': i.t['jenisSegmen'],
      'statusData': i.kabelTanah ? (lengkap ? 'LENGKAP' : 'KURANG') : '',
    };
    final lama = draf.item(s.userId, ref);
    await draf.simpan(s, jenis: 'SEGMEN', ref: ref, kode: '', data: p, tampil: tampil, asal: lama == null ? asal : (lama['asal'] as Map?)?.cast<String, dynamic>());
    return draf.kirim(s, ref);
  }

  @override
  Future<void> terimaSegmen(Sesi s, String refLama, Map<String, dynamic> segmen) => _ubahSegmen(s, refLama, segmen);

  @override
  Future<void> pulihkanSegmen(Sesi s, String ref, Map<String, dynamic>? asal) => _ubahSegmen(s, ref, asal);
}
