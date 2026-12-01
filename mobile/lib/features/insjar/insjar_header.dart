import 'dart:async';

import 'package:flutter/material.dart';

import '../../widgets/sisi_loader.dart';
import '../../widgets/sisi_widgets.dart';
import '../../widgets/zona_hijau.dart';
import '../arsip/pil_tab_arsip.dart';   // v1.0.92: pil "Hari ini | Arsip" di bawah header

/// v1.0.5 (permintaan Master Guswan 20 Okt 2026): header halaman Inspeksi Jaringan dan Input Temuan Inspeksi, satu gaya untuk
/// semua layar. [aksi] = tombol di kanan atas (Segarkan di halaman utama, Kembali di halaman rincian).
/// v1.0.18: gaya "Jaringan SiSi", dipakai semua modul. Hijau Mengalir (spec 2026-11-21): digambar oleh ZonaHijau.
class HeaderInsJar extends StatelessWidget {
  const HeaderInsJar({
    super.key,
    required this.kicker,
    required this.judul,
    required this.ikon,
    this.sub = '',
    this.aksi = const <Widget>[],
    this.lonceng = false,
    this.kpi = const <SelKpi>[],
  });

  final String kicker, judul, sub;

  /// Tidak digambar lagi sejak Hijau Mengalir (judul Fraunces menggantikan kotak ikon); tetap diterima agar pemanggil tidak berubah.
  final IconData ikon;
  final List<Widget> aksi;

  /// v1.0.19: lonceng notifikasi di kanan atas (halaman utama modul).
  final bool lonceng;

  /// Baris KPI zona hijau (maks 3).
  final List<SelKpi> kpi;

  /// Hijau Mengalir (spec 2026-11-21 §9): di dalam [HalamanHeaderTetap] menempel = zona hijau selebar layar + pita pudar;
  /// di tempat lain (daftar berpadding) = kartu zona bersudut.
  @override
  Widget build(BuildContext context) {
    final tempel = _ZonaMenempel.maybeOf(context);
    final zona = ZonaHijau(
      label: kicker,
      judul: judul,
      sub: sub,
      aksi: aksi,
      kpi: kpi,
      lonceng: lonceng,
      menempel: tempel != null,
      atasAman: tempel?.atasAman ?? 0,
    );
    return tempel != null ? zona : Padding(padding: const EdgeInsets.only(bottom: 16), child: zona);
  }
}

/// Penanda dari [HalamanHeaderTetap] (menempel): header di bawahnya digambar sebagai zona hijau selebar layar.
class _ZonaMenempel extends InheritedWidget {
  const _ZonaMenempel({required this.atasAman, required super.child});
  final double atasAman;

  static _ZonaMenempel? maybeOf(BuildContext context) => context.dependOnInheritedWidgetOfExactType<_ZonaMenempel>();

  @override
  bool updateShouldNotify(_ZonaMenempel old) => old.atasAman != atasAman;
}

/// v1.0.28 (permintaan Master Guswan 23 Okt 2026): kartu header tetap di atas layar (tidak ikut tergulir); hanya [isi]
/// (biasanya RefreshSisi + ListView) yang bergulir di bawahnya. [lebarMaks] = batas lebar header, samakan dengan isi.
/// [menempel] (halaman utama tab, pemanggil memakai SafeArea(top: false)): header = zona hijau selebar layar sampai ke status bar.
class HalamanHeaderTetap extends StatelessWidget {
  const HalamanHeaderTetap({
    super.key,
    required this.header,
    required this.isi,
    this.padding = const EdgeInsets.fromLTRB(16, 10, 16, 0),
    this.lebarMaks,
    this.menempel = false,
  });
  final Widget header, isi;
  final EdgeInsetsGeometry padding;
  final double? lebarMaks;
  final bool menempel;

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        if (menempel)
          _ZonaMenempel(atasAman: MediaQuery.paddingOf(context).top, child: header)
        else
          Padding(
            padding: padding,
            child: lebarMaks == null ? header : Center(child: ConstrainedBox(constraints: BoxConstraints(maxWidth: lebarMaks!), child: header)),
          ),
        const PilTabArsip(),   // v1.0.92: hanya muncul bila layar dibungkus TabArsipScope (Hartek / InsJar / InsDu)
        Expanded(child: isi),
      ]);
}

/// Tombol bulat di header (putih transparan).
/// v1.0.21: [sibuk] = logo SiSi bergerak (refresh SiSi) menggantikan ikon selama proses berjalan.
/// v1.0.22: tombol refresh header (logo SiSi, bergerak hanya saat diketuk; [sibuk] = loading halaman, tombol diam).
Widget tombolSegarkanHeader(FutureOr<void> Function()? aksi, {bool sibuk = false, String tip = 'Segarkan'}) => TombolSegarkan(
      sibuk: sibuk,
      onPressed: aksi,
      tooltip: tip,
      ukuran: 22,
      style: IconButton.styleFrom(
        backgroundColor: Colors.white.withValues(alpha: .16),
        disabledBackgroundColor: Colors.white.withValues(alpha: .10),
        side: BorderSide(color: Colors.white.withValues(alpha: .18)),
      ),
    );

Widget tombolHeaderInsJar(IconData ikon, String tip, VoidCallback? aksi, {bool sibuk = false}) => IconButton(
      tooltip: tip,
      onPressed: sibuk ? null : aksi,
      style: IconButton.styleFrom(
        backgroundColor: Colors.white.withValues(alpha: .16),
        foregroundColor: Colors.white,
        disabledForegroundColor: Colors.white38,
        side: BorderSide(color: Colors.white.withValues(alpha: .18)),
      ),
      icon: sibuk ? const SisiLoader(ukuran: 22, warna: Colors.white) : Icon(ikon),
    );
