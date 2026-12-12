import 'dart:async';
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/foundation.dart' show listEquals;
import 'package:flutter/material.dart';
import 'package:uuid/uuid.dart';

import '../../core/api_client.dart';
import '../../core/env.dart';
import '../../core/gps.dart';
import '../../core/sesi.dart';
import '../../theme/app_colors.dart';
import '../../widgets/sisi_loader.dart';
import '../hartek/foto_lapangan.dart';
import '../insjar/insjar_form.dart' show watermarkTemuan;
import '../insjar/insjar_header.dart';
import '../switching/switching_model.dart' show jarakMeter;
import '../tiang/draf_tiang.dart' show HasilKirim, Terkirim, BelumTerkirim;
import '../tiang/tiang_form_screen.dart';
import '../tiang/tiang_model.dart';
import '../tiang/tiang_repository.dart';
import 'daftar_model.dart' show koordinatDariTiang, titikTiang;
import 'data_tiang_kartu.dart';
import 'diagram_tiang.dart';
import 'history_tiang_kartu.dart';
import 'hasil_tersimpan_screen.dart' show KirimPenyulang, RingkasSimpan;
import 'data_tiang_model.dart';
import 'papan_api.dart';
import 'papan_model.dart';
import 'penyulang_awal.dart';
import 'pilih_data_screen.dart';

/// Papan Periksa Tier 1 satu tiang pada satu penyulang (spec realisasi-tiang, mockup v5): tiap item = Baik / Ada Temuan / Tidak Dicek,
/// Ada Temuan membuka kartu temuan (jenis dari kelompok item, foto wajib, keterangan, jumlah untuk jenis berjumlah). Semua item wajib dipilih.
/// Temuan terbuka tiang ini tampil terkunci dan tidak bisa diubah / dihapus. Simpan = satu kiriman ke `simpanInspeksiTiang`; simpan ulang menimpa.
class PapanPeriksaScreen extends StatefulWidget {
  const PapanPeriksaScreen({
    super.key,
    required this.sesi,
    required this.api,
    required this.tiang,
    required this.penyulang,
    required this.master,
    this.section = '',
    this.sectionId = '',
    this.urutanJalur,
    this.repo,
    this.pilihan,
    this.daftar = const [],
    this.kode = '',
    this.sectionDari,
  });

  final Sesi sesi;
  final PapanApi api;
  final Tiang tiang;

  /// Penyulang dari kelompok tempat tiang diketuk; '' = dipilih di layar (tiang belum punya data / 2 penyulang, v17-v18).
  final String penyulang, section, sectionId;
  final int? urutanJalur;
  final MasterPapan master;

  /// 3 Des 2026: bagian Data Tiang (form data awal / usulan, foto tiang). null = baca saja tanpa foto (uji).
  final TiangRepository? repo;
  final PilihanTiang? pilihan;
  final List<Tiang> daftar;
  final String kode;

  /// Section penyulang terpilih (nama + id) dari data tiang; null = pakai [section] / [sectionId].
  final ({String section, String sectionId, String segmen, String segmenId}) Function(Tiang t, String penyulang)? sectionDari;

  @override
  State<PapanPeriksaScreen> createState() => _PapanPeriksaScreenState();
}

class _PapanPeriksaScreenState extends State<PapanPeriksaScreen> {
  /// Kunci kartu item (diagram tiang menggulir ke kartu item yang diketuk).
  final Map<String, GlobalKey> _kunciItem = {};

  /// Lembar bawah isi satu item; "Simpan & Berikutnya" membuka item berikutnya yang belum diisi.
  /// [pny] = penyulang pemilik kotak pada mode lebih dari 1 penyulang (null = papan tunggal); isian kriteria dipakai bersama disalin sesudah lembar ditutup.
  Future<void> _bukaLembar(ItemPapan i, [String? pny]) async {
    final p = pny == null ? _papan : _gabungan?.papan[pny];
    if (p == null || !mounted) return;
    final gaya = gayaKelompok(i.kelompok);
    ItemPapan? berikut(ItemPapan dari) {
      final urut = p.item.indexOf(dari);
      for (var k = urut + 1; k < p.item.length + urut; k++) {
        final c = p.item[k % p.item.length];
        if (c != dari && p.isian[c.itemId]!.status == null) return c;
      }
      return null;
    }

    final lanjut = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      backgroundColor: AppColors.gadingTerang,
      builder: (_) => StatefulBuilder(
        builder: (ctx, setSheet) => _LembarItem(
          papan: p,
          item: i,
          coba: _coba,
          gaya: gaya,
          berikutnya: berikut(i),
          onUbah: () {
            setSheet(() {});
            if (mounted) setState(() {});
          },
          onFoto: (t, it, slot) async {
            await _foto(t, it, slot, pny: pny);
            setSheet(() {});
          },
        ),
      ),
    );
    if (pny != null) {
      _gabungan?.bagikan(pny, i.itemId);
      if (mounted) setState(() {});
    }
    if (lanjut == true && mounted) {
      final n = berikut(i);
      if (n != null) await _bukaLembar(n, pny);
    }
  }

  PapanPeriksa? _papan;
  String? _galat;
  bool _sibuk = false, _coba = false;
  final _idLokal = const Uuid().v4();
  late Tiang _tiang = widget.tiang;
  late String _penyulang = _awalPenyulang();

  /// Penyulang yang diinspeksi (urut pilih, maks 3; mockup 11 Des 2026): tiang 1 penyulang otomatis terpilih, tiang 2-3 penyulang tanpa bawaan.
  /// Bila >= 2 terpilih, [_gabungan] dipakai; bila 1, [_papan] papan satu penyulang; bila 0, tidak ada papan.
  late List<String> _pilihMulti = _penyulang.isEmpty ? [] : [_penyulang];
  PapanGabungan? _gabungan;

  /// Sub-bagian kartu 2 yang diminimize (Indikator Tiang, Komponen Inspeksi); default terbuka.
  bool _tutupInd = false, _tutupKom = false;

  /// Kategori yang ditutup pada mode lebih dari 1 penyulang (default terbuka).
  final Set<String> _tutupKategori = {};

  /// Kunci ubin per penyulang + item (menggulir ke kotak yang belum diisi).
  final Map<String, GlobalKey> _kunciMulti = {};

  bool get _multiAktif => _pilihMulti.length >= 2 && _gabungan != null;

  /// Kartu Data Inspeksi dibuka/ditutup manual; null = otomatis (terbuka bila Data Tiang sudah ada, tertutup + gembok bila belum).
  bool? _bukaInspeksi;
  List<TemuanTerbuka>? _terbuka;
  double? _jarakM;

  /// 11 Des 2026 (Ketua): alur Tier 1 dengan kartu History Tiang / Foto & Titik (foto terbaru wajib, cek Sama / Tidak sama).
  /// Aktif bila layar punya repositori + pilihan (uji lama tanpa keduanya tetap memakai kartu Data Tiang lama).
  late final ModeAwalInspeksi _modeAwal = modeAwalInspeksi(_tiang, widget.sesi.userId, alurBaru: widget.repo != null && widget.pilihan != null);

  /// Foto terbaru yang sudah diambil petugas (slot TIANG / KEPALA -> path); dikirim bersama Simpan Tier 1.
  final Map<String, String> _fotoBaru = {};
  CekDataTiang? _cek;

  /// Titik GPS HP terakhir (kartu History / Foto & Titik); dipakai untuk titik foto tiang belum terverifikasi dan usulan perubahan.
  String _gpsKoord = '';
  double? _gpsAkurasi;

  CekDataTiang get _cekData => _cek ??= CekDataTiang(_tiang, pilihan: widget.pilihan);

  /// Syarat kartu awal terpenuhi = kartu Data Inspeksi terbuka.
  bool get _awalLengkap => switch (_modeAwal) {
        ModeAwalInspeksi.lama => papanTerbuka(_keadaan),
        ModeAwalInspeksi.terverifikasi => fotoTerbaruLengkap(_fotoBaru) && _cekData.lengkap,
        ModeAwalInspeksi.fotoTitik => fotoTerbaruLengkap(_fotoBaru) && _awalPeny.lengkap,
      };

  /// Pesan singkat bagian kartu awal yang belum lengkap (bar simpan + snackbar).
  String get _kurangAwal => switch (_modeAwal) {
        ModeAwalInspeksi.lama => 'Isi Data Tiang dulu',
        ModeAwalInspeksi.terverifikasi => [
            if (!fotoTerbaruLengkap(_fotoBaru)) 'Foto terbaru',
            ..._cekData.kurang,
          ].join(', '),
        ModeAwalInspeksi.fotoTitik => [
            if (!fotoTerbaruLengkap(_fotoBaru)) 'Foto tiang dan foto konstruksi',
            ..._awalPeny.kurang,
          ].join(', '),
      };

  /// 11 Des 2026: penyulang tiang belum terverifikasi yang diisi petugas di kartu 1 (Jumlah Penyulang + Penyulang / Section / Segmen).
  final DaftarPenyulangAwal _awalPeny = DaftarPenyulangAwal();

  /// Isian penyulang kartu 1 berubah: `_tiang` lokal diberi sirkuit dari isian (penyulangSemua / daftarPenyulang terisi tanpa menunggu server)
  /// dan penyulang yang diinspeksi disesuaikan (satu penyulang = otomatis; yang tidak ada lagi dilepas). Dipanggil di dalam setState.
  void _sinkronAwal() {
    if (_modeAwal != ModeAwalInspeksi.fotoTitik) return;
    _tiang = _awalPeny.lengkap
        ? Tiang({
            ...widget.tiang.d,
            'sirkuit': [
              for (final b in _awalPeny.blok) {'penyulang': b.penyulang, 'sectionId': b.sectionId, 'segmenId': b.segmenId}
            ],
          })
        : widget.tiang;
    _selaraskanPilih();
  }

  /// Penyulang terpilih disesuaikan dengan daftar penyulang tiang (yang sudah tidak ada dilepas; satu penyulang = otomatis terpilih).
  void _selaraskanPilih() {
    final d = _tiang.daftarPenyulang;
    var baru = [for (final p in _pilihMulti) if (d.contains(p)) p];
    if (baru.isEmpty && d.length == 1) baru = [d.first];
    if (!listEquals(baru, _pilihMulti) || (baru.length == 1 && _papan == null)) _setPilih(baru);
  }

  /// Ganti daftar penyulang terpilih ([baru], urut pilih). Isian penyulang yang tetap terpilih dipertahankan; >= 2 = papan gabungan,
  /// 1 = papan tunggal (papan dari gabungan atau papan lama dipakai ulang), 0 = tanpa papan. Dipanggil di dalam setState.
  void _setPilih(List<String> baru) {
    final lamaPapan = {if (_papan != null && _penyulang.isNotEmpty) _penyulang: _papan!};
    _pilihMulti = baru;
    if (baru.length >= 2) {
      _bangunGabungan(bawaan: lamaPapan);
      return;
    }
    final pertama = baru.isEmpty ? '' : baru.first;
    final sisa = pertama.isEmpty ? null : (_gabungan?.papan[pertama] ?? lamaPapan[pertama]);
    _gabungan = null;
    _penyulang = pertama;
    _papan = sisa;
    if (pertama.isNotEmpty && sisa == null) _bangunPapan();
  }

  /// Galat isian usulan (komponen Tidak sama) sebelum masuk antrean; null = boleh.
  String? get _galatUsulan {
    if (_modeAwal != ModeAwalInspeksi.terverifikasi || !_cekData.adaPerubahan) return null;
    final g = _cekData.galatIsian(widget.pilihan!.penyulang);
    return g.isEmpty ? null : 'Data Tiang yang diubah belum lengkap: ${g.values.first}';
  }

  /// Kunci tambahan kiriman Tier 1 alur baru. Foto terbaru + usulan hanya ikut kiriman [pertama]; `wajibFotoTerbaru` menyala di semua
  /// kiriman (server menolak bila foto hari ini belum terkirim). Kunci berawalan `_` dilepas PapanApi.kirimLangkahAwal sebelum ke server.
  Map<String, dynamic> _tambahanAwal(({String koordinat, double? akurasiM, String sumber}) koord, {bool pertama = true}) {
    if (_modeAwal == ModeAwalInspeksi.lama) return const {};
    return {
      'wajibFotoTerbaru': true,
      if (pertama) ...{
        '_fotoBaru': {for (final s in slotFotoTerbaru) s: _fotoBaru[s]!},
        if (_modeAwal == ModeAwalInspeksi.fotoTitik) ...{
          '_fotoKoordinat': _gpsKoord.isNotEmpty ? _gpsKoord : koord.koordinat,
          if (_awalPeny.lengkap) '_penyulangAwal': _awalPeny.payload,
          if (_gpsKoord.isNotEmpty ? _gpsAkurasi != null : koord.akurasiM != null) '_fotoAkurasi': _gpsKoord.isNotEmpty ? _gpsAkurasi : koord.akurasiM,
        },
        if (_modeAwal == ModeAwalInspeksi.terverifikasi && _cekData.adaPerubahan)
          '_usulan': _cekData.payloadUsulan(koordinat: _gpsKoord, akurasiM: _gpsAkurasi),
      },
    };
  }

  String _awalPenyulang() {
    final d = widget.tiang.daftarPenyulang;
    if (d.length == 1) return d.first;
    // tiang 2 penyulang: awalnya belum terpilih walau dibuka dari kelompok penyulang tertentu (v17)
    if (d.length > 1) return '';
    return widget.penyulang;
  }

  @override
  void initState() {
    super.initState();
    unawaited(_muat());
    unawaited(_ukurJarak());
  }

  /// Peralatan penyulang yang diinspeksi (aturan v17): item Arrester / Switching mengikuti peralatan penyulang itu.
  Set<String> get _peralatan => _tiang.peralatanPenyulang(_penyulang);

  Future<void> _muat() async {
    try {
      final terbuka = await widget.api.terbukaTiang(_tiang.id);
      if (!mounted) return;
      setState(() {
        _terbuka = terbuka;
        _bangunPapan();
      });
    } on ApiException catch (e) {
      if (mounted) setState(() => _galat = pesanInspeksiTiang(e.kode) ?? 'Temuan terbuka belum bisa dimuat (${e.kode}).');
    } catch (_) {
      if (mounted) setState(() => _galat = 'Temuan terbuka belum bisa dimuat. Periksa sinyal lalu coba lagi.');
    }
  }

  /// Papan dibuat setelah penyulang terpilih; dibuat ulang bila penyulang / peralatan berubah (isian lama hilang, Papan baru dibuka).
  void _bangunPapan() {
    final t = _terbuka;
    if (t == null || _penyulang.isEmpty) {
      _papan = null;
      return;
    }
    _papan = PapanPeriksa(master: widget.master, penyulang: _penyulang, peralatanPenyulang: _peralatan, terbuka: t);
    _dimuat = false;
    final ada = _tersimpan[_penyulang];
    if (ada != null) {
      _terapkanTersimpan(ada);
    } else if (_tersimpanDicoba.add(_penyulang)) {
      unawaited(_muatTersimpan(_penyulang));
    }
  }

  /// S11: isian yang sudah tersimpan hari ini dimuat ke Papan untuk diubah; simpan = menimpa. Dilewati bila petugas sudah mengisi.
  final Set<String> _tersimpanDicoba = {};
  final Map<String, IsianTersimpan> _tersimpan = {};
  bool _dimuat = false;

  Future<void> _muatTersimpan(String penyulang) async {
    final r = await widget.api.isianTersimpan(_tiang.id, penyulang);
    if (!mounted) return;
    if (r == null) {
      await _bawaDariPenyulangLain(penyulang);
      return;
    }
    _tersimpan[penyulang] = r;
    if (penyulang != _penyulang) return;
    final p = _papan;
    if (p == null) return;
    // sudah diisi petugas: jangan timpa isian yang sedang diketik
    if (!p.item.every((i) => p.isian[i.itemId]!.status == null || p.terkunci(i).isNotEmpty)) return;
    setState(() => _terapkanTersimpan(r));
  }

  /// 6 Des 2026: penyulang ini belum punya isian hari ini; item dipakai bersama diambil dari penyulang lain di tiang yang sama bila sudah diinspeksi.
  Future<void> _bawaDariPenyulangLain(String penyulang) async {
    for (final lain in _tiang.daftarPenyulang) {
      if (lain == penyulang) continue;
      final r = await widget.api.isianTersimpan(_tiang.id, lain);
      if (r == null || !mounted || penyulang != _penyulang) continue;
      final p = _papan;
      if (p == null) return;
      if (p.terapkanDariPenyulangLain(lain, r.item) > 0) setState(() {});
    }
  }

  /// Papan baru dari temuan terbuka tanpa temuan milik baris tersimpan ini (bukan kunci orang lain), lalu isian tersimpan dimuat.
  void _terapkanTersimpan(IsianTersimpan r) {
    final t = _terbuka;
    if (t == null || _penyulang.isEmpty) return;
    final milik = r.temuanId;
    final baru = PapanPeriksa(master: widget.master, penyulang: _penyulang, peralatanPenyulang: _peralatan, terbuka: [for (final x in t) if (!milik.contains(x.temuanId)) x]);
    if (baru.muatTersimpan(r.item) == 0) return;
    for (final x in baru.isian.values) {
      for (final t in x.temuan) {
        if (t.temuanId.isNotEmpty) t.muatFoto = (slot) => widget.api.fotoTemuan(t.temuanId, slot);
      }
    }
    _papan = baru;
    _dimuat = true;
  }

  Future<void> _ukurJarak() async {
    final t = titikTiang(_tiang);
    if (t == null) return;
    try {
      final pos = await Gps.sampelPertama();
      if (pos != null && mounted) setState(() => _jarakM = jarakMeter(pos.latitude, pos.longitude, t.$1, t.$2));
    } catch (_) {
      // jarak hanya keterangan
    }
  }

  KeadaanDataTiang get _keadaan => keadaanDataTiang(_tiang, widget.sesi.userId);

  /// Muat ulang tiang ini (server bila ada sinyal, selain itu tampilan draf di HP) sesudah form Data Tiang ditutup.
  Future<void> _segarkanTiang() async {
    final r = widget.repo;
    if (r == null) return;
    Tiang? baru;
    try {
      baru = await r.tiangLengkap(widget.sesi, _tiang.id);
    } catch (_) {
      baru = null;
    }
    baru = await r.tandaiDraf(widget.sesi, baru ?? _tiang);
    if (!mounted) return;
    setState(() {
      _tiang = baru!;
      _bukaInspeksi = null;   // Data Tiang baru tersimpan: Data Inspeksi terbuka otomatis
      _selaraskanPilih();
    });
  }

  /// Papan gabungan untuk penyulang terpilih (urut pilih). Isian penyulang yang tetap dipilih dipertahankan; [bawaan] = papan tunggal yang
  /// sedang diisi saat saklar dinyalakan. Penyulang pertama menjadi [_penyulang] dan papan tampilan bila hanya satu terpilih.
  void _bangunGabungan({Map<String, PapanPeriksa> bawaan = const {}}) {
    final t = _terbuka;
    _penyulang = _pilihMulti.isEmpty ? '' : _pilihMulti.first;
    if (t == null || _pilihMulti.isEmpty) {
      _gabungan = null;
      _papan = null;
      return;
    }
    final lama = <String, PapanPeriksa>{...bawaan, ...?_gabungan?.papan};
    final g = PapanGabungan(master: widget.master, peralatan: {for (final p in _pilihMulti) p: _tiang.peralatanPenyulang(p)}, terbuka: t);
    for (final p in _pilihMulti) {
      final x = lama[p];
      if (x != null) g.papan[p] = x;
    }
    _gabungan = g;
    _papan = g.papan[_penyulang];
  }

  /// Centang / hapus centang satu penyulang (maks 3); penyulang yang dicentang dicek apakah laporannya sudah terkirim.
  void _pilihMultiPny(String p) {
    if (_pilihMulti.contains(p)) {
      setState(() => _setPilih([for (final x in _pilihMulti) if (x != p) x]));
      return;
    }
    if (_pilihMulti.length >= 3) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Maksimal 3 penyulang sekaligus')));
      return;
    }
    setState(() => _setPilih([..._pilihMulti, p]));
    if (_pilihMulti.length >= 2) unawaited(_muatTutup(p));
  }

  /// "Pilih semua": semua penyulang tiang (maks 3 pertama). "Kosongkan": tanpa penyulang terpilih.
  void _pilihSemuaPny() {
    final baru = _tiang.daftarPenyulang.take(3).toList();
    final tambah = [for (final p in baru) if (!_pilihMulti.contains(p)) p];
    setState(() => _setPilih([..._pilihMulti, ...tambah].take(3).toList()));
    if (_pilihMulti.length >= 2) {
      for (final p in tambah) {
        unawaited(_muatTutup(p));
      }
    }
  }

  /// Semua kategori yang ada di layar sekarang (papan tunggal atau gabungan).
  Set<String> get _semuaKategori => {for (final i in widget.master.item) if (i.kotakTier1) i.kelompok, ...?_papan?.kelompok};

  /// Buka semua / Tutup semua: dua sub-bagian kartu 2 dan semua kartu kategori.
  void _bukaTutupSemua(bool tutup) => setState(() {
        _tutupInd = tutup;
        _tutupKom = tutup;
        _tutupKategori
          ..clear()
          ..addAll(tutup ? _semuaKategori : const <String>{});
      });

  void _toggleKategori(String k) => setState(() => _tutupKategori.contains(k) ? _tutupKategori.remove(k) : _tutupKategori.add(k));

  /// Isian hari ini penyulang [p] hanya dibaca untuk tahu apakah laporannya sudah terkirim (kunci menolak simpan).
  Future<void> _muatTutup(String p) async {
    try {
      final r = await widget.api.isianTersimpan(_tiang.id, p);
      if (r != null && mounted) setState(() => _tersimpan[p] = r);
    } catch (_) {
      // tanpa sinyal: penolakan tetap dari server saat simpan
    }
  }

  /// Pesan kurang per penyulang ("Belum lengkap: A 2 kotak · B 1 kotak"); null = lengkap.
  String? _pesanKurangMulti(PapanGabungan g) {
    final m = [for (final p in g.urutan) if (g.papan[p]!.kekurangan.isNotEmpty) '$p ${g.papan[p]!.kekurangan.length} kotak'];
    return m.isEmpty ? null : 'Belum lengkap: ${m.join(' · ')}';
  }

  /// Simpan mode lebih dari 1 penyulang. Penyulang yang laporannya sudah terkirim menolak; kotak kosong ditandai, kategori dibuka, gulir ke yang pertama.
  Future<void> _simpanMulti() async {
    final g = _gabungan;
    if (g == null || _sibuk) return;
    if (!_awalLengkap) {
      setState(() => _coba = true);
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Belum lengkap: $_kurangAwal')));
      return;
    }
    final galatUsulan = _galatUsulan;
    if (galatUsulan != null) {
      setState(() {
        _coba = true;
        _galat = galatUsulan;
      });
      return;
    }
    final tutup = [for (final p in _pilihMulti) if (_tersimpan[p]?.ditutup ?? false) p];
    if (!Env.isStaging && tutup.isNotEmpty) {
      setState(() => _galat = pesanInspeksiTiang('LAPORAN_SUDAH_DIKIRIM'));
      return;
    }
    final kurang = _pesanKurangMulti(g);
    if (kurang == null) {
      await _kirimGabungan(g);
      return;
    }
    // kategori yang berisi kotak kosong dibuka, lalu gulir ke kotak kosong pertama (penyulang urut pilih)
    final kosong = [
      for (final p in g.urutan)
        for (final i in g.papan[p]!.item)
          if (g.papan[p]!.isian[i.itemId]!.status == null) (p: p, i: i)
    ];
    setState(() {
      _coba = true;
      _bukaInspeksi = true;
      _tutupKom = false;
      for (final k in kosong) {
        _tutupKategori.remove(k.i.kelompok);
      }
    });
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(kurang)));   // mockup: toast "Belum lengkap: ..."
    if (kosong.isEmpty) return;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final c = _kunciMulti['${kosong.first.p}|${kosong.first.i.itemId}']?.currentContext;
      if (c != null) Scrollable.ensureVisible(c, alignment: .2);
    });
  }

  /// Simpan lebih dari 1 penyulang (M3): satu kiriman per penyulang terpilih (urut pilih), tiap kiriman punya idLokal sendiri dan masuk
  /// antrean HP berurutan (kiriman ke-1 sebelum ke-2). Galat satu penyulang tidak membatalkan yang lain; hasilnya dibawa ke layar Tersimpan.
  Future<void> _kirimGabungan(PapanGabungan g) async {
    setState(() => _sibuk = true);
    try {
      final koord = await _koordinatKiriman();
      final k = _keadaan;
      final tertahan = k == KeadaanDataTiang.tertahan;
      final api = widget.api, nomor = _nomor, tiangId = _tiang.id;
      final kiriman = <KirimPenyulang>[];
      for (var i = 0; i < g.urutan.length; i++) {
        final p = g.urutan[i];
        final papan = g.papan[p]!;
        final sec = _secUntuk(p);
        final data = dasarSimpanTiang(
          idLokal: const Uuid().v4(),
          tiangId: tiangId,
          nomorTiang: nomor,
          penyulang: p,
          tier: 'Tier 1',
          hasil: hasilDariPapan(papan),
          section: sec.section,
          sectionId: sec.sectionId,
          segmen: sec.segmen,
          segmenId: sec.segmenId,
          urutanJalur: widget.urutanJalur,
          koordinat: koord.koordinat,
          akurasiM: koord.akurasiM,
          sumberKoordinat: koord.sumber,
          statusVerifikasiTiang: _tiang.status,
          penghubung: !_tiang.terkunci,
          adaPerubahanData: k == KeadaanDataTiang.usulanMenunggu || tertahan || (_modeAwal == ModeAwalInspeksi.terverifikasi && _cekData.adaPerubahan),
          tambahan: _tambahanAwal(koord, pertama: i == 0),
        );
        final badan = {...data, 'item': g.payload(i)};
        final foto = g.fotoMenyusul(i);
        final kiriman1 = i == 0;
        final kp = KirimPenyulang(
          penyulang: p,
          kirim: () async => RingkasSimpan.dari(
            papan,
            nomor: nomor,
            penyulang: p,
            tertahan: tertahan,
            tiangId: tiangId,
            tanpaGabungan: !kiriman1,
            jawab: await api.simpanAntre(badan, foto),
          ),
        );
        kiriman.add(kp);
        await kp.jalankan();
      }
      if (mounted) Navigator.pop(context, {'gabungan': kiriman});
    } on ApiException catch (e) {
      if (mounted) setState(() => _galat = e.kode == 'GPS_TIDAK_SIAP' ? 'Lokasi GPS belum siap. Aktifkan GPS lalu coba lagi.' : pesanInspeksiTiang(e.kode) ?? 'Gagal menyimpan (${e.kode}).');
    } catch (_) {
      if (mounted) setState(() => _galat = 'Gagal menyimpan. Periksa sinyal lalu coba lagi.');
    } finally {
      if (mounted) setState(() => _sibuk = false);
    }
  }

  Future<void> _bukaForm({required bool usulan}) async {
    final r = widget.repo, p = widget.pilihan;
    if (r == null || p == null) return;
    final h = await Navigator.push<HasilKirim>(
      context,
      MaterialPageRoute(
        builder: (_) => TiangFormScreen(
            sesi: widget.sesi, repo: r, pilihan: p, kode: widget.kode.isEmpty ? _tiang.teks('kode') : widget.kode, tiang: _tiang, daftar: widget.daftar,
            modePetugas: !usulan, modeUsulan: usulan),
      ),
    );
    if (!mounted) return;
    if (h is BelumTerkirim) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(h.pesan)));
    if (h is Terkirim && usulan) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Usulan perubahan terkirim. Data lama berlaku sampai admin menyetujui.')));
    await _segarkanTiang();
  }

  Future<void> _pilihData() async {
    final r = widget.repo;
    if (r == null) return;
    final draf = r.draf.drafTiang(widget.sesi.userId, _tiang.id);
    if (draf == null || draf['data'] is! Map) return;
    Tiang? server;
    try {
      server = await r.tiangLengkap(widget.sesi, _tiang.id);
    } catch (_) {
      server = null;
    }
    if (!mounted) return;
    if (server == null) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Data server belum bisa dimuat. Pilih Data butuh sinyal.')));
      return;
    }
    final pesan = await Navigator.push<String>(
      context,
      MaterialPageRoute(
          builder: (_) => PilihDataScreen(sesi: widget.sesi, repo: r, server: server!, dataHp: Map<String, dynamic>.from(draf['data'] as Map), pilihan: widget.pilihan)),
    );
    if (!mounted) return;
    if (pesan != null) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(pesan)));
    await _segarkanTiang();
  }

  String get _nomor => _tiang.nomorTiang.isNotEmpty ? _tiang.nomorTiang : _tiang.nama;

  Future<void> _foto(TemuanIsian t, ItemPapan i, String slot, {String? pny}) async {
    final jenis = widget.master.jenisById(t.jenisTemuanId);
    final nama = pny ?? _penyulang;
    try {
      final path = await FotoLapangan.ambil(context,
          label: 'Foto temuan',
          pratinjau: watermarkTemuan(widget.sesi,
              kode: _nomor,
              nilai: {'penyulang': nama, 'section': _secUntuk(nama).section, 'nomorTiang': _nomor, 'jenisTemuan': jenis?.nama ?? i.label},
              slot: slot),
          folder: 'inspeksi_tiang',
          pathAda: t.fotoPath,
          bolehGaleri: true,   // 10 Des 2026 (Ketua): tim inspeksi boleh mengambil foto temuan dari galeri
          watermarkGaleri: true);   // foto temuan dari galeri tetap diberi watermark

      if (path != null && mounted) setState(() => t.fotoPath = path);
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    }
  }

  ({String section, String sectionId, String segmen, String segmenId}) _secUntuk(String pny) {
    // tiang belum terverifikasi: section + segmen dari isian kartu 1 (master lokal), tanpa menunggu server
    if (_modeAwal == ModeAwalInspeksi.fotoTitik && pny.isNotEmpty && widget.pilihan != null) {
      final b = _awalPeny.blok.where((x) => x.penyulang == pny && x.sectionId.isNotEmpty).firstOrNull;
      if (b != null) {
        final sec = widget.pilihan!.sectionDari(pny).where((x) => x.sectionId == b.sectionId).firstOrNull;
        final sg = b.segmenId.isEmpty ? null : widget.pilihan!.segmen.where((x) => '${x['segmenId']}' == b.segmenId).firstOrNull;
        return (section: sec?.section ?? '', sectionId: b.sectionId, segmen: '${sg?['nama'] ?? ''}'.trim(), segmenId: b.segmenId);
      }
    }
    return widget.sectionDari != null && pny.isNotEmpty ? widget.sectionDari!(_tiang, pny) : (section: widget.section, sectionId: widget.sectionId, segmen: '', segmenId: '');
  }

  ({String section, String sectionId, String segmen, String segmenId}) get _sec => _secUntuk(_penyulang);

  /// Titik kiriman: dari data verifikasi tiang (6 Des 2026); GPS hanya bila tiang belum punya koordinat.
  Future<({String koordinat, double? akurasiM, String sumber})> _koordinatKiriman() async {
    final t = koordinatDariTiang(_tiang);
    if (t != null) return t;
    final izin = await Gps.siapkan();
    if (izin != null) throw ApiException('GPS_TIDAK_SIAP');
    final pos = await Gps.sampelPertama();
    if (pos == null) throw ApiException('GPS_TIDAK_SIAP');
    return (koordinat: teksKoordinat(pos.latitude, pos.longitude), akurasiM: pos.accuracy, sumber: 'GPS');
  }

  Future<void> _simpan() async {
    final p = _papan;
    if (p == null) return;
    if (!_awalLengkap) {
      setState(() => _coba = true);
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Belum lengkap: $_kurangAwal')));
      return;
    }
    if (!p.bisaSimpan) {
      setState(() => _coba = true);
      return;
    }
    final galatUsulan = _galatUsulan;
    if (galatUsulan != null) {
      setState(() {
        _coba = true;
        _galat = galatUsulan;
      });
      return;
    }
    setState(() => _sibuk = true);
    try {
      final koord = await _koordinatKiriman();
      final k = _keadaan;
      final data = dasarSimpanTiang(
        idLokal: _idLokal,
        tiangId: _tiang.id,
        nomorTiang: _nomor,
        penyulang: _penyulang,
        tier: 'Tier 1',
        hasil: hasilDariPapan(p),
        section: _sec.section,
        sectionId: _sec.sectionId,
        segmen: _sec.segmen,
        segmenId: _sec.segmenId,
        urutanJalur: widget.urutanJalur,
        koordinat: koord.koordinat,
        akurasiM: koord.akurasiM,
        sumberKoordinat: koord.sumber,
        statusVerifikasiTiang: _tiang.status,
        penghubung: !_tiang.terkunci,
        adaPerubahanData: k == KeadaanDataTiang.usulanMenunggu || k == KeadaanDataTiang.tertahan || (_modeAwal == ModeAwalInspeksi.terverifikasi && _cekData.adaPerubahan),
        tambahan: _tambahanAwal(koord),
      );
      // antrean HP dulu (aturan H2), data tanpa foto lalu foto menyusul (H4); tanpa sinyal = dikirim otomatis nanti
      final r = await widget.api.simpanAntre({...data, 'item': p.payloadItem()}, p.fotoMenyusul());
      if (mounted) Navigator.pop(context, {...r, 'ringkas': RingkasSimpan.dari(p, nomor: _nomor, penyulang: _penyulang, jawab: r, tertahan: k == KeadaanDataTiang.tertahan, tiangId: _tiang.id)});
    } on ApiException catch (e) {
      if (mounted) setState(() => _galat = e.kode == 'GPS_TIDAK_SIAP' ? 'Lokasi GPS belum siap. Aktifkan GPS lalu coba lagi.' : pesanInspeksiTiang(e.kode) ?? 'Gagal menyimpan (${e.kode}).');
    } catch (_) {
      if (mounted) setState(() => _galat = 'Gagal menyimpan. Periksa sinyal lalu coba lagi.');
    } finally {
      if (mounted) setState(() => _sibuk = false);
    }
  }

  /// Kartu kategori mode lebih dari 1 penyulang (mockup `BM()`): satu kartu per kategori; kategori kriteria dipakai bersama = satu kartu untuk semua.
  List<Widget> _kartuMulti(PapanGabungan g) {
    final kategori = {for (final i in widget.master.item) if (i.kotakTier1) i.kelompok};
    final kartu = <Widget>[];
    for (final k in kategori) {
      // kategori berisi kriteria dipakai bersama: satu kartu untuk semua penyulang, isi penyulang pertama
      final gab = widget.master.item.any((i) => i.kelompok == k && i.kotakTier1 && i.dipakaiBersama);
      final daftar = gab ? [g.urutan.first] : g.urutan;
      final bagian = [
        for (final p in daftar)
          if (g.papan[p]!.itemKelompok(k).isNotEmpty) (nama: p, urut: g.urutan.indexOf(p), papan: g.papan[p]!),
      ];
      if (bagian.isEmpty) continue;
      kartu.add(_KartuKategoriM(
        kategori: k,
        gaya: gayaKelompok(k),
        gab: gab,
        namaSemua: g.urutan,
        bagian: bagian,
        tutup: _tutupKategori.contains(k),
        coba: _coba,
        onToggle: () => _toggleKategori(k),
        onSisaBaik: (p) => setState(() => g.sisaBaik(p, k)),
        onBuka: (i, p) => _bukaLembar(i, p),
        kunci: (p, id) => _kunciMulti.putIfAbsent('$p|$id', () => GlobalKey()),
      ));
    }
    return kartu;
  }

  /// Terisi / total kotak yang dihitung sekali: kriteria dipakai bersama pada papan gabungan hanya dihitung di penyulang pertama.
  ({int terisi, int total}) get _hitung {
    final g = _gabungan, p = _papan;
    if (_multiAktif && g != null) {
      var t = 0, s = 0;
      for (final pny in g.urutan) {
        for (final i in g.papan[pny]!.item) {
          if (i.dipakaiBersama && pny != g.urutan.first) continue;
          t++;
          if (g.papan[pny]!.isian[i.itemId]!.status != null) s++;
        }
      }
      return (terisi: s, total: t);
    }
    if (p == null) return (terisi: 0, total: 0);
    return (terisi: p.item.length - p.rekap.belum, total: p.item.length);
  }

  String get _subjudulInspeksi {
    if (_pilihMulti.isEmpty && _penyulang.isEmpty) return 'Pilih penyulang dulu · Tier 1 · Visual';
    final h = _hitung;
    return '${_pilihMulti.isEmpty ? _penyulang : _pilihMulti.join(' + ')} · Tier 1 · Visual · ${h.terisi}/${h.total} terisi';
  }

  String _ketSection(String p) => [_secUntuk(p).section, _secUntuk(p).segmen].where((x) => x.isNotEmpty).join(' · ');

  /// Isi kartu 2 (mockup layar tengah): pilih penyulang, sorotan, Buka semua / Tutup semua, Indikator Tiang, Komponen Inspeksi.
  List<Widget> _isiInspeksi(List<String> daftarPny) {
    final p = _papan, g = _gabungan;
    final adaPapan = _multiAktif ? g != null : p != null;
    final h = _hitung;
    final multi = _multiAktif && g != null;
    final kategori = multi ? {for (final i in widget.master.item) if (i.kotakTier1) i.kelompok}.length : (p?.kelompok.length ?? 0);
    return [
      if (daftarPny.length > 1 || (daftarPny.isEmpty && widget.penyulang.isEmpty))
        PemilihPenyulang(
          daftar: daftarPny,
          terpilih: _penyulang,
          coba: _coba,
          onPilih: (v) => _pilihMultiPny(v),
          terpilihMulti: _pilihMulti,
          onPilihMulti: _pilihMultiPny,
          ketPenyulang: _ketSection,
          onSemua: _pilihSemuaPny,
          onKosong: () => setState(() => _setPilih([])),
        ),
      if (!adaPapan)
        const _Kunci('Pilih penyulang yang diinspeksi dulu.')
      else ...[
        _SorotanPenyulang(
          penyulang: multi ? g.urutan : [_penyulang],
          ket: _ketSection,
        ),
        Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: Row(children: [
            Expanded(child: OutlinedButton.icon(onPressed: () => _bukaTutupSemua(false), icon: const Icon(Icons.unfold_more_rounded, size: 17), label: const Text('Buka semua'))),
            const SizedBox(width: 8),
            Expanded(child: OutlinedButton.icon(onPressed: () => _bukaTutupSemua(true), icon: const Icon(Icons.unfold_less_rounded, size: 17), label: const Text('Tutup semua'))),
          ]),
        ),
        if (_dimuat && !multi)
          Container(
            key: const ValueKey('banner-dimuat'),
            margin: const EdgeInsets.only(bottom: 10),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(color: AppColors.accent100, borderRadius: BorderRadius.circular(13)),
            child: const Text('Isian tiang ini yang sudah tersimpan hari ini dimuat. Simpan akan menimpa data lama; foto lama tetap dipakai.', style: TextStyle(color: AppColors.emasTeks, fontWeight: FontWeight.w800, fontSize: 12.5)),
          ),
        _SubBagian(
          key: const ValueKey('sub-indikator'),
          judul: 'Indikator Tiang',
          ket: '${h.terisi}/${h.total} diperiksa',
          tutup: _tutupInd,
          onTap: () => setState(() => _tutupInd = !_tutupInd),
          isi: multi
              ? [
                  DiagramTingkat(gab: g, nomor: _nomor, ketKanan: (x) => [x, _secUntuk(x).section].where((e) => e.isNotEmpty).join(' · '), onKetuk: (i, pny) => _bukaLembar(i, pny)),
                  for (final (k, x) in g.urutan.indexed) _RekapPenyulang(key: ValueKey('rekap-$x'), nama: x, urut: k, papan: g.papan[x]!),
                  _RekapPenyulang(key: const ValueKey('rekap-gabungan'), nama: 'Semua penyulang (digabung)', urut: -1, papan: g.papan[g.urutan.first]!, bersama: true),
                ]
              : [
                  if (p!.jumlahTerkunci > 0)
                    Container(
                      key: const ValueKey('banner-temuan-lama'),
                      margin: const EdgeInsets.only(bottom: 10),
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(color: AppColors.red100, borderRadius: BorderRadius.circular(13), border: Border.all(color: const Color(0xFFF3C1BD))),
                      child: Text('🔒 ${p.jumlahTerkunci} temuan lama belum ditindaklanjuti', style: const TextStyle(color: Color(0xFF8F1D18), fontWeight: FontWeight.w800, fontSize: 12.5)),
                    ),
                  DiagramTiang(papan: p, nomor: _nomor, onKetuk: _bukaLembar),
                  _Rekap(r: p.rekap, total: p.item.length),
                ],
        ),
        _SubBagian(
          key: const ValueKey('sub-komponen'),
          judul: 'Komponen Inspeksi',
          ket: '$kategori kategori',
          tutup: _tutupKom,
          onTap: () => setState(() => _tutupKom = !_tutupKom),
          isi: [
            if (multi)
              ..._kartuMulti(g)
            else
              for (final k in p!.kelompok)
                _Kelompok(
                  papan: p,
                  nama: k,
                  tutup: _tutupKategori.contains(k),
                  onToggle: () => _toggleKategori(k),
                  coba: _coba,
                  onUbah: () => setState(() {}),
                  onFoto: _foto,
                  master: widget.master,
                  kunciItem: _kunciItem,
                  onBuka: _bukaLembar,
                ),
            OutlinedButton(
              onPressed: (multi ? g.rekapTotal.belum : p!.rekap.belum) == 0 ? null : () => setState(() => multi ? g.sisaTidakDicek() : p!.sisaTidakDicek()),
              child: const Text('Sisa yang belum: Tidak Dicek'),
            ),
          ],
        ),
      ],
    ];
  }

  /// Bar simpan mode lebih dari 1 penyulang: ringkasan total semua penyulang.
  Widget _barSimpanMulti(PapanGabungan g) {
    final r = g.rekapTotal;
    final total = [for (final p in g.urutan) g.papan[p]!.item.length].fold(0, (a, b) => a + b);
    return _BarSimpan(
      diperiksa: total - r.belum,
      total: total,
      temuanBaru: [for (final p in g.urutan) g.papan[p]!.jumlahTemuanBaru].fold(0, (a, b) => a + b),
      kurang: _coba ? _pesanKurangMulti(g) : null,
      teks: 'Simpan Hasil Inspeksi',
      sibuk: _sibuk,
      onSimpan: _simpanMulti,
    );
  }

  /// Bar simpan satu penyulang (perilaku sebelumnya).
  Widget _barSimpanTunggal(PapanPeriksa p) {
    final k = p.kekurangan;
    return _BarSimpan(
      diperiksa: p.item.length - p.rekap.belum,
      total: p.item.length,
      temuanBaru: p.jumlahTemuanBaru,
      kurang: _coba && k.isNotEmpty ? (k.length == 1 ? k.first : '${k.first} (+${k.length - 1} lainnya)') : null,
      teks: k.isEmpty ? 'Simpan Tier 1' : 'Simpan Tier 1 (${k.length} belum lengkap)',
      sibuk: _sibuk,
      onSimpan: _simpan,
    );
  }

  @override
  Widget build(BuildContext context) {
    final p = _papan;
    final terbuka = _awalLengkap;
    final bukaIns = terbuka && (_bukaInspeksi ?? true);
    final daftarPny = _tiang.daftarPenyulang;
    return Scaffold(
      backgroundColor: AppColors.gading,
      body: SafeArea(
        top: false,
        child: HalamanHeaderTetap(
          menempel: true,
          lebarMaks: 680,
          header: HeaderInsJar(
            kicker: 'Inspeksi Tier 1 · Visual',
            judul: _nomor,
            sub: _multiAktif
                ? 'Penyulang ${_pilihMulti.join(' + ')}'
                : _penyulang.isEmpty
                    ? 'Pilih penyulang yang diinspeksi'
                    : [_penyulang, _sec.section].where((x) => x.isNotEmpty).join(' · '),
            ikon: Icons.fact_check_outlined,
            aksi: [tombolHeaderInsJar(Icons.arrow_back_rounded, 'Kembali', () => Navigator.maybePop(context))],
          ),
          isi: _terbuka == null
              ? Center(child: _galat == null ? const SisiLoader() : _Galat(_galat!, onUlang: () { setState(() => _galat = null); unawaited(_muat()); }))
              : Column(children: [
                  Expanded(
                    child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 24), children: [
                      if (_modeAwal == ModeAwalInspeksi.terverifikasi) ...[
                        KartuHistoryTiang(
                          key: ValueKey('history|${_tiang.id}'),
                          sesi: widget.sesi,
                          tiang: _tiang,
                          repo: widget.repo!,
                          foto: _fotoBaru,
                          onFoto: (slot, path) => setState(() => _fotoBaru[slot] = path),
                          adaPerubahan: _cekData.adaPerubahan,
                          onGps: (h) {
                            _gpsKoord = h.koordinat;
                            _gpsAkurasi = h.akurasiM;
                          },
                          coba: _coba,
                        ),
                        KartuCekDataTiang(key: ValueKey('cek|${_tiang.id}'), cek: _cekData, pilihan: widget.pilihan!, onUbah: () => setState(() {}), coba: _coba),
                      ] else if (_modeAwal == ModeAwalInspeksi.fotoTitik)
                        KartuFotoTitik(
                          key: ValueKey('foto-titik|${_tiang.id}'),
                          sesi: widget.sesi,
                          tiang: _tiang,
                          foto: _fotoBaru,
                          onFoto: (slot, path) => setState(() => _fotoBaru[slot] = path),
                          onGps: (h) {
                            _gpsKoord = h.koordinat;
                            _gpsAkurasi = h.akurasiM;
                          },
                          koordinat: _gpsKoord,
                          penyulang: _awalPeny,
                          pilihan: widget.pilihan!,
                          onUbahPenyulang: () => setState(_sinkronAwal),
                          coba: _coba,
                        )
                      else
                        KartuDataTiang(
                          key: ValueKey('dt|${_tiang.id}|${_tiang.status}|${_tiang.draf}|${_tiang.revision}'),
                          sesi: widget.sesi,
                          tiang: _tiang,
                          repo: widget.repo,
                          pilihan: widget.pilihan,
                          jarakM: _jarakM,
                          onIsi: () => _bukaForm(usulan: false),
                          onUsulan: () => _bukaForm(usulan: true),
                          onPilihData: _pilihData,
                        ),
                      _KepalaInspeksi(
                        terkunci: !terbuka,
                        buka: bukaIns,
                        nomor: _modeAwal == ModeAwalInspeksi.terverifikasi ? 3 : 2,
                        alasan: _modeAwal == ModeAwalInspeksi.lama ? 'isi Data Tiang dulu' : (_modeAwal == ModeAwalInspeksi.terverifikasi ? 'lengkapi foto dan Data Tiang dulu' : 'lengkapi penyulang dan foto dulu'),
                        subjudul: _subjudulInspeksi,
                        onTap: terbuka ? () => setState(() => _bukaInspeksi = !bukaIns) : () => setState(() => _coba = true),
                        isi: terbuka && bukaIns ? _isiInspeksi(daftarPny) : const [],
                      ),
                      if (!terbuka)
                        _Kunci(_modeAwal == ModeAwalInspeksi.lama
                            ? 'Data Inspeksi terkunci sampai Data Tiang diisi.'
                            : _modeAwal == ModeAwalInspeksi.terverifikasi
                                ? 'Data Inspeksi terbuka setelah foto terbaru diambil dan semua komponen Data Tiang dijawab.'
                                : 'Data Inspeksi terbuka setelah jumlah penyulang, foto tiang, dan foto konstruksi dilengkapi.'),
                      if (_galat != null) Padding(padding: const EdgeInsets.only(top: 8), child: _Galat(_galat!)),
                    ]),
                  ),
                  if (_multiAktif && _gabungan != null && terbuka)
                    _barSimpanMulti(_gabungan!)
                  else if (p != null && terbuka)
                    _barSimpanTunggal(p)
                  else
                    _BarAlasan(!terbuka ? (_modeAwal == ModeAwalInspeksi.lama ? 'Isi Data Tiang dulu' : 'Belum lengkap: $_kurangAwal') : 'Pilih penyulang yang diinspeksi dulu', onTap: () => setState(() => _coba = true)),
                ]),
        ),
      ),
    );
  }
}

/// Kartu pembungkus "2 Data Inspeksi" (mockup 11 Des 2026): judul bisa dibuka/ditutup (menutup SEMUA [isi]); bergembok sampai kartu awal lengkap.
/// Tertutup, subjudul memuat penyulang terpilih + progres ([subjudul]).
class _KepalaInspeksi extends StatelessWidget {
  const _KepalaInspeksi({required this.terkunci, required this.buka, required this.onTap, this.nomor = 2, this.alasan = 'isi Data Tiang dulu', this.subjudul = 'Tier 1 · Visual', this.isi = const []});
  final bool terkunci, buka;
  final VoidCallback onTap;

  /// Nomor kartu: 2 (alur lama / belum terverifikasi) atau 3 (tiang terverifikasi: setelah History Tiang dan Data Tiang).
  final int nomor;
  final String alasan, subjudul;

  /// Isi kartu (pilih penyulang, sorotan, sub-bagian); hanya ditampilkan saat [buka].
  final List<Widget> isi;

  @override
  Widget build(BuildContext context) => Container(
        key: const ValueKey('kartu-data-inspeksi'),
        margin: const EdgeInsets.only(bottom: 12),
        decoration: BoxDecoration(
          color: terkunci ? AppColors.neutral100 : Colors.white,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: AppColors.brand600.withValues(alpha: terkunci ? .15 : .35)),
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          InkWell(
            onTap: onTap,
            borderRadius: BorderRadius.circular(14),
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 10, 8, 10),
              child: Row(children: [
                CircleAvatar(radius: 12, backgroundColor: terkunci ? AppColors.neutral500 : AppColors.brand700, child: Text('$nomor', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: 12))),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    const Text('Data Inspeksi', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 14, color: AppColors.brand950)),
                    Text(terkunci ? 'Terkunci · $alasan' : (buka ? 'Tier 1 · Visual' : subjudul), style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: terkunci ? AppColors.neutral500 : AppColors.brand700)),
                  ]),
                ),
                Icon(terkunci ? Icons.lock_outline_rounded : (buka ? Icons.expand_less : Icons.expand_more), color: AppColors.neutral500),
              ]),
            ),
          ),
          if (buka && !terkunci && isi.isNotEmpty)
            Padding(
              padding: const EdgeInsets.fromLTRB(10, 0, 10, 4),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: isi),
            ),
        ]),
      );
}

/// Sub-bagian kartu 2 yang bisa diminimize (mockup `sec()`): judul, keterangan di kanan, panah.
class _SubBagian extends StatelessWidget {
  const _SubBagian({super.key, required this.judul, required this.ket, required this.tutup, required this.onTap, required this.isi});
  final String judul, ket;
  final bool tutup;
  final VoidCallback onTap;
  final List<Widget> isi;

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(10),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 8),
            child: Row(children: [
              Flexible(child: Text(judul, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 13.5, color: AppColors.brand950))),
              const SizedBox(width: 8),
              Expanded(child: Text(ket, maxLines: 1, textAlign: TextAlign.end, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5, color: AppColors.neutral500, fontWeight: FontWeight.w700))),
              const SizedBox(width: 4),
              Icon(tutup ? Icons.expand_more : Icons.expand_less, size: 20, color: AppColors.neutral500),
            ]),
          ),
        ),
        if (!tutup) ...isi,
      ]);
}

/// Warna lencana penyulang urut pilih: 1 hijau, 2 biru, 3 ungu (sama dengan diagram bertingkat).
Color warnaLencanaPenyulang(int urut) => DiagramTingkat.warnaPenyulang[urut % DiagramTingkat.warnaPenyulang.length];

class _Lencana extends StatelessWidget {
  const _Lencana(this.urut);
  final int urut;
  static const ukuran = 20.0;

  @override
  Widget build(BuildContext context) => Container(
        width: ukuran,
        height: ukuran,
        alignment: Alignment.center,
        decoration: BoxDecoration(color: warnaLencanaPenyulang(urut), shape: BoxShape.circle),
        child: Text('${urut + 1}', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: ukuran * .55)),
      );
}

/// Kartu sorotan kuning-emas (mockup `.sorot`): satu penyulang = nama besar + section · segmen; >= 2 = baris berwarna per penyulang + catatan.
class _SorotanPenyulang extends StatelessWidget {
  const _SorotanPenyulang({required this.penyulang, required this.ket});
  final List<String> penyulang;
  final String Function(String) ket;

  @override
  Widget build(BuildContext context) {
    final multi = penyulang.length >= 2;
    return Container(
      key: const ValueKey('sorotan-penyulang'),
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: AppColors.accent100, borderRadius: BorderRadius.circular(14), border: Border.all(color: const Color(0xFFC99A06), width: 1.4)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text(multi ? '⚡ INSPEKSI ${penyulang.length} PENYULANG SEKALIGUS' : '⚡ PENYULANG YANG DIINSPEKSI', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w900, letterSpacing: .6, color: AppColors.emasTeks)),
        const SizedBox(height: 6),
        if (!multi)
          Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(penyulang.first, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w900, color: AppColors.brand950)),
            if (ket(penyulang.first).isNotEmpty) Text(ket(penyulang.first), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.neutral700)),
          ])
        else ...[
          for (final (k, x) in penyulang.indexed)
            Container(
              margin: const EdgeInsets.only(bottom: 6),
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(11), border: Border.all(color: warnaLencanaPenyulang(k), width: 2)),
              child: Row(children: [
                _Lencana(k),
                const SizedBox(width: 8),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(x, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w900, color: AppColors.brand950)),
                    if (ket(x).isNotEmpty) Text(ket(x), style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: AppColors.neutral700)),
                  ]),
                ),
              ]),
            ),
          const SizedBox(height: 2),
          const Text.rich(
            TextSpan(style: TextStyle(fontSize: 11.5, color: AppColors.emasTeks, fontWeight: FontWeight.w700), children: [
              TextSpan(text: 'Kriteria ROW, Akar Merambat, Kondisi Tiang, dan Skur diisi '),
              TextSpan(text: 'sekali', style: TextStyle(fontWeight: FontWeight.w900)),
              TextSpan(text: ' untuk semua penyulang. Kriteria lain diisi '),
              TextSpan(text: 'per penyulang', style: TextStyle(fontWeight: FontWeight.w900)),
              TextSpan(text: '.'),
            ]),
          ),
        ],
      ]),
    );
  }
}

/// Satu baris rekap di bawah indikator bertingkat: Baik / Temuan / Tdk dicek + progres. [bersama] = hanya kriteria dipakai bersama
/// (baris "Semua penyulang (digabung)"); selain itu hanya item per penyulang.
class _RekapPenyulang extends StatelessWidget {
  const _RekapPenyulang({super.key, required this.nama, required this.urut, required this.papan, this.bersama = false});
  final String nama;
  final int urut;
  final PapanPeriksa papan;
  final bool bersama;

  @override
  Widget build(BuildContext context) {
    var baik = 0, temuan = 0, tdk = 0, total = 0;
    for (final i in papan.item) {
      if (i.dipakaiBersama != bersama) continue;
      total++;
      switch (papan.isian[i.itemId]!.status) {
        case StatusItem.baik:
          baik++;
        case StatusItem.adaTemuan:
          temuan++;
        case StatusItem.tidakDicek:
          tdk++;
        case null:
          break;
      }
    }
    final selesai = baik + temuan + tdk;
    Widget ct(String t, Color w) => Padding(padding: const EdgeInsets.only(right: 10), child: Text(t, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: w)));
    return Container(
      margin: const EdgeInsets.only(bottom: 6),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
      decoration: BoxDecoration(
        color: bersama ? const Color(0xFFFFFBEA) : AppColors.gadingTerang,
        borderRadius: BorderRadius.circular(11),
        border: Border.all(color: bersama ? const Color(0xFFC9A227) : AppColors.garisGading),
      ),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          if (urut >= 0) ...[_Lencana(urut), const SizedBox(width: 6)] else const Text('🔗 '),
          Expanded(child: Text(nama, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w900, color: AppColors.brand950))),
          Text('$selesai/$total', style: const TextStyle(fontSize: 11, color: AppColors.neutral500, fontWeight: FontWeight.w700)),
        ]),
        const SizedBox(height: 4),
        Wrap(children: [ct('$baik Baik', AppColors.success600), ct('$temuan Temuan', AppColors.red600), ct('$tdk Tdk dicek', AppColors.neutral500)]),
        const SizedBox(height: 4),
        ClipRRect(
          borderRadius: BorderRadius.circular(4),
          child: LinearProgressIndicator(value: total == 0 ? 0 : selesai / total, minHeight: 5, backgroundColor: AppColors.garisGading, color: AppColors.brand600),
        ),
      ]),
    );
  }
}

class _Kunci extends StatelessWidget {
  const _Kunci(this.teks);
  final String teks;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: AppColors.neutral100, borderRadius: BorderRadius.circular(12)),
        child: Row(children: [
          const Icon(Icons.lock_outline_rounded, color: AppColors.neutral500),
          const SizedBox(width: 10),
          Expanded(child: Text(teks, style: const TextStyle(fontWeight: FontWeight.w700, color: AppColors.neutral700))),
        ]),
      );
}

/// Tombol simpan pudar yang menyebut alasannya (v21).
class _BarAlasan extends StatelessWidget {
  const _BarAlasan(this.alasan, {required this.onTap});
  final String alasan;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Container(
        padding: EdgeInsets.fromLTRB(16, 10, 16, 10 + MediaQuery.paddingOf(context).bottom),
        decoration: const BoxDecoration(color: AppColors.gadingTerang, border: Border(top: BorderSide(color: AppColors.garisGading))),
        child: FilledButton(
          onPressed: onTap,
          style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52), backgroundColor: AppColors.neutral300),
          child: Text(alasan),
        ),
      );
}

/// Kartu "Pilih penyulang yang diinspeksi" (mockup 11 Des 2026). Dengan [onPilihMulti]: satu baris per penyulang (kotak centang + section · segmen,
/// border hijau + nomor urut bila terpilih, maks 3) dan tombol Pilih semua / Kosongkan. Tanpa [onPilihMulti] (Papan Suhu): pilihan tunggal berupa chip.
class PemilihPenyulang extends StatelessWidget {
  const PemilihPenyulang({
    super.key,
    required this.daftar,
    required this.terpilih,
    required this.onPilih,
    this.coba = false,
    this.terpilihMulti = const [],
    this.onPilihMulti,
    this.ketPenyulang,
    this.onSemua,
    this.onKosong,
  });
  final List<String> daftar;
  final String terpilih;
  final bool coba;
  final void Function(String) onPilih;

  /// Penyulang yang dicentang (urut pilih); null [onPilihMulti] = pilihan tunggal.
  final List<String> terpilihMulti;
  final void Function(String)? onPilihMulti;

  /// Keterangan section · segmen per penyulang.
  final String Function(String)? ketPenyulang;
  final VoidCallback? onSemua, onKosong;

  bool get _multi => onPilihMulti != null;

  @override
  Widget build(BuildContext context) {
    final kosong = _multi ? terpilihMulti.isEmpty : terpilih.isEmpty;
    return Container(
      key: const ValueKey('pilih-penyulang'),
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: kosong && coba ? AppColors.red600 : AppColors.garisGading, width: kosong && coba ? 1.6 : 1),
      ),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text(_multi ? 'PILIH PENYULANG YANG DIINSPEKSI' : 'Penyulang yang diinspeksi', style: TextStyle(fontWeight: FontWeight.w900, fontSize: _multi ? 11.5 : 13.5, letterSpacing: _multi ? .6 : 0, color: AppColors.brand950)),
        const SizedBox(height: 8),
        if (daftar.isEmpty)
          const Text('Isi Penyulang di Data Tiang dulu.', style: TextStyle(color: AppColors.neutral500, fontWeight: FontWeight.w700))
        else if (!_multi)
          Wrap(spacing: 8, runSpacing: 6, children: [
            for (final p in daftar) ChoiceChip(label: Text(p), selected: terpilih == p, onSelected: (_) => onPilih(p)),
          ])
        else ...[
          for (final p in daftar) _baris(p),
          const SizedBox(height: 2),
          Text(
            terpilihMulti.isEmpty
                ? 'Belum ada yang dipilih. Pilih 1 penyulang, atau centang lebih dari 1 untuk diinspeksi sekaligus.'
                : terpilihMulti.length == 1
                    ? '1 penyulang: papan inspeksi satu penyulang.'
                    : '${terpilihMulti.length} penyulang sekaligus: papan gabungan, kriteria ROW / Akar / Kondisi Tiang / Skur diisi sekali.',
            style: const TextStyle(fontSize: 11.5, color: Color(0xFF0F4D31), fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 6),
          Row(children: [
            Expanded(child: OutlinedButton(key: const ValueKey('pilih-semua'), onPressed: onSemua, child: const Text('Pilih semua'))),
            const SizedBox(width: 8),
            Expanded(child: OutlinedButton(key: const ValueKey('pilih-kosong'), onPressed: onKosong, child: const Text('Kosongkan'))),
          ]),
        ],
      ]),
    );
  }

  Widget _baris(String p) {
    final urut = terpilihMulti.indexOf(p), on = urut >= 0;
    final ket = ketPenyulang?.call(p) ?? '';
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: InkWell(
        key: ValueKey('pilih-$p'),
        onTap: () => onPilihMulti!(p),
        borderRadius: BorderRadius.circular(11),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 9),
          decoration: BoxDecoration(
            color: on ? AppColors.success100 : Colors.white,
            borderRadius: BorderRadius.circular(11),
            border: Border.all(color: on ? AppColors.success600 : AppColors.garisGading, width: on ? 2 : 1),
          ),
          child: Row(children: [
            Icon(on ? Icons.check_box_rounded : Icons.check_box_outline_blank_rounded, size: 22, color: on ? AppColors.success600 : AppColors.neutral500),
            const SizedBox(width: 8),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(p, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w900, color: AppColors.brand950)),
                if (ket.isNotEmpty) Text(ket, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: AppColors.neutral500)),
              ]),
            ),
            if (on) _Lencana(urut),
          ]),
        ),
      ),
    );
  }
}

class _Galat extends StatelessWidget {
  const _Galat(this.pesan, {this.onUlang});
  final String pesan;
  final VoidCallback? onUlang;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(color: AppColors.red100, borderRadius: BorderRadius.circular(12)),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Text(pesan, style: const TextStyle(color: AppColors.red700, fontWeight: FontWeight.w700, fontSize: 13)),
          if (onUlang != null) TextButton(onPressed: onUlang, child: const Text('Coba lagi')),
        ]),
      );
}

/// Rekap 4 angka papan satu penyulang.
class _Rekap extends StatelessWidget {
  const _Rekap({required this.r, required this.total});
  final RekapPapan r;
  final int total;

  @override
  Widget build(BuildContext context) {
    Widget angka(String label, int n, Color warna) => Expanded(
          child: Column(children: [
            Text('$n', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w900, color: warna)),
            Text(label, style: const TextStyle(fontSize: 10.5, color: AppColors.neutral500, fontWeight: FontWeight.w700)),
          ]),
        );
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: AppColors.gadingTerang, borderRadius: BorderRadius.circular(14), border: Border.all(color: AppColors.garisGading)),
      child: Column(children: [
        Row(children: [
          angka('Baik', r.baik, AppColors.success600),
          angka('Temuan', r.temuan, AppColors.red600),
          angka('Tidak dicek', r.tidakDicek, AppColors.neutral500),
          angka('Belum', r.belum, AppColors.emasTeks),
        ]),
        const SizedBox(height: 8),
        ClipRRect(
          borderRadius: BorderRadius.circular(4),
          child: LinearProgressIndicator(value: total == 0 ? 0 : (total - r.belum) / total, minHeight: 6, backgroundColor: AppColors.garisGading, color: AppColors.brand600),
        ),
      ]),
    );
  }
}

class _Kelompok extends StatefulWidget {
  const _Kelompok({required this.papan, required this.nama, required this.tutup, required this.onToggle, required this.coba, required this.onUbah, required this.onFoto, required this.master, required this.kunciItem, required this.onBuka});
  final PapanPeriksa papan;
  final String nama;

  /// Kartu tertutup; keadaan dipegang layar supaya Buka semua / Tutup semua bisa mengaturnya.
  final bool tutup;
  final VoidCallback onToggle;
  final bool coba;
  final VoidCallback onUbah;
  final Future<void> Function(TemuanIsian, ItemPapan, String) onFoto;
  final MasterPapan master;
  final Map<String, GlobalKey> kunciItem;
  final void Function(ItemPapan) onBuka;

  @override
  State<_Kelompok> createState() => _KelompokState();
}

class _KelompokState extends State<_Kelompok> {
  bool get _buka => !widget.tutup;

  @override
  Widget build(BuildContext context) {
    final p = widget.papan;
    final item = p.itemKelompok(widget.nama);
    final terisi = p.terisi(widget.nama);
    final lengkap = terisi == item.length;
    final gaya = gayaKelompok(widget.nama);
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      decoration: BoxDecoration(color: gaya.latar, borderRadius: BorderRadius.circular(14), border: Border.all(color: gaya.warna.withValues(alpha: .45), width: 1.2)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        InkWell(
          onTap: widget.onToggle,
          borderRadius: BorderRadius.circular(14),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 10, 10, 10),
            child: Row(children: [
              Container(
                width: 30,
                height: 30,
                decoration: BoxDecoration(color: gaya.warna, borderRadius: BorderRadius.circular(10)),
                child: Icon(gaya.ikon, size: 18, color: Colors.white),
              ),
              const SizedBox(width: 10),
              Expanded(child: Text(widget.nama, style: TextStyle(fontWeight: FontWeight.w900, fontSize: 14, color: gaya.warna))),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(color: lengkap ? AppColors.success100 : Colors.white.withValues(alpha: .8), borderRadius: BorderRadius.circular(20)),
                child: Text('$terisi/${item.length} terisi', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: lengkap ? AppColors.success700 : gaya.warna)),
              ),
              Icon(_buka ? Icons.expand_less : Icons.expand_more, color: gaya.warna),
            ]),
          ),
        ),
        if (_buka) ...[
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 0, 12, 8),
            child: Align(
              alignment: Alignment.centerLeft,
              child: TextButton.icon(
                onPressed: terisi == item.length ? null : () { p.sisaBaik(widget.nama); widget.onUbah(); },
                style: TextButton.styleFrom(foregroundColor: gaya.warna),
                icon: const Icon(Icons.done_all_rounded, size: 18),
                label: const Text('Sisa Baik'),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(10, 0, 10, 8),
            child: _GrilUbin(
              item: item,
              ubin: (i) => _UbinItem(key: widget.kunciItem.putIfAbsent(i.itemId, () => GlobalKey()), papan: p, item: i, coba: widget.coba, onTap: () => widget.onBuka(i)),
              gaya: gaya,
            ),
          ),
        ],
      ]),
    );
  }
}

/// Ubin satu item di kelompok (mockup Tim v24 `ubin()`): huruf fasa / nama, status berwarna, gembok temuan lama, lencana temuan. Ketuk = lembar isi.
class _UbinItem extends StatelessWidget {
  const _UbinItem({super.key, required this.papan, required this.item, required this.coba, required this.onTap});
  final PapanPeriksa papan;
  final ItemPapan item;
  final bool coba;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final x = papan.isian[item.itemId]!;
    final lama = papan.terkunci(item).length;
    final baru = x.temuan.length;
    final status = x.status;
    final galat = coba && status == null;
    final (warna, latar, ikon, sub) = switch (status) {
      StatusItem.baik => (AppColors.success600, AppColors.success100, '✓', 'Baik'),
      StatusItem.adaTemuan => (AppColors.red700, AppColors.red100, '!', [if (baru > 0) '$baru baru', if (lama > 0) '$lama lama'].join(' · ')),
      StatusItem.tidakDicek => (AppColors.neutral500, AppColors.neutral100, '–', 'Tidak dicek'),
      null => (AppColors.neutral500, Colors.white, '', 'ketuk untuk isi'),
    };
    final besar = item.fasa.isNotEmpty;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(14),
      child: Container(
        constraints: const BoxConstraints(minHeight: 74),
        padding: const EdgeInsets.fromLTRB(8, 8, 8, 7),
        decoration: BoxDecoration(
          color: latar,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: galat ? AppColors.red600 : status == null ? AppColors.garisGading : warna, width: galat || status != null ? 1.5 : 1),
        ),
        child: Stack(children: [
          Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
            Text(besar ? item.fasa : item.label, style: TextStyle(fontSize: besar ? 20 : 12, fontWeight: FontWeight.w900, color: status == null ? AppColors.neutral500 : warna)),
            const SizedBox(height: 4),
            if (besar) Text(item.fasaNama.isEmpty ? item.label.split(' Fasa').first : item.fasaNama, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: AppColors.neutral700)),
            Text(sub, style: TextStyle(fontSize: 9.5, fontWeight: FontWeight.w700, color: status == StatusItem.adaTemuan ? AppColors.red700 : AppColors.neutral500)),
          ]),
          if (ikon.isNotEmpty)
            Positioned(right: 0, top: 0, child: Container(width: 20, height: 20, alignment: Alignment.center, decoration: BoxDecoration(color: warna, borderRadius: BorderRadius.circular(7)), child: Text(ikon, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: 11)))),
          if (lama > 0) const Positioned(right: 24, top: 1, child: Icon(Icons.lock_outline_rounded, size: 14, color: AppColors.neutral700)),
        ]),
      ),
    );
  }
}

/// Lembar bawah isi satu item (mockup v24 `rLembar`): tiga pilihan status, temuan terbuka terkunci, kartu temuan baru, Simpan / Simpan & Berikutnya.
class _LembarItem extends StatelessWidget {
  const _LembarItem({required this.papan, required this.item, required this.coba, required this.onUbah, required this.onFoto, required this.gaya, required this.berikutnya});
  final PapanPeriksa papan;
  final ItemPapan item;
  final bool coba;
  final VoidCallback onUbah;
  final Future<void> Function(TemuanIsian, ItemPapan, String) onFoto;
  final ({Color warna, Color latar, IconData ikon}) gaya;

  /// Item berikutnya yang belum diisi (null = tidak ada); tombol Simpan & Berikutnya.
  final ItemPapan? berikutnya;

  @override
  Widget build(BuildContext context) {
    final x = papan.isian[item.itemId]!;
    final terkunci = papan.terkunci(item);
    final urut = papan.item.indexOf(item) + 1;
    return SafeArea(
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * .86),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 8, 6),
            child: Row(children: [
              Container(
                width: 42,
                height: 42,
                alignment: Alignment.center,
                decoration: BoxDecoration(color: gaya.warna, borderRadius: BorderRadius.circular(13)),
                child: item.fasa.isNotEmpty ? Text(item.fasa, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: 18)) : Icon(gaya.ikon, color: Colors.white),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(item.fasa.isEmpty ? item.label : '${item.label}${item.fasaNama.isEmpty ? '' : ' (${item.fasaNama})'}', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 14, color: AppColors.brand950)),
                  Text('${item.kelompok} · item $urut dari ${papan.item.length}', style: const TextStyle(fontSize: 11, color: AppColors.neutral500, fontWeight: FontWeight.w700)),
                ]),
              ),
              IconButton(tooltip: 'Tutup', icon: const Icon(Icons.close_rounded), onPressed: () => Navigator.pop(context, false)),
            ]),
          ),
          Flexible(
            child: SingleChildScrollView(
              padding: EdgeInsets.fromLTRB(16, 4, 16, 8 + MediaQuery.viewInsetsOf(context).bottom),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                // tiga pilihan sejajar, rata tengah (aturan tata letak checklist HP)
                Row(children: [
                  for (final st in StatusItem.values) ...[
                    Expanded(child: _TombolStatus(status: st, aktif: x.status == st, boleh: papan.bolehStatus(item, st), onTap: () { papan.pilih(item, st); onUbah(); })),
                    if (st != StatusItem.values.last) const SizedBox(width: 6),
                  ],
                ]),
                if (x.dari.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: Text('Diambil dari penyulang ${x.dari} (tiang yang sama). Ketuk pilihan lain bila perlu mengubah.',
                        style: const TextStyle(fontSize: 11, color: AppColors.neutral500, fontWeight: FontWeight.w700)),
                  ),
                for (final t in terkunci) _Terkunci(t),
                if (x.status == StatusItem.adaTemuan) ...[
                  for (final t in List.of(x.temuan)) _KartuTemuan(papan: papan, item: item, temuan: t, coba: coba, onUbah: onUbah, onFoto: onFoto),
                  Align(
                    alignment: Alignment.centerLeft,
                    child: TextButton.icon(
                      onPressed: () { papan.tambahTemuan(item); onUbah(); },
                      icon: const Icon(Icons.add_rounded, size: 18),
                      label: Text(terkunci.isEmpty && x.temuan.isEmpty ? 'Tambah temuan' : 'Tambah temuan lain'),
                    ),
                  ),
                ],
              ]),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 6),
            child: Row(children: [
              Expanded(child: OutlinedButton(onPressed: () => Navigator.pop(context, false), child: const Text('Simpan'))),
              if (berikutnya != null) ...[
                const SizedBox(width: 8),
                Expanded(flex: 2, child: FilledButton(onPressed: () => Navigator.pop(context, true), style: FilledButton.styleFrom(backgroundColor: gaya.warna), child: const Text('Simpan & Berikutnya ›'))),
              ],
            ]),
          ),
        ]),
      ),
    );
  }
}

class _TombolStatus extends StatelessWidget {
  const _TombolStatus({required this.status, required this.aktif, required this.boleh, required this.onTap});
  final StatusItem status;
  final bool aktif, boleh;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final warna = switch (status) { StatusItem.baik => AppColors.success600, StatusItem.adaTemuan => AppColors.red600, StatusItem.tidakDicek => AppColors.neutral500 };
    return InkWell(
      onTap: boleh ? onTap : null,
      borderRadius: BorderRadius.circular(10),
      child: Container(
        constraints: const BoxConstraints(minHeight: 44),
        alignment: Alignment.center,
        padding: const EdgeInsets.symmetric(horizontal: 4),
        decoration: BoxDecoration(
          color: aktif ? warna : Colors.transparent,
          borderRadius: BorderRadius.circular(10),
          border: Border.all(color: boleh ? warna : AppColors.neutral300),
        ),
        child: Text(status.label,
            maxLines: 1,
            softWrap: false,
            textAlign: TextAlign.center,
            style: TextStyle(fontSize: 11.5, height: 1.15, fontWeight: FontWeight.w800, color: aktif ? Colors.white : boleh ? warna : AppColors.neutral300)),
      ),
    );
  }
}

class _Terkunci extends StatelessWidget {
  const _Terkunci(this.t);
  final TemuanTerbuka t;

  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.only(top: 8),
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(color: AppColors.neutral100, borderRadius: BorderRadius.circular(10)),
        child: Row(children: [
          const Icon(Icons.lock_outline_rounded, size: 18, color: AppColors.neutral500),
          const SizedBox(width: 8),
          Expanded(
            child: Text('${t.jenisTemuan} · ${t.kode}\n${t.keadaan}${t.jumlah > 1 ? ' · jumlah ${t.jumlah}' : ''}',
                style: const TextStyle(fontSize: 12, color: AppColors.neutral700, fontWeight: FontWeight.w600, height: 1.3)),
          ),
        ]),
      );
}

/// Kotak foto temuan (kamera saja): gambar kecil + label "Temuan" / "Tiang"; garis merah bila wajib dan belum ada.
/// Foto yang sudah di server tetap tampil (diunduh miniaturnya) walau berkas lokal HP sudah dihapus sesudah terkirim.
class _KotakFoto extends StatefulWidget {
  const _KotakFoto({super.key, required this.label, required this.path, required this.temuan, required this.slot, required this.merah, required this.onTap});
  final String label, path, slot;
  final TemuanIsian temuan;
  final bool merah;
  final VoidCallback onTap;

  @override
  State<_KotakFoto> createState() => _KotakFotoState();
}

class _KotakFotoState extends State<_KotakFoto> {
  Uint8List? _server;
  bool _memuat = false;

  bool get _adaDiServer => widget.temuan.fotoServer.contains(widget.slot);

  @override
  void initState() {
    super.initState();
    _unduh();
  }

  @override
  void didUpdateWidget(_KotakFoto old) {
    super.didUpdateWidget(old);
    if (_server == null) _unduh();
  }

  void _unduh() {
    final muat = widget.temuan.muatFoto;
    if (_server != null || _memuat || !_adaDiServer || muat == null) return;
    _memuat = true;
    muat(widget.slot).then((b) {
      if (mounted) setState(() { _server = b; _memuat = false; });
    }).catchError((_) {
      if (mounted) setState(() => _memuat = false);
    });
  }

  @override
  Widget build(BuildContext context) {
    final lokal = widget.path.isNotEmpty && File(widget.path).existsSync();
    final ImageProvider? gambar = lokal ? FileImage(File(widget.path)) : (_server != null ? MemoryImage(_server!) : null);
    final tersimpan = !lokal && _adaDiServer;
    return Column(mainAxisSize: MainAxisSize.min, children: [
      InkWell(
        onTap: widget.onTap,
        borderRadius: BorderRadius.circular(10),
        child: Container(
          width: 64,
          height: 64,
          decoration: BoxDecoration(
            color: AppColors.neutral100,
            borderRadius: BorderRadius.circular(10),
            border: Border.all(color: widget.merah ? AppColors.red600 : (tersimpan ? AppColors.success600 : AppColors.garisGading), width: widget.merah || tersimpan ? 1.6 : 1),
            image: gambar != null ? DecorationImage(image: gambar, fit: BoxFit.cover) : null,
          ),
          child: gambar != null
              ? null
              : Icon(tersimpan ? Icons.cloud_done_rounded : Icons.photo_camera_outlined, color: tersimpan ? AppColors.success600 : AppColors.neutral500),
        ),
      ),
      const SizedBox(height: 2),
      Text(tersimpan ? 'Foto ${widget.label} ✓' : 'Foto ${widget.label}',
          style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: widget.merah ? AppColors.red600 : (tersimpan ? AppColors.success700 : AppColors.neutral500))),
    ]);
  }
}

class _KartuTemuan extends StatelessWidget {
  const _KartuTemuan({required this.papan, required this.item, required this.temuan, required this.coba, required this.onUbah, required this.onFoto});
  final PapanPeriksa papan;
  final ItemPapan item;
  final TemuanIsian temuan;
  final bool coba;
  final VoidCallback onUbah;
  final Future<void> Function(TemuanIsian, ItemPapan, String) onFoto;

  @override
  Widget build(BuildContext context) {
    final pilihan = papan.pilihanJenis(item, kartu: temuan);
    final jenis = papan.master.jenisById(temuan.jenisTemuanId);
    return Container(
      margin: const EdgeInsets.only(top: 8),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(10), border: Border.all(color: AppColors.garisGading)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          Expanded(
            child: DropdownButtonFormField<String>(
              initialValue: pilihan.any((e) => e.jenis.jenisTemuanId == temuan.jenisTemuanId) ? temuan.jenisTemuanId : null,
              isExpanded: true,
              decoration: InputDecoration(
                labelText: 'Jenis temuan *',
                isDense: true,
                errorText: coba && temuan.jenisTemuanId.isEmpty ? 'Pilih jenis temuan' : null,
              ),
              items: [
                for (final e in pilihan)
                  DropdownMenuItem(
                    value: e.jenis.jenisTemuanId,
                    enabled: e.alasan.isEmpty,
                    child: Text(e.alasan.isEmpty ? e.jenis.nama : '${e.jenis.nama} · ${e.alasan}',
                        overflow: TextOverflow.ellipsis, style: TextStyle(color: e.alasan.isEmpty ? null : AppColors.neutral300)),
                  ),
              ],
              onChanged: (v) {
                temuan.jenisTemuanId = v ?? '';
                onUbah();
              },
            ),
          ),
          IconButton(tooltip: 'Hapus temuan', onPressed: () { papan.hapusTemuan(item, temuan); onUbah(); }, icon: const Icon(Icons.delete_outline_rounded, color: AppColors.red600)),
        ]),
        const SizedBox(height: 8),
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          _KotakFoto(key: const ValueKey('foto-temuan'), label: 'Temuan', path: temuan.fotoPath, temuan: temuan, slot: 'TEMUAN', merah: coba && temuan.fotoPath.isEmpty && !(temuan.dariServer && temuan.fotoServer.contains('TEMUAN')), onTap: () => onFoto(temuan, item, 'TEMUAN')),
          const SizedBox(width: 10),
          Expanded(
            child: TextFormField(
              initialValue: temuan.keterangan,
              maxLines: 2,
              maxLength: 300,
              decoration: const InputDecoration(labelText: 'Keterangan tambahan', isDense: true, counterText: ''),
              onChanged: (v) => temuan.keterangan = v,
            ),
          ),
        ]),
        if (jenis?.pakaiJumlah ?? false)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Row(children: [
              Text('Jumlah${jenis!.satuan.isEmpty ? '' : ' (${jenis.satuan})'}', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5)),
              const Spacer(),
              IconButton.outlined(onPressed: temuan.jumlah > 1 ? () { temuan.jumlah--; onUbah(); } : null, icon: const Icon(Icons.remove_rounded)),
              SizedBox(width: 40, child: Text('${temuan.jumlah}', textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16))),
              IconButton.outlined(onPressed: temuan.jumlah < 999 ? () { temuan.jumlah++; onUbah(); } : null, icon: const Icon(Icons.add_rounded)),
            ]),
          ),
      ]),
    );
  }
}

/// Bar simpan bawah. [kurang] = pesan belum lengkap (null = tidak ditampilkan); [teks] = tulisan tombol.
class _BarSimpan extends StatelessWidget {
  const _BarSimpan({required this.diperiksa, required this.total, required this.temuanBaru, required this.kurang, required this.teks, required this.sibuk, required this.onSimpan});
  final int diperiksa, total, temuanBaru;
  final String? kurang;
  final String teks;
  final bool sibuk;
  final VoidCallback onSimpan;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: EdgeInsets.fromLTRB(16, 10, 16, 10 + MediaQuery.paddingOf(context).bottom),
      decoration: const BoxDecoration(color: AppColors.gadingTerang, border: Border(top: BorderSide(color: AppColors.garisGading))),
      child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        if (kurang != null)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Text(kurang!, style: const TextStyle(color: AppColors.red700, fontSize: 12.5, fontWeight: FontWeight.w700)),
          ),
        Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: Row(children: [
            Text('Periksa $diperiksa/$total', style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: AppColors.neutral700)),
            const SizedBox(width: 12),
            Text('$temuanBaru temuan baru', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: temuanBaru > 0 ? AppColors.red700 : AppColors.neutral500)),
          ]),
        ),
        FilledButton(
          onPressed: sibuk ? null : onSimpan,
          style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52), backgroundColor: AppColors.brand700),
          child: sibuk ? const SisiLoader(ukuran: 22, warna: Colors.white) : Text(teks),
        ),
      ]),
    );
  }
}

/// Kartu satu kategori pada mode lebih dari 1 penyulang (mockup `kel kM`): kepala dengan ikon, ringkasan, chip "Digabung", panah buka/tutup;
/// isi = satu sub-kartu per penyulang ([bagian]); kategori Digabung = satu sub-kartu bergaris emas untuk semua penyulang.
class _KartuKategoriM extends StatelessWidget {
  const _KartuKategoriM({
    required this.kategori,
    required this.gaya,
    required this.gab,
    required this.namaSemua,
    required this.bagian,
    required this.tutup,
    required this.coba,
    required this.onToggle,
    required this.onSisaBaik,
    required this.onBuka,
    required this.kunci,
  });
  final String kategori;
  final ({Color warna, Color latar, IconData ikon}) gaya;
  final bool gab, tutup, coba;

  /// Semua penyulang terpilih (urut pilih), untuk judul "Semua penyulang · A + B".
  final List<String> namaSemua;
  final List<({String nama, int urut, PapanPeriksa papan})> bagian;
  final VoidCallback onToggle;
  final void Function(String pny) onSisaBaik;
  final void Function(ItemPapan i, String pny) onBuka;
  final GlobalKey Function(String pny, String itemId) kunci;

  static const _warnaPny = [Color(0xFF0F6B45), Color(0xFF1D4F91), Color(0xFF7A5C00)];
  static const _emas = Color(0xFFC99A06);

  @override
  Widget build(BuildContext context) {
    final total = bagian.fold(0, (a, b) => a + b.papan.itemKelompok(kategori).length);
    final sdh = bagian.fold(0, (a, b) => a + b.papan.itemKelompok(kategori).where((i) => b.papan.isian[i.itemId]!.status != null).length);
    final galat = coba && bagian.any((b) => b.papan.itemKelompok(kategori).any((i) => b.papan.isian[i.itemId]!.status == null));
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      decoration: BoxDecoration(
        color: gaya.latar,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: galat ? AppColors.red600 : gaya.warna.withValues(alpha: .45), width: galat ? 1.6 : 1.2),
      ),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        InkWell(
          onTap: onToggle,
          borderRadius: BorderRadius.circular(14),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 10, 10, 10),
            child: Row(children: [
              Container(
                width: 30,
                height: 30,
                decoration: BoxDecoration(color: gaya.warna, borderRadius: BorderRadius.circular(10)),
                child: Icon(gaya.ikon, size: 18, color: Colors.white),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Wrap(spacing: 6, crossAxisAlignment: WrapCrossAlignment.center, children: [
                    Text(kategori, style: TextStyle(fontWeight: FontWeight.w900, fontSize: 14, color: gaya.warna)),
                    if (gab)
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                        decoration: BoxDecoration(color: AppColors.accent100, borderRadius: BorderRadius.circular(20)),
                        child: const Text('🔗 Digabung', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: AppColors.emasTeks)),
                      ),
                  ]),
                  Text('$sdh/$total diperiksa${gab ? ' · berlaku untuk semua penyulang' : ''}', style: const TextStyle(fontSize: 11, color: AppColors.neutral500, fontWeight: FontWeight.w700)),
                ]),
              ),
              AnimatedRotation(
                turns: tutup ? -.25 : 0,
                duration: const Duration(milliseconds: 180),
                child: Container(
                  width: 30,
                  height: 30,
                  decoration: BoxDecoration(shape: BoxShape.circle, color: Colors.white, border: Border.all(color: gaya.warna, width: 1.5)),
                  child: Icon(Icons.expand_more_rounded, size: 18, color: gaya.warna),
                ),
              ),
            ]),
          ),
        ),
        if (!tutup)
          for (final b in bagian) _subPny(b),
      ]),
    );
  }

  Widget _subPny(({String nama, int urut, PapanPeriksa papan}) b) {
    final items = b.papan.itemKelompok(kategori);
    final sisa = items.where((i) => b.papan.isian[i.itemId]!.status == null).length;
    final warna = gab ? _emas : _warnaPny[b.urut % _warnaPny.length];
    final judul = gab ? 'Semua penyulang · ${namaSemua.join(' + ')}' : 'Penyulang ${b.nama}';
    return Container(
      margin: const EdgeInsets.only(top: 8),
      padding: const EdgeInsets.fromLTRB(8, 8, 8, 10),
      decoration: BoxDecoration(
        color: gab ? const Color(0xFFFFFAF0) : Colors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border(left: BorderSide(color: warna, width: 4)),
      ),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          Expanded(child: Text(judul, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 12.5, color: AppColors.brand950))),
          Text('${items.length - sisa}/${items.length}', style: const TextStyle(fontSize: 11, color: AppColors.neutral500, fontWeight: FontWeight.w700)),
          TextButton(
            onPressed: sisa == 0 ? null : () => onSisaBaik(b.nama),
            child: Text(sisa == 0 ? '✓ Semua Baik' : '✓ Sisa Baik ($sisa)', style: const TextStyle(fontSize: 11.5)),
          ),
        ]),
        _GrilUbin(
          item: items,
          gaya: gaya,
          ubin: (i) => _UbinItem(key: kunci(b.nama, i.itemId), papan: b.papan, item: i, coba: coba, onTap: () => onBuka(i, b.nama)),
        ),
      ]),
    );
  }
}

/// Warna + ikon per kelompok Papan Periksa (mockup Tim v24: `WARNA_KEL`). Kelompok tak dikenal = hijau merek.
({Color warna, Color latar, IconData ikon}) gayaKelompok(String nama) => switch (nama.trim().toLowerCase()) {
      'isolator' => (warna: const Color(0xFF1D4F91), latar: const Color(0xFFE8F0FB), ikon: Icons.settings_input_component_outlined),
      'andongan' => (warna: const Color(0xFF0E7C86), latar: const Color(0xFFE2F4F5), ikon: Icons.timeline_rounded),
      'konduktor' => (warna: const Color(0xFFB7791F), latar: const Color(0xFFFDF3E1), ikon: Icons.bolt_rounded),
      'row' => (warna: const Color(0xFF2F855A), latar: const Color(0xFFE6F4EA), ikon: Icons.park_outlined),
      'akar merambat' => (warna: const Color(0xFF8A5A2B), latar: const Color(0xFFF6ECE2), ikon: Icons.grass_rounded),
      'perlengkapan' => (warna: const Color(0xFF6B46C1), latar: const Color(0xFFEFEAFB), ikon: Icons.build_outlined),
      'tiang' => (warna: const Color(0xFF4A5568), latar: const Color(0xFFEDF0F4), ikon: Icons.vertical_align_top_rounded),
      'lain-lain' => (warna: const Color(0xFFC05670), latar: const Color(0xFFFBE9EE), ikon: Icons.more_horiz_rounded),
      _ => (warna: AppColors.brand600, latar: AppColors.gadingTerang, ikon: Icons.fact_check_outlined),
    };

/// Susunan ubin satu kelompok: kelompok berfasa 3 kolom (R / S / T berdampingan), item tunggal selebar kartu, lainnya 2 kolom;
/// sub-kelompok (mis. Arrester / Sejenisnya) diberi judul + lencana "opsional".
class _GrilUbin extends StatelessWidget {
  const _GrilUbin({required this.item, required this.ubin, required this.gaya});
  final List<ItemPapan> item;
  final Widget Function(ItemPapan) ubin;
  final ({Color warna, Color latar, IconData ikon}) gaya;

  Widget _baris(List<ItemPapan> l) {
    final kolom = l.every((i) => i.fasa.isNotEmpty) ? 3 : (l.length == 1 ? 1 : 2);
    return LayoutBuilder(builder: (_, c) {
      const jarak = 7.0;
      final lebar = (c.maxWidth - jarak * (kolom - 1)) / kolom;
      return Wrap(spacing: jarak, runSpacing: jarak, children: [for (final i in l) SizedBox(width: lebar, child: ubin(i))]);
    });
  }

  @override
  Widget build(BuildContext context) {
    final biasa = [for (final i in item) if (i.subKelompok.isEmpty) i];
    final sub = [for (final n in {for (final i in item) if (i.subKelompok.isNotEmpty) i.subKelompok}) n];
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (biasa.isNotEmpty) _baris(biasa),
      for (final n in sub) ...[
        Padding(
          padding: const EdgeInsets.only(top: 10, bottom: 6),
          child: Row(children: [
            Icon(Icons.bolt_rounded, size: 16, color: gaya.warna),
            const SizedBox(width: 4),
            Expanded(child: Text(n, style: TextStyle(fontWeight: FontWeight.w900, fontSize: 12, color: gaya.warna))),
            Container(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2), decoration: BoxDecoration(color: AppColors.accent100, borderRadius: BorderRadius.circular(20)), child: const Text('opsional', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: AppColors.emasTeks))),
          ]),
        ),
        _baris([for (final i in item) if (i.subKelompok == n) i]),
      ],
    ]);
  }
}
