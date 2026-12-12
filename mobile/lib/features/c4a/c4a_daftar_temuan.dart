import 'dart:async';

import 'package:flutter/material.dart';

import '../../theme/app_colors.dart';
import '../hartek/hartek_gaya.dart';
import '../insjar/insjar_header.dart';
import 'c4a_bagian.dart';
import 'c4a_radius.dart';

/// C4A mockup v25 langkah 3 "Isi Temuan": pegawai mengisi BEBERAPA temuan dulu (daftar), baru menekan
/// "Simpan Temuan (n)". Satu baris daftar = satu bagian checklist + satu jenis temuan (1 item = 1 temuan, aturan
/// Papan Periksa). Kunci duplikat: bagian yang sudah dipakai di daftar ini (atau sudah tercatat di tiang yang sama
/// hari ini) tidak bisa dipilih lagi; temuan tanpa tiang dalam 10 m dari temuan sejenis diberi peringatan.

/// Satu temuan yang sudah diisi dan menunggu disimpan bersama.
class ItemDaftarC4A {
  ItemDaftarC4A({
    required this.hasil,
    this.bagian,
    this.peringatan = '',
  });

  /// Jawaban form temuan: {'data': ..., 'tampil': ..., 'foto': {...}}.
  final Map<String, dynamic> hasil;

  /// Bagian checklist (kosong untuk temuan tanpa tiang).
  final PilihanBagianC4A? bagian;

  /// Peringatan "mungkin sudah tercatat" (temuan sejenis < 10 m), string kosong = bersih.
  final String peringatan;

  String get jenisNama => '${(hasil['tampil'] as Map?)?['jenisTemuan'] ?? ''}'.trim();
  String get jenisId => '${(hasil['data'] as Map?)?['jenisTemuanId'] ?? ''}'.trim();
  String get koordinat => '${(hasil['data'] as Map?)?['koordinat'] ?? ''}'.trim();
  String get nomorTiang => '${(hasil['tampil'] as Map?)?['nomorTiang'] ?? ''}'.trim();
  String get keterangan => '${(hasil['data'] as Map?)?['deskripsi'] ?? ''}'.trim();

  /// Kunci kunci-duplikat: bagian + jenis temuan.
  String get kunci => kunciTemuanC4A(bagian?.itemId ?? '', jenisId);
}

/// Kunci satu temuan C4A di dalam daftar: `itemId|jenisTemuanId`.
String kunciTemuanC4A(String itemId, String jenisId) => '$itemId|$jenisId';

/// Temuan yang sudah ada di server / HP untuk tiang atau koordinat yang sama (bahan peringatan 10 m).
class LokasiTemuanC4A {
  const LokasiTemuanC4A({required this.jenisId, required this.lat, required this.lng, this.kode = '', this.oleh = '', this.pada = ''});
  final String jenisId, kode, oleh, pada;
  final double lat, lng;
}

/// "lat, lng" dari isian koordinat temuan; null bila tidak bisa dibaca.
({double lat, double lng})? koordinatTeksC4A(String teks) {
  final bagian = teks.split(',');
  if (bagian.length != 2) return null;
  final lat = double.tryParse(bagian[0].trim());
  final lng = double.tryParse(bagian[1].trim());
  if (lat == null || lng == null || !lat.isFinite || !lng.isFinite) return null;
  return (lat: lat, lng: lng);
}

/// Temuan sejenis yang masih terbuka dalam [meter] dari titik temuan baru (mockup: peringatan, bukan penolakan).
LokasiTemuanC4A? peringatanDekatC4A(Iterable<LokasiTemuanC4A> lama,
    {required String jenisId, required double lat, required double lng, double meter = 10}) {
  if (jenisId.trim().isEmpty) return null;
  for (final x in lama) {
    if (x.jenisId.trim() != jenisId.trim()) continue;
    if (jarakMeterC4A(lat, lng, x.lat, x.lng) <= meter) return x;
  }
  return null;
}

/// Deskripsi otomatis untuk file UIW (mockup: "Deskripsi otomatis → UIW (sheet Temuan)").
/// Contoh: "Pohon Tumbang · ROW · Tiang PALAS.0001.C0215.B0071 · Pangkas".
String deskripsiUiWC4A({
  required String jenisNama,
  String bagian = '',
  String nomorTiang = '',
  String koordinat = '',
  String keterangan = '',
}) =>
    [
      jenisNama.trim(),
      bagian.trim(),
      nomorTiang.trim().isEmpty ? 'Tanpa tiang · ${koordinat.trim()}' : 'Tiang ${nomorTiang.trim()}',
      keterangan.trim(),
    ].where((x) => x.isNotEmpty && x != 'Tanpa tiang · ').join(' · ');

/// Layar langkah 3: daftar temuan + tambah + simpan semua. Mengembalikan daftar temuan saat "Simpan Temuan (n)".
class DaftarTemuanC4AScreen extends StatefulWidget {
  const DaftarTemuanC4AScreen({
    super.key,
    required this.onTambah,
    this.terkunci = const {},
    this.lokasiLama = const [],
    this.judul = 'Isi Temuan',
    this.sub = 'Tambah temuan, lalu simpan bersama',
  });

  /// Membuka pemilihan bagian + form temuan. Null = pegawai membatalkan.
  /// [terkunci] = kunci `itemId|jenisTemuanId` yang sudah ada (bagian/jenis tidak boleh kembar).
  final Future<ItemDaftarC4A?> Function(Set<String> terkunci) onTambah;
  final Set<String> terkunci;
  final List<LokasiTemuanC4A> lokasiLama;
  final String judul, sub;

  @override
  State<DaftarTemuanC4AScreen> createState() => _DaftarTemuanC4AScreenState();
}

class _DaftarTemuanC4AScreenState extends State<DaftarTemuanC4AScreen> {
  final List<ItemDaftarC4A> _daftar = <ItemDaftarC4A>[];
  bool _sibuk = false;

  Set<String> get _kunci => {...widget.terkunci, for (final e in _daftar) e.kunci};

  Future<void> _tambah() async {
    if (_sibuk) return;
    setState(() => _sibuk = true);
    try {
      final e = await widget.onTambah(_kunci);
      if (e == null || !mounted) return;
      setState(() => _daftar.add(e));
    } finally {
      if (mounted) setState(() => _sibuk = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final n = _daftar.length;
    final peringatan = [for (final e in _daftar) if (e.peringatan.isNotEmpty) e.peringatan];
    return Scaffold(
      backgroundColor: HartekGaya.latar,
      body: SafeArea(
        bottom: false,
        child: Column(children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
            child: HeaderInsJar(
              kicker: 'Tambah temuan · langkah 3/3',
              judul: widget.judul,
              sub: widget.sub,
              ikon: Icons.playlist_add_check_rounded,
              aksi: [tombolHeaderInsJar(Icons.close_rounded, 'Tutup', () => Navigator.pop<List<ItemDaftarC4A>>(context))],
            ),
          ),
          Expanded(
            child: ListView(padding: const EdgeInsets.fromLTRB(16, 12, 16, 12), children: [
              if (peringatan.isNotEmpty)
                Container(
                  margin: const EdgeInsets.only(bottom: 10),
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFFF8E1),
                    borderRadius: BorderRadius.circular(13),
                    border: Border.all(color: const Color(0xFFE9D08A)),
                  ),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    const Text('Mungkin sudah tercatat', style: TextStyle(fontWeight: FontWeight.w900, color: Color(0xFF5C4500))),
                    for (final p in peringatan) Text('⚠ $p', style: const TextStyle(fontSize: 11.5, color: Color(0xFF5C4500))),
                  ]),
                ),
              Row(children: [
                Expanded(child: Text('Daftar temuan', style: HartekGaya.judulSeksi)),
                Text('$n temuan', style: HartekGaya.sekunder),
              ]),
              if (_daftar.isEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: Text('Belum ada. Isi temuan lalu tekan "Tambahkan ke Daftar". Temuan baru tersimpan setelah "Simpan Temuan".',
                      style: HartekGaya.sekunder),
                ),
              for (var i = 0; i < _daftar.length; i++) _kartu(i),
              const SizedBox(height: 8),
            ]),
          ),
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 14),
              child: Column(children: [
                OutlinedButton.icon(
                  key: const ValueKey('c4a-daftar-tambah'),
                  style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48)),
                  onPressed: _sibuk ? null : () => unawaited(_tambah()),
                  icon: const Icon(Icons.add_rounded),
                  label: const Text('Tambahkan ke Daftar'),
                ),
                const SizedBox(height: 8),
                FilledButton(
                  key: const ValueKey('c4a-daftar-simpan'),
                  style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)),
                  onPressed: n == 0 || _sibuk ? null : () => Navigator.pop<List<ItemDaftarC4A>>(context, List<ItemDaftarC4A>.from(_daftar)),
                  child: Text(n == 0 ? 'Simpan Temuan' : 'Simpan Temuan ($n)'),
                ),
              ]),
            ),
          ),
        ]),
      ),
    );
  }

  Widget _kartu(int i) {
    final e = _daftar[i];
    final baris = [
      e.bagian?.teks ?? '',
      if (e.nomorTiang.isEmpty && e.koordinat.isNotEmpty) 'Tanpa tiang · ${e.koordinat}',
      if (e.keterangan.isNotEmpty) e.keterangan,
    ].where((x) => x.isNotEmpty).join(' · ');
    return Padding(
      padding: const EdgeInsets.only(top: 8),
      child: Container(
        padding: const EdgeInsets.fromLTRB(12, 10, 6, 10),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: HartekGaya.garis),
        ),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('${i + 1}. ${e.jenisNama.isEmpty ? 'Temuan' : e.jenisNama}', style: HartekGaya.judulSeksi),
              if (baris.isNotEmpty) Text(baris, style: HartekGaya.sekunder),
              // mockup langkah 3: "Deskripsi otomatis -> UIW (sheet Temuan)"
              Text(
                '→ UIW: ${deskripsiUiWC4A(jenisNama: e.jenisNama, bagian: e.bagian?.teks ?? '', nomorTiang: e.nomorTiang, koordinat: e.koordinat, keterangan: e.keterangan)}',
                style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w600, color: HartekGaya.redup),
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
              ),
              if (e.peringatan.isNotEmpty)
                Text('⚠ ${e.peringatan}', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: Color(0xFF8A6A00))),
            ]),
          ),
          IconButton(
            key: ValueKey('c4a-daftar-hapus-$i'),
            tooltip: 'Hapus dari daftar',
            onPressed: () => setState(() => _daftar.removeAt(i)),
            icon: const Icon(Icons.delete_outline_rounded, color: AppColors.red600),
          ),
        ]),
      ),
    );
  }
}
