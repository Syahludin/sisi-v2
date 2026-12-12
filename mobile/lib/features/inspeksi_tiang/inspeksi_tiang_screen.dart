import 'dart:async';

import 'package:flutter/material.dart';
import 'package:uuid/uuid.dart';

import '../../core/api_client.dart';
import '../../core/deps.dart';
import '../../core/env.dart';
import '../../core/sesi.dart';
import '../../theme/app_colors.dart';
import '../../widgets/sisi_loader.dart';
import '../insjar/insjar_header.dart';
import '../tiang/tiang_model.dart';
import '../tiang/draf_tiang.dart' show Terkirim;
import '../tiang/tiang_form_screen.dart';
import '../tiang/tiang_repository.dart';
import 'antrean_inspeksi_tiang.dart' show galatSementara;
import 'daftar_model.dart';
import 'daftar_widgets.dart';
import 'hasil_tersimpan_screen.dart';
import 'pilih_data_screen.dart';
import 'pindai_tiang_screen.dart';
import 'laporan_utama_screen.dart';
import 'data_terisi_screen.dart';
import 'papan_api.dart';
import 'papan_suhu_screen.dart';
import 'km_tier_model.dart';
import 'papan_model.dart';
import 'papan_periksa_screen.dart';

/// Inspeksi Tiang (petugas tim INSPEKSI_JARINGAN). Rilis R1 (4 Des 2026): dibuka dari ikon peta kartu utama [InsJarScreen] untuk satu Tier
/// (header hari ini). Km awal Tier wajib sudah diisi di kartu utama; tanpa itu layar menampilkan gerbang. Tier aktif menentukan struktur inspeksi
/// (Tier 1 = Papan Periksa, Tier 2 = Papan Suhu). Ketuk tiang = lembar pilih penyulang (tiang 2 penyulang) + Tiang tidak ditemukan (Tier 1).
/// Ikon laporan di header membuka Laporan Utama.
class InspeksiTiangScreen extends StatefulWidget {
  const InspeksiTiangScreen({super.key, required this.deps, required this.sesi, required this.tier, required this.headerId});
  final Deps deps;
  final Sesi sesi;
  final String tier, headerId;

  @override
  State<InspeksiTiangScreen> createState() => _InspeksiTiangScreenState();
}

class _InspeksiTiangScreenState extends State<InspeksiTiangScreen> {
  late final TiangRepository _repo = TiangRepository(widget.deps.tiangApi, draf: widget.deps.drafTiang);
  late final PapanApi _api = PapanApi(widget.deps.api, widget.sesi, tiangApi: widget.deps.tiangApi);

  PilihanTiang? _pilihan;
  MasterPapan? _master;
  RingkasanHarian? _harian;
  DaftarInspeksi? _daftar;
  List<TemuanTerbuka> _terbuka = const [];
  Set<String> _tertahan = const {};
  List<Tiang> _tiangJalur = const [];
  final Set<String> _dibuka = {}, _ditutup = {};

  /// Saringan status daftar (mockup S14): semua / belum diinspeksi / sudah / perlu verifikasi / tertahan di HP.
  _Saring _saring = _Saring.semua;

  /// Penyulang untuk daftar tiang: dari data HP (jumlah tiang tiap penyulang). Cadangan server lama: daftar dari server.
  List<PenyulangInspeksi> _daftarPenyulang = const [];

  /// Pilihan "Penyulang": kosong = Semua (v29, 5 Des 2026). Mode server lama: selalu satu penyulang.
  String _penyulangPilih = '';

  /// Server lama (tanpa `semua`): daftar per penyulang seperti 1.0.99.
  bool _modeLama = false;

  /// Kolom cari nomor tiang (R4): menyaring daftar dan peta.
  final _cari = TextEditingController();
  String _kueri = '';

  /// Data tiang lokal ditampilkan dulu; pembaruan dari server berjalan di latar.
  bool _luring = false, _sibukData = false;
  String? _galat;
  bool _muat = true, _muatJalur = false;
  int _antre = 0;

  @override
  void initState() {
    super.initState();
    unawaited(_awal());
  }

  @override
  void dispose() {
    _cari.dispose();
    super.dispose();
  }

  /// Buka layar: data pilihan + hari ini, lalu seluruh tiang dari HP (langsung tampil) dan pembaruan dari server di latar.
  Future<void> _awal() async {
    setState(() { _muat = true; _galat = null; _luring = false; });
    try {
      unawaited(_repo.panaskan(widget.sesi));
      unawaited(_kirimAntre());
      final h = await Future.wait<Object?>([_muatPilihan(), _api.master(), _api.harian()]);
      if (!mounted) return;
      setState(() {
        _pilihan = h[0] as PilihanTiang;
        _master = h[1] as MasterPapan;
        _harian = h[2] as RingkasanHarian;
      });
      final lokal = await _repo.tiangInspeksiSemuaLokal(widget.sesi);
      if (!mounted) return;
      if (lokal != null) _terimaSemua(lokal);
      unawaited(_segarSemua(paksa: false));
    } on ApiException catch (e) {
      if (mounted) setState(() => _galat = pesanInspeksiTiang(e.kode) ?? 'Data belum bisa dimuat (${e.kode}).');
    } catch (_) {
      if (mounted) setState(() => _galat = 'Data belum bisa dimuat. Periksa sinyal lalu coba lagi.');
    } finally {
      if (mounted) setState(() => _muat = false);
    }
  }

  /// Tampilkan seluruh tiang (dari HP atau server). Pilihan penyulang dari data ini; tanpa nama penyulang di data = cadangan jaringan pilihan.
  void _terimaSemua(List<Tiang> l) {
    _tiangJalur = l;
    if (!l.any((t) => t.daftarPenyulang.isNotEmpty)) {
      _daftarPenyulang = [for (final n in _pilihan?.penyulang ?? const <String>[]) PenyulangInspeksi({'nama': n})];
    }
    _susunDaftar();
    unawaited(_muatTerbuka());
  }

  /// Unduh / segarkan seluruh tiang di latar (tanpa loader abadi). [paksa] = tombol "Perbarui data tiang": tanpa versi, hasilnya dilaporkan.
  Future<void> _segarSemua({required bool paksa}) async {
    if (!mounted) return;
    setState(() => _sibukData = true);
    try {
      final l = await _repo.tiangInspeksiSemua(widget.sesi, paksa: paksa);
      if (!mounted) return;
      setState(() => _luring = false);
      _terimaSemua(l);
      if (paksa) _snack('Data tiang diperbarui (${l.length} tiang)');
    } on ApiException catch (e) {
      if (!mounted) return;
      if (e.kode == 'SERVER_LAMA') {
        await _mulaiModeLama();
      } else {
        await _gagalSegar(paksa);
      }
    } catch (_) {
      if (mounted) await _gagalSegar(paksa);
    } finally {
      if (mounted) setState(() => _sibukData = false);
    }
  }

  /// Gagal unduh: simpanan HP tetap dipakai; tanpa simpanan = pesan "belum ada di HP" + Coba lagi.
  Future<void> _gagalSegar(bool paksa) async {
    final lokal = await _repo.tiangInspeksiSemuaLokal(widget.sesi);
    if (!mounted) return;
    if (lokal != null) {
      if (_daftar == null) _terimaSemua(lokal);
      setState(() => _luring = true);
      _snack(paksa ? 'Tidak ada sinyal, memakai data di HP.' : 'Tanpa sinyal: memakai data tersimpan di HP');
    } else if (paksa) {
      _snack('Data tiang belum bisa diunduh. Periksa sinyal lalu coba lagi.');
    } else {
      setState(() => _galat = 'Data tiang belum ada di HP. Sambungkan internet sekali untuk mengunduh.');
    }
  }

  /// Server lama (tanpa kunci `semua`): daftar per penyulang seperti sebelumnya.
  Future<void> _mulaiModeLama() async {
    _modeLama = true;
    _daftarPenyulang = await _muatDaftarPenyulang(_pilihan!);
    if (!mounted) return;
    if (_daftarPenyulang.isNotEmpty) {
      _penyulangPilih = _daftarPenyulang.first.nama;
      await _bukaPenyulang(_penyulangPilih);
    }
  }

  /// Temuan terbuka untuk seluruh tiang yang tampil (Semua: kunci "semua"; penyulang: namanya). Gagal = tanda tidak tampil.
  Future<void> _muatTerbuka() async {
    try {
      final kunci = _penyulangPilih.isEmpty ? 'semua' : _penyulangPilih;
      // Semua dengan ribuan tiang = puluhan permintaan berurutan; tanda temuan baru ditarik saat satu penyulang dipilih
      if (_penyulangPilih.isEmpty && _tiangJalur.length > 900) return;
      final ids = _penyulangPilih.isEmpty ? [for (final t in _tiangJalur) t.id] : (_idTerpilih?.toList() ?? [for (final t in _tiangJalur) t.id]);
      final terbuka = await _api.terbukaJalur(kunci, ids);
      if (!mounted) return;
      _terbuka = terbuka;
      _susunDaftar();
    } catch (_) {
      // temuan terbuka hanya untuk tanda di daftar
    }
  }

  void _pilihPenyulang(String nama) {
    if (_modeLama) {
      unawaited(_bukaPenyulang(nama));
      return;
    }
    setState(() => _penyulangPilih = nama);
    unawaited(_muatTerbuka());
  }

  void _snack(String teks) {
    if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(teks)));
  }

  /// Pilihan dropdown penyulang: dari daftar tiang HP (jumlah tiang), atau cadangan server lama.
  List<({String nama, int jumlah})> get _pilihanPenyulang {
    final bernama = [for (final k in _daftar?.kelompok ?? const <KelompokPenyulang>[]) if (k.nama.isNotEmpty) k];
    if (!_modeLama && bernama.isNotEmpty) return [for (final k in bernama) (nama: k.nama, jumlah: k.total)];
    return [for (final p in _daftarPenyulang) (nama: p.nama, jumlah: p.jumlah)];
  }

  /// Id tiang kelompok terpilih (null = Semua).
  Set<String>? get _idTerpilih {
    if (_penyulangPilih.isEmpty) return null;
    final d = _daftar;
    if (d == null) return null;
    return {for (final k in d.saring(_penyulangPilih)) ...k.idTiang};
  }

  Future<PilihanTiang> _muatPilihan() async {
    try {
      return await _repo.pilihan(widget.sesi, petugas: true);
    } catch (e) {
      final l = await _repo.pilihanLokal(widget.sesi, petugas: true);
      if (l == null || !galatSementara(e)) rethrow;
      _luring = true;
      return l;
    }
  }

  /// Daftar penyulang dari server (getTiangInspeksi tanpa parameter). Server lama / gagal tanpa simpanan = penyulang dari jaringan pilihan
  /// (jumlah tiang tidak diketahui, tampil nama saja).
  Future<List<PenyulangInspeksi>> _muatDaftarPenyulang(PilihanTiang pilihan) async {
    try {
      final d = await _repo.penyulangInspeksi(widget.sesi);
      if (d.isNotEmpty) return d;
    } catch (_) {
      // cadangan di bawah
    }
    return [for (final n in pilihan.penyulang) PenyulangInspeksi({'nama': n})];
  }

  Future<List<Tiang>> _ambilPenyulang(String nama) async {
    try {
      return await _repo.tiangInspeksiPenyulang(widget.sesi, nama);
    } catch (e) {
      final l = await _repo.tiangInspeksiPenyulangLokal(widget.sesi, nama);
      if (l == null || !galatSementara(e)) rethrow;
      _luring = true;
      return l;
    }
  }

  Future<void> _bukaPenyulang(String nama) async {
    setState(() { _penyulangPilih = nama; _muatJalur = true; });
    try {
      final t = await _ambilPenyulang(nama);
      List<TemuanTerbuka> terbuka = const [];
      try {
        // simpanan temuan terbuka per penyulang (nama dibersihkan waktu disimpan di HP)
        terbuka = await _api.terbukaJalur(nama, [for (final x in t) x.id]);
      } catch (_) {
        // temuan terbuka hanya untuk tanda di daftar
      }
      _tiangJalur = t;
      _terbuka = terbuka;
      _susunDaftar();
    } on ApiException catch (e) {
      if (mounted) setState(() => _galat = 'Tiang penyulang belum bisa dimuat (${e.kode}).');
    } catch (_) {
      if (mounted) setState(() => _galat = 'Tiang penyulang belum bisa dimuat. Periksa sinyal lalu coba lagi.');
    } finally {
      if (mounted) setState(() => _muatJalur = false);
    }
  }

  /// Susun ulang daftar dari jalur + data hari ini + antrean (dipanggil setiap data hari ini berubah).
  void _susunDaftar() {
    if (!mounted) return;
    final bersama = {for (final i in _master?.item ?? const <ItemPapan>[]) if (i.dipakaiBersama) i.itemId};
    setState(() => _daftar = DaftarInspeksi(tiang: _tiangJalur, harian: _harian, terbuka: _terbuka, bersama: bersama, tertahan: _tertahan, perPenyulang: _modeLama));
  }

  /// Kirim isi antrean (bila ada sinyal) lalu hitung sisanya untuk spanduk daftar.
  Future<void> _kirimAntre() async {
    // km awal Tier (InsJar) harus sampai server lebih dulu: tiang tanpa header ber-km ditolak KM_AWAL_BELUM_ADA
    try {
      await widget.deps.syncCtl.sinkron();
    } catch (_) {
      // tanpa sinyal: antrean tiang tetap dicoba (galat sementara = tetap di antrean)
    }
    try {
      final a = await PapanApi.antrean(widget.sesi);
      if (await a.jumlah() > 0) await a.kirim((d) => _api.kirimAntre(d));
      final sisa = await a.daftar();
      _tertahan = {for (final x in sisa) if (x.galat.isNotEmpty) x.tiangId};
      if (mounted) setState(() => _antre = sisa.length);
      if (_daftar != null) _susunDaftar();
    } catch (_) {
      // antrean tetap di HP
    }
  }

  Future<void> _segarkanHarian() async {
    unawaited(_kirimAntre());
    try {
      final h = await _api.harian();
      _harian = h;
      _susunDaftar();
    } catch (_) {
      // data hari ini tetap yang lama; layar tidak dihentikan
    }
  }

  ({String section, String sectionId, String segmen, String segmenId}) _section(Tiang t, String penyulang) {
    final s = t.sirkuit.where((x) => x.teks('penyulang') == penyulang).firstOrNull;
    final id = s?.teks('sectionId') ?? '';
    final j = _pilihan?.jaringan.where((x) => x.sectionId == id).firstOrNull;
    // 6 Des 2026: segmen tiang pada penyulang itu ikut tersimpan (kolom segmen di ins_tiang dan db_temuan_inspeksi)
    final sgId = s?.teks('segmenId') ?? '';
    final sg = sgId.isEmpty ? null : _pilihan?.segmen.where((x) => '${x['segmenId']}' == sgId).firstOrNull;
    return (section: j?.section ?? '', sectionId: id, segmen: '${sg?['nama'] ?? ''}'.trim(), segmenId: sgId);
  }

  /// 9 Des 2026 (Ketua): laporan Tier yang sudah DIBUKA KEMBALI admin tidak boleh tetap terkunci di HP petugas. Bila salinan
  /// HP masih menyebut Tier ditutup, ambil ringkasan hari ini dari server dulu; kunci HANYA bila server juga bilang ditutup.
  /// Galat jaringan = tetap terkunci (jangan mengizinkan isian yang nanti ditolak server).
  Future<bool> _masihDitutup() async {
    if (Env.isStaging) return false;
    final h = _harian;
    if (h == null || !h.tierDitutup(widget.tier)) return false;
    try {
      final segar = await _api.harian();
      if (!mounted) return segar.tierDitutup(widget.tier);
      setState(() => _harian = segar);
      return segar.tierDitutup(widget.tier);
    } catch (_) {
      return true;
    }
  }

  /// "Tiang tidak ada di daftar": form Data Tiang baru (mode petugas = data awal, menunggu verifikasi admin); sesudah selesai data tiang disegarkan.
  Future<void> _tiangBaru() async {
    final p = _pilihan;
    if (p == null) return;
    final hasil = await Navigator.push<Object?>(
      context,
      MaterialPageRoute(
        builder: (_) => TiangFormScreen(sesi: widget.sesi, repo: _repo, pilihan: p, kode: '', tiang: null, daftar: _tiangJalur, modePetugas: true),
      ),
    );
    if (!mounted || hasil == null) return;
    _snack(hasil is Terkirim ? 'Tiang baru terkirim. Menunggu verifikasi admin.' : 'Tiang baru tersimpan di HP dan dikirim saat ada sinyal.');
    unawaited(_segarSemua(paksa: true));
  }

  Future<void> _ketukBaris(TiangDaftar b) => _ketuk(b.tiang, b.penyulang);

  Future<void> _ketuk(Tiang t, [String penyulang = '']) async {
    final tier = widget.tier;
    if (_master == null) return;
    // 9 Des 2026: cek ulang ke server lebih dulu supaya laporan yang sudah dibuka kembali admin langsung bisa dipakai
    final tutup = await _masihDitutup();
    if (!mounted) return;
    if (tutup) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Laporan Tier ini sudah ditutup admin. Minta admin membuka kembali laporan hari ini.')));
      return;
    }
    final hasil = await showModalBottomSheet<_Pilih>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      backgroundColor: AppColors.gadingTerang,
      builder: (_) => _LembarTiang(tiang: t, harian: _harian, penyulang: penyulang, tier: tier),
    );
    if (hasil == null || !mounted) return;
    if (hasil.tidakDitemukan) {
      await _simpanTidakDitemukan(t, hasil.penyulang);
    } else if (tier == 'Tier 2') {
      final sec = _section(t, hasil.penyulang);
      final r = await Navigator.push<Map<String, dynamic>>(
        context,
        MaterialPageRoute(
          builder: (_) => PapanSuhuScreen(
            sesi: widget.sesi, api: _api, tiang: t, penyulang: hasil.penyulang, master: _master!, section: sec.section, sectionId: sec.sectionId,
            urutanJalur: _urutan(t, hasil.penyulang), repo: _repo, pilihan: _pilihan, sectionDari: _section, daftar: _tiangJalur),
        ),
      );
      if (r != null && mounted) _pesanHasil(r);
    } else {
      final sec = _section(t, hasil.penyulang);
      final r = await Navigator.push<Map<String, dynamic>>(
        context,
        MaterialPageRoute(
          builder: (_) => PapanPeriksaScreen(
            sesi: widget.sesi, api: _api, tiang: t, penyulang: hasil.penyulang, master: _master!, section: sec.section, sectionId: sec.sectionId,
            urutanJalur: _urutan(t, hasil.penyulang), repo: _repo, pilihan: _pilihan, daftar: _tiangJalur, sectionDari: _section),
        ),
      );
      final gabungan = r?['gabungan'];
      if (gabungan is List<KirimPenyulang> && mounted) {
        // M3 (lebih dari 1 penyulang): data hari ini disegarkan dulu, lalu layar Tersimpan per kiriman; tiang terisi untuk semua penyulang yang dikirim
        await _segarkanHarian();
        if (!mounted) return;
        await Navigator.push<void>(context, MaterialPageRoute(builder: (_) => HasilTersimpanGabunganScreen(nomor: t.nomorTiang.isNotEmpty ? t.nomorTiang : t.nama, kiriman: gabungan)));
        if (mounted) await _segarkanHarian();
        return;
      }
      final ringkas = r?['ringkas'];
      if (ringkas is RingkasSimpan && mounted) {
        // layar hasil (mockup "Tersimpan Tier 1"): data hari ini disegarkan dulu supaya "tiang berikutnya" benar
        await _segarkanHarian();
        if (!mounted) return;
        final lanjut = _tiangBerikutnya(t, hasil.penyulang);
        final ke = await Navigator.push<Object?>(
          context,
          MaterialPageRoute(builder: (_) => HasilTersimpanScreen(ringkas: ringkas, berikutnya: lanjut == null ? '' : lanjut.nomor)),
        );
        if (ke == 'pilih' && mounted) {
          await _pilihDataTertahan(t);
          return;
        }
        if (ke == true && lanjut != null && mounted) await _ketukBaris(lanjut);
        return;
      }
      if (r != null && mounted) _pesanHasil(r);
    }
    unawaited(_segarkanHarian());
  }

  /// "Pilih Data yang Dipakai" dari layar Sebagian tersimpan: bandingkan data HP dengan server (butuh sinyal).
  Future<void> _pilihDataTertahan(Tiang t) async {
    final r = _repo, p = _pilihan;
    final draf = r.draf.drafTiang(widget.sesi.userId, t.id);
    if (draf == null || draf['data'] is! Map) return;
    Tiang? server;
    try {
      server = await r.tiangLengkap(widget.sesi, t.id);
    } catch (_) {
      server = null;
    }
    if (!mounted) return;
    if (server == null) {
      _snack('Data server belum bisa dimuat. Pilih Data butuh sinyal.');
      return;
    }
    final pesan = await Navigator.push<String>(
      context,
      MaterialPageRoute(builder: (_) => PilihDataScreen(sesi: widget.sesi, repo: r, server: server!, dataHp: Map<String, dynamic>.from(draf['data'] as Map), pilihan: p)),
    );
    if (!mounted) return;
    if (pesan != null) _snack(pesan);
    unawaited(_segarSemua(paksa: true));
  }

  /// Tiang berikutnya yang belum diinspeksi di kelompok yang sama (bukan tiang yang baru disimpan); null bila tidak ada.
  TiangDaftar? _tiangBerikutnya(Tiang t, String penyulang) {
    final d = _daftar;
    if (d == null) return null;
    final baris = penyulang.isEmpty ? d.semuaBaris : d.kelompok.where((k) => k.nama == penyulang).expand((k) => k.tiang);
    return baris.where((b) => b.tiang.id != t.id && b.hasil == HasilHariIni.belum).firstOrNull;
  }

  int _urutan(Tiang t, String penyulang) {
    final baris = penyulang.isEmpty
        ? _daftar?.semuaBaris
        : _daftar?.kelompok.where((k) => k.nama == penyulang).expand((k) => k.tiang);
    return baris?.where((x) => x.tiang.id == t.id).firstOrNull?.urutan ?? 0;
  }

  void _pesanHasil(Map<String, dynamic> r) {
    if (r['antre'] == true) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Belum ada sinyal: tersimpan di HP, dikirim otomatis saat ada sinyal')));
      unawaited(_kirimAntre());
      return;
    }
    final teks = StringBuffer('Tersimpan: ${r['jumlahTemuan'] ?? 0} temuan');
    if (r['menimpa'] == true) teks.write(' · data lama ditimpa');
    final dobel = (r['ditautkan'] as List? ?? const []);
    if (dobel.isNotEmpty) teks.write(' · ditautkan ke ${dobel.join(', ')}');
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(teks.toString())));
  }

  Future<void> _simpanTidakDitemukan(Tiang t, String penyulang) async {
    final c = TextEditingController();
    final alasan = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Tiang tidak ditemukan'),
        content: TextField(controller: c, maxLines: 3, maxLength: 300, decoration: const InputDecoration(labelText: 'Alasan *', hintText: 'Mis. tiang sudah dibongkar')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Batal')),
          FilledButton(onPressed: () => c.text.trim().isEmpty ? null : Navigator.pop(ctx, c.text.trim()), child: const Text('Simpan')),
        ],
      ),
    );
    if (alasan == null || !mounted) return;
    try {
      final sec = _section(t, penyulang);
      final r = await _api.simpan(
          dasarSimpanTiang(
            idLokal: const Uuid().v4(), tiangId: t.id, nomorTiang: t.nomorTiang.isNotEmpty ? t.nomorTiang : t.nama, penyulang: penyulang, tier: 'Tier 1',
            hasil: 'TIDAK_DITEMUKAN', section: sec.section, sectionId: sec.sectionId, segmen: sec.segmen, segmenId: sec.segmenId, alasanTidakDitemukan: alasan, statusVerifikasiTiang: t.status),
          null);
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(r['menimpa'] == true ? 'Tercatat tidak ditemukan (data lama ditimpa)' : 'Tercatat tidak ditemukan · menunggu cek admin')));
    } on ApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(pesanInspeksiTiang(e.kode) ?? 'Gagal menyimpan (${e.kode}).')));
    }
  }

  Widget _kosong(String teks) => Center(child: Text(teks, style: const TextStyle(color: AppColors.neutral500, fontWeight: FontWeight.w700)));

  /// Daftar datar (satu ListView.builder): kepala kelompok lalu baris tiangnya bila terbuka. Semua = tiap kelompok tertutup dulu; satu kelompok
  /// terpilih atau sedang mencari = terbuka. Kelompok = penyulang (tiang terverifikasi) atau 3 huruf kode tiang (belum terverifikasi).
  Widget _isiDaftar(DaftarInspeksi d) {
    final q = _kueri.trim().toLowerCase();
    final kel = _penyulangPilih.isEmpty ? d.kelompok : d.saring(_penyulangPilih);
    // data sedikit (<= 150 tiang): semua kelompok terbuka; ribuan tiang: tertutup dulu supaya daftar ringan
    final kecil = kel.fold<int>(0, (a, k) => a + k.total) <= 150;
    bool cocok(TiangDaftar b) => (q.isEmpty || b.nomor.toLowerCase().contains(q)) && _saring.lolos(b);
    bool terbuka(KelompokPenyulang k) => kel.length == 1 || q.isNotEmpty || (!_ditutup.contains(k.nama) && (kecil || _dibuka.contains(k.nama)));
    final entri = <Object>[_Saring.semua];
    for (final k in kel) {
      final baris = [for (final b in k.tiang) if (cocok(b)) b];
      if ((q.isNotEmpty || _saring != _Saring.semua) && baris.isEmpty) continue;
      final buka = terbuka(k);
      entri.add((k, buka));
      if (buka) entri.addAll(baris);
    }
    final adaIsi = entri.length > 1;
    final hitung = {for (final f in _Saring.values) f: d.semuaBaris.where(f.lolos).length};
    return ListView.builder(
      padding: const EdgeInsets.only(bottom: 24),
      itemCount: entri.length + (adaIsi ? 0 : 1) + 1,
      itemBuilder: (_, i) {
        if (i == 0) {
          return Column(children: [
            KartuRingkasanDaftar(
              daftar: d,
              onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => DataTerisiScreen(daftar: d, api: _api, master: _master))),
            ),
            _barisSaring(hitung, kel),
          ]);
        }
        if (i == entri.length + (adaIsi ? 0 : 1)) {
          if (!TiangRepository.bolehTambahTiang(widget.sesi)) return const SizedBox.shrink();
          return Padding(
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
            child: OutlinedButton.icon(
              key: const ValueKey('tiang-baru'),
              onPressed: _tiangBaru,
              icon: const Icon(Icons.add_location_alt_outlined),
              label: const Text('＋ Tiang tidak ada di daftar'),
            ),
          );
        }
        if (i >= entri.length) return Padding(padding: const EdgeInsets.all(32), child: _kosong(q.isNotEmpty || _saring != _Saring.semua ? 'Tidak ada tiang yang cocok.' : (_penyulangPilih.isEmpty ? 'Belum ada tiang.' : 'Belum ada tiang untuk penyulang ini.')));
        final e = entri[i];
        if (e is TiangDaftar) {
          return Container(
            margin: const EdgeInsets.symmetric(horizontal: 16),
            decoration: const BoxDecoration(color: AppColors.gadingTerang, border: Border.symmetric(vertical: BorderSide(color: AppColors.garisGading))),
            child: BarisJalurTiang(baris: e, onTap: () => _ketukBaris(e)),
          );
        }
        final (k, buka) = e as (KelompokPenyulang, bool);
        return KepalaKelompokDaftar(
          kelompok: k,
          terbuka: buka,
          onToggle: () => setState(() {
            if (buka) {
              _dibuka.remove(k.nama);
              _ditutup.add(k.nama);
            } else {
              _ditutup.remove(k.nama);
              _dibuka.add(k.nama);
            }
          }),
        );
      },
    );
  }

  /// Chip saringan status + Buka semua / Tutup semua (mockup S14, S15). Tampil sebagai item pertama daftar (ikut tergulir, tidak memakan tinggi tetap).
  Widget _barisSaring(Map<_Saring, int> hitung, List<KelompokPenyulang> kel) => SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 4),
        child: Row(children: [
          for (final f in _Saring.values)
            if (f != _Saring.tertahan || (hitung[f] ?? 0) > 0)
              Padding(
                padding: const EdgeInsets.only(right: 6),
                child: ChoiceChip(
                  key: ValueKey('saring-${f.name}'),
                  label: Text('${f.label} (${hitung[f] ?? 0})', style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800)),
                  selected: _saring == f,
                  visualDensity: VisualDensity.compact,
                  onSelected: (_) => setState(() => _saring = f),
                ),
              ),
          TextButton(
            onPressed: () => setState(() {
              _ditutup.clear();
              _dibuka..clear()..addAll([for (final k in kel) k.nama]);
            }),
            child: const Text('Buka semua'),
          ),
          TextButton(
            onPressed: () => setState(() {
              _dibuka.clear();
              _ditutup..clear()..addAll([for (final k in kel) k.nama]);
            }),
            child: const Text('Tutup semua'),
          ),
        ]),
      );

  /// Baris cari + kelompok (satu baris, R4).
  Widget _barisCari() {
    final pilihan = _pilihanPenyulang;
    final ada = _penyulangPilih.isEmpty || pilihan.any((p) => p.nama == _penyulangPilih);
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 2, 16, 4),
      child: Row(children: [
        Expanded(
          flex: 11,
          child: TextField(
            controller: _cari,
            textInputAction: TextInputAction.search,
            decoration: InputDecoration(
              labelText: 'Cari tiang',
              hintText: 'Nomor tiang',
              isDense: true,
              prefixIcon: const Icon(Icons.search_rounded, size: 20),
              suffixIcon: Row(mainAxisSize: MainAxisSize.min, children: [
                if (_kueri.isNotEmpty) IconButton(icon: const Icon(Icons.close_rounded, size: 18), tooltip: 'Hapus pencarian', onPressed: () { _cari.clear(); setState(() => _kueri = ''); }),
                IconButton(
                  key: const ValueKey('pindai'),
                  icon: const Icon(Icons.qr_code_scanner_rounded, size: 20),
                  tooltip: 'Pindai kode tiang',
                  onPressed: () async {
                    final kode = await Navigator.push<String>(context, MaterialPageRoute(builder: (_) => const PindaiTiangScreen()));
                    if (kode == null || kode.isEmpty || !mounted) return;
                    _cari.text = kode;
                    setState(() => _kueri = kode);
                  },
                ),
              ]),
            ),
            onChanged: (v) => setState(() => _kueri = v),
          ),
        ),
        const SizedBox(width: 8),
        Expanded(
          flex: 9,
          child: DropdownButtonFormField<String>(
            key: ValueKey('pny-$_penyulangPilih-${pilihan.length}'),
            initialValue: ada ? _penyulangPilih : '',
            isExpanded: true,
            decoration: const InputDecoration(labelText: 'Penyulang', isDense: true),
            items: [
              if (!_modeLama) DropdownMenuItem(value: '', child: Text('Semua (${_tiangJalur.length} tiang)', overflow: TextOverflow.ellipsis)),
              for (final p in pilihan) DropdownMenuItem(value: p.nama, child: Text(p.jumlah > 0 ? '${p.nama} · ${p.jumlah} tiang' : p.nama, overflow: TextOverflow.ellipsis)),
            ],
            onChanged: (v) => v == null ? null : _pilihPenyulang(v),
          ),
        ),
      ]),
    );
  }

  @override
  Widget build(BuildContext context) {
    final h = _harian;
    // gerbang (K21): header Tier ini belum punya km awal di server = daftar tiang tidak ditampilkan. Bila header itu belum
    // sampai server (km awal masih antre di HP), daftar tetap tampil dengan spanduk (pertanyaan 3, Agent P).
    final hdr = h?.headerTier(widget.tier);
    final gerbang = widget.headerId.isEmpty || (hdr != null && hdr.kmAwal == null);
    final menungguKm = h != null && hdr == null && widget.headerId.isNotEmpty;
    return DefaultTabController(length: 2, child: Scaffold(
      backgroundColor: AppColors.gading,
      body: SafeArea(
        top: false,
        child: HalamanHeaderTetap(
          menempel: true,
          lebarMaks: 680,
          header: HeaderInsJar(
            kicker: 'Inspeksi Jaringan',
            judul: widget.tier.isEmpty ? 'Inspeksi Tiang' : 'Inspeksi Tiang · ${widget.tier}',
            sub: widget.sesi.timNama,
            ikon: Icons.cable,
            aksi: [
              tombolHeaderInsJar(
                _sibukData ? Icons.hourglass_top_rounded : Icons.cloud_download_outlined,
                'Perbarui data tiang',
                _sibukData ? () {} : () => _segarSemua(paksa: true),
              ),
              if (h != null) tombolHeaderInsJar(Icons.assignment_outlined, 'Laporan Inspeksi Jaringan', _bukaLaporan),
              tombolSegarkanHeader(_awal, tip: 'Segarkan', sibuk: _muat),
              tombolHeaderInsJar(Icons.arrow_back_rounded, 'Kembali', () => Navigator.maybePop(context)),
            ],
          ),
          isi: _muat && _daftar == null
              ? const Center(child: SisiLoader())
              : _galat != null && _daftar == null
                  ? Center(child: Padding(padding: const EdgeInsets.all(24), child: Column(mainAxisSize: MainAxisSize.min, children: [
                      Text(_galat!, textAlign: TextAlign.center, style: const TextStyle(color: AppColors.red700, fontWeight: FontWeight.w700)),
                      TextButton(onPressed: _awal, child: const Text('Coba lagi')),
                    ])))
                  : gerbang
                      ? const _GerbangKmAwal()
                      : Column(children: [
                      if (menungguKm) _spanduk(Icons.schedule_send_rounded, 'KM awal menunggu dikirim; data tiang akan menunggu di antrean'),
                      if (_luring) _spanduk(Icons.cloud_off_rounded, 'Tanpa sinyal: memakai data tersimpan di HP'),
                      if (_tertahan.isNotEmpty) _spanduk(Icons.report_gmailerrorred_rounded, '${_tertahan.length} data tiang tertahan di HP', warna: AppColors.red100, ikonWarna: AppColors.red700, aksi: TextButton(onPressed: () => setState(() => _saring = _Saring.tertahan), child: const Text('Lihat'))),
                      if (_antre > 0) _spanduk(Icons.schedule_send_rounded, '$_antre data menunggu dikirim', aksi: TextButton(onPressed: _kirimAntre, child: const Text('Kirim sekarang'))),
                      _barisCari(),
                      const TabBar(tabs: [Tab(text: 'Daftar'), Tab(text: 'Peta')]),
                      Expanded(
                        child: _muatJalur || (_daftar == null && _galat == null)
                            ? const Center(child: SisiLoader())
                            : _daftar == null
                                // gagal memuat jalur: tampilkan galatnya + Coba lagi, bukan loader tanpa akhir
                                ? Center(
                                    child: Padding(
                                      padding: const EdgeInsets.all(24),
                                      child: Column(mainAxisSize: MainAxisSize.min, children: [
                                        Text(_galat ?? 'Daftar tiang belum bisa dimuat.', textAlign: TextAlign.center, style: const TextStyle(color: AppColors.red700, fontWeight: FontWeight.w700)),
                                        const SizedBox(height: 12),
                                        // belum ada penyulang terpilih = daftar penyulang yang gagal: ulangi seluruh pemuatan
                                        OutlinedButton(onPressed: _modeLama && _penyulangPilih.isNotEmpty ? () => _bukaPenyulang(_penyulangPilih) : _awal, child: const Text('Coba lagi')),
                                      ]),
                                    ),
                                  )
                                : TabBarView(children: [
                                    _isiDaftar(_daftar!),
                                    // peta: semua tiang berkoordinat; kelompok terpilih hanya menormalkan pinnya
                                    PetaInspeksiTiang(daftar: _daftar!, idTerpilih: _idTerpilih, kueri: _kueri, onTiang: (t) => _ketuk(t, _penyulangPilih)),
                                  ]),
                      ),
                    ]),
        ),
      ),
    ),
    );
  }

  /// Jumlah tiang per penyulang di jalur (kartu penyulang Laporan Utama: x/n tiang + bilah).
  Map<String, int> get _totalPerPenyulang {
    final m = <String, int>{};
    for (final t in _tiangJalur) {
      for (final p in t.daftarPenyulang) {
        m[p] = (m[p] ?? 0) + 1;
      }
    }
    return m;
  }

  Future<void> _bukaLaporan() async {
    await Navigator.push(context, MaterialPageRoute<void>(builder: (_) => LaporanUtamaScreen(sesi: widget.sesi, api: _api, totalTiang: _totalPerPenyulang)));
    unawaited(_segarkanHarian());
  }

  Widget _spanduk(IconData ikon, String teks, {Widget? aksi, Color warna = AppColors.accent100, Color ikonWarna = AppColors.emasTeks}) => Container(
        margin: const EdgeInsets.fromLTRB(16, 2, 16, 4),
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        decoration: BoxDecoration(color: warna, borderRadius: BorderRadius.circular(12)),
        child: Row(children: [
          Icon(ikon, color: ikonWarna, size: 20),
          const SizedBox(width: 8),
          Expanded(child: Text(teks, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 12))),
          if (aksi != null) aksi,
        ]),
      );
}

/// Saringan status daftar tiang.
enum _Saring {
  semua('Semua'),
  belum('Belum diinspeksi'),
  sudah('Sudah'),
  verifikasi('Perlu verifikasi'),
  tertahan('Tertahan di HP');

  const _Saring(this.label);
  final String label;

  bool lolos(TiangDaftar b) => switch (this) {
        semua => true,
        belum => !b.hasil.dihitung,
        sudah => b.hasil.dihitung,
        verifikasi => b.tiang.status != 'TERVERIFIKASI',
        tertahan => b.tanda == 'Tertahan di HP',
      };
}

class _Pilih {
  const _Pilih(this.penyulang, {this.tidakDitemukan = false});
  final String penyulang;
  final bool tidakDitemukan;
}

/// Gerbang: Tier ini belum punya km awal di kartu utama Inspeksi Jaringan.
class _GerbangKmAwal extends StatelessWidget {
  const _GerbangKmAwal();

  @override
  Widget build(BuildContext context) => Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            const Text('KM awal belum diisi', textAlign: TextAlign.center, style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: AppColors.brand950)),
            const SizedBox(height: 8),
            const Text('Isi KM awal di kartu utama Inspeksi Jaringan dulu.', textAlign: TextAlign.center, style: TextStyle(color: AppColors.neutral500, fontWeight: FontWeight.w700)),
            const SizedBox(height: 16),
            FilledButton(onPressed: () => Navigator.maybePop(context), child: const Text('Kembali')),
          ]),
        ),
      );
}

class _LembarTiang extends StatefulWidget {
  const _LembarTiang({required this.tiang, required this.harian, required this.tier, this.penyulang = ''});
  final String penyulang;

  /// Tier aktif (dipilih di form km): menentukan isi lembar; tidak ditanyakan lagi di sini.
  final String tier;
  final Tiang tiang;
  final RingkasanHarian? harian;

  @override
  State<_LembarTiang> createState() => _LembarTiangState();
}

class _LembarTiangState extends State<_LembarTiang> {
  String _penyulang = '';

  List<String> get _daftar => widget.tiang.sirkuit.map((s) => s.teks('penyulang')).where((s) => s.isNotEmpty).toSet().toList();

  @override
  void initState() {
    super.initState();
    if (_daftar.length == 1) {
      _penyulang = _daftar.first;
    } else if (_daftar.contains(widget.penyulang)) {
      _penyulang = widget.penyulang;
    }
  }

  /// Tier ditutup (km akhir diisi) = terkunci untuk semua penyulang.
  bool get _terkunci => !Env.isStaging && (widget.harian?.tierDitutup(widget.tier) ?? false);

  @override
  Widget build(BuildContext context) {
    final t = widget.tiang;
    final tier2 = widget.tier == 'Tier 2';
    final tersimpan = _penyulang.isEmpty ? null : widget.harian?.tiangTersimpan(t.id, _penyulang, tier2 ? '2' : '1');
    final kunci = _terkunci;
    return Padding(
      padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.viewInsetsOf(context).bottom),
      child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text(t.nomorTiang.isNotEmpty ? t.nomorTiang : t.nama, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: AppColors.brand950)),
        const SizedBox(height: 10),
        if (_daftar.isEmpty) ...[
          // 6 Des 2026: tiang tanpa data awal tetap bisa dibuka; Tier 1 mewajibkan Data Tiang diisi dulu di layar inspeksi, Tier 2 langsung diisi
          Text(
            tier2
                ? 'Tiang ini belum punya data awal. Tier 2 bisa langsung diisi; pilih penyulang di layar berikutnya.'
                : 'Tiang ini belum punya data awal. Di layar inspeksi, isi Data Tiang dulu; Data Inspeksi terbuka setelah Data Tiang terisi.',
            style: const TextStyle(color: AppColors.neutral700, fontWeight: FontWeight.w700, fontSize: 12.5),
          ),
          const SizedBox(height: 12),
          FilledButton.icon(
            key: const ValueKey('masuk-tanpa-data-awal'),
            onPressed: kunci ? null : () => Navigator.pop(context, _Pilih('')),
            icon: Icon(kunci ? Icons.lock_outline_rounded : tier2 ? Icons.thermostat_rounded : Icons.edit_note_rounded),
            label: Text(kunci ? '${widget.tier} ditutup (km akhir diisi)' : tier2 ? namaTierKm(widget.tier) : 'Masuk · isi Data Tiang dulu'),
            style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50), backgroundColor: AppColors.brand700),
          ),
        ] else ...[
          const Text('Penyulang yang diinspeksi', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12.5)),
          const SizedBox(height: 6),
          Wrap(spacing: 8, children: [
            for (final p in _daftar) ChoiceChip(label: Text(p), selected: _penyulang == p, onSelected: (_) => setState(() => _penyulang = p)),
          ]),
          const SizedBox(height: 14),
          FilledButton.icon(
            onPressed: _penyulang.isEmpty || kunci ? null : () => Navigator.pop(context, _Pilih(_penyulang)),
            icon: Icon(kunci ? Icons.lock_outline_rounded : tier2 ? Icons.thermostat_rounded : Icons.fact_check_outlined),
            label: Text(kunci
                ? '${widget.tier} ditutup (km akhir diisi)'
                : tersimpan != null
                    ? '${widget.tier} · tersimpan, ketuk untuk mengubah'
                    : namaTierKm(widget.tier)),
            style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50), backgroundColor: AppColors.brand700),
          ),
          if (!tier2) ...[
            const SizedBox(height: 8),
            OutlinedButton.icon(
              onPressed: _penyulang.isEmpty || kunci ? null : () => Navigator.pop(context, _Pilih(_penyulang, tidakDitemukan: true)),
              icon: const Icon(Icons.not_listed_location_outlined),
              label: const Text('Tiang tidak ditemukan'),
            ),
          ],
        ],
      ]),
    );
  }
}
