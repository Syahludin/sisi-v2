import 'dart:async';
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';

import '../../core/gps.dart';
import '../../core/sesi.dart';
import '../../theme/app_colors.dart';
import '../hartek/foto_lapangan.dart';
import '../row/watermark.dart';
import '../tiang/tiang_model.dart';
import '../tiang/tiang_repository.dart';
import 'data_tiang_model.dart';
import 'penyulang_awal.dart';

/// 11 Des 2026 (Ketua): kartu awal layar Inspeksi Tiang Tier 1 - rancangan docs/superpowers/specs/ (2026-12-11, inspeksi tiang terverifikasi),
/// mockup docs/superpowers/specs/mockup/ (inspeksi tiang terverifikasi, history).
/// - [KartuHistoryTiang] (tiang terverifikasi): koordinat tetap, foto lama sebagai pembanding, foto terbaru wajib.
/// - [KartuCekDataTiang] (tiang terverifikasi): Sama / Tidak sama per komponen Data Tiang.
/// - [KartuFotoTitik] (tiang belum punya data): foto tiang + foto konstruksi + titik GPS otomatis, tanpa pembanding.
/// Semua kartu bisa dilipat dan terbuka secara default.

/// Kartu putih bernomor yang bisa dilipat (gaya sama dengan kartu Data Tiang / Data Inspeksi).
class KartuLipat extends StatefulWidget {
  const KartuLipat({super.key, required this.nomor, required this.judul, required this.status, required this.warna, required this.isi, this.bukaAwal = true});
  final int nomor;
  final String judul, status;
  final Color warna;
  final Widget isi;
  final bool bukaAwal;

  @override
  State<KartuLipat> createState() => _KartuLipatState();
}

class _KartuLipatState extends State<KartuLipat> {
  late bool _buka = widget.bukaAwal;

  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.only(bottom: 12),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: AppColors.brand600.withValues(alpha: .35))),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          InkWell(
            onTap: () => setState(() => _buka = !_buka),
            borderRadius: BorderRadius.circular(14),
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 10, 8, 10),
              child: Row(children: [
                CircleAvatar(radius: 12, backgroundColor: AppColors.brand700, child: Text('${widget.nomor}', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: 12))),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(widget.judul, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 14, color: AppColors.brand950)),
                    Text(widget.status, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: widget.warna)),
                  ]),
                ),
                Icon(_buka ? Icons.expand_less : Icons.expand_more, color: AppColors.neutral500),
              ]),
            ),
          ),
          if (_buka) Padding(padding: const EdgeInsets.fromLTRB(12, 0, 12, 12), child: widget.isi),
        ]),
      );
}

const _bulan = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

/// "3 Des 2026" dari waktu ISO (zona HP); kosong bila tidak terbaca.
String tanggalSingkat(String iso) {
  final t = DateTime.tryParse(iso.trim())?.toLocal();
  return t == null ? '' : '${t.day} ${_bulan[t.month - 1]} ${t.year}';
}

/// Titik tiang bergembok (tidak bisa diedit).
class _BarisKoordinat extends StatelessWidget {
  const _BarisKoordinat({required this.label, required this.nilai, this.sub = ''});
  final String label, nilai, sub;

  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.only(bottom: 10),
        padding: const EdgeInsets.fromLTRB(12, 9, 12, 9),
        decoration: BoxDecoration(color: AppColors.gadingTerang, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.garisGading)),
        child: Row(children: [
          const Icon(Icons.place_outlined, size: 20, color: AppColors.brand700),
          const SizedBox(width: 8),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(label, style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: AppColors.neutral500)),
              Text(nilai.isEmpty ? '-' : nilai, style: const TextStyle(fontFamily: 'monospace', fontSize: 13, fontWeight: FontWeight.w700, color: AppColors.neutral900)),
              if (sub.isNotEmpty) Text(sub, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: AppColors.neutral500)),
            ]),
          ),
          const Icon(Icons.lock_outline_rounded, size: 18, color: AppColors.neutral500),
        ]),
      );
}

/// Pengganti kamera untuk uji widget (kamera tidak ada di mesin uji); null = kamera sungguhan.
@visibleForTesting
Future<String?> Function(String slot)? ambilFotoTiangUji;

/// Ambil foto tiang / konstruksi baru (kamera). Mengembalikan path berkas, null bila dibatalkan.
Future<String?> ambilFotoTiangBaru(BuildContext context, Sesi sesi, Tiang tiang, String slot, String label, {String? pathAda, String koordinat = ''}) {
  final uji = ambilFotoTiangUji;
  if (uji != null) return uji(slot);
  return FotoLapangan.ambil(context,
      label: label,
      folder: 'tiang',
      pathAda: pathAda,
      pratinjau: DataWatermark(
        modul: 'TIANG',
        kodeEksekusi: tiang.nomorTampil.isEmpty ? (tiang.nama.isEmpty ? 'Tiang' : tiang.nama) : tiang.nomorTampil,
        ulp: sesi.ulp,
        tim: sesi.timNama.isEmpty ? 'Petugas' : sesi.timNama,
        subTim: sesi.nama,
        penyulang: tiang.daftarPenyulang.isEmpty ? null : tiang.daftarPenyulang.first,
        section: null,
        waktu: DateTime.now(),
        koordinat: koordinat.isEmpty ? null : koordinat,
        diameter: null,
        jenis: 'Inspeksi Tiang',
        slot: label,
        labelKode: 'Tiang',
        tampilDiameter: false,
      ));
}

/// Kotak foto terbaru (kamera). [galat] = ditandai merah (wajib belum diambil).
class _KotakFotoBaru extends StatelessWidget {
  const _KotakFotoBaru({super.key, required this.path, required this.onTap, this.galat = false});
  final String? path;
  final VoidCallback onTap;
  final bool galat;

  @override
  Widget build(BuildContext context) {
    final ada = path != null && path!.isNotEmpty;
    return AspectRatio(
      aspectRatio: 4 / 3,
      child: Material(
        color: ada ? AppColors.brand700 : AppColors.neutral100,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: BorderSide(color: galat ? AppColors.red600 : (ada ? AppColors.brand700 : AppColors.neutral300), width: 2)),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Stack(fit: StackFit.expand, children: [
            if (ada)
              Image.file(File(path!), fit: BoxFit.cover, gaplessPlayback: true)
            else
              Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                Icon(Icons.add_a_photo_outlined, size: 26, color: galat ? AppColors.red600 : AppColors.neutral500),
                const SizedBox(height: 4),
                Text('ketuk untuk foto', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: galat ? AppColors.red700 : AppColors.neutral500)),
              ]),
            Positioned(
              left: 6,
              bottom: 6,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                decoration: BoxDecoration(color: ada ? Colors.black54 : AppColors.emasTeks, borderRadius: BorderRadius.circular(8)),
                child: Text(ada ? 'Terbaru · ketuk ulang' : 'Foto baru wajib', style: const TextStyle(color: Colors.white, fontSize: 10, fontWeight: FontWeight.w700)),
              ),
            ),
          ]),
        ),
      ),
    );
  }
}

/// Foto lama (pembanding) dari server; tanpa sinyal memakai salinan terakhir di HP.
class _KotakFotoLama extends StatelessWidget {
  const _KotakFotoLama({super.key, required this.bytes, required this.memuat, required this.ada, required this.keterangan});
  final Uint8List? bytes;
  final bool memuat, ada;
  final String keterangan;

  @override
  Widget build(BuildContext context) => AspectRatio(
        aspectRatio: 4 / 3,
        child: Material(
          color: AppColors.neutral100,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: const BorderSide(color: AppColors.neutral200)),
          clipBehavior: Clip.antiAlias,
          child: Stack(fit: StackFit.expand, children: [
            if (bytes != null)
              Image.memory(bytes!, fit: BoxFit.cover, gaplessPlayback: true)
            else
              Center(
                child: memuat
                    ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2))
                    : Icon(ada ? Icons.cloud_done_outlined : Icons.image_not_supported_outlined, color: AppColors.neutral400),
              ),
            Positioned(
              left: 6,
              bottom: 6,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                decoration: BoxDecoration(color: Colors.black54, borderRadius: BorderRadius.circular(8)),
                child: Text(keterangan, style: const TextStyle(color: Colors.white, fontSize: 10, fontWeight: FontWeight.w700)),
              ),
            ),
          ]),
        ),
      );
}

/// Titik GPS petugas yang mengikuti posisi HP (baca saja). Langganan dibuka saat widget tampil, ditutup saat dibuang.
class TitikGpsPetugas extends StatefulWidget {
  const TitikGpsPetugas({super.key, required this.onHasil, this.label = 'Koordinat (GPS HP, mengikuti posisi)'});
  final void Function(({String koordinat, double? akurasiM}) h) onHasil;
  final String label;

  @override
  State<TitikGpsPetugas> createState() => _TitikGpsPetugasState();
}

class _TitikGpsPetugasState extends State<TitikGpsPetugas> {
  StreamSubscription<Position>? _sub;
  String _nilai = '';
  double? _akurasi;

  @override
  void initState() {
    super.initState();
    unawaited(_mulai());
  }

  Future<void> _mulai() async {
    try {
      await Gps.siapkan();
      if (!mounted) return;
      _sub = Gps.aliran().listen((p) {
        if (!Gps.layak(p) || !mounted) return;
        final teks = '${p.latitude.toStringAsFixed(6)}, ${p.longitude.toStringAsFixed(6)}';
        setState(() {
          _nilai = teks;
          _akurasi = p.accuracy;
        });
        widget.onHasil((koordinat: teks, akurasiM: p.accuracy));
      }, onError: (_) {});
    } catch (_) {
      // GPS tidak tersedia (uji / izin ditolak): titik tiang dipakai
    }
  }

  @override
  void dispose() {
    _sub?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => _BarisKoordinat(
        label: widget.label,
        nilai: _nilai.isEmpty ? 'Menunggu sinyal GPS…' : _nilai,
        sub: _akurasi == null ? '' : 'akurasi ±${_akurasi!.round()} m',
      );
}

/// Kartu 1 (tiang terverifikasi): History Tiang.
class KartuHistoryTiang extends StatefulWidget {
  const KartuHistoryTiang({
    super.key,
    required this.sesi,
    required this.tiang,
    required this.repo,
    required this.foto,
    required this.onFoto,
    required this.adaPerubahan,
    required this.onGps,
    this.coba = false,
  });
  final Sesi sesi;
  final Tiang tiang;
  final TiangRepository repo;

  /// slot (TIANG / KEPALA) -> path foto terbaru yang sudah diambil petugas.
  final Map<String, String> foto;
  final void Function(String slot, String path) onFoto;

  /// Ada komponen Tidak sama: koordinat berganti ke GPS HP (ikut usulan).
  final bool adaPerubahan;
  final void Function(({String koordinat, double? akurasiM}) h) onGps;
  final bool coba;

  @override
  State<KartuHistoryTiang> createState() => _KartuHistoryTiangState();
}

class _KartuHistoryTiangState extends State<KartuHistoryTiang> {
  final Map<String, Uint8List> _lama = {};
  final Set<String> _memuat = {};

  @override
  void initState() {
    super.initState();
    unawaited(_muatLama());
  }

  Future<void> _muatLama() async {
    for (final slot in slotFotoTerbaru) {
      if (!widget.tiang.adaFoto(slot)) continue;
      if (mounted) setState(() => _memuat.add(slot));
      try {
        final b = await widget.repo.foto(widget.sesi, widget.tiang.id, slot);
        if (mounted) setState(() => _lama[slot] = Uint8List.fromList(b));
      } catch (_) {
        // tanpa sinyal dan belum pernah dimuat: kotak tetap bertanda foto sudah ada
      }
      if (mounted) setState(() => _memuat.remove(slot));
    }
  }

  String _keterangan(String slot) {
    final pada = tanggalSingkat(widget.tiang.teks(slot == 'TIANG' ? 'fotoTiangPada' : 'fotoKepalaPada'));
    return pada.isEmpty ? 'Sebelumnya · foto asli' : 'Sebelumnya · $pada';
  }

  Future<void> _ambil(String slot, String label) async {
    try {
      final p = await ambilFotoTiangBaru(context, widget.sesi, widget.tiang, slot, label,
          pathAda: widget.foto[slot], koordinat: widget.tiang.lat == null ? '' : '${widget.tiang.lat!.toStringAsFixed(6)}, ${widget.tiang.lng!.toStringAsFixed(6)}');
      if (p != null && mounted) widget.onFoto(slot, p);
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e'.replaceFirst('Exception: ', ''))));
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = widget.tiang;
    final n = slotFotoTerbaru.where((s) => (widget.foto[s] ?? '').isNotEmpty).length;
    final koordinat = t.lat == null || t.lng == null ? '' : '${t.lat!.toStringAsFixed(6)}, ${t.lng!.toStringAsFixed(6)}';
    return KartuLipat(
      nomor: 1,
      judul: 'History Tiang',
      status: n == 2 ? 'Foto terbaru lengkap' : 'Foto terbaru $n/2',
      warna: n == 2 ? AppColors.success600 : AppColors.emasTeks,
      isi: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        if (widget.adaPerubahan)
          TitikGpsPetugas(onHasil: widget.onGps, label: 'Koordinat (GPS HP, ikut usulan perubahan)')
        else
          _BarisKoordinat(label: 'Koordinat (data tiang)', nilai: koordinat),
        for (final (slot, label) in slotFotoTiang) ...[
          Padding(padding: const EdgeInsets.only(top: 6, bottom: 6), child: Text(label, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: AppColors.brand950))),
          Row(children: [
            Expanded(child: _KotakFotoLama(key: ValueKey('foto-lama-$slot'), bytes: _lama[slot], memuat: _memuat.contains(slot), ada: t.adaFoto(slot), keterangan: _keterangan(slot))),
            const SizedBox(width: 8),
            Expanded(child: _KotakFotoBaru(key: ValueKey('foto-baru-$slot'), path: widget.foto[slot], galat: widget.coba && (widget.foto[slot] ?? '').isEmpty, onTap: () => _ambil(slot, label))),
          ]),
        ],
      ]),
    );
  }
}

/// Kartu 1 (tiang belum punya data): Foto & Titik Tiang, tanpa pembanding. 11 Des 2026 (Ketua): ditambah Jumlah Penyulang (1-3)
/// + kartu Bantuan Penyulang (Penyulang -> Section -> Segmen per penyulang, master yang sama dengan Data Tiang); mockup
/// docs/superpowers/specs/mockup/tiang-belum-verifikasi-jumlah-penyulang.html. [penyulang] diubah di tempat, lalu [onUbahPenyulang] dipanggil.
class KartuFotoTitik extends StatelessWidget {
  const KartuFotoTitik({
    super.key,
    required this.sesi,
    required this.tiang,
    required this.foto,
    required this.onFoto,
    required this.onGps,
    required this.penyulang,
    required this.pilihan,
    required this.onUbahPenyulang,
    this.koordinat = '',
    this.coba = false,
  });
  final Sesi sesi;
  final Tiang tiang;
  final Map<String, String> foto;
  final void Function(String slot, String path) onFoto;
  final void Function(({String koordinat, double? akurasiM}) h) onGps;
  final DaftarPenyulangAwal penyulang;
  final PilihanTiang pilihan;
  final VoidCallback onUbahPenyulang;
  final String koordinat;
  final bool coba;

  Future<void> _ambil(BuildContext context, String slot, String label) async {
    try {
      final p = await ambilFotoTiangBaru(context, sesi, tiang, slot, label, pathAda: foto[slot], koordinat: koordinat);
      if (p != null) onFoto(slot, p);
    } catch (e) {
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e'.replaceFirst('Exception: ', ''))));
    }
  }

  @override
  Widget build(BuildContext context) {
    final n = slotFotoTerbaru.where((s) => (foto[s] ?? '').isNotEmpty).length;
    final lengkap = n == 2 && penyulang.lengkap;
    final jmlGalat = coba && penyulang.banyak == 0;
    return KartuLipat(
      nomor: 1,
      judul: 'Foto & Titik Tiang',
      status: '${lengkap ? 'Lengkap' : 'Belum lengkap'} · ${penyulang.banyak > 0 ? '${penyulang.banyak} penyulang' : 'penyulang belum dipilih'} · Foto $n/2',
      warna: lengkap ? AppColors.success600 : AppColors.emasTeks,
      isi: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        TitikGpsPetugas(onHasil: onGps),
        const Padding(padding: EdgeInsets.only(top: 10, bottom: 6), child: Text('Jumlah Penyulang yang diinspeksi', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: AppColors.brand950))),
        Container(
          key: const ValueKey('jumlah-penyulang-awal'),
          decoration: jmlGalat ? BoxDecoration(borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.red600, width: 1.5)) : null,
          child: SegmentedButton<int>(
            segments: const [ButtonSegment(value: 1, label: Text('1')), ButtonSegment(value: 2, label: Text('2')), ButtonSegment(value: 3, label: Text('3'))],
            selected: penyulang.banyak == 0 ? <int>{} : {penyulang.banyak},
            emptySelectionAllowed: true,
            showSelectedIcon: false,
            onSelectionChanged: (v) {
              if (v.isEmpty) return;
              penyulang.jumlah(v.first);
              onUbahPenyulang();
            },
          ),
        ),
        if (penyulang.banyak == 0)
          const Padding(padding: EdgeInsets.only(top: 6), child: Text('Pilih jumlah penyulang dulu. Kartu bantuan akan muncul.', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: AppColors.neutral500)))
        else
          Container(
            key: const ValueKey('bantuan-penyulang'),
            margin: const EdgeInsets.only(top: 10),
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(color: AppColors.gadingTerang, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.garisGading)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              const Text('Bantuan Penyulang', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 13, color: AppColors.brand950)),
              const Text('Pilih penyulang, section, dan segmen tiang ini. Dipakai untuk memilih penyulang di Data Inspeksi.', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: AppColors.neutral500)),
              for (var i = 0; i < penyulang.banyak; i++) _BlokPenyulangAwal(key: ValueKey('blok-penyulang-$i'), daftar: penyulang, i: i, pilihan: pilihan, onUbah: onUbahPenyulang, coba: coba),
            ]),
          ),
        for (final (slot, label) in slotFotoTiang) ...[
          Padding(padding: const EdgeInsets.only(top: 6, bottom: 6), child: Text(label, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: AppColors.brand950))),
          _KotakFotoBaru(key: ValueKey('foto-baru-$slot'), path: foto[slot], galat: coba && (foto[slot] ?? '').isEmpty, onTap: () => _ambil(context, slot, label)),
        ],
      ]),
    );
  }
}

/// Satu penyulang pada kartu bantuan: Penyulang, Section (aktif setelah penyulang), Segmen (aktif setelah section). Yang belum lengkap
/// diberi border merah + "Belum lengkap: ..." saat [coba].
class _BlokPenyulangAwal extends StatelessWidget {
  const _BlokPenyulangAwal({super.key, required this.daftar, required this.i, required this.pilihan, required this.onUbah, required this.coba});
  final DaftarPenyulangAwal daftar;
  final int i;
  final PilihanTiang pilihan;
  final VoidCallback onUbah;
  final bool coba;

  @override
  Widget build(BuildContext context) {
    final b = daftar.blok[i];
    final g = daftar.galat(i);
    final merah = coba && g.isNotEmpty;
    final seksi = pilihan.sectionDari(b.penyulang);
    final segmen = pilihan.segmenDari(b.penyulang, b.sectionId);
    final p = b.penyulang;
    Widget baris(Widget a, Widget c) => Row(crossAxisAlignment: CrossAxisAlignment.start, children: [Expanded(child: a), const SizedBox(width: 8), Expanded(child: c)]);
    return Container(
      margin: const EdgeInsets.only(top: 8),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
          color: merah ? const Color(0xFFFFFAF9) : Colors.white, borderRadius: BorderRadius.circular(12), border: Border.all(color: merah ? AppColors.red600 : AppColors.garisGading, width: merah ? 1.5 : 1)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text('Penyulang ${i + 1}', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 12.5, color: AppColors.brand700)),
        const SizedBox(height: 8),
        _dropdown('Penyulang', p, [for (final x in daftar.pilihanBebas({...pilihan.penyulang, if (p.isNotEmpty) p}, i)) (x, x)], (v) {
          daftar.pilihPenyulang(i, v);
          onUbah();
        }, kunci: ValueKey('awal-pny-$i-$p')),
        const SizedBox(height: 8),
        baris(
          IgnorePointer(
            ignoring: p.isEmpty,
            child: Opacity(
              opacity: p.isEmpty ? .5 : 1,
              child: _dropdown('Section', b.sectionId, [for (final s in seksi) (s.sectionId, s.section)], (v) {
                daftar.pilihSection(i, v);
                onUbah();
              }, kunci: ValueKey('awal-sec-$i-$p-${b.sectionId}')),
            ),
          ),
          IgnorePointer(
            ignoring: b.sectionId.isEmpty,
            child: Opacity(
              opacity: b.sectionId.isEmpty ? .5 : 1,
              child: _dropdown('Segmen', b.segmenId, [for (final s in segmen) ('${s['segmenId']}', '${s['nama'] ?? s['segmenId']}')], (v) {
                daftar.pilihSegmen(i, v);
                onUbah();
              }, kunci: ValueKey('awal-seg-$i-$p-${b.sectionId}-${b.segmenId}')),
            ),
          ),
        ),
        if (merah) Padding(padding: const EdgeInsets.only(top: 6), child: Text('Belum lengkap: ${g.join(', ')}', style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: AppColors.red700))),
      ]),
    );
  }
}

/// Kartu 2 (tiang terverifikasi): Data Tiang dengan cek Sama / Tidak sama per komponen.
class KartuCekDataTiang extends StatelessWidget {
  const KartuCekDataTiang({super.key, required this.cek, required this.pilihan, required this.onUbah, this.coba = false});
  final CekDataTiang cek;
  final PilihanTiang pilihan;

  /// Isian berubah: layar induk membangun ulang (kunci Data Inspeksi, koordinat, bar simpan).
  final VoidCallback onUbah;
  final bool coba;

  @override
  Widget build(BuildContext context) {
    final sisa = cek.belumDijawab;
    final status = sisa > 0
        ? '$sisa komponen belum dijawab'
        : cek.adaPerubahan
            ? 'Ada perubahan · menunggu verifikasi admin'
            : 'Semua sama';
    final warna = sisa > 0 ? AppColors.emasTeks : (cek.adaPerubahan ? AppColors.red700 : AppColors.success600);
    return KartuLipat(
      nomor: 2,
      judul: 'Data Tiang',
      status: status,
      warna: warna,
      isi: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        for (final k in KomponenCek.values) _BarisCek(key: ValueKey('cek-${k.name}'), cek: cek, k: k, pilihan: pilihan, onUbah: onUbah, galat: coba && cek.jawaban(k) == null),
        if (cek.adaPerubahan)
          Container(
            key: const ValueKey('cek-catatan'),
            margin: const EdgeInsets.only(top: 2),
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
                color: Colors.white, borderRadius: BorderRadius.circular(12), border: Border.all(color: coba && cek.catatanKurang ? AppColors.red600 : AppColors.garisGading, width: coba && cek.catatanKurang ? 1.5 : 1)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Row(children: [
                Expanded(child: Text('Catatan Perubahan', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 13, color: AppColors.brand950))),
                Text('wajib', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: AppColors.red700)),
              ]),
              const SizedBox(height: 6),
              TextFormField(
                initialValue: cek.catatan,
                maxLines: 3,
                maxLength: 300,
                decoration: const InputDecoration(hintText: 'Alasan / keterangan perubahan data', border: OutlineInputBorder()),
                onChanged: (v) {
                  final kurangSebelum = cek.catatanKurang;
                  cek.catatan = v;
                  if (kurangSebelum != cek.catatanKurang) onUbah();
                },
              ),
            ]),
          ),
      ]),
    );
  }
}

class _BarisCek extends StatelessWidget {
  const _BarisCek({super.key, required this.cek, required this.k, required this.pilihan, required this.onUbah, this.galat = false});
  final CekDataTiang cek;
  final KomponenCek k;
  final PilihanTiang pilihan;
  final VoidCallback onUbah;
  final bool galat;

  Widget _tombol(BuildContext context, String teks, IconData ikon, bool sama) {
    final aktif = cek.jawaban(k) == sama;
    final warna = sama ? AppColors.success700 : AppColors.accent700;
    return Expanded(
      child: Material(
        color: aktif ? (sama ? AppColors.success100 : AppColors.accent100) : Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12), side: BorderSide(color: aktif ? warna : AppColors.neutral300, width: aktif ? 1.5 : 1)),
        child: InkWell(
          key: ValueKey('cek-${k.name}-${sama ? 'sama' : 'beda'}'),
          borderRadius: BorderRadius.circular(12),
          onTap: () {
            cek.jawab(k, sama);
            onUbah();
          },
          child: Container(
            constraints: const BoxConstraints(minHeight: 40),
            alignment: Alignment.center,
            child: Row(mainAxisSize: MainAxisSize.min, children: [
              Icon(ikon, size: 16, color: aktif ? warna : AppColors.neutral500),
              const SizedBox(width: 5),
              Flexible(child: Text(teks, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontWeight: FontWeight.w800, fontSize: 13, color: aktif ? warna : AppColors.neutral700))),
            ]),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.only(bottom: 8),
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(
            color: galat ? const Color(0xFFFFFAF9) : Colors.white,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: galat ? AppColors.red600 : AppColors.garisGading, width: galat ? 1.5 : 1)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Flexible(child: Text(labelKomponenCek(k), style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 13, color: AppColors.brand950))),
            const SizedBox(width: 10),
            Expanded(child: Text(cek.nilaiAsli(k), textAlign: TextAlign.end, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.neutral700))),
          ]),
          const SizedBox(height: 8),
          Row(children: [_tombol(context, 'Sama', Icons.check_rounded, true), const SizedBox(width: 6), _tombol(context, 'Tidak sama', Icons.edit_outlined, false)]),
          if (cek.jawaban(k) == false) ...[
            const Divider(height: 18),
            const Text('Data yang benar', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: AppColors.neutral700)),
            const SizedBox(height: 6),
            _Isian(cek: cek, k: k, pilihan: pilihan, onUbah: onUbah),
          ],
        ]),
      );
}

String _rapi(String s) => s.isEmpty ? s : s[0].toUpperCase() + s.substring(1).toLowerCase();

/// Dropdown satu pilihan; [nilai] di luar [isi] dianggap belum dipilih.
Widget _dropdown(String label, String nilai, List<(String, String)> isi, void Function(String) ubah, {Key? kunci}) => DropdownButtonFormField<String>(
      key: kunci ?? ValueKey('$label|${isi.length}|$nilai'),
      initialValue: isi.any((x) => x.$1 == nilai) ? nilai : '',
      isExpanded: true,
      decoration: InputDecoration(labelText: label, isDense: true, border: const OutlineInputBorder()),
      items: [
        DropdownMenuItem(value: '', child: Text('Pilih', style: TextStyle(color: AppColors.neutral500.withValues(alpha: .9)))),
        for (final (k, v) in isi) DropdownMenuItem(value: k, child: Text(v, overflow: TextOverflow.ellipsis)),
      ],
      onChanged: (v) => ubah(v ?? ''),
    );

class _Isian extends StatelessWidget {
  const _Isian({required this.cek, required this.k, required this.pilihan, required this.onUbah});
  final CekDataTiang cek;
  final KomponenCek k;
  final PilihanTiang pilihan;
  final VoidCallback onUbah;

  List<Map<String, dynamic>> _alat(String tingkat) => [
        for (final p in pilihan.peralatan)
          if ('${p['tingkat'] ?? ''}'.isEmpty || '${p['tingkat']}' == tingkat) p
      ];

  Widget _chip(List<Map<String, dynamic>> alat, List<String> terpilih, void Function(String id, bool on) ubah) {
    if (alat.isEmpty) {
      return const Text('Belum ada master peralatan (db_jenis_peralatan).', style: TextStyle(fontSize: 12, color: AppColors.neutral500, fontWeight: FontWeight.w600));
    }
    return Wrap(spacing: 8, runSpacing: 4, children: [
      for (final p in alat)
        FilterChip(
          label: Text('${p['nama'] ?? ''}'),
          selected: terpilih.contains('${p['peralatanId'] ?? ''}'),
          onSelected: (on) {
            ubah('${p['peralatanId'] ?? ''}', on);
            onUbah();
          },
        ),
    ]);
  }

  @override
  Widget build(BuildContext context) {
    final i = cek.isian;
    switch (k) {
      case KomponenCek.fisik:
        return _dropdown('Fisik Tiang', i.jenis, [for (final j in jenisTiang) (j, _rapi(j))], (v) {
          i.jenis = v;
          onUbah();
        });
      case KomponenCek.ukuran:
        return _dropdown('Ukuran Tiang', i.ukuran, [for (final u in {...pilihan.pilihanUkuran, if (i.ukuran.isNotEmpty) i.ukuran}) (u, u)], (v) {
          i.ukuran = v;
          onUbah();
        });
      case KomponenCek.sisi:
        return _dropdown('Sisi Tiang', i.sisiJalan, [for (final (kode, nama) in sisiJalan) (kode, nama)], (v) {
          i.sisiJalan = v;
          onUbah();
        });
      case KomponenCek.peralatanTiang:
        return _chip(_alat('TIANG'), i.peralatan, cek.ubahPeralatanTiang);
      case KomponenCek.penyulang:
        return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          _dropdown('Jumlah penyulang', '${i.sirkuit.length}', const [('1', '1'), ('2', '2'), ('3', '3')], (v) {
            cek.jumlahPenyulang(int.tryParse(v) ?? i.sirkuit.length);
            onUbah();
          }, kunci: ValueKey('jumlah-penyulang-${i.sirkuit.length}')),
          for (var n = 0; n < i.sirkuit.length; n++) _KartuPenyulang(cek: cek, n: n, pilihan: pilihan, onUbah: onUbah),
        ]);
      case KomponenCek.peralatanPenyulang:
        return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          for (var n = 0; n < i.sirkuit.length; n++)
            Container(
              margin: const EdgeInsets.only(bottom: 8),
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(color: AppColors.gadingTerang, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.garisGading)),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(i.sirkuit[n].t['penyulang']!.isEmpty ? 'Penyulang ${n + 1}' : i.sirkuit[n].t['penyulang']!,
                    style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 12.5, color: AppColors.brand700)),
                const SizedBox(height: 6),
                _chip(_alat('PENYULANG'), i.sirkuit[n].peralatan, (id, on) => cek.ubahPeralatanSirkuit(n, id, on)),
              ]),
            ),
        ]);
    }
  }
}

/// Rincian satu penyulang (tanpa data tiang hulu): penyulang, section, segmen, konstruksi.
class _KartuPenyulang extends StatelessWidget {
  const _KartuPenyulang({required this.cek, required this.n, required this.pilihan, required this.onUbah});
  final CekDataTiang cek;
  final int n;
  final PilihanTiang pilihan;
  final VoidCallback onUbah;

  @override
  Widget build(BuildContext context) {
    final t = cek.isian.sirkuit[n].t;
    final p = t['penyulang']!;
    final seksi = pilihan.sectionDari(p);
    final segmen = pilihan.segmenDari(p, t['sectionId']!);
    Widget baris(Widget a, Widget b) => Row(crossAxisAlignment: CrossAxisAlignment.start, children: [Expanded(child: a), const SizedBox(width: 8), Expanded(child: b)]);
    return Container(
      margin: const EdgeInsets.only(top: 8),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(color: AppColors.gadingTerang, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.garisGading)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text('Penyulang ${n + 1}', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 12.5, color: AppColors.brand700)),
        const SizedBox(height: 8),
        _dropdown('Penyulang', p, [for (final x in {...pilihan.penyulang, if (p.isNotEmpty) p}) (x, x)], (v) {
          cek.pilihPenyulang(n, v);
          onUbah();
        }, kunci: ValueKey('pny-$n-$p')),
        const SizedBox(height: 8),
        baris(
          _dropdown('Section', t['sectionId']!, [for (final s in seksi) (s.sectionId, s.section)], (v) {
            cek.pilihSection(n, v);
            onUbah();
          }, kunci: ValueKey('sec-$n-$p-${t['sectionId']}')),
          _dropdown('Segmen', t['segmenId']!, [for (final s in segmen) ('${s['segmenId']}', '${s['nama'] ?? s['segmenId']}')], (v) {
            cek.pilihSegmen(n, v);
            onUbah();
          }, kunci: ValueKey('seg-$n-$p-${t['sectionId']}-${t['segmenId']}')),
        ),
        const SizedBox(height: 8),
        _dropdown('Konstruksi', t['konstruksiId']!, [for (final (id, kode) in pilihan.konstruksi) (id, kode)], (v) {
          cek.pilihKonstruksi(n, v);
          onUbah();
        }, kunci: ValueKey('kon-$n-${t['konstruksiId']}')),
      ]),
    );
  }
}
