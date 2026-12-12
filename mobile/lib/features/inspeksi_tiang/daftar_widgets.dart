/// Tampilan daftar tiang Inspeksi Tiang (mockup Tim v9-v22): kartu per kelompok (penyulang / 3 huruf kode tiang) buka/tutup dengan bilah progres,
/// jalur tiang berurutan, dan peta tiang terverifikasi. Logika ada di daftar_model.dart; berkas ini hanya menggambar.
library;

import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart';

import '../../core/gps.dart';
import '../../core/peta_tile.dart';
import '../../theme/app_colors.dart';
import '../tiang/tiang_model.dart';
import 'daftar_model.dart';

/// Warna status tiang (6 Des 2026): merah ada temuan, orange menunggu verifikasi, abu-abu belum ada data, hijau terverifikasi.
Color warnaStatusTiang(WarnaTiang w) => switch (w) {
      WarnaTiang.merah => AppColors.red700,
      WarnaTiang.orange => const Color(0xFFEA7A0B),
      WarnaTiang.abu => AppColors.neutral500,
      WarnaTiang.hijau => AppColors.success600,
    };

Color warnaHasil(HasilHariIni h) => switch (h) {
      HasilHariIni.baik => AppColors.success600,
      HasilHariIni.temuan => AppColors.red700,
      HasilHariIni.tidakDitemukan => AppColors.neutral700,
      HasilHariIni.tidakDihitung => AppColors.neutral500,
      HasilHariIni.tier2Saja => AppColors.brand600,
      HasilHariIni.belum => AppColors.neutral500,
    };

String labelHasil(HasilHariIni h) => switch (h) {
      HasilHariIni.baik => 'Baik',
      HasilHariIni.temuan => 'Ada temuan',
      HasilHariIni.tidakDitemukan => 'Tidak ditemukan',
      HasilHariIni.tidakDihitung => 'Tidak ditemukan (dicatat)',
      HasilHariIni.tier2Saja => 'Tier 2 · Tier 1 belum',
      HasilHariIni.belum => 'Belum',
    };

class _Bilah extends StatelessWidget {
  const _Bilah(this.nilai);
  final double nilai;

  @override
  Widget build(BuildContext context) => ClipRRect(
        borderRadius: BorderRadius.circular(6),
        child: LinearProgressIndicator(value: nilai.clamp(0, 1).toDouble(), minHeight: 6, backgroundColor: AppColors.garisGading, color: AppColors.success600),
      );
}

class _Chip extends StatelessWidget {
  const _Chip(this.teks, this.warna);
  final String teks;
  final Color warna;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
        decoration: BoxDecoration(color: warna.withValues(alpha: .12), borderRadius: BorderRadius.circular(20)),
        child: Text(teks, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: warna)),
      );
}

/// Kartu satu penyulang: kepala (nama, x/n, bilah) + jalur tiang bila dibuka.
class KartuPenyulangDaftar extends StatelessWidget {
  const KartuPenyulangDaftar({super.key, required this.kelompok, required this.terbuka, required this.onToggle, required this.onTiang, this.baris});
  final KelompokPenyulang kelompok;

  /// Baris yang ditampilkan bila disaring pencarian (null = semua tiang kelompok). Angka x/n tetap milik seluruh kelompok.
  final List<TiangDaftar>? baris;
  final bool terbuka;
  final VoidCallback onToggle;
  final void Function(TiangDaftar) onTiang;

  @override
  Widget build(BuildContext context) {
    final k = kelompok;
    final nama = k.nama.isEmpty ? 'Tanpa penyulang' : k.nama;
    return Container(
      margin: const EdgeInsets.fromLTRB(16, 0, 16, 10),
      decoration: BoxDecoration(color: AppColors.gadingTerang, borderRadius: BorderRadius.circular(14), border: Border.all(color: AppColors.garisGading)),
      child: Column(children: [
        InkWell(
          onTap: onToggle,
          borderRadius: BorderRadius.circular(14),
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Expanded(child: Text(nama, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 14, color: AppColors.brand950))),
                Text('${k.diinspeksi}/${k.total}', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 13, color: AppColors.brand700)),
                Icon(terbuka ? Icons.expand_less_rounded : Icons.expand_more_rounded, color: AppColors.neutral500),
              ]),
              const SizedBox(height: 6),
              _Bilah(k.progres),
            ]),
          ),
        ),
        if (terbuka) ...[
          const Divider(height: 1, color: AppColors.garisGading),
          for (final t in baris ?? k.tiang) BarisJalurTiang(baris: t, onTap: () => onTiang(t)),
          const SizedBox(height: 4),
        ],
      ]),
    );
  }
}

/// Kepala kartu satu kelompok untuk daftar datar (ListView.builder): nama, x/n, bilah progres. Baris tiang menyusul sebagai item terpisah
/// (R4: kelompok berisi ribuan tiang tidak boleh dibangun sekaligus).
class KepalaKelompokDaftar extends StatelessWidget {
  const KepalaKelompokDaftar({super.key, required this.kelompok, required this.terbuka, required this.onToggle});
  final KelompokPenyulang kelompok;
  final bool terbuka;
  final VoidCallback onToggle;

  @override
  Widget build(BuildContext context) {
    final k = kelompok;
    final nama = k.nama.isEmpty ? 'Tanpa penyulang' : k.nama;
    return Container(
      margin: const EdgeInsets.fromLTRB(16, 0, 16, 8),
      decoration: BoxDecoration(color: AppColors.gadingTerang, borderRadius: BorderRadius.circular(14), border: Border.all(color: AppColors.garisGading)),
      child: InkWell(
        onTap: onToggle,
        borderRadius: BorderRadius.circular(14),
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Expanded(child: Text(nama, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 14, color: AppColors.brand950))),
              Text('${k.diinspeksi}/${k.total}', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 13, color: AppColors.brand700)),
              Icon(terbuka ? Icons.expand_less_rounded : Icons.expand_more_rounded, color: AppColors.neutral500),
            ]),
            const SizedBox(height: 6),
            _Bilah(k.progres),
          ]),
        ),
      ),
    );
  }
}

/// Satu tiang di jalur: lingkaran nomor jalur (hijau baik, merah temuan, abu belum), nomor tiang, status, tanda, "Berikutnya".
class BarisJalurTiang extends StatelessWidget {
  const BarisJalurTiang({super.key, required this.baris, required this.onTap});
  final TiangDaftar baris;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final b = baris, h = b.hasil;
    final warna = warnaHasil(h);
    final wt = warnaStatusTiang(b.warna);
    final selesai = h == HasilHariIni.baik || h == HasilHariIni.temuan;
    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: EdgeInsets.fromLTRB(b.cabang ? 28 : 12, 8, 12, 8),
        child: Row(children: [
          if (b.cabang) const Padding(padding: EdgeInsets.only(right: 4), child: Icon(Icons.subdirectory_arrow_right_rounded, size: 16, color: AppColors.neutral500)),
          Container(
            width: 30,
            height: 30,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: wt,
              shape: BoxShape.circle,
              border: Border.all(color: b.berikutnya ? AppColors.accent600 : wt, width: b.berikutnya ? 2.5 : 1.5),
            ),
            child: selesai
                ? Icon(h == HasilHariIni.baik ? Icons.check_rounded : Icons.priority_high_rounded, size: 17, color: Colors.white)
                : Text('${b.urutan}', style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w900, color: Colors.white)),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Flexible(child: Text(b.nomor, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13.5, color: AppColors.brand950))),
                const SizedBox(width: 8),
                Text(labelHasil(h), style: TextStyle(fontSize: 11, color: selesai ? warna : AppColors.neutral500, fontWeight: FontWeight.w800)),
              ]),
              // indikator tiang (mockup v24 `tlC`): status verifikasi, ikon peralatan, satu penanda terpenting; "Berikutnya" di baris sendiri
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Wrap(spacing: 4, runSpacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [
                  _ChipVerifikasi(b.tiang),
                  for (final n in peralatanBaris(b)) Tooltip(message: n, child: Container(
                    padding: const EdgeInsets.all(3),
                    decoration: BoxDecoration(color: AppColors.neutral100, borderRadius: BorderRadius.circular(6)),
                    child: Icon(ikonPeralatan(n), size: 13, color: AppColors.neutral700),
                  )),
                  if (b.berikutnya) const _Chip('Berikutnya', AppColors.emasTeks),
                  if (b.tanda.isNotEmpty) _Chip(b.tanda, b.tanda == 'Tertahan di HP' || b.tanda == 'Cek admin' ? AppColors.red700 : AppColors.brand600),
                ]),
              ),
            ]),
          ),
        ]),
      ),
    );
  }
}

/// Peralatan yang tampil di baris: peralatan tiang + peralatan penyulang baris ini (baris tanpa penyulang = semua sirkuit), tanpa kembar.
List<String> peralatanBaris(TiangDaftar b) {
  final t = b.tiang;
  final nama = <String>{...t.peralatanTiang.isEmpty ? <String>[] : t.peralatanNama};
  for (final s in t.sirkuit) {
    if (b.penyulang.isEmpty || s.penyulang == b.penyulang) nama.addAll(s.peralatanNama);
  }
  return nama.toList();
}

IconData ikonPeralatan(String nama) {
  final n = nama.toLowerCase();
  if (n.contains('arrester')) return Icons.flash_on_rounded;
  if (n.contains('gsw')) return Icons.vertical_align_bottom_rounded;
  if (n.contains('gardu')) return Icons.home_work_outlined;
  if (n.contains('switch') || n.contains('lbs') || n.contains('recloser')) return Icons.toggle_on_outlined;
  return Icons.add_circle_outline_rounded;
}

/// Chip status verifikasi tiang: Terverifikasi hijau, Menunggu verifikasi biru, Belum / Data di HP kuning, usulan menunggu admin biru.
class _ChipVerifikasi extends StatelessWidget {
  const _ChipVerifikasi(this.tiang);
  final Tiang tiang;

  @override
  Widget build(BuildContext context) {
    final label = labelVerifikasi(tiang);
    final (warna, latar, ikon) = switch (label) {
      'Terverifikasi' => (const Color(0xFF0F6B45), const Color(0xFFE7F1EC), '✓'),
      'Menunggu verifikasi' || 'Perubahan menunggu admin' => (const Color(0xFFB45309), const Color(0xFFFEEBD0), '⏳'),
      _ => (AppColors.neutral700, AppColors.neutral100, '✎'),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
      decoration: BoxDecoration(color: latar, borderRadius: BorderRadius.circular(7)),
      child: Text('$ikon $label', style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w800, color: warna)),
    );
  }
}

/// Peta semua tiang berkoordinat (v29): warna pin menurut hasil hari ini, posisi petugas, skala. [idTerpilih] (null = semua): tiang kelompok
/// itu normal, lainnya pudar dan tidak bisa diketuk. [kueri] menyaring nomor tiang. Ketuk pin = [onTiang].
///
/// R4 (5 Des 2026): hanya tiang di area peta yang tampil dan paling banyak [maksPin] pin (lebih dari itu diringkas satu pin per kisi, perbesar
/// peta untuk melihat semuanya). Versi lama menggambar semua tiang (ribuan) tiap build dan menutup aplikasi di HP.
class PetaInspeksiTiang extends StatefulWidget {
  const PetaInspeksiTiang({super.key, required this.daftar, required this.idTerpilih, required this.onTiang, this.kueri = ''});
  final DaftarInspeksi daftar;
  final Set<String>? idTerpilih;
  final String kueri;
  final void Function(Tiang) onTiang;

  static const maksPin = 800;

  @override
  State<PetaInspeksiTiang> createState() => _PetaInspeksiTiangState();
}

class _PetaInspeksiTiangState extends State<PetaInspeksiTiang> {
  final _peta = MapController();
  StreamSubscription<Position>? _gps;
  Timer? _tunda;
  LatLng? _saya;
  Tiang? _dipilih;
  LatLngBounds? _batas;
  late List<(Tiang, LatLng)> _titik;
  List<(Tiang, LatLng)> _tampil = const [];
  int _cocok = 0;

  @override
  void initState() {
    super.initState();
    _titik = _bangunTitik();
    _hitung();
    unawaited(_pantau());
  }

  @override
  void didUpdateWidget(PetaInspeksiTiang old) {
    super.didUpdateWidget(old);
    if (!identical(old.daftar, widget.daftar)) _titik = _bangunTitik();
    if (!identical(old.daftar, widget.daftar) || old.kueri != widget.kueri) _hitung();
  }

  List<(Tiang, LatLng)> _bangunTitik() => [
        for (final t in widget.daftar.tiangPeta) (t, LatLng(titikTiang(t)!.$1, titikTiang(t)!.$2)),
      ];

  /// Saring (kueri + area tampak) lalu ringkas per kisi bila lebih dari [PetaInspeksiTiang.maksPin].
  void _hitung() {
    final q = widget.kueri.trim().toLowerCase();
    var l = q.isEmpty ? _titik : [for (final e in _titik) if (_nomor(e.$1).contains(q)) e];
    final b = _batas;
    if (b != null) l = [for (final e in l) if (b.contains(e.$2)) e];
    _cocok = l.length;
    if (l.length > PetaInspeksiTiang.maksPin) {
      var s = 90.0, n = -90.0, w = 180.0, e = -180.0;
      for (final x in l) {
        s = math.min(s, x.$2.latitude);
        n = math.max(n, x.$2.latitude);
        w = math.min(w, x.$2.longitude);
        e = math.max(e, x.$2.longitude);
      }
      const kisi = 28;
      final dLat = math.max(n - s, 1e-6) / kisi, dLng = math.max(e - w, 1e-6) / kisi;
      final per = <int, (Tiang, LatLng)>{};
      for (final x in l) {
        final kunci = math.min<int>(kisi - 1, ((x.$2.latitude - s) / dLat).floor()) * 1000 + math.min<int>(kisi - 1, ((x.$2.longitude - w) / dLng).floor());
        final ada = per[kunci];
        // pin yang sudah punya hasil (temuan / baik) menang atas yang belum
        if (ada == null || (widget.daftar.hasilTiang(ada.$1.id) == HasilHariIni.belum && widget.daftar.hasilTiang(x.$1.id) != HasilHariIni.belum)) per[kunci] = x;
      }
      l = per.values.toList();
    }
    _tampil = l;
  }

  static String _nomor(Tiang t) => (t.nomorTiang.isNotEmpty ? t.nomorTiang : t.nama).toLowerCase();

  /// Kamera berhenti bergerak: hitung ulang pin yang tampak (ditunda supaya tidak jalan tiap frame).
  void _kameraBerubah(MapCamera kamera) {
    _tunda?.cancel();
    _tunda = Timer(const Duration(milliseconds: 150), () {
      if (!mounted) return;
      final v = kamera.visibleBounds;
      final dLat = (v.north - v.south) * .15, dLng = (v.east - v.west) * .15;
      setState(() {
        _batas = LatLngBounds(LatLng(v.south - dLat, v.west - dLng), LatLng(v.north + dLat, v.east + dLng));
        _hitung();
      });
    });
  }

  Future<void> _pantau() async {
    try {
      if (await Gps.siapkan() != null) return; // izin / GPS mati: peta tetap tampil tanpa posisi petugas
      _gps = Gps.aliran().listen((p) {
        if (mounted && Gps.valid(p)) setState(() => _saya = LatLng(p.latitude, p.longitude));
      }, onError: (_) {});
    } catch (_) {
      // posisi hanya pelengkap
    }
  }

  @override
  void dispose() {
    _tunda?.cancel();
    _gps?.cancel();
    super.dispose();
  }

  /// Tiang di luar kelompok terpilih: tetap tampil tetapi pudar dan tidak diketuk.
  bool _pudar(Tiang t) {
    final p = widget.idTerpilih;
    return p != null && !p.contains(t.id);
  }

  void _ketuk(LatLng p, double zoom) {
    final mPerPiksel = 156543.03 * math.cos(p.latitude * math.pi / 180) / math.pow(2, zoom);
    Tiang? dekat;
    var jarak = 22 * mPerPiksel;
    for (final (t, titik) in _tampil) {
      if (_pudar(t)) continue;
      final m = const Distance()(p, titik);
      if (m <= jarak) {
        jarak = m;
        dekat = t;
      }
    }
    // ketuk pin = kartu pin (nomor, status, jarak dari petugas); "Pilih tiang ini" membuka lembar tiang (mockup S21)
    setState(() => _dipilih = dekat);
  }

  Widget _kartuPin(Tiang t) {
    final nomor = t.nomorTiang.isNotEmpty ? t.nomorTiang : t.nama;
    final titik = titikTiang(t)!;
    final jarak = _saya == null ? null : const Distance()(_saya!, LatLng(titik.$1, titik.$2)).round();
    final hasil = widget.daftar.hasilTiang(t.id);
    return Container(
      key: const ValueKey('kartu-pin'),
      padding: const EdgeInsets.fromLTRB(12, 10, 6, 10),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), boxShadow: const [BoxShadow(color: Color(0x33000000), blurRadius: 8, offset: Offset(0, 2))]),
      child: Row(children: [
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
            Text(nomor, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 14, color: AppColors.brand950)),
            const SizedBox(height: 2),
            Text('${labelVerifikasi(t)} · ${labelHasil(hasil)}', style: const TextStyle(fontSize: 11.5, color: AppColors.neutral700, fontWeight: FontWeight.w700)),
            Text(jarak == null ? 'Posisi Anda belum terdeteksi' : '$jarak m dari Anda', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: jarak != null && jarak > 70 ? AppColors.red700 : AppColors.brand600)),
          ]),
        ),
        FilledButton(onPressed: () => widget.onTiang(t), style: FilledButton.styleFrom(backgroundColor: AppColors.brand700, visualDensity: VisualDensity.compact), child: const Text('Pilih tiang ini')),
        IconButton(tooltip: 'Tutup', icon: const Icon(Icons.close_rounded, size: 20), onPressed: () => setState(() => _dipilih = null)),
      ]),
    );
  }

  @override
  Widget build(BuildContext context) {
    final semua = _titik;
    if (semua.isEmpty) {
      return const Center(child: Padding(padding: EdgeInsets.all(24), child: Text('Belum ada tiang berkoordinat.', textAlign: TextAlign.center, style: TextStyle(color: AppColors.neutral500, fontWeight: FontWeight.w700))));
    }
    final tersembunyi = widget.daftar.tidakDiPeta;
    final diringkas = _cocok > _tampil.length;
    final titik = [for (final e in semua) e.$2];
    return Stack(children: [
      FlutterMap(
        mapController: _peta,
        options: MapOptions(
          initialCameraFit: titik.length == 1 ? null : CameraFit.coordinates(coordinates: titik, padding: const EdgeInsets.all(40), maxZoom: 17),
          initialCenter: titik.first,
          initialZoom: 17,
          interactionOptions: const InteractionOptions(flags: InteractiveFlag.all & ~InteractiveFlag.rotate),
          onMapReady: () => _kameraBerubah(_peta.camera),
          onPositionChanged: (kamera, _) => _kameraBerubah(kamera),
          onTap: (_, p) => _ketuk(p, _peta.camera.zoom),
        ),
        children: [
          TileLayer(urlTemplate: PetaTile.alamat(PetaTile.diingat), userAgentPackageName: 'id.co.pln.toboali.sisi_row', tileProvider: PetaTile.penyediaApp, maxNativeZoom: 19),
          CircleLayer(circles: [
            for (final (t, p) in _tampil)
              // 6 Des 2026: warna pin = status tiang (merah ada temuan, orange menunggu verifikasi, abu-abu belum ada data, hijau terverifikasi)
              CircleMarker(
                point: p,
                radius: 7,
                color: warnaStatusTiang(widget.daftar.warnaPin(t)).withValues(alpha: _pudar(t) ? .35 : 1),
                borderColor: Colors.white.withValues(alpha: _pudar(t) ? .35 : 1),
                borderStrokeWidth: 2,
              ),
            if (_saya != null) CircleMarker(point: _saya!, radius: 8, color: const Color(0xFF2563EB), borderColor: Colors.white, borderStrokeWidth: 3),
          ]),
          const Scalebar(alignment: Alignment.bottomRight, padding: EdgeInsets.fromLTRB(0, 0, 12, 12), textStyle: TextStyle(fontSize: 11, color: Colors.black87, fontWeight: FontWeight.w700)),
        ],
      ),
      if (_dipilih != null)
        Positioned(left: 12, right: 12, top: 12, child: _kartuPin(_dipilih!)),
      Positioned(
        left: 12,
        bottom: 12,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
          decoration: BoxDecoration(color: Colors.white.withValues(alpha: .94), borderRadius: BorderRadius.circular(10)),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Row(mainAxisSize: MainAxisSize.min, children: [
              _Legenda(AppColors.red700, 'Temuan'),
              SizedBox(width: 6),
              _Legenda(Color(0xFFEA7A0B), 'Menunggu verif.'),
              SizedBox(width: 6),
              _Legenda(AppColors.neutral500, 'Belum ada data'),
              SizedBox(width: 6),
              _Legenda(AppColors.success600, 'Terverifikasi'),
            ]),
            const Text('Biru = posisi Anda', style: TextStyle(fontSize: 10.5, color: AppColors.neutral700)),
            Text('${semua.length} tiang berkoordinat', style: const TextStyle(fontSize: 10.5, color: AppColors.neutral700)),
            if (diringkas) Text('$_cocok tiang di area ini diringkas. Perbesar peta untuk melihat semuanya.', style: const TextStyle(fontSize: 10.5, color: AppColors.neutral700, fontWeight: FontWeight.w700)),
            // atribusi OSM tampil di kotak legenda (bukan SimpleAttributionWidget: barisnya meluap di 360 px)
            const Text('© OpenStreetMap contributors', style: TextStyle(fontSize: 10.5, color: AppColors.neutral700)),
            if (tersembunyi > 0) Text('$tersembunyi tiang tanpa koordinat tidak tampil', style: const TextStyle(fontSize: 10.5, color: AppColors.neutral700)),
          ]),
        ),
      ),
    ]);
  }
}

class _Legenda extends StatelessWidget {
  const _Legenda(this.warna, this.teks);
  final Color warna;
  final String teks;

  @override
  Widget build(BuildContext context) => Row(mainAxisSize: MainAxisSize.min, children: [
        Container(width: 10, height: 10, decoration: BoxDecoration(color: warna, shape: BoxShape.circle)),
        const SizedBox(width: 4),
        Text(teks, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700)),
      ]);
}
