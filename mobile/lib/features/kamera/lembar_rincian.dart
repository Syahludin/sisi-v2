import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'rincian_kerja.dart';

/// Lembar bawah "Rincian pekerjaan": satu isian (maks 60 huruf) + daftar yang dikunci + pratinjau baris ULP.
/// [onUbah] dipanggil tiap ketikan supaya stempel di kamera ikut berubah langsung.
class LembarRincian extends StatefulWidget {
  const LembarRincian({super.key, required this.awal, required this.unit, required this.onUbah});
  final String awal;
  final String unit;
  final ValueChanged<String> onUbah;

  static Future<void> tampil(BuildContext context, {required String awal, required String unit, required ValueChanged<String> onUbah}) =>
      showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        backgroundColor: Colors.transparent,
        builder: (_) => LembarRincian(awal: awal, unit: unit, onUbah: onUbah),
      );

  @override
  State<LembarRincian> createState() => _LembarRincianState();
}

class _LembarRincianState extends State<LembarRincian> {
  late final TextEditingController _c = TextEditingController(text: widget.awal);
  static const _hijau = Color(0xFF1F6B45);
  static const _limau = Color(0xFFB6F03C);
  static const _abu = Color(0xFF5B6B62);

  static const _terkunci = [
    ('Logo PLN dan nama unit', 'dari data akun'),
    ('Jam dan tanggal', null),
    ('Koordinat dan akurasi GPS', null),
    ('Nama petugas', 'dari data akun'),
    ('Peta mini dan logo SiSi', null),
  ];

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final teks = _c.text.trim();
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom),
      child: Container(
        decoration: const BoxDecoration(color: Colors.white, borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
        child: SafeArea(
          top: false,
          child: SingleChildScrollView(
            child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Center(
                  child: Container(
                      width: 44, height: 5, decoration: BoxDecoration(color: const Color(0xFFCFD8D2), borderRadius: BorderRadius.circular(3)))),
              const SizedBox(height: 12),
              Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
                const Text('Rincian pekerjaan', style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800, color: Color(0xFF1B2A22))),
                TextButton(
                  onPressed: () => Navigator.pop(context),
                  child: const Text('Selesai', style: TextStyle(color: _hijau, fontWeight: FontWeight.w800, fontSize: 15)),
                ),
              ]),
              const SizedBox(height: 8),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(color: const Color(0xFF1C2420), borderRadius: BorderRadius.circular(12)),
                child: Row(children: [
                  Container(width: 48, height: 48, color: const Color(0xFFFDE000), child: const Icon(Icons.bolt_rounded, color: Color(0xFF1A73E8))),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text('ULP ${widget.unit}', style: const TextStyle(color: _limau, fontWeight: FontWeight.w800, fontSize: 16)),
                      const SizedBox(height: 2),
                      // garis putus-putus = bagian yang bisa diubah
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                        decoration: BoxDecoration(border: Border.all(color: _limau, width: 1.5), borderRadius: BorderRadius.circular(6)),
                        child: Text(teks.isEmpty ? 'Rincian pekerjaan' : teks,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(color: teks.isEmpty ? Colors.white38 : Colors.white, fontWeight: FontWeight.w800, fontSize: 14)),
                      ),
                    ]),
                  ),
                ]),
              ),
              const SizedBox(height: 16),
              const Text('RINCIAN PEKERJAAN (BARIS DI BAWAH NAMA ULP)', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: _abu)),
              const SizedBox(height: 6),
              TextField(
                controller: _c,
                maxLength: RincianKerja.maks,
                maxLengthEnforcement: MaxLengthEnforcement.enforced,
                inputFormatters: [FilteringTextInputFormatter.deny(RegExp(r'[\r\n\t]'))],
                textInputAction: TextInputAction.done,
                style: const TextStyle(fontSize: 15, color: Color(0xFF1B2A22)),
                decoration: InputDecoration(
                  hintText: 'Contoh: Cek tiang PLS0001',
                  helperText: 'Dipakai sampai diganti.',
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                  focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: _hijau, width: 1.5)),
                ),
                onChanged: (v) {
                  setState(() {});
                  widget.onUbah(RincianKerja.bersihkan(v));
                },
              ),
              const SizedBox(height: 8),
              const Text('DIKUNCI OTOMATIS (TIDAK BISA DIUBAH)', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: _abu)),
              for (final (judul, ket) in _terkunci)
                Container(
                  constraints: const BoxConstraints(minHeight: 46),
                  decoration: const BoxDecoration(border: Border(bottom: BorderSide(color: Color(0xFFE7ECE9)))),
                  child: Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
                    Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                      Text(judul, style: const TextStyle(fontSize: 15, color: Color(0xFF1B2A22))),
                      if (ket != null) Text(ket, style: const TextStyle(fontSize: 12, color: _abu)),
                    ]),
                    const Icon(Icons.lock_outline_rounded, size: 18, color: _abu, semanticLabel: 'Terkunci'),
                  ]),
                ),
            ]),
          ),
        ),
      ),
    );
  }
}
