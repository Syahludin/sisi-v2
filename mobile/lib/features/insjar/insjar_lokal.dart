import 'dart:convert';

import '../hartek/hartek_lokal.dart';

/// v1.0.0 (permintaan Master Guswan 19 Okt 2026): Inspeksi Jaringan lokal + kirim otomatis (pola sama dengan HartekLokal).
///
/// Logika murni dokumen laporan harian di HP (tanpa sqflite / jaringan, diuji di insjar_lokal_test.dart).
/// Bentuk dokumen = jawaban getInsJarHarian: `{tanggal, header, realisasi: [penyulang utama {temuan: [...]}]}`.
/// Tanda kirim per node sama dengan Hartek: `_sinkron` / `_galat` (pembuatan), `_ubah` / `_galatUbah` (perubahan
/// Laporan Utama / penyulang utama), foto temuan `fotoLokal` / `_fotoSinkron` / `_fotoGalat` / `foto` (link server).
class InsJarLokal {
  InsJarLokal._();

  static const lokal = HartekLokal.lokal, gagal = HartekLokal.gagal;
  static const sinkron = HartekLokal.sinkron, galat = HartekLokal.galat, ubah = HartekLokal.ubah, galatUbah = HartekLokal.galatUbah;

  /// Foto temuan (sama dengan INSJAR_FOTO_ server).
  static const slotFoto = ['TEMUAN', 'TIANG'];
  static const labelFoto = {'TEMUAN': 'Foto temuan', 'TIANG': 'Foto tiang'};

  static const endpoint = {
    'buatHeader': 'buatHeaderInsJar',
    'ubahHeader': 'ubahHeaderInsJar',
    'simpanRealisasi': 'simpanRealisasiInsJar',
    'ubahRealisasi': 'ubahRealisasiInsJar',
    'simpanTemuan': 'simpanTemuanInsJar',
    'ubahTemuan': 'ubahTemuanInsJar', // v1.0.5
    'uploadFoto': 'uploadFotoInsJar', // target = '<temuanId>#<SLOT>'
  };

  static const kodeAksi = {'buatHeader': 'kodeHeader', 'simpanRealisasi': 'kodeRealisasi', 'simpanTemuan': 'kodeTemuan'};

  /// 4 Des 2026: satu header PER TIER per hari. Dokumen HP = `{tanggal, headers: [...], realisasi: [...]}`; tiap realisasi
  /// membawa `headerId`. Dokumen lama (`header` tunggal) dibaca lewat [normal] tanpa ditulis ulang.
  static Map<String, dynamic> kosong(String tanggal) => {'tanggal': tanggal, 'headers': <dynamic>[], 'realisasi': <dynamic>[]};

  /// Bentuk baru dari dokumen lama: `header` tunggal -> `headers: [header]`, realisasi tanpa `headerId` ikut header itu.
  /// Mengubah [doc] di tempat (pemanggil memakai salinan); dokumen yang sudah baru tidak diubah.
  static Map<String, dynamic> normal(Map<String, dynamic> doc) {
    if (doc['headers'] is! List) {
      final h = doc['header'];
      doc['headers'] = <dynamic>[if (h is Map) Map<String, dynamic>.from(h)];
    }
    doc.remove('header');
    final hs = daftar(doc['headers']);
    if (hs.isNotEmpty) {
      for (final r in daftar(doc['realisasi'])) {
        if (_t(r['headerId']).isEmpty) r['headerId'] = _t(hs.first['headerId']);
      }
    }
    return doc;
  }

  /// Jawaban server (`headers[]` tiap header + realisasinya, atau `header` + `realisasi` tunggal dari server lama) menjadi
  /// bentuk dokumen HP (header tanpa realisasi, realisasi datar ber-`headerId`).
  static ({List<Map<String, dynamic>> headers, List<Map<String, dynamic>> realisasi}) dariServer(Map<String, dynamic> server) {
    final hs = <Map<String, dynamic>>[], rs = <Map<String, dynamic>>[];
    void tambah(Map<String, dynamic> h, Object? real) {
      final id = _t(h['headerId']);
      hs.add({for (final e in h.entries) if (e.key != 'realisasi') e.key: e.value});
      for (final r in daftar(real)) {
        rs.add({...r, 'headerId': id});
      }
    }

    final banyak = daftar(server['headers']);
    if (banyak.isNotEmpty) {
      for (final h in banyak) {
        tambah(h, h['realisasi']);
      }
    } else if (server['header'] is Map) {
      tambah(Map<String, dynamic>.from(server['header'] as Map), server['realisasi']);
    }
    return (headers: hs, realisasi: rs);
  }

  static Map<String, dynamic> salin(Map<String, dynamic> m) => Map<String, dynamic>.from(jsonDecode(jsonEncode(m)) as Map);

  static String _t(Object? v) => v?.toString().trim() ?? '';

  static List<Map<String, dynamic>> daftar(Object? v) => HartekLokal.daftar(v);

  static List<dynamic> _anak(Map<String, dynamic> node, String kunci) {
    final v = node[kunci];
    if (v is List) return v;
    final baru = <dynamic>[];
    node[kunci] = baru;
    return baru;
  }

  static bool tertunda(Map<String, dynamic>? n) => n != null && n[sinkron] != null;

  static String targetFoto(String temuanId, String slot) => '$temuanId#$slot';

  /// Induk node yang dibuat / diubah aksi ini (null = header).
  static String? induk(String aksi, Map<String, dynamic> data) {
    switch (aksi) {
      case 'buatHeader':
        return null;
      case 'ubahHeader':
      case 'simpanRealisasi':
        return _t(data['headerId']);
      case 'ubahRealisasi':
      case 'simpanTemuan':
        return _t(data['realisasiId']);
      case 'uploadFoto':
      case 'ubahTemuan':
        return _t(data['temuanId']);
      default:
        return null;
    }
  }

  static bool aksiBuat(String aksi) => aksi == 'buatHeader' || aksi == 'simpanRealisasi' || aksi == 'simpanTemuan';

  /// v1.0.5: aksi PERUBAHAN node yang sudah diterima server (revision wajib).
  static bool aksiUbah(String aksi) => aksi == 'ubahHeader' || aksi == 'ubahRealisasi' || aksi == 'ubahTemuan';

  /// v1.0.5: isian temuan yang bisa diubah petugas (sama dengan form temuan, tanpa foto).
  static const isianTemuan = [
    'objekInspeksi', 'tierInspeksi', 'section', 'jenisTemuan', 'jenisTemuanId', 'nomorTiang', 'segmen', 'deskripsi', 'koordinat'
  ];

  // ---------- cari ----------

  static List<Map<String, dynamic>> headers(Map<String, dynamic>? doc) => daftar(doc?['headers']);

  /// Header satu Tier ('Tier 1' / 'Tier 2'; '' = header lama tanpa Tier).
  static Map<String, dynamic>? headerTier(Map<String, dynamic>? doc, String tier) {
    for (final h in headers(doc)) {
      if (_t(h['tier']) == tier) return h;
    }
    return null;
  }

  static Map<String, dynamic>? headerId(Map<String, dynamic>? doc, String id) {
    for (final h in headers(doc)) {
      if (_t(h['headerId']) == id) return h;
    }
    return null;
  }

  /// Realisasi (penyulang utama) milik satu header.
  static List<Map<String, dynamic>> realisasiHeader(Map<String, dynamic>? doc, String headerId) =>
      daftar(doc?['realisasi']).where((r) => _t(r['headerId']) == headerId).toList();

  /// Header sudah ber-km awal (syarat pekerjaan Tier itu: tombol peta, daftar tiang, simpan tiang).
  static bool berKmAwal(Map<String, dynamic> h) => angka(h['kmAwal']) != null;

  /// Header ditutup = km akhir terisi.
  static bool ditutup(Map<String, dynamic> h) => angka(h['kmAkhir']) != null;

  /// 8 Des 2026 (Ketua): admin membuka kembali laporan Tier yang sudah diisi KM akhir HANYA untuk hari ini.
  /// Km akhir + kendala header dikosongkan, dan tanda tutup + status/metode panjang realisasi header itu dilepas.
  /// Km awal dan seluruh data inspeksi (tiang, temuan, foto) tetap; angka km lama sudah dicatat server di log audit.
  /// Mengembalikan jumlah header yang benar-benar dibuka (0 = header tidak ada / memang belum ditutup).
  static int bukaKembali(Map<String, dynamic> d, String headerId) {
    var n = 0;
    for (final h in headers(d)) {
      if ('${h['headerId'] ?? ''}' != headerId || !ditutup(h)) continue;
      h['kmAkhir'] = '';
      h['kendala'] = '';
      n++;
    }
    if (n == 0) return 0;
    for (final r in realisasiHeader(d, headerId)) {
      r['ditutupPada'] = '';
      r['statusPanjang'] = '';
      r['metodePanjang'] = '';
    }
    return n;
  }

  /// Header yang bisa dikerjakan: sudah ber-km awal dan belum ditutup.
  static List<Map<String, dynamic>> berjalan(Map<String, dynamic>? doc) =>
      headers(doc).where((h) => berKmAwal(h) && !ditutup(h)).toList();

  static num? angka(Object? v) {
    final s = _t(v).replaceAll(',', '.');
    return s.isEmpty ? null : num.tryParse(s);
  }

  /// Aturan 6 Des 2026: tiap Tier hanya SATU kali per hari per tim (Tier sama = LAPORAN_UTAMA_SUDAH_DIBUAT); Tier 1 dan Tier 2 bebas urutan.
  static bool tierBolehDimulai(Map<String, dynamic>? doc, String tier) => true;

  static Map<String, dynamic>? realisasi(Map<String, dynamic> doc, String realisasiId) {
    for (final r in daftar(doc['realisasi'])) {
      if (_t(r['realisasiId']) == realisasiId) return r;
    }
    return null;
  }

  static Map<String, dynamic>? temuan(Map<String, dynamic> doc, String temuanId) {
    for (final r in daftar(doc['realisasi'])) {
      for (final t in daftar(r['temuan'])) {
        if (_t(t['temuanId']) == temuanId) return t;
      }
    }
    return null;
  }

  static Map<String, dynamic>? cari(Map<String, dynamic> doc, String id) {
    return headerId(doc, id) ?? realisasi(doc, id) ?? temuan(doc, id);
  }

  /// ID node + turunannya (dipakai saat membuang data yang ditolak).
  static List<String> idTurunan(Map<String, dynamic> doc, String id) {
    List<String> dariReal(Map<String, dynamic> r) => [_t(r['realisasiId']), for (final t in daftar(r['temuan'])) _t(t['temuanId'])];
    if (headerId(doc, id) != null) {
      return [id, for (final r in realisasiHeader(doc, id)) ...dariReal(r)];
    }
    final r = realisasi(doc, id);
    if (r != null) return dariReal(r);
    return temuan(doc, id) == null ? <String>[] : [id];
  }

  // ---------- tulis lokal ----------

  /// Header baru satu Tier (ditambahkan; header Tier lain tidak disentuh).
  static void buatHeader(Map<String, dynamic> doc, Map<String, dynamic> h) =>
      _anak(doc, 'headers').add({...h, sinkron: lokal});

  static void ubahIsianHeader(Map<String, dynamic> doc, String headerId, Map<String, dynamic> isian, {required bool tandaiUbah}) {
    final h = InsJarLokal.headerId(doc, headerId);
    if (h == null) return;
    h.addAll(isian);
    if (tandaiUbah) {
      h[ubah] = lokal;
      h.remove(galatUbah);
    }
  }

  static void tambahRealisasi(Map<String, dynamic> doc, Map<String, dynamic> node) =>
      _anak(doc, 'realisasi').add({...node, 'temuan': <dynamic>[], sinkron: lokal});

  static bool ubahIsianRealisasi(Map<String, dynamic> doc, String realisasiId, Map<String, dynamic> isian, {required bool tandaiUbah}) {
    final r = realisasi(doc, realisasiId);
    if (r == null) return false;
    r.addAll(isian);
    if (tandaiUbah) {
      r[ubah] = lokal;
      r.remove(galatUbah);
    }
    return true;
  }

  /// v1.0.5: ubah isian temuan (isian lengkap: yang tidak ada di [isian] dikosongkan). Penyulang, kode, foto tetap.
  static bool ubahIsianTemuan(Map<String, dynamic> doc, String temuanId, Map<String, dynamic> isian, {required bool tandaiUbah}) {
    final t = temuan(doc, temuanId);
    if (t == null) return false;
    for (final k in isianTemuan) {
      t[k] = isian[k] ?? '';
    }
    if (tandaiUbah) {
      t[ubah] = lokal;
      t.remove(galatUbah);
    }
    return true;
  }

  /// v1.0.5: semua temuan laporan (urut penyulang utama), tiap temuan dibawa bersama penyulang utamanya.
  static List<({Map<String, dynamic> realisasi, Map<String, dynamic> temuan})> semuaTemuan(Map<String, dynamic>? doc) => [
        if (doc != null)
          for (final r in daftar(doc['realisasi']))
            for (final t in daftar(r['temuan'])) (realisasi: r, temuan: t),
      ];

  /// v1.0.5: kelompok temuan per jenis temuan (jumlah terbanyak dulu, lalu nama). Jenis kosong = 'Tanpa jenis'.
  static List<({String jenis, List<({Map<String, dynamic> realisasi, Map<String, dynamic> temuan})> isi})> grupTemuan(
      Map<String, dynamic>? doc) {
    final urut = <String>[];
    final peta = <String, List<({Map<String, dynamic> realisasi, Map<String, dynamic> temuan})>>{};
    for (final x in semuaTemuan(doc)) {
      final j = _t(x.temuan['jenisTemuan']).isEmpty ? 'Tanpa jenis' : _t(x.temuan['jenisTemuan']);
      if (!peta.containsKey(j)) urut.add(j);
      peta.putIfAbsent(j, () => []).add(x);
    }
    urut.sort((a, b) {
      final n = peta[b]!.length.compareTo(peta[a]!.length);
      return n != 0 ? n : a.compareTo(b);
    });
    return [for (final j in urut) (jenis: j, isi: peta[j]!)];
  }

  static bool tambahTemuan(Map<String, dynamic> doc, String realisasiId, Map<String, dynamic> node) {
    final r = realisasi(doc, realisasiId);
    if (r == null) return false;
    _anak(r, 'temuan').add({...node, sinkron: lokal});
    return true;
  }

  /// v1.0.5: penyulang + tier + section sama tidak boleh dua kali di satu laporan (REALISASI_GANDA server).
  static bool realisasiGanda(Map<String, dynamic> doc, String penyulang, String tier, String section, {String? kecuali}) =>
      daftar(doc['realisasi']).any((r) =>
          _t(r['penyulang']) == penyulang.trim() &&
          _t(r['tier']) == tier.trim() &&
          _t(r['section']) == section.trim() &&
          (kecuali == null || _t(r['realisasiId']) != kecuali));

  /// v1.0.5: penyulang utama dikelompokkan per penyulang (urut kemunculan). Tiap penyulang = semua section-nya.
  static List<({String penyulang, List<Map<String, dynamic>> realisasi})> grupPenyulang(Map<String, dynamic>? doc) {
    final urut = <String>[];
    final peta = <String, List<Map<String, dynamic>>>{};
    for (final r in daftar(doc?['realisasi'])) {
      final p = _t(r['penyulang']);
      if (!peta.containsKey(p)) urut.add(p);
      peta.putIfAbsent(p, () => []).add(r);
    }
    return [for (final p in urut) (penyulang: p, realisasi: peta[p]!)];
  }

  /// v1.0.5: penyulang utama dalam satu penyulang (semua section).
  static List<Map<String, dynamic>> realisasiPenyulang(Map<String, dynamic>? doc, String penyulang) =>
      daftar(doc?['realisasi']).where((r) => _t(r['penyulang']) == penyulang.trim()).toList();

  /// v1.0.5: jumlah temuan di penyulang utama (dipakai kunci section).
  static int temuanRealisasi(Map<String, dynamic> r) => daftar(r['temuan']).length;

  static void tandai(Map<String, dynamic> doc, String id, String? status, {String? pesan}) {
    final n = cari(doc, id);
    if (n == null) return;
    if (status == null) {
      n.remove(sinkron);
      n.remove(galat);
      return;
    }
    n[sinkron] = status;
    if (pesan == null) {
      n.remove(galat);
    } else {
      n[galat] = pesan;
    }
  }

  /// Tanda PERUBAHAN (Laporan Utama / penyulang utama). null = diterima / dibatalkan.
  static void tandaiUbah(Map<String, dynamic> doc, String id, String? status, {String? pesan}) {
    final n = cari(doc, id);
    if (n == null) return;
    if (status == null) {
      n.remove(ubah);
      n.remove(galatUbah);
      return;
    }
    n[ubah] = status;
    if (pesan == null) {
      n.remove(galatUbah);
    } else {
      n[galatUbah] = pesan;
    }
  }

  /// Jawaban server: kode diisi, tanda dibersihkan. simpanTemuan juga memperbarui jumlah temuan penyulang utama.
  static void diterima(Map<String, dynamic> doc, String aksi, String id, Map<String, dynamic> hasil) {
    final n = cari(doc, id);
    if (n == null) return;
    final kolom = kodeAksi[aksi];
    if (kolom != null && _t(hasil[kolom]).isNotEmpty) n[kolom] = _t(hasil[kolom]);
    n.remove(sinkron);
    n.remove(galat);
  }

  /// Header lokal digabung ke header server (Tier sama, ID beda): ID baru, realisasi ikut, revision server dipakai.
  static void gantiHeaderId(Map<String, dynamic> doc, String lama, String baru, String kode, {Object? revision}) {
    final h = headerId(doc, lama);
    if (h == null) return;
    h['headerId'] = baru;
    if (kode.isNotEmpty) h['kodeHeader'] = kode;
    if (revision is num) h['revision'] = revision;
    h.remove(sinkron);
    h.remove(galat);
    for (final r in realisasiHeader(doc, lama)) {
      r['headerId'] = baru;
    }
  }

  static void buang(Map<String, dynamic> doc, String id) {
    if (headerId(doc, id) != null) {
      _anak(doc, 'headers').removeWhere((h) => h is Map && _t(h['headerId']) == id);
      _anak(doc, 'realisasi').removeWhere((r) => r is Map && _t(r['headerId']) == id);
      return;
    }
    final real = _anak(doc, 'realisasi');
    real.removeWhere((r) => r is Map && _t(r['realisasiId']) == id);
    for (final r in real.whereType<Map<String, dynamic>>()) {
      _anak(r, 'temuan').removeWhere((t) => t is Map && _t(t['temuanId']) == id);
    }
  }

  // ---------- foto temuan ----------

  static bool tambahFoto(Map<String, dynamic> doc, String temuanId, String slot, String path) {
    final t = temuan(doc, temuanId);
    if (t == null) return false;
    HartekLokal.tambahFotoNode(t, slot, path);
    return true;
  }

  static void tandaiFoto(Map<String, dynamic> doc, String temuanId, String slot, String? status, {String? pesan, String? link}) {
    final t = temuan(doc, temuanId);
    if (t != null) HartekLokal.tandaiFotoNode(t, slot, status, pesan: pesan, link: link);
  }

  static String? buangFoto(Map<String, dynamic> doc, String temuanId, String slot) {
    final t = temuan(doc, temuanId);
    return t == null ? null : HartekLokal.buangFotoNode(t, slot);
  }

  // ---------- hitung ----------

  static ({int menunggu, int gagal}) hitung(Map<String, dynamic>? doc) {
    var m = 0, g = 0;
    void cek(Map<String, dynamic> n) {
      if (n[sinkron] == lokal) m++;
      if (n[sinkron] == gagal) g++;
      if (n[ubah] == lokal) m++;
      if (n[ubah] == gagal) g++;
      final f = HartekLokal.hitungFotoNode(n);
      m += f.menunggu;
      g += f.gagal;
    }

    if (doc == null) return (menunggu: 0, gagal: 0);
    headers(doc).forEach(cek);
    for (final r in daftar(doc['realisasi'])) {
      cek(r);
      daftar(r['temuan']).forEach(cek);
    }
    return (menunggu: m, gagal: g);
  }

  /// Slot foto wajib satu temuan. Temuan dari Inspeksi Tiang (Tier 1 maupun Tier 2) hanya wajib foto temuan: foto tiang diambil
  /// dari data verifikasi tiang oleh server (M4, 6 Des 2026); Tier 2 (Papan Suhu) memang hanya punya foto termal. Temuan manual wajib keduanya.
  static List<String> slotWajib(Map<String, dynamic> temuan) => _t(temuan['sumber']) == 'INSPEKSI' ? const ['TEMUAN'] : slotFoto;

  /// v1.0.2: jumlah temuan yang foto wajibnya (foto temuan + foto tiang) belum ada (tidak di HP, tidak di server).
  static int temuanFotoKurang(Map<String, dynamic>? doc) => doc == null
      ? 0
      : daftar(doc['realisasi']).fold<int>(
          0, (a, r) => a + daftar(r['temuan']).where((t) => HartekLokal.fotoKurang(slotWajib(t), t).isNotEmpty).length);

  static int jumlahTemuan(Map<String, dynamic>? doc) =>
      doc == null ? 0 : daftar(doc['realisasi']).fold<int>(0, (a, r) => a + daftar(r['temuan']).length);

  static int totalTiang(Map<String, dynamic>? doc) => doc == null
      ? 0
      : daftar(doc['realisasi']).fold<int>(0, (a, r) => a + (num.tryParse(_t(r['totalTiang']))?.round() ?? 0));

  // ---------- gabung dengan server ----------

  // 4 Des 2026: koordinat BUKAN isian petugas lagi (server mengisinya dari tiang pertama / terakhir): hanya km + kendala yang menunggu kirim.
  static const _isianHeader = ['kmAwal', 'kmAkhir', 'kendala'];
  static const _isianRealisasi = ['tier', 'section', 'totalTiang']; // v1.0.5: satu section, tanpa segmen

  /// Server menang untuk data yang sudah diterimanya; node lokal bertanda tetap di bawah induknya (dicocokkan per ID).
  /// Per header (satu per Tier): header lokal yang belum diterima server mengalahkan header server Tier yang sama (kirimannya
  /// diselesaikan lebih dulu); header lokal yang tidak ada di server dibuang kecuali masih membawa tanda kirim.
  static Map<String, dynamic> gabung(Map<String, dynamic> lokalDoc, Map<String, dynamic> server) {
    final tanggal = _t(server['tanggal']).isNotEmpty ? _t(server['tanggal']) : _t(lokalDoc['tanggal']);
    final srv = dariServer(server);
    final hLokal = headers(lokalDoc);
    final tierTertunda = {for (final h in hLokal) if (tertunda(h)) _t(h['tier'])};
    final hasilH = <dynamic>[], hasilR = <dynamic>[], dipakai = <String>{};
    for (final hs in srv.headers) {
      final id = _t(hs['headerId']);
      final l = headerId(lokalDoc, id);
      if ((l != null && tertunda(l)) || (l == null && tierTertunda.contains(_t(hs['tier'])))) continue;
      dipakai.add(id);
      final h = salin(hs);
      if (l != null && l[ubah] != null) {
        for (final k in _isianHeader) {
          if (l.containsKey(k)) h[k] = l[k];
        }
        h[ubah] = l[ubah];
        if (l[galatUbah] != null) h[galatUbah] = l[galatUbah];
      }
      hasilH.add(h);
      final realS = [for (final r in srv.realisasi) if (_t(r['headerId']) == id) salin(r)];
      final out = <dynamic>[...realS];
      for (final lr in realisasiHeader(lokalDoc, id)) {
        final s = realS.where((x) => _t(x['realisasiId']) == _t(lr['realisasiId'])).firstOrNull;
        if (s == null) {
          if (tertunda(lr)) out.add(salin(lr));
          continue;
        }
        if (lr[ubah] != null) {
          for (final k in _isianRealisasi) {
            if (lr.containsKey(k)) s[k] = lr[k];
          }
          s[ubah] = lr[ubah];
          if (lr[galatUbah] != null) s[galatUbah] = lr[galatUbah];
        }
        final temS = daftar(s['temuan']);
        final temOut = <dynamic>[...temS];
        for (final lt in daftar(lr['temuan'])) {
          final st = temS.where((x) => _t(x['temuanId']) == _t(lt['temuanId'])).firstOrNull;
          if (st == null) {
            if (tertunda(lt) || HartekLokal.punyaFotoTertunda(lt)) temOut.add(salin(lt));
            continue;
          }
          // v1.0.5: perubahan temuan yang belum diterima server tetap tampil
          if (lt[ubah] != null) {
            for (final k in isianTemuan) {
              if (lt.containsKey(k)) st[k] = lt[k];
            }
            st[ubah] = lt[ubah];
            if (lt[galatUbah] != null) st[galatUbah] = lt[galatUbah];
          }
          HartekLokal.bawaFotoLokal(lt, st);
        }
        s['temuan'] = temOut;
      }
      hasilR.addAll(out);
    }
    for (final l in hLokal) {
      if (dipakai.contains(_t(l['headerId']))) continue;
      final real = realisasiHeader(lokalDoc, _t(l['headerId']));
      final tanda = hitung({'headers': [l], 'realisasi': real});
      if (!tertunda(l) && tanda.menunggu + tanda.gagal == 0) continue;
      hasilH.add(salin(l));
      hasilR.addAll([for (final r in real) salin(r)]);
    }
    return {'tanggal': tanggal, 'headers': hasilH, 'realisasi': hasilR};
  }
}
/// 6 Des 2026 (Master Guswan): teks WA Inspeksi Jaringan per Tier, dikelompokkan Penyulang > Section > Segmen. Tiap segmen: Temuan per jenis dan
/// "Jumlah Tiang yang di Inspeksi Segmen X : n Tiang / k kms" (dari `segmenRinci` server: tiang yang diinspeksi + jumlah jarak tiang ke tiang di segmen itu).
/// Tiap penyulang ditutup total tiang dan kms seluruh penyulang: kms realisasi = panjang jalan hasil hitung server bila sudah SELESAI / PENGGANTI,
/// kalau belum jumlah kms segmennya. Realisasi tanpa rincian segmen (manual) memakai totalTiang pada "Segmen : -" tanpa kms. Header laporan tidak berubah.
String waTeksInsJar({required String tanggalTampil, required Map<String, dynamic> header, required List<Map<String, dynamic>> realisasi, Map<String, String> satuanJenis = const {}}) {
  String t(Object? v) => v?.toString().trim() ?? '';
  String strip(Object? v) => t(v).isEmpty ? '-' : t(v);
  String kms(num k) {
    var s = k.toStringAsFixed(2);
    if (s.contains('.')) s = s.replaceFirst(RegExp(r'0+$'), '').replaceFirst(RegExp(r'\.$'), '');
    return s.replaceFirst('.', ',');
  }

  int bulat(Object? v) => num.tryParse(t(v))?.round() ?? 0;
  final urutTier = <String>[];
  final perTier = <String, List<Map<String, dynamic>>>{};
  for (final r in realisasi) {
    final k = t(r['tier']).isEmpty ? '-' : t(r['tier']);
    if (!perTier.containsKey(k)) urutTier.add(k);
    perTier.putIfAbsent(k, () => []).add(r);
  }
  urutTier.sort();
  const garis = '—————————————————————';
  // 4 Des 2026: satu laporan per header (per Tier): judul memuat Tier; koordinat diisi server dari tiang, jadi barisnya hanya bila terisi
  final tierHeader = t(header['tier']);
  final b = <String>[
    tierHeader.isEmpty ? '*Realisasi Inspeksi Jaringan*' : '*Realisasi Inspeksi Jaringan · $tierHeader*',
    '-' * 67,
    'Hari / Tanggal : $tanggalTampil',
    if (t(header['koordinatAwal']).isNotEmpty) 'Koordinat Awal : ${t(header['koordinatAwal'])}',
    if (t(header['koordinatAkhir']).isNotEmpty) 'Koordinat Akhir : ${t(header['koordinatAkhir'])}',
    'Stand KM Awal / Akhir : ${strip(header['kmAwal'])} / ${strip(header['kmAkhir'])}',
    '',
  ];
  for (final tier in urutTier) {
    b
      ..add(garis)
      ..add('—- Inspeksi *$tier* —-');
    // penyulang urut kemunculan, semua section-nya digabung di satu blok
    final urutPen = <String>[];
    final perPen = <String, List<Map<String, dynamic>>>{};
    for (final r in perTier[tier]!) {
      final p = t(r['penyulang']).isEmpty ? '-' : t(r['penyulang']);
      if (!perPen.containsKey(p)) urutPen.add(p);
      perPen.putIfAbsent(p, () => []).add(r);
    }
    for (var i = 0; i < urutPen.length; i++) {
      final pen = urutPen[i];
      b.add('${i + 1}. Penyulang : *$pen*');
      var tiangPen = 0;
      double kmPen = 0;
      var adaKmPen = false;
      final sections = perPen[pen]!;
      for (var si = 0; si < sections.length; si++) {
        final r = sections[si];
        b.add('${String.fromCharCode(65 + si % 26)}. Section : ${strip(r['section'])}');
        // segmen: urut rincian server (hulu -> hilir); segmen yang hanya punya temuan menyusul
        final rinci = [for (final x in HartekLokal.daftar(r['segmenRinci'])) x];
        final urutSeg = <String>[];
        final tiangSeg = <String, int?>{};
        final kmSeg = <String, double?>{};
        for (final x in rinci) {
          final nm = t(x['segmen']);
          if (!urutSeg.contains(nm)) urutSeg.add(nm);
          tiangSeg[nm] = (tiangSeg[nm] ?? 0) + bulat(x['tiang']);
          kmSeg[nm] = (kmSeg[nm] ?? 0) + (num.tryParse(t(x['km'])) ?? 0);
        }
        if (rinci.isEmpty) {
          urutSeg.add('');   // realisasi manual: jumlah tiang dari totalTiang, tanpa kms
          tiangSeg[''] = bulat(r['totalTiang']);
          kmSeg[''] = null;
        }
        final temSeg = <String, List<Map<String, dynamic>>>{};
        for (final tm in HartekLokal.daftar(r['temuan'])) {
          final nm = t(tm['segmen']);
          if (!urutSeg.contains(nm)) urutSeg.add(nm);
          temSeg.putIfAbsent(nm, () => []).add(tm);
        }
        var tiangSec = 0;
        double kmSec = 0;
        for (final nm in urutSeg) {
          final label = nm.isEmpty ? '-' : nm;
          b
            ..add('> Segmen : $label')
            ..add('Temuan :');
          final urut = <String>[];
          final hitung = <String, int>{};
          for (final tm in temSeg[nm] ?? const <Map<String, dynamic>>[]) {
            final j = t(tm['jenisTemuan']);
            if (j.isEmpty) continue;
            if (!hitung.containsKey(j)) urut.add(j);
            hitung[j] = (hitung[j] ?? 0) + 1;
          }
          if (urut.isEmpty) {
            b.add('- Nihil');
          } else {
            for (final j in urut) {
              b.add('- $j : ${hitung[j]} ${(satuanJenis[j] ?? '').trim().isEmpty ? 'Titik' : satuanJenis[j]!.trim()}');   // 26 Nov 2026: satuan master, kosong = Titik
            }
          }
          final tg = tiangSeg[nm];
          final km = kmSeg[nm];
          if (tg != null) {
            b.add('Jumlah Tiang yang di Inspeksi Segmen $label : *$tg Tiang*${km == null ? '' : ' / *${kms(km)} kms*'}');
            tiangSec += tg;
            if (km != null) kmSec += km;
          }
          b.add('');
        }
        tiangPen += tiangSec;
        // 8 Des 2026 (Ketua): kms penyulang = total jarak antar tiang yang diinspeksi hari itu (server: kmTiang), bukan panjang jalan.
        // Bila realisasi tanpa baris tiang (input manual), pakai panjang jalan server yang sudah dihitung.
        final status = t(r['statusPanjang']);
        final panjang = num.tryParse(t(r['panjangKm']));
        final kmTiang = num.tryParse(t(r['kmTiang']));
        if (rinci.isNotEmpty) {
          kmPen += (kmTiang ?? kmSec).toDouble();
          adaKmPen = true;
        } else if (panjang != null && (status == 'SELESAI' || status == 'PENGGANTI')) {
          kmPen += panjang.toDouble();
          adaKmPen = true;
        }
      }
      b
        ..add('Jumlah Tiang yang di Inspeksi Penyulang $pen : *$tiangPen Tiang*${adaKmPen ? ' / *${kms(kmPen)} kms*' : ''}')
        ..add('');
    }
  }
  return b.join('\n').replaceFirst(RegExp(r'\n+$'), '');
}
