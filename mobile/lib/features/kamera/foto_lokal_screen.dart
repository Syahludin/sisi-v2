import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';

import '../../core/sesi.dart';
import '../../core/wib.dart';
import 'foto_lokal.dart';
import 'hasil_kamera_screen.dart';
import 'proses_foto.dart';
import 'video_lokal_screen.dart';

/// Foto Lokal: foto dan video kamera yang tersimpan di aplikasi (terbaru dulu). Ketuk = buka; tekan lama = pilih lalu hapus.
class FotoLokalScreen extends StatefulWidget {
  const FotoLokalScreen({super.key, required this.sesi, required this.lokal});
  final Sesi sesi;
  final FotoLokal lokal;

  @override
  State<FotoLokalScreen> createState() => _FotoLokalScreenState();
}

class _FotoLokalScreenState extends State<FotoLokalScreen> {
  List<File>? _foto;
  final Set<String> _pilih = {};

  @override
  void initState() {
    super.initState();
    unawaited(_muat());
  }

  Future<void> _muat() async {
    final d = await widget.lokal.daftar();
    if (mounted) setState(() => _foto = d);
  }

  Future<void> _buka(File f) async {
    if (FotoLokal.video(f.path)) {
      await Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => VideoLokalScreen(berkas: f, onHapus: () => widget.lokal.hapus(f))));
      await _muat();
      return;
    }
    final HasilKamera hasil;
    try {
      hasil = HasilKamera(
        jpeg: await f.readAsBytes(),
        adaKoordinat: true,
        adaPeta: true,
        waktu: FotoLokal.waktuDari(f.path) ?? DateTime.now(),
        berkas: f.path,
      );
    } on FileSystemException {
      await _muat();
      return;
    }
    if (!mounted) return;
    await Navigator.of(context).push(MaterialPageRoute<void>(
      builder: (_) => HasilKameraScreen(hasil: hasil, sesi: widget.sesi, lihatUlang: true, onHapus: () => widget.lokal.hapus(f)),
    ));
    await _muat();
  }

  Future<void> _hapusPilihan() async {
    final jumlah = _pilih.length;
    final ya = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text('Hapus $jumlah foto?'),
        content: const Text('Foto dihapus dari penyimpanan aplikasi. Salinan di galeri HP tidak ikut terhapus.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Batal')),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Hapus')),
        ],
      ),
    );
    if (ya != true) return;
    for (final f in _foto ?? const <File>[]) {
      if (_pilih.contains(f.path)) await widget.lokal.hapus(f);
    }
    _pilih.clear();
    await _muat();
  }

  void _ketuk(File f) {
    if (_pilih.isEmpty) {
      unawaited(_buka(f));
    } else {
      _alih(f);
    }
  }

  void _alih(File f) => setState(() => _pilih.contains(f.path) ? _pilih.remove(f.path) : _pilih.add(f.path));

  String _tanggal(File f) {
    final w = FotoLokal.waktuDari(f.path);
    if (w == null) return '';
    final d = Wib.dinding(w);
    String b(int n) => n.toString().padLeft(2, '0');
    return '${b(d.day)}/${b(d.month)}/${d.year} ${b(d.hour)}:${b(d.minute)}';
  }

  @override
  Widget build(BuildContext context) {
    final foto = _foto;
    final memilih = _pilih.isNotEmpty;
    return PopScope(
      canPop: !memilih,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) setState(_pilih.clear);
      },
      child: Scaffold(
        backgroundColor: const Color(0xFF0B0F0D),
        appBar: AppBar(
          backgroundColor: Colors.transparent,
          foregroundColor: Colors.white,
          elevation: 0,
          title: Text(memilih ? '${_pilih.length} dipilih' : 'Foto Lokal', style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800)),
          actions: [
            if (memilih) IconButton(tooltip: 'Hapus', icon: const Icon(Icons.delete_outline_rounded), onPressed: () => unawaited(_hapusPilihan())),
          ],
        ),
        body: foto == null
            ? const Center(child: CircularProgressIndicator())
            : foto.isEmpty
                ? const Center(child: Text('Belum ada foto.', style: TextStyle(color: Colors.white70)))
                : Column(children: [
                    Expanded(
                      child: GridView.builder(
                        padding: const EdgeInsets.all(4),
                        gridDelegate:
                            const SliverGridDelegateWithMaxCrossAxisExtent(maxCrossAxisExtent: 140, mainAxisSpacing: 4, crossAxisSpacing: 4),
                        itemCount: foto.length,
                        itemBuilder: (_, i) {
                          final f = foto[i];
                          final dipilih = _pilih.contains(f.path);
                          return GestureDetector(
                            onTap: () => _ketuk(f),
                            onLongPress: () => _alih(f),
                            child: Semantics(
                              label: '${FotoLokal.video(f.path) ? 'Video' : 'Foto'} ${_tanggal(f)}',
                              selected: dipilih,
                              child: Stack(fit: StackFit.expand, children: [
                                Image.file(FotoLokal.video(f.path) ? FotoLokal.mini(f) : f,
                                    fit: BoxFit.cover, cacheWidth: 300, errorBuilder: (_, __, ___) => const ColoredBox(color: Colors.white12)),
                                if (FotoLokal.video(f.path))
                                  const Center(child: Icon(Icons.play_circle_fill_rounded, color: Colors.white, size: 36)),
                                if (dipilih) const ColoredBox(color: Color(0x884CAF50)),
                                if (dipilih)
                                  const Positioned(top: 6, right: 6, child: Icon(Icons.check_circle_rounded, color: Colors.white, size: 22)),
                              ]),
                            ),
                          );
                        },
                      ),
                    ),
                  ]),
      ),
    );
  }
}
