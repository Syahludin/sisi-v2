import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:gal/gal.dart';
import 'package:share_plus/share_plus.dart';
import 'package:video_player/video_player.dart';

import '../../widgets/sisi_widgets.dart' show tampilPesan;
import '../row/foto_repository.dart';
import 'hasil_kamera_screen.dart';

/// Video dari Foto Lokal (25 Nov 2026): putar, Download Video (ke galeri HP, album "SiSi Kamera"), Bagikan, hapus (kanan atas).
/// Sama dengan foto: tetap di aplikasi, tidak dikirim ke server.
class VideoLokalScreen extends StatefulWidget {
  const VideoLokalScreen({super.key, required this.berkas, this.onHapus});
  final File berkas;
  final Future<void> Function()? onHapus;

  @override
  State<VideoLokalScreen> createState() => _VideoLokalScreenState();
}

class _VideoLokalScreenState extends State<VideoLokalScreen> {
  late final VideoPlayerController _v = VideoPlayerController.file(widget.berkas);
  bool _siap = false, _gagal = false, _sibuk = false, _tersimpan = false;

  @override
  void initState() {
    super.initState();
    _v.addListener(_berubah);
    unawaited(_v.initialize().then((_) {
      if (!mounted) return;
      setState(() => _siap = true);
      unawaited(_v.play());
    }, onError: (_) {
      if (mounted) setState(() => _gagal = true);
    }));
  }

  void _berubah() {
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    _v.removeListener(_berubah);
    unawaited(_v.dispose());
    super.dispose();
  }

  Future<void> _unduh() async {
    if (_sibuk) return;
    setState(() => _sibuk = true);
    try {
      if (!await FotoRepository.izinGaleri()) {
        if (mounted) tampilPesan(context, 'Izin galeri ditolak. Izinkan akses foto & video untuk SiSi di Pengaturan HP.');
        return;
      }
      await Gal.putVideo(widget.berkas.path, album: HasilKameraScreen.album);
      if (mounted) setState(() => _tersimpan = true);
    } catch (_) {
      if (mounted) tampilPesan(context, 'Video gagal disimpan ke galeri. Coba lagi.');
    } finally {
      if (mounted) setState(() => _sibuk = false);
    }
  }

  Future<void> _bagikan() async {
    try {
      await Share.shareXFiles([XFile(widget.berkas.path, mimeType: 'video/mp4')], subject: 'Video SiSi Kamera');
    } catch (_) {
      if (mounted) tampilPesan(context, 'Video gagal dibagikan. Coba lagi.');
    }
  }

  Future<void> _hapus() async {
    final ya = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Hapus video ini?'),
        content: const Text('Video dihapus dari penyimpanan aplikasi. Salinan di galeri HP tidak ikut terhapus.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Batal')),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Hapus')),
        ],
      ),
    );
    if (ya != true || !mounted) return;
    await _v.pause();
    await widget.onHapus!();
    if (mounted) Navigator.pop(context, true);
  }

  String _menit(Duration d) => '${d.inMinutes.toString().padLeft(2, '0')}:${(d.inSeconds % 60).toString().padLeft(2, '0')}';

  Widget _pemutar() {
    if (_gagal) return const Text('Video tidak bisa diputar.', style: TextStyle(color: Colors.white70));
    if (!_siap) return const CircularProgressIndicator();
    final nilai = _v.value;
    return GestureDetector(
      onTap: () => unawaited(nilai.isPlaying ? _v.pause() : _v.play()),
      child: AspectRatio(
        aspectRatio: nilai.aspectRatio,
        child: Stack(alignment: Alignment.center, children: [
          VideoPlayer(_v),
          if (!nilai.isPlaying) const Icon(Icons.play_circle_fill_rounded, color: Colors.white, size: 64),
        ]),
      ),
    );
  }

  Widget _kendali() {
    final nilai = _v.value;
    return Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (_siap)
        Row(children: [
          Text(_menit(nilai.position), style: const TextStyle(color: Colors.white70, fontSize: 12)),
          const SizedBox(width: 8),
          Expanded(
            child: VideoProgressIndicator(_v,
                allowScrubbing: true, colors: const VideoProgressColors(playedColor: Color(0xFFFFD23F), bufferedColor: Colors.white24)),
          ),
          const SizedBox(width: 8),
          Text(_menit(nilai.duration), style: const TextStyle(color: Colors.white70, fontSize: 12)),
        ]),
      const SizedBox(height: 12),
      Row(children: [
        Expanded(
          child: FilledButton.icon(
            onPressed: _sibuk || _tersimpan ? null : _unduh,
            icon: _sibuk
                ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                : Icon(_tersimpan ? Icons.check_rounded : Icons.download_rounded, size: 18),
            label: Text(_tersimpan ? 'Tersimpan di Galeri' : 'Download Video'),
          ),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: OutlinedButton.icon(
            style: OutlinedButton.styleFrom(foregroundColor: Colors.white, side: const BorderSide(color: Colors.white54)),
            onPressed: _bagikan,
            icon: const Icon(Icons.share_rounded, size: 18),
            label: const Text('Bagikan'),
          ),
        ),
      ]),
    ]);
  }

  @override
  Widget build(BuildContext context) {
    final lanskap = MediaQuery.of(context).orientation == Orientation.landscape;
    return Scaffold(
      backgroundColor: const Color(0xFF0B0F0D),
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        foregroundColor: Colors.white,
        elevation: 0,
        centerTitle: true,
        title: const Text('Video', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w800)),
        actions: [
          if (widget.onHapus != null) IconButton(tooltip: 'Hapus', icon: const Icon(Icons.delete_outline_rounded), onPressed: () => unawaited(_hapus())),
        ],
      ),
      body: SafeArea(
        child: lanskap
            ? Row(children: [
                Expanded(child: Center(child: _pemutar())),
                SizedBox(width: 300, child: Padding(padding: const EdgeInsets.all(12), child: Center(child: _kendali()))),
              ])
            : Column(children: [
                Expanded(child: Center(child: _pemutar())),
                Padding(padding: const EdgeInsets.all(16), child: _kendali()),
              ]),
      ),
    );
  }
}
