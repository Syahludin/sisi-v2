import 'dart:io';

import 'package:flutter/material.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

import '../../core/api_client.dart';
import '../../theme/app_colors.dart';
import '../hartek/hartek_gaya.dart';
import '../wo/wo_foto_server.dart' show FotoServerWo, MuatFotoWo;
import 'insjar_lokal.dart' show InsJarLokal;

/// 8 Des 2026 (permintaan Ketua): popup card satu temuan dari halaman rincian temuan - foto temuan (dan foto tiang bila ada)
/// plus tombol UNDUH foto. Dipakai halaman daftar temuan (hasil ketuk ringkasan penyulang / section / jenis).
String _t(Object? v) => v?.toString().trim() ?? '';

/// Slot foto yang benar-benar ada pada satu node temuan: peta `foto` (tautan/path) + daftar `fotoServer` (foto sudah di server).
/// Kosong = ['TEMUAN'] (server menjawab 404 bila memang tidak ada).
List<String> slotFotoTemuan(Map<String, dynamic> t) {
  final ada = <String>{};
  final f = t['foto'];
  if (f is Map) ada.addAll([for (final k in f.keys) _t(k)]);
  final s = t['fotoServer'];
  if (s is List) ada.addAll([for (final x in s) if (_t(x).isNotEmpty) _t(x)]);
  const urut = {'TEMUAN', 'TIANG'};
  final hasil = [for (final x in urut) if (ada.contains(x)) x, ...ada.difference(urut)];
  return hasil.isEmpty ? const ['TEMUAN'] : hasil;
}

String labelSlotFoto(String slot) => InsJarLokal.labelFoto[slot] ?? (slot == 'TIANG' ? 'Foto tiang' : 'Foto temuan');

/// Nama berkas unduhan: kode temuan + slot, dibersihkan supaya aman di semua sistem.
String namaBerkasFoto(String kode, String slot) =>
    '${(kode.isEmpty ? 'temuan' : kode).replaceAll(RegExp(r'[^A-Za-z0-9._-]'), '_')}_${slot.replaceAll(RegExp(r'[^A-Za-z0-9._-]'), '_')}.jpg';

/// Popup foto satu temuan: pratinjau tiap slot, tombol Lihat (penuh) dan Unduh, plus Ubah temuan bila petugas berhak.
Future<void> bukaFotoTemuan(BuildContext context, {required MuatFotoWo muat, required Map<String, dynamic> temuan, Future<void> Function()? onUbah}) {
  final kode = _t(temuan['kodeTemuan']);
  final jenis = _t(temuan['jenisTemuan']);
  final lokasi = [_t(temuan['penyulang']), _t(temuan['section']), if (_t(temuan['nomorTiang']).isNotEmpty) 'Tiang ${_t(temuan['nomorTiang'])}']
      .where((x) => x.isNotEmpty)
      .join(' · ');
  final slot = slotFotoTemuan(temuan);
  return showDialog<void>(
    context: context,
    builder: (c) => AlertDialog(
      backgroundColor: HartekGaya.latar,
      insetPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 24),
      titlePadding: const EdgeInsets.fromLTRB(18, 16, 12, 0),
      contentPadding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
      title: Row(children: [
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(kode.isEmpty ? 'Foto temuan' : kode, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 15)),
            if (jenis.isNotEmpty) Text(jenis, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: AppColors.neutral500)),
            if (lokasi.isNotEmpty) Text(lokasi, style: const TextStyle(fontSize: 11.5, color: AppColors.neutral500)),
          ]),
        ),
        IconButton(tooltip: 'Tutup', icon: const Icon(Icons.close_rounded), onPressed: () => Navigator.pop(c)),
      ]),
      content: SingleChildScrollView(
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          for (final s in slot) _KartuFoto(muat: muat, data: {'temuanId': _t(temuan['temuanId']), 'slot': s}, kode: kode, slot: s),
          if (onUbah != null)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: OutlinedButton.icon(
                icon: const Icon(Icons.edit_rounded, size: 18),
                label: const Text('Ubah temuan'),
                onPressed: () {
                  Navigator.pop(c);
                  onUbah();
                },
              ),
            ),
        ]),
      ),
      actions: [TextButton(onPressed: () => Navigator.pop(c), child: const Text('Tutup'))],
    ),
  );
}

/// Satu foto (slot) di dalam popup: pratinjau, tombol Lihat, tombol Unduh.
class _KartuFoto extends StatefulWidget {
  const _KartuFoto({required this.muat, required this.data, required this.kode, required this.slot});
  final MuatFotoWo muat;
  final Map<String, dynamic> data;
  final String kode, slot;

  @override
  State<_KartuFoto> createState() => _KartuFotoState();
}

class _KartuFotoState extends State<_KartuFoto> {
  bool _sibuk = false;

  Future<void> _lihat() => FotoServerWo.lihat(context, widget.muat, widget.data, labelSlotFoto(widget.slot));

  /// Unduh: ambil ukuran PENUH dari server, simpan ke folder sementara dengan nama berkas yang rapi, lalu buka dialog
  /// berbagi sistem (Simpan ke Files / Drive / kirim WhatsApp). Tanpa izin penyimpanan tambahan, jadi aman di Android baru.
  Future<void> _unduh() async {
    if (_sibuk) return;
    setState(() => _sibuk = true);
    try {
      final asal = await FotoServerWo.penuh(widget.muat, widget.data);
      final dir = Directory(p.join((await getTemporaryDirectory()).path, 'foto_temuan'));
      await dir.create(recursive: true);
      final tujuan = File(p.join(dir.path, namaBerkasFoto(widget.kode, widget.slot)));
      await File(asal).copy(tujuan.path);
      await Share.shareXFiles([XFile(tujuan.path, mimeType: 'image/jpeg')], text: widget.kode.isEmpty ? 'Foto temuan' : widget.kode);
    } on ApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.kode == 'FOTO_TIDAK_ADA' ? 'Foto tidak ada di server.' : 'Gagal mengunduh foto (${e.kode}).')));
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Gagal mengunduh foto. Periksa sinyal.')));
    } finally {
      if (mounted) setState(() => _sibuk = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final label = labelSlotFoto(widget.slot);
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: HartekGaya.garis)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text(label, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: AppColors.neutral500)),
        const SizedBox(height: 6),
        ClipRRect(
          borderRadius: BorderRadius.circular(10),
          child: AspectRatio(
            aspectRatio: 4 / 3,
            child: FutureBuilder(
              future: FotoServerWo.kecil(widget.muat, widget.data),
              builder: (c, s) {
                if (s.hasData) return Image.memory(s.data!, fit: BoxFit.cover, gaplessPlayback: true);
                if (s.hasError) {
                  return Container(
                    color: AppColors.gading,
                    alignment: Alignment.center,
                    child: const Text('Foto belum tersedia', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.neutral500)),
                  );
                }
                return Container(color: AppColors.gading, alignment: Alignment.center, child: const CircularProgressIndicator(strokeWidth: 2));
              },
            ),
          ),
        ),
        const SizedBox(height: 8),
        Row(children: [
          Expanded(child: OutlinedButton.icon(onPressed: _sibuk ? null : _lihat, icon: const Icon(Icons.zoom_in_rounded, size: 18), label: const Text('Lihat'))),
          const SizedBox(width: 8),
          Expanded(
            child: FilledButton.icon(
              onPressed: _sibuk ? null : _unduh,
              icon: _sibuk ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.download_rounded, size: 18),
              label: const Text('Unduh'),
            ),
          ),
        ]),
      ]),
    );
  }
}
