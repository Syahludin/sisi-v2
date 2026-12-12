import 'dart:async';

import 'package:flutter/material.dart';

import '../../theme/app_colors.dart';
import '../hartek/hartek_gaya.dart';
import '../insjar/insjar_form.dart' show MasterInsJar;
import '../insjar/insjar_header.dart';
import 'c4a_model.dart';

/// Hasil lembar titik: penyulang + section (kosong untuk titik akhir) + titik + sumber (GPS / PETA).
typedef HasilTitikC4A = ({String penyulang, String section, TitikC4A titik, String sumber});

/// C4A (mockup v25 layar 2 "Buat Laporan" & layar 7 "Titik Akhir"): HALAMAN penuh, bukan lembar bawah.
/// Judul + subjudul + spanduk laporan terbuka (opsional) + isian bertanda * + blok TITIK AWAL/AKHIR + tombol besar.
class TitikC4AFormScreen extends StatefulWidget {
  const TitikC4AFormScreen({
    super.key,
    required this.judul,
    required this.sub,
    required this.labelTitik,
    required this.tombol,
    required this.gps,
    required this.peta,
    this.master,
    this.keterangan,
    this.banner,
  });

  final String judul, sub, labelTitik, tombol;

  /// Terisi = laporan baru (pilih penyulang + section). Kosong = titik akhir (lokasi ikut laporan).
  final MasterInsJar? master;
  final String? keterangan;

  /// Spanduk di atas isian (mockup: "Laporan C4A terbuka · titik awal 08:05 · 1 temuan").
  final Widget? banner;

  final Future<TitikC4A?> Function() gps;
  final Future<TitikC4A?> Function(TitikC4A? awal) peta;

  @override
  State<TitikC4AFormScreen> createState() => _TitikC4AFormScreenState();
}

class _TitikC4AFormScreenState extends State<TitikC4AFormScreen> {
  String? _penyulang, _section;
  TitikC4A? _titik;
  String _sumber = '';

  bool get _lengkap => _titik != null && (widget.master == null || (_penyulang != null && _section != null));

  Future<void> _ambil(bool lewatPeta) async {
    final t = lewatPeta ? await widget.peta(_titik) : await widget.gps();
    if (t != null && mounted) {
      setState(() {
        _titik = t;
        _sumber = lewatPeta ? 'PETA' : 'GPS';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final m = widget.master;
    return Scaffold(
      backgroundColor: HartekGaya.latar,
      body: SafeArea(
        bottom: false,
        child: HalamanHeaderTetap(
          header: HeaderInsJar(
            kicker: 'C4A',
            judul: widget.judul,
            sub: widget.sub,
            ikon: Icons.flag_rounded,
            aksi: [tombolHeaderInsJar(Icons.close_rounded, 'Tutup', () => Navigator.maybePop(context))],
          ),
          isi: ListView(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
            children: [
              if (widget.banner != null) ...[widget.banner!, const SizedBox(height: 12)],
              if (m != null) ...[
                _label('Penyulang *'),
                DropdownButtonFormField<String>(
                  key: const ValueKey('c4a-penyulang'),
                  initialValue: _penyulang,
                  decoration: const InputDecoration(hintText: 'Pilih penyulang'),
                  items: [for (final p in m.penyulang.keys) DropdownMenuItem(value: p, child: Text(p))],
                  onChanged: (v) => setState(() {
                    _penyulang = v;
                    _section = null;
                  }),
                ),
                const SizedBox(height: 12),
                _label('Section *'),
                KeyedSubtree(
                  key: const ValueKey('c4a-section'),
                  child: DropdownButtonFormField<String>(
                    key: ValueKey('c4a-section-${_penyulang ?? ''}'),
                    initialValue: _section,
                    isExpanded: true,
                    decoration: const InputDecoration(hintText: 'Pilih section'),
                    items: [for (final s in m.section(_penyulang)) DropdownMenuItem(value: s, child: Text(s, overflow: TextOverflow.ellipsis))],
                    onChanged: (v) => setState(() => _section = v),
                  ),
                ),
                const SizedBox(height: 16),
              ],
              _label(widget.labelTitik),
              KartuHartek(
                padding: const EdgeInsets.all(12),
                child: Row(children: [
                  Icon(_titik == null ? Icons.warning_amber_rounded : Icons.place_rounded,
                      color: _titik == null ? AppColors.red700 : HartekGaya.merek),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(_titik == null ? 'Belum diambil' : '${_titik!.lat.toStringAsFixed(5)}, ${_titik!.lng.toStringAsFixed(5)}',
                          style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: _titik == null ? AppColors.red700 : HartekGaya.tinta)),
                      if (_titik != null)
                        Text('Sumber $_sumber', style: HartekGaya.sekunder),
                    ]),
                  ),
                ]),
              ),
              const SizedBox(height: 8),
              Row(children: [
                Expanded(
                  child: OutlinedButton.icon(
                      onPressed: () => unawaited(_ambil(false)), icon: const Icon(Icons.my_location_rounded), label: const Text('Ambil GPS')),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: OutlinedButton.icon(
                      onPressed: () => unawaited(_ambil(true)), icon: const Icon(Icons.map_rounded), label: const Text('Pilih di Peta')),
                ),
              ]),
              if (widget.keterangan != null) ...[
                const SizedBox(height: 14),
                Text(widget.keterangan!, style: HartekGaya.sekunder),
              ],
              const SizedBox(height: 20),
              FilledButton(
                key: const ValueKey('c4a-simpan-titik'),
                style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50)),
                onPressed: _lengkap
                    ? () => Navigator.pop<HasilTitikC4A>(
                        context, (penyulang: _penyulang ?? '', section: _section ?? '', titik: _titik!, sumber: _sumber))
                    : null,
                child: Text(widget.tombol),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _label(String t) => Padding(
        padding: const EdgeInsets.only(bottom: 5),
        child: Text(t, style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w900, letterSpacing: .08, color: HartekGaya.redup)),
      );
}
