import 'package:flutter/material.dart';

import '../../theme/app_colors.dart';
import '../hartek/hartek_gaya.dart';

/// C4A mockup v25 langkah 3 "Bagian yang bermasalah": satu pilihan = satu item master `db_Checklist_Tiang`
/// (kelompok + fasa). Temuan C4A menyimpan `itemId` + `fasa` ini (server: `ins_temuan.item_id` / `.fasa`).
class BagianC4A {
  const BagianC4A(
      {required this.itemId, required this.kelompok, required this.label, required this.fasa, required this.fasaNama, this.perluPeralatan = ''});

  final String itemId, kelompok, label, fasa, fasaNama;

  /// `perlu_peralatan` master (Arrester / Switching): bagian hanya relevan bila tiang punya peralatan itu.
  final String perluPeralatan;

  /// Teks chip: "R · Jalan" untuk kelompok berfasa, selain itu label item.
  String get chip => fasa.isEmpty ? label : '$fasa${fasaNama.isEmpty ? '' : ' · $fasaNama'}';

  factory BagianC4A.dari(Map<String, dynamic> j) => BagianC4A(
        itemId: '${j['itemId'] ?? ''}'.trim(),
        kelompok: '${j['kelompok'] ?? ''}'.trim(),
        label: '${j['label'] ?? ''}'.trim(),
        fasa: '${j['fasa'] ?? ''}'.trim().toUpperCase(),
        fasaNama: '${j['fasaNama'] ?? ''}'.trim(),
        perluPeralatan: '${j['perluPeralatan'] ?? ''}'.trim(),
      );
}

/// Hasil pilihan bagian: item + fasa yang dikirim bersama temuan.
class PilihanBagianC4A {
  const PilihanBagianC4A({required this.itemId, required this.fasa, required this.teks});
  final String itemId, fasa, teks;
}

/// Checklist master -> kelompok (urutan kemunculan, item tanpa id dibuang).
/// [peralatanTiang] = kategori peralatan tiang (Arrester / Switching): bagian yang `perlu_peralatan`-nya tidak ada
/// disembunyikan (mockup: bagian ditampilkan menurut peralatan tiang). Data peralatan KOSONG = belum diketahui,
/// jadi semua bagian tetap tampil — jangan menyembunyikan bagian karena master peralatan belum terisi.
Map<String, List<BagianC4A>> kelompokBagianC4A(List<dynamic> checklist, {Set<String> peralatanTiang = const {}}) {
  final hasil = <String, List<BagianC4A>>{};
  final saring = peralatanTiang.any((x) => x.trim().isNotEmpty);
  for (final x in checklist) {
    if (x is! Map) continue;
    final b = BagianC4A.dari(Map<String, dynamic>.from(x));
    if (b.itemId.isEmpty) continue;
    if (saring && b.perluPeralatan.isNotEmpty && !peralatanTiang.contains(b.perluPeralatan)) continue;
    final k = b.kelompok.isEmpty ? 'Lainnya' : b.kelompok;
    (hasil[k] ??= <BagianC4A>[]).add(b);
  }
  return hasil;
}

/// Lembar bawah "Bagian yang bermasalah": kelompok per kartu, tiap fasa satu chip.
/// [muat] = pengambil checklist master (mis. `getMasterInspeksiTiang`); gagal = pesan, bukan layar kosong.
/// [terkunci] = itemId yang sudah punya temuan di daftar ini / di tiang yang sama hari ini (mockup: 🔒 tidak bisa dipilih).
Future<PilihanBagianC4A?> pilihBagianC4A(BuildContext context,
        {required Future<List<dynamic>> Function() muat, Set<String> terkunci = const {}, Set<String> peralatanTiang = const {}}) =>
    showModalBottomSheet<PilihanBagianC4A>(
      context: context,
      isScrollControlled: true,
      builder: (_) => _BagianSheet(muat: muat, terkunci: terkunci, peralatanTiang: peralatanTiang),
    );

class _BagianSheet extends StatefulWidget {
  const _BagianSheet({required this.muat, this.terkunci = const {}, this.peralatanTiang = const {}});
  final Future<List<dynamic>> Function() muat;
  final Set<String> terkunci;
  final Set<String> peralatanTiang;

  @override
  State<_BagianSheet> createState() => _BagianSheetState();
}

class _BagianSheetState extends State<_BagianSheet> {
  Map<String, List<BagianC4A>>? _kelompok;
  String _galat = '';

  @override
  void initState() {
    super.initState();
    _muat();
  }

  Future<void> _muat() async {
    try {
      final c = await widget.muat();
      if (mounted) setState(() => _kelompok = kelompokBagianC4A(c, peralatanTiang: widget.peralatanTiang));
    } catch (_) {
      if (mounted) setState(() => _galat = 'Master bagian belum bisa dimuat. Periksa sinyal lalu coba lagi.');
    }
  }

  @override
  Widget build(BuildContext context) {
    final k = _kelompok;
    return SafeArea(
      child: Padding(
        padding: EdgeInsets.fromLTRB(16, 14, 16, 14 + MediaQuery.of(context).viewInsets.bottom),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [
            const Icon(Icons.build_circle_rounded, color: HartekGaya.merek),
            const SizedBox(width: 8),
            const Expanded(child: Text('Bagian yang bermasalah', style: HartekGaya.judulSeksi)),
            IconButton(tooltip: 'Tutup', onPressed: () => Navigator.pop(context), icon: const Icon(Icons.close_rounded)),
          ]),
          const Text('Pilih satu bagian; fasa ikut tercatat di temuan.', style: HartekGaya.sekunder),
          const SizedBox(height: 10),
          if (_galat.isNotEmpty) Text(_galat, style: const TextStyle(color: AppColors.red700, fontWeight: FontWeight.w700)),
          if (k == null && _galat.isEmpty) const Padding(padding: EdgeInsets.all(20), child: Center(child: CircularProgressIndicator())),
          if (k != null)
            Flexible(
              child: ListView(
                shrinkWrap: true,
                children: [
                  for (final e in k.entries)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: KartuBagian(
                        kelompok: e.key,
                        item: e.value,
                        terkunci: widget.terkunci,
                        onPilih: (b) => Navigator.pop<PilihanBagianC4A>(
                            context, PilihanBagianC4A(itemId: b.itemId, fasa: b.fasa, teks: '${e.key} · ${b.chip}')),
                      ),
                    ),
                ],
              ),
            ),
        ]),
      ),
    );
  }
}

/// Satu kartu kelompok: judul + chip pilihan (fasa / item).
class KartuBagian extends StatelessWidget {
  const KartuBagian({super.key, required this.kelompok, required this.item, required this.onPilih, this.terkunci = const {}});

  final String kelompok;
  final List<BagianC4A> item;
  final void Function(BagianC4A bagian) onPilih;

  /// itemId yang sudah punya temuan: chip dimatikan + diberi kunci (mockup langkah 3).
  final Set<String> terkunci;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.fromLTRB(12, 10, 12, 12),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: HartekGaya.garis),
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(kelompok.toUpperCase(), style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w900, letterSpacing: .06, color: HartekGaya.redup)),
          const SizedBox(height: 8),
          Wrap(spacing: 6, runSpacing: 6, children: [
            for (final b in item)
              ActionChip(
                key: ValueKey('c4a-bagian-${b.itemId}'),
                label: Text(terkunci.contains(b.itemId) ? '🔒 ${b.chip}' : b.chip),
                tooltip: terkunci.contains(b.itemId) ? 'Sudah tercatat di tiang ini' : null,
                onPressed: terkunci.contains(b.itemId) ? null : () => onPilih(b),
              ),
          ]),
        ]),
      );
}
