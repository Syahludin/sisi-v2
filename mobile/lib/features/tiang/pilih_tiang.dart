import 'package:flutter/material.dart';

import '../../theme/app_colors.dart';

/// Satu pilihan tiang: [id] (nilai), [nama] (dasar kelompok 3 huruf), [teks] (tampilan, mis. "TBL001 · 35 m").
typedef OpsiTiang = (String id, String nama, String teks);

/// Kunci kelompok tiang: 3 huruf pertama nama (huruf besar); nama kosong = LAINNYA.
String kelompokTiangPilih(String nama) {
  final n = nama.trim().toUpperCase();
  return n.isEmpty ? 'LAINNYA' : (n.length <= 3 ? n : n.substring(0, 3));
}

/// Baris sheet pemilih tiang: judul kelompok atau satu tiang.
class BarisPilihTiang {
  const BarisPilihTiang.judul(this.teks)
      : id = null,
        jumlah = 0;
  const BarisPilihTiang.tiang(this.id, this.teks) : jumlah = 0;
  final String? id;
  final String teks;
  final int jumlah;
  bool get judul => id == null;
}

/// Susun baris pemilih: dikelompokkan per 3 huruf pertama (abjad, LAINNYA terakhir), urutan masuk dipertahankan di dalam kelompok
/// (mis. terdekat dulu). [cari] (tanpa beda huruf besar / kecil) menyaring menurut nama / teks; kelompok tanpa hasil tidak tampil.
List<BarisPilihTiang> susunBarisPilihTiang(List<OpsiTiang> isi, String cari) {
  final q = cari.trim().toLowerCase();
  final kelompok = <String, List<OpsiTiang>>{};
  for (final p in isi) {
    if (q.isNotEmpty && !p.$3.toLowerCase().contains(q) && !p.$2.toLowerCase().contains(q)) continue;
    kelompok.putIfAbsent(kelompokTiangPilih(p.$2), () => []).add(p);
  }
  final kunci = kelompok.keys.toList()..sort((a, b) => a == 'LAINNYA' ? 1 : (b == 'LAINNYA' ? -1 : a.compareTo(b)));
  return [
    for (final k in kunci) ...[
      BarisPilihTiang.judul('$k · ${kelompok[k]!.length} tiang'),
      for (final p in kelompok[k]!) BarisPilihTiang.tiang(p.$1, p.$3),
    ],
  ];
}

/// Kolom pilih tiang yang cepat untuk ribuan tiang: ketuk membuka lembar berisi kotak cari dan daftar bertahap (ListView.builder),
/// bukan dropdown yang membuat semua item sekaligus (3-5 detik di HP dengan ribuan tiang).
/// [pilihan] = tiang yang boleh dipilih; [nilai] = id terpilih ('' = kosong). [labelNilaiAsing] = tampilan bila [nilai] tidak ada di [pilihan]
/// (mis. hulu yang belum terverifikasi).
class PilihTiangField extends StatelessWidget {
  const PilihTiangField({
    super.key,
    required this.label,
    required this.nilai,
    required this.pilihan,
    required this.onPilih,
    this.kosong = 'Pilih',
    this.galat,
    this.labelNilaiAsing,
  });

  final String label, nilai, kosong;
  final String? galat, labelNilaiAsing;
  final List<OpsiTiang> pilihan;
  final void Function(String id) onPilih;

  String? get _teksTerpilih {
    if (nilai.isEmpty) return null;
    for (final p in pilihan) {
      if (p.$1 == nilai) return p.$3;
    }
    return labelNilaiAsing ?? nilai;
  }

  Future<void> _buka(BuildContext context) async {
    final hasil = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => _LembarPilihTiang(judul: label, kosong: kosong, pilihan: pilihan, nilai: nilai),
    );
    if (hasil != null) onPilih(hasil);
  }

  @override
  Widget build(BuildContext context) {
    final t = _teksTerpilih;
    return Semantics(
      button: true,
      label: label,
      child: InkWell(
        borderRadius: BorderRadius.circular(4),
        onTap: () => _buka(context),
        child: InputDecorator(
          isEmpty: t == null,
          decoration: InputDecoration(
            labelText: label,
            errorText: galat,
            border: const OutlineInputBorder(),
            suffixIcon: const Icon(Icons.arrow_drop_down),
          ),
          child: Text(t ?? kosong, overflow: TextOverflow.ellipsis, style: t == null ? const TextStyle(color: AppColors.neutral500) : null),
        ),
      ),
    );
  }
}

class _LembarPilihTiang extends StatefulWidget {
  const _LembarPilihTiang({required this.judul, required this.kosong, required this.pilihan, required this.nilai});
  final String judul, kosong, nilai;
  final List<OpsiTiang> pilihan;

  @override
  State<_LembarPilihTiang> createState() => _LembarPilihTiangState();
}

class _LembarPilihTiangState extends State<_LembarPilihTiang> {
  String _cari = '';
  late List<BarisPilihTiang> _baris = susunBarisPilihTiang(widget.pilihan, '');

  @override
  Widget build(BuildContext context) {
    final bawah = MediaQuery.of(context).viewInsets.bottom;
    return Padding(
      padding: EdgeInsets.only(bottom: bawah),
      child: SizedBox(
        height: MediaQuery.of(context).size.height * 0.85,
        child: Column(children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 14, 8, 6),
            child: Row(children: [
              Expanded(child: Text(widget.judul, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800))),
              IconButton(tooltip: 'Tutup', icon: const Icon(Icons.close_rounded), onPressed: () => Navigator.pop(context)),
            ]),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
            child: TextField(
              decoration: InputDecoration(
                hintText: 'Cari nama tiang',
                prefixIcon: const Icon(Icons.search_rounded),
                isDense: true,
                border: const OutlineInputBorder(),
                suffixText: '${widget.pilihan.length} tiang',
              ),
              onChanged: (v) => setState(() {
                _cari = v;
                _baris = susunBarisPilihTiang(widget.pilihan, v);
              }),
            ),
          ),
          ListTile(
            dense: true,
            title: Text(widget.kosong, style: const TextStyle(color: AppColors.neutral500)),
            trailing: widget.nilai.isEmpty ? const Icon(Icons.check_rounded) : null,
            onTap: () => Navigator.pop(context, ''),
          ),
          const Divider(height: 1),
          Expanded(
            child: _baris.isEmpty
                ? Center(
                    child:
                        Text(_cari.isEmpty ? 'Tidak ada tiang.' : 'Tidak ada tiang "$_cari".', style: const TextStyle(color: AppColors.neutral500)))
                : ListView.builder(
                    itemCount: _baris.length,
                    itemBuilder: (_, i) {
                      final b = _baris[i];
                      if (b.judul) {
                        return Container(
                          width: double.infinity,
                          color: AppColors.neutral100,
                          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
                          child: Text(b.teks, style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.brand950, fontSize: 13)),
                        );
                      }
                      return ListTile(
                        dense: true,
                        contentPadding: const EdgeInsets.only(left: 28, right: 16),
                        title: Text(b.teks, overflow: TextOverflow.ellipsis),
                        selected: b.id == widget.nilai,
                        trailing: b.id == widget.nilai ? const Icon(Icons.check_rounded) : null,
                        onTap: () => Navigator.pop(context, b.id),
                      );
                    },
                  ),
          ),
        ]),
      ),
    );
  }
}
