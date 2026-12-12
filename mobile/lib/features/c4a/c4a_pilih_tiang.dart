import 'dart:async';
import 'dart:typed_data';

import 'package:flutter/material.dart';

import '../../theme/app_colors.dart';
import '../hartek/hartek_gaya.dart';
import '../insjar/insjar_header.dart';
import 'c4a_model.dart';
import 'c4a_radius.dart';

/// Pilihan hasil langkah 1 mockup C4A: [tiang] terisi = temuan ditautkan ke tiang, kosong = "tanpa tiang".
class PilihanTiangC4A {
  const PilihanTiangC4A(this.tiang);
  const PilihanTiangC4A.tanpaTiang() : tiang = null;
  final TiangDekat? tiang;
  bool get tanpaTiang => tiang == null;
}

/// C4A mockup v25 layar 4 "Pilih Tiang" (langkah 1/3): radar + daftar per PENYULANG, hanya tiang TERVERIFIKASI
/// dalam [radiusM] yang bisa diketuk; tiang belum terverifikasi / di luar radius tampil abu-abu dengan alasannya.
/// Daftar datang dari simpanan HP (jalan tanpa sinyal); server tetap memeriksa saat simpan.
class PilihTiangC4AScreen extends StatelessWidget {
  const PilihTiangC4AScreen({
    super.key,
    required this.titik,
    required this.calon,
    this.radiusM = radiusTiangC4A,
    this.cekTiang,
    this.penyulangLaporan = '',
  });

  final TitikC4A titik;
  final List<CalonTiangC4A> calon;
  final double radiusM;

  /// Penyulang laporan aktif: kelompoknya ditaruh paling atas + diberi chip "penyulang laporan".
  final String penyulangLaporan;

  /// Layar langkah 2 (Cek Tiang). Null = langsung dipilih (tanpa konfirmasi foto).
  final Future<bool> Function(BuildContext context, TiangDekat tiang)? cekTiang;

  Future<void> _pilih(BuildContext context, TiangDekat t) async {
    final ok = cekTiang == null ? true : await cekTiang!(context, t);
    if (ok && context.mounted) Navigator.pop<PilihanTiangC4A>(context, PilihanTiangC4A(t));
  }

  @override
  Widget build(BuildContext context) {
    final semua = tiangSekitarC4A(calon, lat: titik.lat, lng: titik.lng, radiusM: radiusM);
    final bisa = [for (final b in semua) if (b.bisa) b.tiang];
    final mati = [for (final b in semua) if (!b.bisa) b];
    final kelompok = kelompokPenyulangC4A(bisa, penyulangLaporan: penyulangLaporan);
    final radar = sebaranRadarC4A(semua, lat: titik.lat, lng: titik.lng, radiusM: radiusM);
    return Scaffold(
      backgroundColor: HartekGaya.latar,
      body: SafeArea(
        bottom: false,
        child: HalamanHeaderTetap(
          header: HeaderInsJar(
            kicker: 'Tambah temuan · langkah 1/3',
            judul: 'Tiang di dekat Anda',
            sub: 'Radius ${radiusM.round()} m · hanya tiang terverifikasi',
            ikon: Icons.location_on_rounded,
            aksi: [tombolHeaderInsJar(Icons.close_rounded, 'Tutup', () => Navigator.maybePop(context))],
          ),
          isi: Column(children: [
            Expanded(
              child: ListView(padding: const EdgeInsets.fromLTRB(16, 12, 16, 12), children: [
                _RadarC4A(titik: radar, radiusM: radiusM, onPilih: (t) => unawaited(_pilih(context, t))),
                if (bisa.isEmpty) ...[
                  const SizedBox(height: 10),
                  _Banner(
                    judul: 'Tidak ada tiang terverifikasi dalam ${radiusM.round()} m',
                    isi: 'Lanjutkan tanpa tiang — ambil koordinat temuan di langkah berikutnya. Tiang bisa ditautkan nanti setelah terverifikasi.',
                  ),
                ],
                for (final k in kelompok) ...[
                  const SizedBox(height: 12),
                  Row(children: [
                    Expanded(child: Text('Penyulang ${k.penyulang}', style: HartekGaya.judulSeksi)),
                    if (k.penyulang == penyulangLaporan)
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                        decoration: BoxDecoration(color: AppColors.brand100, borderRadius: BorderRadius.circular(99)),
                        child: const Text('penyulang laporan',
                            style: TextStyle(fontSize: 9.5, fontWeight: FontWeight.w800, color: AppColors.brand700)),
                      ),
                    const SizedBox(width: 6),
                    Text('${k.tiang.length} tiang', style: HartekGaya.sekunder),
                  ]),
                  for (final t in k.tiang) _kartuTiang(context, t),
                ],
                if (mati.isNotEmpty) ...[
                  const SizedBox(height: 14),
                  const Text('Tidak bisa dipilih', style: HartekGaya.kode),
                  for (final b in mati) _kartuMati(b),
                ],
                const SizedBox(height: 8),
              ]),
            ),
            SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 14),
                child: OutlinedButton.icon(
                  key: const ValueKey('c4a-tanpa-tiang'),
                  style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48)),
                  onPressed: () => Navigator.pop<PilihanTiangC4A>(context, const PilihanTiangC4A.tanpaTiang()),
                  icon: const Icon(Icons.block_rounded),
                  label: const Text('Temuan tanpa tiang (pakai koordinat)'),
                ),
              ),
            ),
          ]),
        ),
      ),
    );
  }

  Widget _kartuTiang(BuildContext context, TiangDekat t) => Padding(
        padding: const EdgeInsets.only(top: 8),
        child: Material(
          color: Colors.white,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: const BorderSide(color: HartekGaya.garis)),
          child: InkWell(
            key: ValueKey('c4a-tiang-${t.tiangId}'),
            borderRadius: BorderRadius.circular(14),
            onTap: () => unawaited(_pilih(context, t)),
            child: Padding(
              padding: const EdgeInsets.fromLTRB(14, 12, 10, 12),
              child: Row(children: [
                const Icon(Icons.electric_bolt_rounded, color: HartekGaya.merek),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(t.label, style: HartekGaya.judulSeksi),
                    if (t.fakta.isNotEmpty) Text(t.fakta, style: HartekGaya.sekunder),
                    if (t.penyulang.isNotEmpty) Text(t.penyulang, style: HartekGaya.sekunder),
                  ]),
                ),
                Text(teksJarakC4A(t.jarakM), style: const TextStyle(fontWeight: FontWeight.w800, color: HartekGaya.merek)),
                const Icon(Icons.chevron_right_rounded, color: HartekGaya.redup),
              ]),
            ),
          ),
        ),
      );

  Widget _kartuMati(BarisTiangC4A b) => Padding(
        padding: const EdgeInsets.only(top: 8),
        child: Container(
          padding: const EdgeInsets.fromLTRB(14, 10, 12, 10),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: HartekGaya.garis),
          ),
          child: Row(children: [
            const Icon(Icons.electric_bolt_rounded, color: HartekGaya.redup),
            const SizedBox(width: 10),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(b.tiang.label, style: const TextStyle(fontWeight: FontWeight.w800, color: HartekGaya.redup)),
                Text(b.alasan, style: HartekGaya.sekunder),
              ]),
            ),
            Text(teksJarakC4A(b.tiang.jarakM), style: HartekGaya.sekunder),
          ]),
        ),
      );
}

/// Kotak radar mockup: lingkaran putus-putus = radius, tiang sebagai chip pada arah + jarak sebenarnya.
class _RadarC4A extends StatelessWidget {
  const _RadarC4A({required this.titik, required this.onPilih, this.radiusM = radiusTiangC4A});

  final List<TitikRadarC4A> titik;
  final void Function(TiangDekat tiang) onPilih;
  final double radiusM;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(
          color: AppColors.brand100,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: HartekGaya.garis),
        ),
        child: Column(children: [
          Row(children: [
            const Expanded(
              child: Text('RADAR TIANG', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w900, letterSpacing: .08, color: HartekGaya.redup)),
            ),
            Text('lingkar = ${radiusM.round()} m', style: const TextStyle(fontSize: 9.5, fontWeight: FontWeight.w700, color: HartekGaya.redup)),
          ]),
          const SizedBox(height: 6),
          AspectRatio(
            aspectRatio: 1.7,
            child: LayoutBuilder(builder: (c, k) {
              final w = k.maxWidth, h = k.maxHeight;
              final d = h * 0.9;
              return Stack(children: [
                Center(
                  child: Container(
                    width: d,
                    height: d,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      border: Border.all(color: HartekGaya.merek.withValues(alpha: 0.45), width: 1.4),
                    ),
                  ),
                ),
                const Center(child: Icon(Icons.person_pin_circle_rounded, size: 26, color: HartekGaya.merek)),
                for (final t in titik)
                  Positioned(
                    left: (t.x / 100 * w - 34).clamp(0.0, w - 68),
                    top: (t.y / 100 * h - 10).clamp(0.0, h - 20),
                    child: GestureDetector(
                      key: ValueKey('radar-${t.tiang.tiangId}'),
                      onTap: t.bisa ? () => onPilih(t.tiang) : null,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                        decoration: BoxDecoration(
                          color: t.bisa ? Colors.white : AppColors.brand100,
                          borderRadius: BorderRadius.circular(99),
                          border: Border.all(color: t.bisa ? HartekGaya.merek : HartekGaya.garis),
                        ),
                        child: Text(
                          '${t.tiang.nomor.isEmpty ? t.tiang.tiangId : t.tiang.nomor} · ${teksJarakC4A(t.tiang.jarakM)}',
                          style: TextStyle(
                            fontSize: 9,
                            fontWeight: FontWeight.w800,
                            color: t.bisa ? HartekGaya.tinta : HartekGaya.redup,
                          ),
                        ),
                      ),
                    ),
                  ),
              ]);
            }),
          ),
        ]),
      );
}

class _Banner extends StatelessWidget {
  const _Banner({required this.judul, required this.isi});
  final String judul, isi;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        decoration: BoxDecoration(
          color: const Color(0xFFFFF8E1),
          borderRadius: BorderRadius.circular(13),
          border: Border.all(color: const Color(0xFFE9D08A)),
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(judul, style: const TextStyle(fontWeight: FontWeight.w900, color: Color(0xFF5C4500))),
          Text(isi, style: const TextStyle(fontSize: 11.5, color: Color(0xFF5C4500))),
        ]),
      );
}

/// C4A mockup v25 layar 5 "Cek Tiang" (langkah 2/3): cocokkan foto tiang + foto konstruksi + data verifikasi
/// (jenis, ukuran, sisi, peralatan, segmen, hulu) sebelum temuan ditautkan.
/// Foto dimuat lewat [muatFoto] (thumbnail `getFotoTiang`, tersimpan di HP); gagal muat = keterangan, bukan galat.
class CekTiangC4AScreen extends StatefulWidget {
  const CekTiangC4AScreen({super.key, required this.tiang, this.muatFoto});

  final TiangDekat tiang;
  final Future<List<int>?> Function(String tiangId, String slot)? muatFoto;

  @override
  State<CekTiangC4AScreen> createState() => _CekTiangC4AScreenState();
}

class _CekTiangC4AScreenState extends State<CekTiangC4AScreen> {
  List<int>? _foto;
  List<int>? _konstruksi;
  bool _memuat = false, _gagal = false;

  @override
  void initState() {
    super.initState();
    unawaited(_muat());
  }

  Future<void> _muat() async {
    final f = widget.muatFoto;
    if (f == null) return;
    setState(() => _memuat = true);
    try {
      final b = await f(widget.tiang.tiangId, 'TIANG');
      if (mounted) setState(() => _foto = b);
    } catch (_) {
      if (mounted) setState(() => _gagal = true);
    } finally {
      if (mounted) setState(() => _memuat = false);
    }
    try {
      final k = await f(widget.tiang.tiangId, 'KEPALA');
      if (mounted) setState(() => _konstruksi = k);
    } catch (_) {
      // foto konstruksi opsional: gagal muat = kotak kosong berlabel, bukan galat layar
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = widget.tiang;
    return Scaffold(
      backgroundColor: HartekGaya.latar,
      body: SafeArea(
        bottom: false,
        child: Column(children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
            child: HeaderInsJar(
              kicker: 'Tambah temuan · langkah 2/3',
              judul: 'Benar tiang ini?',
              sub: '${t.label} · ${teksJarakC4A(t.jarakM)} dari Anda',
              ikon: Icons.camera_alt_rounded,
              aksi: [tombolHeaderInsJar(Icons.close_rounded, 'Tutup', () => Navigator.pop(context, false))],
            ),
          ),
          Expanded(
            child: ListView(padding: const EdgeInsets.fromLTRB(16, 12, 16, 12), children: [
              Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Expanded(
                  flex: 2,
                  child: KartuHartek(
                    padding: EdgeInsets.zero,
                    child: AspectRatio(
                      aspectRatio: 4 / 3,
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(HartekGaya.radius),
                        child: _kotakFoto(_foto, 'Foto Tiang', Icons.hide_image_rounded),
                      ),
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: KartuHartek(
                    padding: EdgeInsets.zero,
                    child: AspectRatio(
                      aspectRatio: 2 / 3,
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(HartekGaya.radius),
                        child: _kotakFoto(_konstruksi, 'Konstruksi', Icons.hide_image_rounded),
                      ),
                    ),
                  ),
                ),
              ]),
              const SizedBox(height: 8),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(color: AppColors.brand100, borderRadius: BorderRadius.circular(99)),
                child: Text('📍 ${teksJarakC4A(t.jarakM)} dari Anda', style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w800, color: HartekGaya.merek)),
              ),
              const SizedBox(height: 10),
              Text('Cocokkan foto dengan tiang di depan Anda. Data foto berasal dari verifikasi admin.', style: HartekGaya.sekunder),
              const SizedBox(height: 12),
              KartuHartek(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('Data tiang', style: HartekGaya.judulSeksi),
                  const SizedBox(height: 6),
                  Text(t.label, style: HartekGaya.kode),
                  if (t.fakta.isNotEmpty) Text(t.fakta, style: HartekGaya.sekunder),
                  if (t.daftarPenyulang.isNotEmpty) Text('Penyulang ${t.daftarPenyulang.join(' · ')}', style: HartekGaya.sekunder),
                  if (t.segmen.isNotEmpty) Text('Segmen ${t.segmen}', style: HartekGaya.sekunder),
                  if (t.hulu.isNotEmpty) Text('↑ hulu ${t.hulu}', style: HartekGaya.sekunder),
                  if (t.peralatan.isNotEmpty) Text('Peralatan ${t.peralatan.join(', ')}', style: HartekGaya.sekunder),
                  if (t.oleh.isNotEmpty) Text('Diverifikasi ${t.oleh}', style: HartekGaya.sekunder),
                  Text('${teksJarakC4A(t.jarakM)} dari titik Anda', style: HartekGaya.sekunder),
                ]),
              ),
            ]),
          ),
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 14),
              child: Row(children: [
                Expanded(
                  child: OutlinedButton(
                    style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48)),
                    onPressed: () => Navigator.pop(context, false),
                    child: const Text('Bukan tiang ini'),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: FilledButton(
                    key: const ValueKey('c4a-tiang-cocok'),
                    style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)),
                    onPressed: () => Navigator.pop(context, true),
                    child: const Text('Ya, tiang ini'),
                  ),
                ),
              ]),
            ),
          ),
        ]),
      ),
    );
  }

  Widget _kotakFoto(List<int>? isi, String label, IconData ikon) => isi != null
      ? Image.memory(Uint8List.fromList(isi), fit: BoxFit.cover)
      : Container(
          color: AppColors.brand100,
          child: Center(
            child: _memuat
                ? const CircularProgressIndicator()
                : Column(mainAxisSize: MainAxisSize.min, children: [
                    Icon(ikon, size: 28, color: HartekGaya.redup),
                    const SizedBox(height: 4),
                    Text(_gagal ? 'Foto tidak bisa dimuat' : label, textAlign: TextAlign.center, style: HartekGaya.sekunder),
                  ]),
          ),
        );
}
