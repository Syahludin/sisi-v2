import 'dart:async';

import 'package:flutter/material.dart';
import 'package:latlong2/latlong.dart';

import '../../core/gps.dart';
import '../../core/sesi.dart';
import '../../theme/app_colors.dart';
import '../hartek/hartek_gaya.dart';
import '../insjar/insjar_form.dart';
import '../insjar/temuan_admin_antre.dart';
import '../tiang/pilih_titik_peta.dart';
import '../../widgets/refresh_sisi.dart';
import 'c4a_model.dart';
import 'c4a_pilih_tiang.dart';
import 'c4a_radius.dart';
import 'c4a_selesai_screen.dart';
import 'c4a_titik_form.dart';

/// Kategori UIW di ringkasan (urutan tampil).
const kategoriC4A = ['Komponen', 'Peralatan', 'Pohon'];

/// C4A: temuan baru untuk laporan [l]; [tiang] terisi = temuan ditautkan ke tiang hasil langkah 1–2 mockup.
typedef CatatTemuanC4A = Future<void> Function(LaporanC4A l, {TiangDekat? tiang});

/// C4A (permintaan Master Guswan 15 Nov 2026; tampilan disamakan dengan mockup v25 "inspeksi-tiang-tim-dan-c4a-hp"):
/// ringkasan HARI INI + 3 kategori UIW + baris "Laporan sebelumnya", spanduk laporan terbuka, Buat Laporan (halaman
/// penuh), kartu laporan aktif dengan daftar temuan, alur Tambah Temuan 3 langkah (pilih tiang radius 70 m -> cek tiang
/// -> isi temuan), Titik Akhir halaman penuh, layar "C4A selesai", lalu riwayat gaya mockup.
/// Semua tersimpan di HP dulu lalu dikirim di latar (AntreanTemuanAdmin), jadi tetap jalan saat offline.
class LaporanC4ATab extends StatefulWidget {
  const LaporanC4ATab({
    super.key,
    required this.sesi,
    required this.antre,
    required this.master,
    required this.hariIni,
    required this.temuanHariIni,
    required this.onTambahTemuan,
    this.onLihatLaporan,
    this.onLihatKategori,
    this.onRefresh,
    this.ambilGps,
    this.pilihPeta,
    this.pilihTiang,
    this.onHapusTemuan,
  });

  final Sesi sesi;
  final AntreanTemuanAdmin antre;
  final MasterInsJar? master;

  /// Tanggal WIB hari ini (yyyy-MM-dd).
  final String hariIni;

  /// Temuan C4A hari ini (daftar HP), untuk ringkasan.
  final List<Map<String, dynamic>> temuanHariIni;
  final CatatTemuanC4A onTambahTemuan;

  /// Ketuk kartu riwayat = daftar temuan laporan itu.
  final void Function(LaporanC4A laporan)? onLihatLaporan;

  /// Ketuk angka ringkasan = daftar temuan C4A hari ini pada kategori itu (Komponen / Peralatan / Pohon).
  final void Function(String kategori)? onLihatKategori;

  /// Tarik layar: unduh ulang temuan + riwayat dari server.
  final Future<void> Function()? onRefresh;

  /// Diganti di tes; bawaan = GPS HP / layar pilih titik di peta.
  final Future<TitikC4A?> Function()? ambilGps;
  final Future<TitikC4A?> Function(BuildContext context, TitikC4A? awal)? pilihPeta;

  /// Langkah 1–2 mockup (pilih tiang radius 70 m + cek tiang). Null = temuan langsung tanpa tiang (dipakai tes lama).
  final Future<PilihanTiangC4A?> Function(BuildContext context, LaporanC4A laporan, TitikC4A titikAwal)? pilihTiang;

  /// Mockup layar 3: hapus temuan yang DIINPUT di laporan ini (yang belum terkirim; sisanya ditolak layar).
  final void Function(Map<String, dynamic> temuan)? onHapusTemuan;

  @override
  State<LaporanC4ATab> createState() => _LaporanC4ATabState();
}

class _LaporanC4ATabState extends State<LaporanC4ATab> {
  LaporanC4A? _aktif;
  List<LaporanC4A> _riwayat = const [];
  bool _dibaca = false;
  bool _sibuk = false;

  @override
  void initState() {
    super.initState();
    widget.antre.addListener(_baca);
    _baca();
  }

  @override
  void dispose() {
    widget.antre.removeListener(_baca);
    super.dispose();
  }

  void _baca() {
    final u = widget.sesi.userId;
    unawaited(Future.wait([widget.antre.laporanAktif(u, widget.hariIni), widget.antre.riwayat(u, widget.hariIni)]).then((r) {
      if (mounted) {
        setState(() {
          _aktif = r[0] as LaporanC4A?;
          _riwayat = r[1] as List<LaporanC4A>;
          _dibaca = true;
        });
      }
    }));
  }

  int _jumlahTemuan(LaporanC4A l) {
    final n = _temuanLaporan(l).length;
    return n > l.jumlahTemuan ? n : l.jumlahTemuan;
  }

  /// Temuan HP milik laporan [l] (mockup "TEMUAN DALAM LAPORAN INI").
  List<Map<String, dynamic>> _temuanLaporan(LaporanC4A l) =>
      [for (final t in widget.temuanHariIni) if ('${t['c4aId'] ?? ''}' == l.c4aId) t];

  Map<String, int> get _ringkas {
    final n = {for (final k in kategoriC4A) k: 0};
    final peta = widget.master?.kategoriUiw ?? const <String, String>{};
    for (final t in widget.temuanHariIni) {
      final k = (peta['${t['jenisTemuanId'] ?? ''}'.trim()] ?? '').trim().toLowerCase();
      for (final nama in n.keys) {
        if (nama.toLowerCase() == k) n[nama] = n[nama]! + 1;
      }
    }
    return n;
  }

  Future<TitikC4A?> _gps() async {
    if (widget.ambilGps != null) return widget.ambilGps!();
    final galat = await Gps.siapkan();
    if (galat != null) {
      _pesan(galat);
      return null;
    }
    final p = await Gps.sampelPertama();
    if (p == null) _pesan('GPS belum mendapat titik. Coba lagi atau pilih di peta.');
    return p == null ? null : (lat: p.latitude, lng: p.longitude);
  }

  Future<TitikC4A?> _peta(TitikC4A? awal) async {
    if (widget.pilihPeta != null) return widget.pilihPeta!(context, awal);
    final p = await Navigator.push<LatLng>(
        context, MaterialPageRoute(builder: (_) => PilihTitikPetaScreen(awal: awal == null ? null : LatLng(awal.lat, awal.lng))));
    return p == null ? null : (lat: p.latitude, lng: p.longitude);
  }

  void _pesan(String p) {
    if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(p)));
  }

  Future<void> _buat() async {
    final m = widget.master;
    if (m == null) {
      _pesan('Butuh sinyal sekali untuk memuat daftar penyulang.');
      return;
    }
    final aktif = _aktif;
    final hasil = await Navigator.push<HasilTitikC4A>(
      context,
      MaterialPageRoute(
        builder: (_) => TitikC4AFormScreen(
          judul: 'Buat Laporan',
          sub: 'Pilih 1 penyulang + 1 section, lalu titik awal',
          labelTitik: 'Titik awal *',
          tombol: 'Simpan & Mulai C4A',
          master: m,
          gps: _gps,
          peta: _peta,
          banner: aktif == null ? null : _bannerTerbuka(aktif),
        ),
      ),
    );
    if (hasil == null || !mounted) return;
    final l = LaporanC4A(
        c4aId: buatUniqueIdC4a(),
        tanggal: widget.hariIni,
        penyulang: hasil.penyulang,
        section: hasil.section,
        latAwal: hasil.titik.lat,
        lngAwal: hasil.titik.lng,
        sumberAwal: hasil.sumber);
    await widget.antre.bukaLaporan(widget.sesi, l);
    if (mounted) setState(() => _aktif = l);
    unawaited(widget.antre.kirim(widget.sesi));
  }

  Future<void> _tambah(LaporanC4A l) async {
    if (_sibuk) return;
    setState(() => _sibuk = true);
    try {
      TiangDekat? tiang;
      final pilih = widget.pilihTiang;
      if (pilih != null) {
        final p = await pilih(context, l, (lat: l.latAwal, lng: l.lngAwal));
        if (!mounted || p == null) return; // dibatalkan pegawai
        tiang = p.tiang;
      }
      await widget.onTambahTemuan(l, tiang: tiang);
    } finally {
      if (mounted) setState(() => _sibuk = false);
    }
  }

  Future<void> _tutup(LaporanC4A l) async {
    final hasil = await Navigator.push<HasilTitikC4A>(
      context,
      MaterialPageRoute(
        builder: (_) => TitikC4AFormScreen(
          judul: 'Titik Akhir',
          sub: 'Selesai C4A · jarak dihitung server',
          labelTitik: 'Titik akhir *',
          tombol: 'Tutup Laporan C4A',
          gps: _gps,
          peta: _peta,
          keterangan: 'Jarak (kms) dihitung server menurut jarak jalan titik awal → titik akhir, lalu laporan + temuan dikirim ke file UIW.',
        ),
      ),
    );
    if (hasil == null || !mounted) return;
    final temuan = _temuanLaporan(l);
    final tertaut = temuan.where((t) => '${t['nomorTiang'] ?? ''}'.trim().isNotEmpty).length;
    final jumlah = _jumlahTemuan(l);
    await widget.antre.tutupLaporan(widget.sesi, l, hasil.titik.lat, hasil.titik.lng, hasil.sumber);
    if (mounted) setState(() => _aktif = null);
    _baca();
    unawaited(widget.antre.kirim(widget.sesi));
    if (!mounted) return;
    await Navigator.push<void>(
      context,
      MaterialPageRoute(
        builder: (_) => SelesaiC4AScreen(
          laporan: l.selesai(hasil.titik.lat, hasil.titik.lng),
          jumlahTemuan: jumlah,
          tertautTiang: tertaut,
          tanpaTiang: temuan.length - tertaut,
        ),
      ),
    );
  }

  Widget _bannerTerbuka(LaporanC4A l) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        decoration: BoxDecoration(
          color: AppColors.brand100,
          borderRadius: BorderRadius.circular(13),
          border: Border.all(color: HartekGaya.garis),
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('Laporan C4A terbuka', style: TextStyle(fontWeight: FontWeight.w900, color: AppColors.brand950)),
          Text('${l.penyulang} · ${l.section} · ${_jumlahTemuan(l)} temuan. Tutup laporan ini sebelum membuat yang baru.',
              style: HartekGaya.sekunder),
        ]),
      );

  @override
  Widget build(BuildContext context) {
    final r = _ringkas;
    final boleh = widget.sesi.bisaUbah(AntreanTemuanAdmin.menu);
    final l = _aktif;
    final jumlahLaporanHariIni = _riwayat.length + (l == null ? 0 : 1);
    final totalKm = _riwayat.fold<double>(0, (a, x) => a + (x.jarakKm ?? 0));
    final totalTemuanLalu = _riwayat.fold<int>(0, (a, x) => a + _jumlahTemuan(x));
    final isi = ListView(physics: const AlwaysScrollableScrollPhysics(), padding: const EdgeInsets.fromLTRB(16, 16, 16, 120), children: [
      // mockup layar 1: header menyebut tanggal + nama pegawai pelaksana C4A
      Padding(
        padding: const EdgeInsets.only(bottom: 8),
        child: Text('${widget.sesi.nama} (pegawai)', style: HartekGaya.sekunder),
      ),
      Row(children: [
        Expanded(child: _kotakRingkas('Hari ini', jumlahLaporanHariIni, null)),
        for (final k in kategoriC4A) ...[const SizedBox(width: 8), Expanded(child: _kotakRingkas(k, r[k]!, k))],
      ]),
      if (_riwayat.isNotEmpty) ...[
        const SizedBox(height: 10),
        Text(
            'Laporan sebelumnya · ${_riwayat.length} laporan · ${totalKm.toStringAsFixed(1).replaceAll('.', ',')} kms · $totalTemuanLalu temuan',
            style: HartekGaya.sekunder),
      ],
      const SizedBox(height: 18),
      if (!_dibaca)
        const SizedBox.shrink()
      else if (l == null)
        KartuHartek(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const Text('Belum ada laporan terbuka', style: HartekGaya.judulSeksi),
            const SizedBox(height: 6),
            const Text('Buat laporan C4A untuk 1 penyulang + 1 section, ambil titik awal, lalu tambah temuan.', style: HartekGaya.sekunder),
            const SizedBox(height: 14),
            FilledButton.icon(
                key: const ValueKey('c4a-buat'),
                style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50)),
                onPressed: boleh ? () => unawaited(_buat()) : null,
                icon: const Icon(Icons.flag_rounded),
                label: const Text('Buat Laporan C4A')),
          ]),
        )
      else
        KartuHartek(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            InkWell(
              key: const ValueKey('c4a-aktif-detail'),
              borderRadius: BorderRadius.circular(10),
              onTap: widget.onLihatLaporan == null ? null : () => widget.onLihatLaporan!(l),
              child: Row(children: [
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(l.kodeC4a.isEmpty ? 'Laporan C4A' : l.kodeC4a, style: HartekGaya.kode),
                    const SizedBox(height: 4),
                    Text(l.penyulang, style: HartekGaya.judulSeksi),
                    Text(l.section, style: HartekGaya.sekunder),
                    Text('Titik awal ${l.latAwal.toStringAsFixed(5)}, ${l.lngAwal.toStringAsFixed(5)} · ${l.sumberAwal}',
                        style: HartekGaya.sekunder),
                  ]),
                ),
                const Icon(Icons.chevron_right_rounded, color: HartekGaya.redup),
              ]),
            ),
            const SizedBox(height: 12),
            const Text('TEMUAN DALAM LAPORAN INI', style: HartekGaya.kode),
            const SizedBox(height: 4),
            if (_temuanLaporan(l).isEmpty)
              Text('Belum ada temuan.', style: HartekGaya.sekunder)
            else
              for (final t in _temuanLaporan(l).take(6)) _barisTemuan(t),
            const SizedBox(height: 14),
            FilledButton.icon(
                key: const ValueKey('c4a-tambah-temuan'),
                onPressed: boleh && !_sibuk ? () => unawaited(_tambah(l)) : null,
                icon: const Icon(Icons.add_rounded),
                label: const Text('Tambah Temuan')),
            const SizedBox(height: 8),
            OutlinedButton.icon(
                key: const ValueKey('c4a-titik-akhir'),
                onPressed: boleh ? () => unawaited(_tutup(l)) : null,
                icon: const Icon(Icons.outlined_flag_rounded),
                label: const Text('Selesai C4A — Ambil Titik Akhir')),
          ]),
        ),
      if (_riwayat.isNotEmpty) ...[
        const SizedBox(height: 18),
        const Text('Laporan selesai hari ini', style: HartekGaya.judulSeksi),
        for (final x in _riwayat) _kartuRiwayat(x),
      ],
    ]);
    final tarik = widget.onRefresh;
    return tarik == null ? isi : RefreshSisi(onRefresh: tarik, child: isi);
  }

  /// Satu baris temuan laporan aktif (mockup layar 3): jenis · kode · jumlah, tombol hapus bila diizinkan.
  Widget _barisTemuan(Map<String, dynamic> t) {
    final kode = '${t['kodeTemuan'] ?? ''}'.trim();
    final jumlah = t['jumlah'] == null ? '' : ' · ${t['jumlah']} ${t['satuan'] ?? ''}'.trimRight();
    final id = '${t['temuanId'] ?? ''}';
    return Padding(
      padding: const EdgeInsets.only(top: 4),
      child: Row(children: [
        const Icon(Icons.place_rounded, size: 14, color: HartekGaya.redup),
        const SizedBox(width: 6),
        Expanded(
          child: Text('${t['jenisTemuan'] ?? '-'} · ${kode.isEmpty ? 'menunggu kode' : kode}$jumlah',
              style: HartekGaya.sekunder, overflow: TextOverflow.ellipsis),
        ),
        if (widget.onHapusTemuan != null)
          IconButton(
            key: ValueKey('c4a-hapus-$id'),
            tooltip: 'Hapus temuan',
            visualDensity: VisualDensity.compact,
            onPressed: () => widget.onHapusTemuan!(t),
            icon: const Icon(Icons.delete_outline_rounded, size: 18, color: AppColors.red600),
          ),
      ]),
    );
  }

  Widget _kotakRingkas(String label, int nilai, String? kategori) => Material(
        color: AppColors.brand100,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: const BorderSide(color: HartekGaya.garis)),
        child: InkWell(
          key: ValueKey('ringkas-$label-$nilai'),
          borderRadius: BorderRadius.circular(14),
          onTap: kategori == null || widget.onLihatKategori == null ? null : () => widget.onLihatKategori!(kategori),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 4),
            child: Column(children: [
              Text('$nilai', style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: HartekGaya.tinta)),
              Text(label.toUpperCase(),
                  textAlign: TextAlign.center,
                  maxLines: 2,
                  style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: HartekGaya.redup)),
            ]),
          ),
        ),
      );

  /// Riwayat gaya mockup: tanggal besar + penyulang + status kirim + jumlah temuan/jarak.
  Widget _kartuRiwayat(LaporanC4A l) {
    final jarak = l.jarakKm == null ? 'jarak sedang dihitung' : '${l.jarakKm!.toStringAsFixed(2).replaceAll('.', ',')} kms';
    final bagian = l.tanggal.split('-');
    final tanggalTeks = bagian.length == 3 ? int.tryParse(bagian[2])?.toString() ?? bagian[2] : l.tanggal;
    return Padding(
      padding: const EdgeInsets.only(top: 8),
      child: Material(
        color: Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: const BorderSide(color: HartekGaya.garis)),
        child: InkWell(
          key: ValueKey('c4a-riwayat-${l.c4aId}'),
          borderRadius: BorderRadius.circular(16),
          onTap: widget.onLihatLaporan == null ? null : () => widget.onLihatLaporan!(l),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 10, 10, 12),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Container(
                width: 44,
                padding: const EdgeInsets.symmetric(vertical: 8),
                decoration: BoxDecoration(color: AppColors.brand100, borderRadius: BorderRadius.circular(12)),
                child: Column(children: [
                  Text(tanggalTeks, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w900, color: HartekGaya.tinta)),
                  const Text('DES', style: TextStyle(fontSize: 9, fontWeight: FontWeight.w800, color: HartekGaya.redup)),
                ]),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    Expanded(child: Text(l.penyulang, style: HartekGaya.judulSeksi, overflow: TextOverflow.ellipsis)),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                      decoration: BoxDecoration(color: AppColors.brand100, borderRadius: BorderRadius.circular(99)),
                      child: Text(l.status == 'SELESAI' ? '✓ Terkirim UIW' : l.status,
                          style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: AppColors.brand700)),
                    ),
                  ]),
                  Text(l.section, style: HartekGaya.sekunder, overflow: TextOverflow.ellipsis),
                  Text('${_jumlahTemuan(l)} temuan · $jarak', style: HartekGaya.sekunder),
                ]),
              ),
            ]),
          ),
        ),
      ),
    );
  }
}
