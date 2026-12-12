import 'dart:typed_data';

import 'package:flutter/material.dart';

import '../../core/sesi.dart';
import '../../theme/app_colors.dart';
import '../tiang/tiang_model.dart';
import '../tiang/tiang_repository.dart';
import 'data_tiang_model.dart';

/// Bagian "1 Data Tiang" (mockup Tim v8/v17/v21): kartu bisa dibuka / ditutup; tertutup = ringkasan di judul. Isi baca saja (foto tiang +
/// konstruksi, jarak dari GPS, nomor, Fisik / Ukuran / Sisi, peralatan, satu baris per penyulang). Tombol menurut keadaan
/// ([tombolDataTiang]): Isi Data Tiang (wajib, Papan terkunci), Ubah Data Awal, Ada Perubahan Data (usulan), Pilih Data yang Dipakai.
class KartuDataTiang extends StatefulWidget {
  const KartuDataTiang({
    super.key,
    required this.sesi,
    required this.tiang,
    this.repo,
    this.pilihan,
    this.tier2 = false,
    this.jarakM,
    this.onIsi,
    this.onUsulan,
    this.onPilihData,
  });

  final Sesi sesi;
  final Tiang tiang;
  final TiangRepository? repo;
  final PilihanTiang? pilihan;
  final bool tier2;
  final double? jarakM;
  final VoidCallback? onIsi, onUsulan, onPilihData;

  @override
  State<KartuDataTiang> createState() => _KartuDataTiangState();
}

class _KartuDataTiangState extends State<KartuDataTiang> {
  /// 6 Des 2026: terbuka otomatis hanya bila data tiang belum ada / tertahan; sesudah terisi kartu menutup sendiri (bisa dibuka manual).
  late bool _buka = switch (keadaanDataTiang(widget.tiang, widget.sesi.userId)) {
    KeadaanDataTiang.belumAda || KeadaanDataTiang.tertahan => true,
    _ => false,
  };
  final Map<String, Uint8List> _foto = {};

  @override
  void initState() {
    super.initState();
    _muatFoto();
  }

  Future<void> _muatFoto() async {
    final r = widget.repo, t = widget.tiang;
    if (r == null || t.id.startsWith('LOKAL-')) return;
    for (final (slot, _) in slotFotoTiang) {
      if (!t.adaFoto(slot)) continue;
      try {
        final b = await r.foto(widget.sesi, t.id, slot);
        if (mounted) setState(() => _foto[slot] = Uint8List.fromList(b));
      } catch (_) {
        // tanpa sinyal dan belum pernah dimuat: kotak foto tetap bertanda "ada"
      }
    }
  }

  String _konstruksi(String id) => widget.pilihan?.konstruksi.where((k) => k.$1 == id).firstOrNull?.$2 ?? '';
  String _section(String id) => widget.pilihan?.jaringan.where((j) => j.sectionId == id).firstOrNull?.section ?? '';
  String _segmen(String id) => '${widget.pilihan?.segmen.where((s) => '${s['segmenId']}' == id).firstOrNull?['nama'] ?? ''}';

  @override
  Widget build(BuildContext context) {
    final t = widget.tiang;
    final k = keadaanDataTiang(t, widget.sesi.userId);
    final tb = tombolDataTiang(t, widget.sesi.userId, tier2: widget.tier2);
    final (status, warna) = switch (k) {
      KeadaanDataTiang.belumAda => ('Belum ada data', AppColors.red600),
      KeadaanDataTiang.drafDiHp => ('Tersimpan di HP', AppColors.emasTeks),
      KeadaanDataTiang.tertahan => ('Tertahan di HP', AppColors.red600),
      KeadaanDataTiang.menungguVerifikasi => ('Menunggu verifikasi', AppColors.emasTeks),
      KeadaanDataTiang.terverifikasi => ('Terverifikasi', AppColors.success600),
      KeadaanDataTiang.usulanMenunggu => ('Perubahan menunggu admin', AppColors.brand600),
    };
    final ringkas = ringkasDataTiang(t);
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: AppColors.brand600.withValues(alpha: .35))),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        InkWell(
          onTap: () => setState(() => _buka = !_buka),
          borderRadius: BorderRadius.circular(14),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 10, 8, 10),
            child: Row(children: [
              const CircleAvatar(radius: 12, backgroundColor: AppColors.brand700, child: Text('1', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: 12))),
              const SizedBox(width: 10),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  const Text('Data Tiang', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 14, color: AppColors.brand950)),
                  Text([status, if (!_buka && ringkas.isNotEmpty) ringkas].join(' · '),
                      maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: warna)),
                ]),
              ),
              Icon(_buka ? Icons.expand_less : Icons.expand_more, color: AppColors.neutral500),
            ]),
          ),
        ),
        if (_buka)
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              if (k == KeadaanDataTiang.belumAda)
                _Kotak(
                    warna: AppColors.red100,
                    teks: t.draf == 'perluDiperbaiki' && t.teks('drafPesan').isNotEmpty
                        ? 'Data tiang di HP perlu diperbaiki: ${t.teks('drafPesan')}'
                        : widget.tier2
                            ? 'Data Tiang hanya di Inspeksi Tier 1.'
                            : 'Isi Data Tiang dulu. Papan Periksa terbuka setelah data lengkap.')
              else ...[
                _Foto(foto: _foto, tiang: t, jarakM: widget.jarakM),
                const SizedBox(height: 10),
                Text(t.nomorTiang.isNotEmpty ? t.nomorTiang : (t.nomorUsulan.isNotEmpty ? '${t.nomorUsulan} (usulan)' : t.nama),
                    style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: AppColors.brand950)),
                const SizedBox(height: 8),
                Row(children: [
                  _Fakta('Fisik', t.teks('jenisTiang').isNotEmpty ? t.teks('jenisTiang') : t.teks('jenisTiangAset')),
                  const SizedBox(width: 6),
                  _Fakta('Ukuran', t.teks('ukuranTiang').isNotEmpty ? t.teks('ukuranTiang') : t.teks('ukuranTiangAset')),
                  const SizedBox(width: 6),
                  _Fakta('Sisi', t.teks('sisiJalan')),
                ]),
                if (t.peralatanTiang.isNotEmpty || t.peralatanKeterangan.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: Text('Peralatan di tiang: ${[...t.peralatanNama.where((n) => RegExp(r'^I?GSW', caseSensitive: false).hasMatch(n)), if (t.peralatanKeterangan.isNotEmpty) t.peralatanKeterangan].join(', ')}',
                        style: const TextStyle(fontSize: 12, color: AppColors.neutral700, fontWeight: FontWeight.w600)),
                  ),
                for (final s in t.sirkuit) _BarisPenyulang(s: s, konstruksi: _konstruksi(s.teks('konstruksiId')), section: _section(s.teks('sectionId')), segmen: _segmen(s.teks('segmenId'))),
                if (t.usulan != null)
                  _Kotak(
                      warna: AppColors.brand100,
                      teks: 'Perubahan menunggu admin (${t.usulan!.oleh}): ${t.usulan!.alasan}${t.usulan!.beda.isEmpty ? '' : '\n• ${t.usulan!.beda.take(6).join('\n• ')}'}'),
                if (k == KeadaanDataTiang.usulanMenunggu && t.draf.isNotEmpty)
                  _Kotak(warna: AppColors.accent100, teks: t.draf == 'perluDiperbaiki' ? 'Usulan ditolak server: ${t.teks('drafPesan')}' : 'Usulan tersimpan di HP, dikirim saat ada sinyal.'),
                if (k == KeadaanDataTiang.tertahan) _Kotak(warna: AppColors.red100, teks: 'Data tiang di HP tertahan: ${t.teks('drafPesan')}'),
                if (k == KeadaanDataTiang.drafDiHp) const _Kotak(warna: AppColors.accent100, teks: 'Data awal tersimpan di HP, dikirim saat ada sinyal.'),
              ],
              if (tb.isi || tb.ubahAwal || tb.usulan || tb.pilihData) const SizedBox(height: 10),
              if (tb.isi) FilledButton.icon(onPressed: widget.onIsi, icon: const Icon(Icons.edit_note_rounded), label: const Text('Isi Data Tiang'), style: FilledButton.styleFrom(backgroundColor: AppColors.brand700)),
              if (tb.ubahAwal) OutlinedButton.icon(onPressed: widget.onIsi, icon: const Icon(Icons.edit_outlined), label: const Text('Ubah Data Awal')),
              if (tb.usulan) OutlinedButton.icon(onPressed: widget.onUsulan, icon: const Icon(Icons.rate_review_outlined), label: const Text('Ada Perubahan Data')),
              if (tb.pilihData)
                FilledButton.icon(onPressed: widget.onPilihData, icon: const Icon(Icons.compare_arrows_rounded), label: const Text('Pilih Data yang Dipakai'), style: FilledButton.styleFrom(backgroundColor: AppColors.red600)),
            ]),
          ),
      ]),
    );
  }
}

class _Kotak extends StatelessWidget {
  const _Kotak({required this.warna, required this.teks});
  final Color warna;
  final String teks;

  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.only(top: 8),
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(color: warna, borderRadius: BorderRadius.circular(10)),
        child: Text(teks, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: AppColors.neutral900, height: 1.3)),
      );
}

class _Fakta extends StatelessWidget {
  const _Fakta(this.label, this.nilai);
  final String label, nilai;

  @override
  Widget build(BuildContext context) => Expanded(
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
          decoration: BoxDecoration(color: AppColors.gadingTerang, borderRadius: BorderRadius.circular(10), border: Border.all(color: AppColors.garisGading)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(label, style: const TextStyle(fontSize: 10.5, color: AppColors.neutral500, fontWeight: FontWeight.w700)),
            Text(nilai.isEmpty ? '-' : nilai, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: AppColors.brand950)),
          ]),
        ),
      );
}

class _Foto extends StatelessWidget {
  const _Foto({required this.foto, required this.tiang, this.jarakM});
  final Map<String, Uint8List> foto;
  final Tiang tiang;
  final double? jarakM;

  @override
  Widget build(BuildContext context) => Stack(children: [
        Row(children: [
          for (final (slot, label) in slotFotoTiang) ...[
            Expanded(
              child: AspectRatio(
                aspectRatio: 1,
                child: Container(
                  decoration: BoxDecoration(
                    color: AppColors.neutral100,
                    borderRadius: BorderRadius.circular(10),
                    image: foto[slot] == null ? null : DecorationImage(image: MemoryImage(foto[slot]!), fit: BoxFit.cover),
                  ),
                  alignment: Alignment.bottomLeft,
                  padding: const EdgeInsets.all(6),
                  child: foto[slot] != null
                      ? null
                      : Text(tiang.adaFoto(slot) ? '$label (ada)' : '$label (belum)', style: const TextStyle(fontSize: 10.5, color: AppColors.neutral500, fontWeight: FontWeight.w700)),
                ),
              ),
            ),
            if (slot != slotFotoTiang.last.$1) const SizedBox(width: 8),
          ],
        ]),
        if (jarakM != null)
          Positioned(
            top: 6,
            left: 6,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
              decoration: BoxDecoration(color: AppColors.brand900.withValues(alpha: .85), borderRadius: BorderRadius.circular(20)),
              child: Text(jarakM! >= 1000 ? '${(jarakM! / 1000).toStringAsFixed(1)} km dari Anda' : '${jarakM!.round()} m dari Anda',
                  style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w800)),
            ),
          ),
      ]);
}

class _BarisPenyulang extends StatelessWidget {
  const _BarisPenyulang({required this.s, required this.konstruksi, required this.section, required this.segmen});
  final Sirkuit s;
  final String konstruksi, section, segmen;

  @override
  Widget build(BuildContext context) {
    final alat = [...s.peralatanNama, if (s.adaSwitching && !s.peralatanNama.any((n) => RegExp('switching|lbs|recloser', caseSensitive: false).hasMatch(n))) 'Switching'];
    return Container(
      margin: const EdgeInsets.only(top: 8),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(color: AppColors.gadingTerang, borderRadius: BorderRadius.circular(10), border: Border.all(color: AppColors.garisGading)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(s.penyulang.isEmpty ? 'Penyulang belum diisi' : s.penyulang, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 13, color: AppColors.brand950)),
        Text([s.teks('posisi'), konstruksi].where((x) => x.isNotEmpty).join(' · '), style: const TextStyle(fontSize: 12, color: AppColors.neutral700)),
        if (section.isNotEmpty || segmen.isNotEmpty) Text([section, segmen].where((x) => x.isNotEmpty).join(' · '), style: const TextStyle(fontSize: 12, color: AppColors.neutral700)),
        if (s.induk.isNotEmpty) Text('Tiang hulu: ${s.induk}', style: const TextStyle(fontSize: 12, color: AppColors.neutral700)),
        if (alat.isNotEmpty || s.peralatanKeterangan.isNotEmpty)
          Text('Peralatan: ${[...alat, if (s.peralatanKeterangan.isNotEmpty) s.peralatanKeterangan].join(', ')}${s.peralatanPerluCek ? ' (data lama, perlu dicek)' : ''}',
              style: const TextStyle(fontSize: 12, color: AppColors.brand700, fontWeight: FontWeight.w700)),
      ]),
    );
  }
}
