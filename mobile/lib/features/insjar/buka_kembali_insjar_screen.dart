import 'package:flutter/material.dart';

import '../../core/api_client.dart';
import '../../core/deps.dart';
import '../../core/sesi.dart';
import '../../theme/app_colors.dart';
import '../../widgets/sisi_widgets.dart';
import 'insjar_store.dart' show pesanInsJar;

/// 9 Des 2026 (Ketua): ADMIN membuka kembali laporan Inspeksi Jaringan satu tim dari menu Operasi -> Laporan per Tim.
/// Menampilkan header hari itu per Tier (km awal / km akhir / status) dan tombol Buka Kembali untuk Tier yang sudah ditutup.
/// Aturan server tetap: hanya ADMIN/SUPER, hanya laporan hari ini; km akhir + kendala + tanda tutup dikosongkan, data tiang tetap.
class BukaKembaliInsJarScreen extends StatefulWidget {
  const BukaKembaliInsJarScreen({super.key, required this.deps, required this.sesi, required this.tim});
  final Deps deps;
  final Sesi sesi;
  final Map<String, dynamic> tim;

  @override
  State<BukaKembaliInsJarScreen> createState() => _BukaKembaliInsJarScreenState();
}

class _BukaKembaliInsJarScreenState extends State<BukaKembaliInsJarScreen> {
  List<Map<String, dynamic>>? _tier;
  String? _pesan;
  bool _memuat = true;
  bool _sibuk = false;

  String get _timId => '${widget.tim['id'] ?? widget.tim['timId'] ?? ''}';
  String get _timNama => '${widget.tim['nama'] ?? widget.tim['timNama'] ?? widget.tim['label'] ?? ''}';

  @override
  void initState() {
    super.initState();
    _muat();
  }

  Future<void> _muat() async {
    setState(() { _memuat = true; _pesan = null; });
    try {
      final j = await widget.deps.api.call('getInsJarAdminHariIni', token: widget.sesi.token, data: {'timId': _timId});
      final t = [for (final x in (j['tier'] as List? ?? const [])) Map<String, dynamic>.from(x as Map)];
      if (!mounted) return;
      setState(() { _tier = t; _memuat = false; });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() { _pesan = pesanInsJar(e.kode); _memuat = false; });
    } catch (_) {
      if (!mounted) return;
      setState(() { _pesan = 'Tidak ada sinyal. Laporan hari ini belum bisa dimuat.'; _memuat = false; });
    }
  }

  /// Buka kembali satu Tier: konfirmasi dulu, lalu server mengosongkan km akhir + kendala + tanda tutup. Data tiang tetap.
  Future<void> _buka(Map<String, dynamic> t) async {
    final tier = '${t['tier'] ?? ''}'.trim();
    final ya = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text(tier.isEmpty ? 'Buka kembali laporan?' : 'Buka kembali $tier?'),
        content: Text('KM akhir ${t['kmAkhir'] ?? ''} dan kendala akan dikosongkan supaya petugas bisa melanjutkan inspeksi lalu '
            'mengisi km pulang lagi.\n\nData tiang, temuan, dan foto tetap tersimpan. Laporan WA bisa dikirim ulang setelah ditutup kembali.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Batal')),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Buka kembali')),
        ],
      ),
    );
    if (ya != true || !mounted) return;
    setState(() => _sibuk = true);
    try {
      await widget.deps.api.call('bukaKembaliHeaderInsJar', token: widget.sesi.token, data: {'headerId': '${t['headerId'] ?? ''}'});
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(tier.isEmpty ? 'Laporan dibuka kembali.' : '$tier dibuka kembali. Petugas sudah bisa melanjutkan inspeksi.')));
      await _muat();
    } on ApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(pesanInsJar(e.kode))));
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Gagal membuka kembali laporan. Periksa sinyal.')));
    } finally {
      if (mounted) setState(() => _sibuk = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = _tier;
    final isi = _memuat && t == null
        ? const Center(child: CircularProgressIndicator())
        : _pesan != null && t == null
            ? Center(child: Padding(padding: const EdgeInsets.all(24), child: Text(_pesan!, textAlign: TextAlign.center, style: const TextStyle(color: AppColors.red700, fontWeight: FontWeight.w700))))
            : t == null || t.isEmpty
                ? const Center(child: Padding(padding: EdgeInsets.all(24), child: Text('Tim ini belum membuat laporan Inspeksi Jaringan hari ini.', textAlign: TextAlign.center)))
                : ListView(padding: const EdgeInsets.fromLTRB(16, 12, 16, 32), children: [
                    if (_pesan != null) Padding(padding: const EdgeInsets.only(bottom: 10), child: Text(_pesan!, style: const TextStyle(color: AppColors.red700, fontWeight: FontWeight.w700))),
                    for (final x in t) _kartu(x),
                    const SizedBox(height: 8),
                    const Text('Hanya laporan hari ini yang bisa dibuka kembali. Laporan tanggal lalu tidak bisa dibuka dari HP.',
                        style: TextStyle(fontSize: 11.5, color: AppColors.neutral500)),
                  ]);
    return Scaffold(
      backgroundColor: AppColors.gading,
      appBar: sisiAppBar('Laporan Inspeksi Jaringan', subjudul: _timNama.isEmpty ? null : _timNama),
      body: Column(children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
            child: Row(children: [
              const Expanded(child: Text('Pilih Tier yang mau dibuka kembali. Tombol hanya muncul untuk Tier yang sudah diisi KM akhir.',
                  style: TextStyle(fontSize: 12, color: AppColors.neutral500))),
              TombolSegarkan(sibuk: _memuat, onPressed: _muat),
            ]),
          ),
          Expanded(child: RefreshIndicator(onRefresh: _muat, child: isi)),
        ]),
    );
  }

  Widget _kartu(Map<String, dynamic> t) {
    final tier = '${t['tier'] ?? ''}'.trim();
    final ditutup = t['ditutup'] == true;
    final kmAwal = '${t['kmAwal'] ?? ''}'.trim();
    final kmAkhir = '${t['kmAkhir'] ?? ''}'.trim();
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: AppColors.neutral200)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Expanded(child: Text(tier.isEmpty ? 'Tanpa Tier (laporan lama)' : tier, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 14.5))),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
            decoration: BoxDecoration(color: ditutup ? AppColors.neutral200 : AppColors.success100, borderRadius: BorderRadius.circular(20)),
            child: Text(ditutup ? 'Ditutup' : 'Berjalan', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: ditutup ? AppColors.neutral700 : AppColors.success700)),
          ),
        ]),
        const SizedBox(height: 4),
        Text('${t['kodeHeader'] ?? ''} · KM $kmAwal – ${kmAkhir.isEmpty ? '-' : kmAkhir} · ${t['penyulang'] ?? 0} penyulang · ${t['totalTiang'] ?? 0} tiang',
            style: const TextStyle(fontSize: 12, color: AppColors.neutral500)),
        if (ditutup) ...[
          const SizedBox(height: 10),
          SizedBox(
            width: double.infinity,
            child: FilledButton.tonalIcon(
              onPressed: _sibuk ? null : () => _buka(t),
              icon: const Icon(Icons.lock_open_rounded, size: 18),
              label: const Text('Buka Kembali Laporan'),
            ),
          ),
        ],
      ]),
    );
  }
}
