import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../core/api_client.dart';
import '../../core/deps.dart';
import '../../core/kode_error.dart';
import '../../core/sesi.dart';
import '../../theme/app_colors.dart';
import '../../widgets/sisi_loader.dart';
import '../../widgets/sisi_widgets.dart';
import 'draf_tiang.dart';
import 'draf_ui.dart';
import 'peta_data_awal.dart';
import 'tiang_form_screen.dart';
import 'tiang_model.dart';
import 'tiang_repository.dart';

/// Data Awal Tiang (menu OPS_TIANG_DATA_AWAL, petugas inspeksi jaringan): cari tiang, isi form yang sama dengan verifikasi, kirim. Tiang
/// menunggu verifikasi admin; sesudah itu terkunci dan tidak bisa diubah petugas. Tiang yang belum ada di GIS ditambah lewat "Tiang Baru".
class TiangDataAwalScreen extends StatefulWidget {
  const TiangDataAwalScreen({super.key, required this.deps, required this.sesi, this.repo});
  final Deps? deps;
  final Sesi sesi;
  final TiangRepository? repo; // uji tanpa server

  @override
  State<TiangDataAwalScreen> createState() => _TiangDataAwalScreenState();
}

class _TiangDataAwalScreenState extends State<TiangDataAwalScreen> {
  late final TiangRepository _repo = widget.repo ?? TiangRepository(widget.deps!.tiangApi, draf: widget.deps!.drafTiang);
  PilihanTiang? _pilihan;
  List<Tiang> _tiang = const [];

  /// Draf data awal di HP yang belum diterima server (belum terkirim / ditolak): tetap terlihat, bisa dikirim ulang, diperbaiki, atau dihapus.
  List<Tiang> _draf = const [];
  bool _muat = true;
  String? _galat;
  String _cari = '';

  bool get _bolehKirim => TiangRepository.bolehKirimAwal(widget.sesi);

  @override
  void initState() {
    super.initState();
    _repo.draf.addListener(_drafBerubah);
    _awal();
  }

  @override
  void dispose() {
    _repo.draf.removeListener(_drafBerubah);
    super.dispose();
  }

  void _drafBerubah() {
    if (mounted) setState(() => _draf = [for (final x in _repo.draf.drafAwal(widget.sesi.userId)) Tiang(x)]);
  }

  Future<void> _awal() async {
    unawaited(_repo.panaskan(widget.sesi)); // tiket API siap sebelum ketukan pertama
    await _repo.draf.daftar(widget.sesi.userId);
    _drafBerubah();
    final l = await _repo.pilihanLokal(widget.sesi, petugas: true);
    final lokal = await _repo.dataAwalSemuaLokal(widget.sesi);
    if (mounted && (l != null || lokal != null)) {
      setState(() {
        _pilihan = l ?? _pilihan;
        if (lokal != null) _tiang = lokal;
      });
    }
    await _segarkan();
  }

  /// [pilihan] = unduh ulang pilihan isian (konstruksi, penyulang, ...); selain itu hanya memuat ulang daftar tiang.
  Future<void> _segarkan({bool pilihan = true}) async {
    setState(() {
      _muat = true;
      _galat = null;
    });
    try {
      final p = pilihan || _pilihan == null ? await _repo.pilihan(widget.sesi, petugas: true) : _pilihan!;
      final t = await _repo.dataAwalSemua(widget.sesi);
      if (mounted) {
        setState(() {
          _pilihan = p;
          _tiang = t;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _galat = e is ApiException ? KodeError.pesan(e.kode) : 'Tidak bisa terhubung ke server.');
    }
    if (mounted) setState(() => _muat = false);
  }

  /// Pencarian di HP (seluruh tiang sudah dimuat): nomor / nama memuat teks yang diketik.
  List<Tiang> get _tersaring {
    final c = _cari.trim().toLowerCase();
    if (c.isEmpty) return _tiang;
    return [for (final t in _tiang) if (t.nama.toLowerCase().contains(c) || t.nomorTiang.toLowerCase().contains(c)) t];
  }

  Future<void> _tindakDraf(Tiang t) async {
    final uid = widget.sesi.userId;
    final pilih = await tampilTindakDraf(context,
        nama: _judul(t), perluDiperbaiki: t.draf == 'perluDiperbaiki', pesan: _repo.draf.pesan(uid, t.id), galat: _repo.draf.galat(uid, t.id));
    if (!mounted || pilih == null) return;
    switch (pilih) {
      case TindakDraf.perbaiki:
        return _buka(t, tanpaDraf: true);
      case TindakDraf.kirimUlang:
        final h = await denganPemuat(context, () => _repo.draf.kirim(widget.sesi, t.id));
        if (!mounted) return;
        tampilPesan(context, switch (h) { Terkirim() => 'Data awal terkirim. Menunggu verifikasi admin.', Ditolak(:final pesan) => pesan, BelumTerkirim(:final pesan) => pesan });
        if (h is Terkirim) unawaited(_segarkan(pilihan: false));
      case TindakDraf.hapus:
        if (!await konfirmasiHapusDraf(context, _judul(t)) || !mounted) return;
        await _repo.draf.hapus(widget.sesi, t.id);
    }
  }

  Future<void> _buka(Tiang? t, {bool tanpaDraf = false}) async {
    final p = _pilihan;
    if (p == null) return;
    if (t != null && t.terkunci) {
      tampilPesan(context, 'Tiang ini sudah terverifikasi. Hanya admin yang bisa mengubahnya.');
      return;
    }
    if (!_bolehKirim) {
      tampilPesan(context, 'Akun ini hanya bisa melihat, tidak bisa mengirim data awal.');
      return;
    }
    if (t != null && t.draf.isNotEmpty && !tanpaDraf) return _tindakDraf(t);
    final uid = widget.sesi.userId;
    final daftar = _tiang;
    // Layar form langsung terbuka (pemuat di dalamnya): dulu ketukan menunggu getTiangDataAwal selesai dulu baru berpindah layar,
    // jadi terasa tidak merespons 3-5 detik.
    final hasil = await Navigator.push<HasilKirim>(
      context,
      MaterialPageRoute(
          builder: (_) => _MuatFormTiang(
              muat: t != null && t.draf.isEmpty ? () async => await _repo.tiangLengkap(widget.sesi, t.id) ?? t : null,
              bangun: (lengkap) => TiangFormScreen(
                  sesi: widget.sesi,
                  repo: _repo,
                  pilihan: p,
                  kode: '',
                  tiang: lengkap ?? t,
                  daftar: daftar,
                  modePetugas: true,
                  fotoAntre: t == null ? const {} : _repo.draf.foto(uid, t.id),
                  galatAwal: t == null ? const [] : _repo.draf.galat(uid, t.id)))),
    );
    if (!mounted || hasil == null) return;
    tampilPesan(context, hasil is Terkirim ? 'Data awal terkirim. Menunggu verifikasi admin.' : 'Data awal tersimpan di HP dan dikirim saat ada sinyal.');
    unawaited(_segarkan(pilihan: false));
  }

  static String _judul(Tiang t) => t.nomorTiang.isNotEmpty
      ? t.nomorTiang
      : t.nama.isNotEmpty
          ? t.nama
          : DrafTiang.sementara(t.id) || t.id.startsWith('BARU-')
              ? 'Tiang baru${KategoriTiang.dariKode(t.teks('kategoriTiang')) == null ? '' : ' · ${KategoriTiang.dariKode(t.teks('kategoriTiang'))!.label}'}'
              : t.id;

  @override
  Widget build(BuildContext context) => DefaultTabController(
        length: 2,
        child: Scaffold(
          appBar: AppBar(
            title: const Text('Data Awal Tiang'),
            actions: [
              IconButton(
                  tooltip: 'Muat Ulang',
                  onPressed: _muat ? null : _segarkan,
                  icon: _muat ? const SizedBox(width: 22, height: 22, child: SisiLoader(ukuran: 22)) : const Icon(Icons.refresh_rounded)),
            ],
            // v1.0.93: tulisan tab kurang terbaca di atas header hijau → warna teks & garis bawah dibuat tegas
            bottom: const TabBar(
              labelColor: Colors.white,
              unselectedLabelColor: Colors.white70,
              indicatorColor: AppColors.plnYellow,
              indicatorWeight: 3,
              dividerColor: Colors.transparent,
              labelStyle: TextStyle(fontSize: 14, fontWeight: FontWeight.w800),
              unselectedLabelStyle: TextStyle(fontSize: 14, fontWeight: FontWeight.w700),
              tabs: [Tab(text: 'Daftar'), Tab(text: 'Peta')],
            ),
          ),
          floatingActionButton: _pilihan == null || !_bolehKirim
              ? null
              : FloatingActionButton.extended(onPressed: () => _buka(null), icon: const Icon(Icons.add_location_alt_outlined), label: const Text('Tiang Baru')),
          body: _pilihan == null
              ? (_muat
                  ? const SisiLoading(pesan: 'Memuat data tiang')
                  : SisiKosong(judul: 'Belum Bisa Memuat', pesan: _galat ?? 'Coba lagi.', ikon: Icons.cloud_off_outlined))
              : TabBarView(physics: const NeverScrollableScrollPhysics(), children: [_tabDaftar(), PetaDataAwal(tiang: _tiang, onPilih: _buka)]),
        ),
      );

  Widget _tabDaftar() {
    final tersaring = _tersaring;
    final cari = _cari.trim().isNotEmpty;
    final kelompok = <String, List<Tiang>>{};
    for (final t in tersaring) {
      kelompok.putIfAbsent(kelompokTiang(t.nama), () => []).add(t);
    }
    final kunci = kelompok.keys.toList()..sort((a, b) => a == 'LAINNYA' ? 1 : (b == 'LAINNYA' ? -1 : a.compareTo(b)));
    // v1.0.93 (permintaan Ketua): kotak cari/filter TIDAK ikut tergulir — dibekukan di atas daftar.
    return Column(children: [
      Padding(
        padding: const EdgeInsets.fromLTRB(12, 12, 12, 6),
        child: TextField(
          onChanged: (v) => setState(() => _cari = v),
          decoration: const InputDecoration(hintText: 'Cari nomor tiang, mis. PLS0001', prefixIcon: Icon(Icons.search_rounded), isDense: true),
        ),
      ),
      Expanded(child: ListView(padding: const EdgeInsets.fromLTRB(12, 6, 12, 96), children: [
      if (_draf.isNotEmpty) ...[
        Text('Draf belum diterima server (${_draf.length})', style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.brand950)),
        const SizedBox(height: 8),
        for (final t in _draf) Padding(padding: const EdgeInsets.only(bottom: 8), child: _BarisTiang(t: t, onTap: () => _buka(t))),
        const SizedBox(height: 8),
      ],
      if (_galat != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(_galat!, style: const TextStyle(color: AppColors.red700, fontWeight: FontWeight.w700))),
      if (_tiang.isEmpty && _muat)
        const Padding(padding: EdgeInsets.all(24), child: Center(child: SisiLoader(ukuran: 36)))
      else if (tersaring.isEmpty)
        const SisiKosong(judul: 'Tiang Tidak Ditemukan', pesan: 'Cari dengan nomor lain, atau tambah lewat Tiang Baru.', ikon: Icons.cell_tower_outlined)
      else
        for (final k in kunci) _KelompokTiang(key: ValueKey('kelompok|$k|$cari'), kunci: k, tiang: kelompok[k]!, terbuka: cari && kunci.length <= 3, onTap: _buka),
      ])),
    ]);
  }
}

/// Satu kelompok tiang (3 huruf pertama nama). Isi baru dibangun saat dibuka, dan bertahap supaya kelompok besar tetap ringan.
class _KelompokTiang extends StatefulWidget {
  const _KelompokTiang({super.key, required this.kunci, required this.tiang, required this.terbuka, required this.onTap});
  final String kunci;
  final List<Tiang> tiang;
  final bool terbuka;
  final void Function(Tiang t) onTap;

  @override
  State<_KelompokTiang> createState() => _KelompokTiangState();
}

class _KelompokTiangState extends State<_KelompokTiang> {
  static const _langkah = 100;
  int _tampil = _langkah;

  @override
  Widget build(BuildContext context) {
    final t = widget.tiang;
    final verif = t.where((x) => x.terkunci).length, menunggu = t.where((x) => x.dataAwal).length;
    final ringkas = [if (verif > 0) '$verif terverifikasi', if (menunggu > 0) '$menunggu menunggu', if (t.length - verif - menunggu > 0) '${t.length - verif - menunggu} belum diisi'].join(' · ');
    final batas = math.min(_tampil, t.length);
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Material(
        color: Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12), side: const BorderSide(color: AppColors.neutral150)),
        clipBehavior: Clip.antiAlias,
        child: ExpansionTile(
          initiallyExpanded: widget.terbuka,
          shape: const Border(),
          collapsedShape: const Border(),
          title: Text('${widget.kunci} · ${t.length} tiang', style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.brand950)),
          subtitle: Text(ringkas, style: const TextStyle(fontSize: 12.5)),
          childrenPadding: const EdgeInsets.fromLTRB(8, 0, 8, 8),
          children: [
            for (final x in t.take(batas)) Padding(padding: const EdgeInsets.only(bottom: 8), child: _BarisTiang(t: x, onTap: () => widget.onTap(x))),
            if (batas < t.length) TextButton(onPressed: () => setState(() => _tampil += _langkah), child: Text('Tampilkan lebih banyak (${t.length - batas})')),
          ],
        ),
      ),
    );
  }
}

class _BarisTiang extends StatelessWidget {
  const _BarisTiang({required this.t, required this.onTap});
  final Tiang t;
  final VoidCallback onTap;

  static String _label(Tiang t) => switch (t.draf) {
        'perluDiperbaiki' => 'Ditolak server, ketuk untuk memperbaiki',
        'belumTerkirim' => 'Belum terkirim, dikirim otomatis saat ada sinyal',
        _ => t.terkunci ? 'Terverifikasi' : (t.dataAwal ? 'Menunggu verifikasi' : 'Belum diisi'),
      };

  @override
  Widget build(BuildContext context) => Material(
        color: Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12), side: const BorderSide(color: AppColors.neutral150)),
        child: ListTile(
          onTap: onTap,
          title: Text(_TiangDataAwalScreenState._judul(t), style: TextStyle(fontWeight: FontWeight.w800, color: t.draf == 'perluDiperbaiki' ? AppColors.red700 : null)),
          subtitle: Text([if (t.nomorTiang.isNotEmpty && t.nama.isNotEmpty) t.nama, _label(t)].join(' · ')),
          trailing: Icon(t.terkunci ? Icons.lock_outline_rounded : Icons.chevron_right_rounded, color: AppColors.neutral400),
        ),
      );
}

/// Layar pembuka form tiang: tampil seketika dengan pemuat, memuat data tiang lengkap (sirkuit ikut) di dalamnya, lalu menampilkan form.
/// [muat] null = tidak perlu memuat (tiang baru / draf). Gagal memuat = layar ditutup dengan pesan.
class _MuatFormTiang extends StatefulWidget {
  const _MuatFormTiang({required this.muat, required this.bangun});
  final Future<Tiang?> Function()? muat;
  final Widget Function(Tiang? lengkap) bangun;

  @override
  State<_MuatFormTiang> createState() => _MuatFormTiangState();
}

class _MuatFormTiangState extends State<_MuatFormTiang> {
  Tiang? _lengkap;
  bool _siap = false;

  @override
  void initState() {
    super.initState();
    final m = widget.muat;
    if (m == null) {
      _siap = true;
    } else {
      unawaited(_ambil(m));
    }
  }

  Future<void> _ambil(Future<Tiang?> Function() m) async {
    try {
      final t = await m();
      if (mounted) {
        setState(() {
          _lengkap = t;
          _siap = true;
        });
      }
    } catch (e) {
      if (!mounted) return;
      final pesan = e is ApiException ? KodeError.pesan(e.kode) : 'Tidak bisa memuat data tiang. Periksa sinyal lalu coba lagi.';
      Navigator.pop(context);
      tampilPesan(context, pesan);
    }
  }

  @override
  Widget build(BuildContext context) => _siap
      ? widget.bangun(_lengkap)
      : Scaffold(
          appBar: AppBar(title: const Text('Memuat data tiang')),
          body: const Center(child: SisiLoader(ukuran: 40)),
        );
}
