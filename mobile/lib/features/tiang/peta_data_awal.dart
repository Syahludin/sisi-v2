import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';

import '../../core/peta_tile.dart';
import '../../theme/app_colors.dart';
import 'tiang_model.dart';

/// Warna titik di peta data awal menurut status: hijau Terverifikasi, kuning menunggu verifikasi, abu-abu belum diisi.
Color warnaStatusTiang(Tiang t) => t.terkunci
    ? const Color(0xFF16A34A)
    : t.dataAwal
        ? const Color(0xFFF59E0B)
        : const Color(0xFF9CA3AF);

/// Tiang ber-koordinat terdekat dari [p] dalam [batasM] meter (null = tidak ada). Murni, supaya bisa diuji.
Tiang? tiangTerdekat(List<Tiang> daftar, LatLng p, double batasM) {
  Tiang? terbaik;
  var jarak = batasM;
  for (final t in daftar) {
    final lat = t.lat, lng = t.lng;
    if (lat == null || lng == null) continue;
    final m = const Distance()(p, LatLng(lat, lng));
    if (m <= jarak) {
      jarak = m;
      terbaik = t;
    }
  }
  return terbaik;
}

/// Peta semua tiang untuk Data Awal Tiang. Titik baru digambar dari zoom [_zoomTitik] dan hanya yang ada di layar
/// (ribuan titik tidak digambar sekaligus). Ketuk titik = ringkasan tiang + tombol isi data awal.
class PetaDataAwal extends StatefulWidget {
  const PetaDataAwal({super.key, required this.tiang, required this.onPilih});
  final List<Tiang> tiang;
  final void Function(Tiang t) onPilih;

  @override
  State<PetaDataAwal> createState() => _PetaDataAwalState();
}

class _PetaDataAwalState extends State<PetaDataAwal> {
  static const _zoomTitik = 14.0, _maksTitik = 1500;
  final _peta = MapController();
  double _zoom = 12;
  LatLngBounds? _batas;

  late List<Tiang> _berkoordinat = _saring();

  List<Tiang> _saring() => [for (final t in widget.tiang) if (t.lat != null && t.lng != null) t];

  @override
  void didUpdateWidget(PetaDataAwal old) {
    super.didUpdateWidget(old);
    if (!identical(old.tiang, widget.tiang)) _berkoordinat = _saring();
  }

  List<Tiang> get _tampak {
    final b = _batas;
    if (_zoom < _zoomTitik) return const [];
    final l = [
      for (final t in _berkoordinat)
        if (b == null || b.contains(LatLng(t.lat!, t.lng!))) t
    ];
    return l.length > _maksTitik ? l.sublist(0, _maksTitik) : l;
  }

  void _ketuk(LatLng p) {
    if (_zoom < _zoomTitik) return;
    final mPerPiksel = 156543.03 * math.cos(p.latitude * math.pi / 180) / math.pow(2, _zoom);
    final t = tiangTerdekat(_tampak, p, 18 * mPerPiksel);
    if (t == null) return;
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
      builder: (c) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 20),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text(t.nomorTiang.isNotEmpty ? t.nomorTiang : (t.nama.isEmpty ? t.id : t.nama), style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
            if (t.nomorTiang.isNotEmpty && t.nama.isNotEmpty) Text(t.nama, style: const TextStyle(color: AppColors.neutral700)),
            const SizedBox(height: 4),
            Text(t.terkunci ? 'Terverifikasi' : (t.dataAwal ? 'Menunggu verifikasi' : 'Belum diisi'), style: TextStyle(fontWeight: FontWeight.w700, color: warnaStatusTiang(t))),
            const SizedBox(height: 12),
            FilledButton(
              onPressed: t.terkunci
                  ? null
                  : () {
                      Navigator.pop(c);
                      widget.onPilih(t);
                    },
              child: Text(t.terkunci ? 'Sudah terverifikasi' : 'Isi Data Awal'),
            ),
          ]),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final titik = [for (final t in _berkoordinat) LatLng(t.lat!, t.lng!)];
    if (titik.isEmpty) return const Center(child: Text('Belum ada tiang ber-koordinat.', style: TextStyle(color: AppColors.neutral500)));
    return Stack(children: [
      FlutterMap(
        mapController: _peta,
        options: MapOptions(
          initialCameraFit: CameraFit.coordinates(coordinates: titik, padding: const EdgeInsets.all(32), maxZoom: 16),
          interactionOptions: const InteractionOptions(flags: InteractiveFlag.all & ~InteractiveFlag.rotate),
          onMapReady: () => setState(() {
            _zoom = _peta.camera.zoom;
            _batas = _peta.camera.visibleBounds;
          }),
          onPositionChanged: (k, _) {
            if (!mounted) return;
            setState(() {
              _zoom = k.zoom;
              _batas = k.visibleBounds;
            });
          },
          onTap: (_, p) => _ketuk(p),
        ),
        children: [
          TileLayer(urlTemplate: PetaTile.alamat(PetaTile.diingat), userAgentPackageName: 'id.co.pln.toboali.sisi_row', tileProvider: PetaTile.penyediaApp, maxNativeZoom: 19),
          CircleLayer(circles: [
            for (final t in _tampak) CircleMarker(point: LatLng(t.lat!, t.lng!), radius: 6, color: warnaStatusTiang(t), borderColor: Colors.white, borderStrokeWidth: 2),
          ]),
          const SimpleAttributionWidget(source: Text('OpenStreetMap contributors')),
        ],
      ),
      if (_zoom < _zoomTitik)
        Positioned(
          top: 10,
          left: 12,
          right: 12,
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.94), borderRadius: BorderRadius.circular(12)),
            child: Text('Perbesar peta untuk melihat ${_berkoordinat.length} tiang', style: const TextStyle(fontWeight: FontWeight.w700, color: AppColors.neutral700)),
          ),
        ),
      Positioned(
        left: 12,
        bottom: 12,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
          decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.94), borderRadius: BorderRadius.circular(10)),
          child: const Row(mainAxisSize: MainAxisSize.min, children: [
            _Legenda(Color(0xFF16A34A), 'Terverifikasi'),
            SizedBox(width: 10),
            _Legenda(Color(0xFFF59E0B), 'Menunggu'),
            SizedBox(width: 10),
            _Legenda(Color(0xFF9CA3AF), 'Belum diisi'),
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
        Text(teks, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700)),
      ]);
}
