import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

import '../../core/sesi.dart';
import '../../core/wib.dart';
import '../../widgets/sisi_widgets.dart' show tampilPesan;
import '../row/foto_repository.dart';
import '../row/row_repository.dart' show RowError;
import 'proses_foto.dart';

/// Hasil foto kamera: Simpan ke galeri (album "SiSi Kamera" + salinan di folder app `kamera/`), Bagikan, Foto lagi.
class HasilKameraScreen extends StatefulWidget {
  const HasilKameraScreen({
    super.key,
    required this.hasil,
    required this.sesi,
    this.simpanGaleri,
    this.bagikan,
    this.onHapus,
    this.lihatUlang = false,
  });
  final HasilKamera hasil;
  final Sesi sesi;

  /// Penyimpan / pembagi bisa diganti (uji); bawaan = galeri HP + share_plus.
  final Future<String?> Function(HasilKamera hasil)? simpanGaleri;
  final Future<void> Function(HasilKamera hasil)? bagikan;

  /// Ikon tempat sampah di kanan atas (null = tidak ada).
  final Future<void> Function()? onHapus;

  /// Foto dibuka ulang dari Foto Lokal: tombol Download Foto (ke galeri HP) dan Bagikan, keluar tanpa tanya.
  /// Tepat setelah jepret: hanya Simpan dan Foto lagi.
  final bool lihatUlang;

  static const album = 'SiSi Kamera';

  static String namaBerkas(DateTime w, int unik) => 'SiSi_Kamera_${_stempel(w)}_${w.millisecond.toString().padLeft(3, '0')}_$unik';

  static String _stempel(DateTime w) {
    final d = Wib.dinding(w);
    String b(int n) => n.toString().padLeft(2, '0');
    return '${d.year}${b(d.month)}${b(d.day)}_${b(d.hour)}${b(d.minute)}${b(d.second)}';
  }

  @override
  State<HasilKameraScreen> createState() => _HasilKameraScreenState();
}

class _HasilKameraScreenState extends State<HasilKameraScreen> {
  bool _sibuk = false;
  String? _pesan; // hasil simpan terakhir (sukses atau alasan gagal)
  bool _tersimpan = false;
  bool _dibagikan = false;

  /// Foto yang sudah punya salinan di Foto Lokal tidak bisa hilang, jadi keluar tanpa tanya.
  bool get _aman => _tersimpan || _dibagikan || widget.lihatUlang || widget.hasil.berkas != null;

  /// Foto mentah sudah dihapus: keluar tanpa simpan / bagikan = foto hilang, jadi tanya dulu.
  Future<void> _keluar() async {
    if (_aman) {
      Navigator.pop(context);
      return;
    }
    final pilih = await showDialog<String>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Foto belum disimpan. Buang?'),
        content: const Text('Foto ini belum disimpan ke galeri atau dibagikan. Kalau dibuang, foto hilang.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, 'BATAL'), child: const Text('Batal')),
          TextButton(onPressed: () => Navigator.pop(c, 'BUANG'), child: const Text('Buang')),
          FilledButton(onPressed: () => Navigator.pop(c, 'SIMPAN'), child: const Text('Simpan')),
        ],
      ),
    );
    if (!mounted) return;
    if (pilih == 'BUANG') {
      Navigator.pop(context);
    } else if (pilih == 'SIMPAN') {
      await _simpan();
      if (mounted && _tersimpan) Navigator.pop(context);
    }
  }

  bool get _terlaluBesar => widget.hasil.jpeg.length > FotoRepository.maksByte;

  /// Nama unik per foto (milidetik + penanda unik) supaya dua foto sedetik tidak berbagi berkas.
  final int _unik = DateTime.now().microsecondsSinceEpoch;
  String get _nama => HasilKameraScreen.namaBerkas(widget.hasil.waktu, _unik);

  /// Salinan di penyimpanan lokal aplikasi (juga sumber berkas untuk galeri dan bagikan).
  Future<String> _salinApp() async {
    final ada = widget.hasil.berkas;
    if (ada != null && await File(ada).exists()) return ada;
    final dir = Directory(p.join((await getApplicationDocumentsDirectory()).path, 'kamera'));
    await dir.create(recursive: true);
    final f = File(p.join(dir.path, '$_nama.jpg'));
    await f.writeAsBytes(widget.hasil.jpeg, flush: true);
    return f.path;
  }

  /// Simpan (tepat setelah jepret): pastikan ada di Foto Lokal.
  Future<String?> _simpanLokal(HasilKamera h) async {
    await _salinApp();
    return null;
  }

  /// Download Foto: salin ke galeri HP.
  Future<String?> _unduhBawaan(HasilKamera h) async {
    final path = await _salinApp();
    if (!await FotoRepository.izinGaleri()) {
      return 'Izin galeri ditolak, foto belum masuk galeri. Izinkan akses foto untuk SiSi di Pengaturan HP. Foto tetap bisa dibagikan.';
    }
    await FotoRepository.keGaleri(path, nama: _nama, album: HasilKameraScreen.album);
    return null;
  }

  Future<void> _simpan() async {
    if (_sibuk) return;
    setState(() => _sibuk = true);
    try {
      final gagal = await (widget.simpanGaleri ?? (widget.lihatUlang ? _unduhBawaan : _simpanLokal))(widget.hasil);
      if (!mounted) return;
      setState(() {
        _tersimpan = gagal == null;
        _pesan = gagal ?? 'Foto Tersimpan di Galeri';
      });
    } on RowError catch (e) {
      if (mounted) setState(() => _pesan = e.pesan);
    } catch (_) {
      if (mounted) setState(() => _pesan = 'Foto gagal disimpan. Coba lagi.');
    } finally {
      if (mounted) setState(() => _sibuk = false);
    }
  }

  Future<void> _hapus() async {
    final ya = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Hapus foto ini?'),
        content: const Text('Foto dihapus dari penyimpanan aplikasi. Salinan di galeri HP tidak ikut terhapus.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Batal')),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Hapus')),
        ],
      ),
    );
    if (ya != true || !mounted) return;
    await widget.onHapus!();
    if (mounted) Navigator.pop(context, true);
  }

  Future<void> _bagikan() async {
    if (_sibuk) return;
    try {
      final b = widget.bagikan;
      if (b != null) {
        await b(widget.hasil);
        _dibagikan = true;
      } else {
        final path = await _salinApp();
        await Share.shareXFiles([XFile(path, mimeType: 'image/jpeg')], subject: 'Foto SiSi Kamera');
        _dibagikan = true;
      }
    } catch (_) {
      if (mounted) tampilPesan(context, 'Foto gagal dibagikan. Coba lagi.');
    }
  }

  Widget _kartu(IconData ikon, Color warna, String teks) => Container(
        margin: const EdgeInsets.only(bottom: 8),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(color: warna, borderRadius: BorderRadius.circular(12)),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Icon(ikon, color: Colors.white, size: 20),
          const SizedBox(width: 10),
          Expanded(child: Text(teks, style: const TextStyle(color: Colors.white, fontSize: 13, fontWeight: FontWeight.w700))),
        ]),
      );

  Widget _tombol() {
    final simpan = FilledButton.icon(
      onPressed: _sibuk || _terlaluBesar || _tersimpan ? null : _simpan,
      icon: _sibuk
          ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
          : Icon(_tersimpan ? Icons.check_rounded : Icons.download_rounded, size: 18),
      label: Text(_tersimpan ? 'Tersimpan' : (widget.lihatUlang ? 'Download Foto' : 'Simpan')),
    );
    final bagi = OutlinedButton.icon(
      style: OutlinedButton.styleFrom(foregroundColor: Colors.white, side: const BorderSide(color: Colors.white54)),
      onPressed: _sibuk ? null : _bagikan,
      icon: const Icon(Icons.share_rounded, size: 18),
      label: const Text('Bagikan'),
    );
    final lagi = OutlinedButton.icon(
      style: OutlinedButton.styleFrom(foregroundColor: Colors.white, side: const BorderSide(color: Colors.white54)),
      onPressed: _sibuk ? null : () => unawaited(_keluar()),
      icon: const Icon(Icons.camera_alt_rounded, size: 18),
      label: const Text('Foto lagi'),
    );
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
      if (!widget.hasil.adaKoordinat && !widget.lihatUlang)
        _kartu(Icons.location_off_rounded, const Color(0xFFB91C1C),
            'Koordinat belum didapat. Foto ini tidak memuat titik lokasi. Kalau perlu bukti lokasi, ambil ulang di tempat terbuka.'),
      if (_terlaluBesar)
        _kartu(Icons.warning_amber_rounded, const Color(0xFFB45309), 'Ukuran foto lebih dari 2 MB, tidak bisa disimpan. Ambil ulang.'),
      if (_pesan != null)
        _kartu(_tersimpan ? Icons.check_circle_rounded : Icons.info_outline_rounded, _tersimpan ? const Color(0xFF15803D) : const Color(0xFFB45309),
            _pesan!),
      Row(children: [
        Expanded(child: simpan),
        const SizedBox(width: 8),
        Expanded(child: widget.lihatUlang ? bagi : lagi),
      ]),
    ]);
  }

  @override
  Widget build(BuildContext context) {
    final lanskap = MediaQuery.of(context).orientation == Orientation.landscape;
    final foto = Image.memory(widget.hasil.jpeg, fit: BoxFit.contain, gaplessPlayback: true);
    return PopScope(
      canPop: _aman,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) unawaited(_keluar());
      },
      child: Scaffold(
        backgroundColor: const Color(0xFF0B0F0D),
        appBar: AppBar(
          backgroundColor: Colors.transparent,
          foregroundColor: Colors.white,
          elevation: 0,
          centerTitle: true,
          title: Text(_tersimpan ? 'Foto tersimpan' : 'Hasil foto', style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w800)),
          actions: [
            if (widget.onHapus != null)
              IconButton(tooltip: 'Hapus', icon: const Icon(Icons.delete_outline_rounded), onPressed: _sibuk ? null : () => unawaited(_hapus())),
          ],
        ),
        body: SafeArea(
          child: lanskap
              ? Row(children: [
                  Expanded(child: Center(child: foto)),
                  SizedBox(width: 280, child: Padding(padding: const EdgeInsets.all(12), child: SingleChildScrollView(child: _tombol()))),
                ])
              : Column(children: [
                  Expanded(child: Center(child: foto)),
                  Padding(padding: const EdgeInsets.all(16), child: _tombol()),
                ]),
        ),
      ),
    );
  }
}
