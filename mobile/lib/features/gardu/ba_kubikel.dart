import 'package:flutter/material.dart';

import '../../theme/app_colors.dart';
import '../../widgets/sisi_widgets.dart';
import 'ba_bantu.dart';

/// 19 Nov 2026 (keputusan Master Guswan): gardu berkonstruksi Beton memakai kubikel incoming + outgoing, bukan PHB-TR.
/// Logika murni (bisa dites tanpa HP) + kolom isian bersama untuk BA Pengoperasian, Penggantian, dan Pemeriksaan Kubikel.
/// Aturan sama server (0601_BA_Gardu.js: wajibFotoBa_, kubikelSesudahWajib_) dan web (baForm.js).

/// Enam isian kubikel (kunci server). Sesudah = kunci + 'Sesudah'.
const kunciKubikelBa = <String>[
  'merkKubikelIncoming', 'seriKubikelIncoming', 'tahunKubikelIncoming',
  'merkKubikelOutgoing', 'seriKubikelOutgoing', 'tahunKubikelOutgoing',
];

/// Empat slot foto kubikel (slot server, label). Sesudah: slot + '_SESUDAH'.
const slotKubikelBa = <(String, String)>[
  ('NAMEPLATE_KUBIKEL_INCOMING', 'Nameplate Kubikel Incoming'),
  ('NAMEPLATE_KUBIKEL_OUTGOING', 'Nameplate Kubikel Outgoing'),
  ('FOTO_KUBIKEL_INCOMING', 'Foto Kubikel Incoming'),
  ('FOTO_KUBIKEL_OUTGOING', 'Foto Kubikel Outgoing'),
];
const slotKubikelSesudahBa = <(String, String)>[
  ('NAMEPLATE_KUBIKEL_INCOMING_SESUDAH', 'Nameplate Kubikel Incoming Sesudah'),
  ('NAMEPLATE_KUBIKEL_OUTGOING_SESUDAH', 'Nameplate Kubikel Outgoing Sesudah'),
  ('FOTO_KUBIKEL_INCOMING_SESUDAH', 'Foto Kubikel Incoming Sesudah'),
  ('FOTO_KUBIKEL_OUTGOING_SESUDAH', 'Foto Kubikel Outgoing Sesudah'),
];
const slotPhbSesudahBa = <(String, String)>[
  ('NAMEPLATE_PHB_SESUDAH', 'Nameplate PHB-TR Sesudah'),
  ('BOX_PHB_SESUDAH', 'Box PHB-TR Sesudah'),
];

/// Label isian kubikel, mis. "Merk Kubikel Incoming" (+ " Sesudah").
String labelKubikelBa(String kunci, {bool sesudah = false}) {
  final m = RegExp(r'^(merk|seri|tahun)Kubikel(Incoming|Outgoing)$').firstMatch(kunci);
  if (m == null) return kunci;
  final nama = switch (m.group(1)) { 'merk' => 'Merk', 'seri' => 'Nomor Seri', _ => 'Tahun' };
  return '$nama Kubikel ${m.group(2)}${sesudah ? ' Sesudah' : ''}';
}

/// Batas kapasitas konstruksi (keputusan Master Guswan 20 Nov 2026): > 250 kVA = Beton, <= 250 kVA = Portal / Cantol.
const batasBetonKva = 250;

/// Slot foto kubikel (nameplate / foto, incoming / outgoing, sebelum / sesudah): tampil di kartu kubikel arahnya, bukan di kartu Foto.
bool adalahSlotKubikel(String slot) => slot.contains('_KUBIKEL_');

/// Kartu tempat foto tampil (sesuai data yang diisi, sama web kartuFotoBa): 'TRAFO' (nameplate trafo), 'PHB' (nameplate / box PHB-TR),
/// 'INCOMING' / 'OUTGOING' (kubikel), + '_SESUDAH'. '' = kartu Foto Lampiran (full gardu / konstruksi, lampiran).
String kartuFotoBa(String slot) {
  final ses = slot.endsWith('_SESUDAH');
  final d = ses ? slot.substring(0, slot.length - 8) : slot;
  final k = d == 'NAMEPLATE' || d == 'FULL_GARDU'
      ? 'TRAFO'
      : d == 'NAMEPLATE_PHB' || d == 'BOX_PHB'
          ? 'PHB'
          : RegExp(r'_KUBIKEL_(INCOMING|OUTGOING)$').firstMatch(d)?.group(1) ?? '';
  return k.isEmpty ? '' : '$k${ses ? '_SESUDAH' : ''}';
}

/// Slot yang tampil di satu kartu data ([kartuFotoBa]).
List<(String, String)> fotoKartuBa(Iterable<(String, String)> slot, String kartu) => [for (final s in slot) if (kartuFotoBa(s.$1) == kartu) s];

/// Slot kubikel satu arah ('INCOMING' | 'OUTGOING'), sebelum atau sesudah.
List<(String, String)> slotKubikelArah(Iterable<(String, String)> slot, String arah, {required bool sesudah}) =>
    fotoKartuBa(slot, '$arah${sesudah ? '_SESUDAH' : ''}');

/// Pertanyaan ya / tidak (mis. "Apakah PHB-TR diganti?"): tulisan Tidak di kiri, Iya di kanan. [onUbah] null = terkunci.
Widget toggleYaTidakBa({required String judul, required bool nilai, required ValueChanged<bool>? onUbah, String ket = ''}) {
  TextStyle gaya(bool aktif) => TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: aktif ? AppColors.navy900 : AppColors.neutral500);
  return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
    Row(children: [
      Expanded(child: Text(judul, style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800, color: AppColors.navy900))),
      Text('Tidak', style: gaya(!nilai)),
      Switch.adaptive(value: nilai, onChanged: onUbah),
      Text('Iya', style: gaya(nilai)),
    ]),
    if (ket.isNotEmpty) Text(ket, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: AppColors.accent700)),
  ]);
}

/// Grid 2 kolom kotak foto di dalam kartu data (kosong = tidak tampil).
List<Widget> gridFotoBa(List<Widget> foto) => foto.isEmpty
    ? const []
    : [
        const SizedBox(height: 12),
        GridView.count(
          crossAxisCount: 2,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          mainAxisSpacing: 10,
          crossAxisSpacing: 10,
          childAspectRatio: 1.05,
          children: foto,
        ),
      ];

/// Konstruksi sesudah menurut Kapasitas Sesudah ([kva], null = belum diisi): > 250 kVA pasti Beton; <= 250 kVA Portal / Cantol
/// ([pilihan] petugas, bawaan = konstruksi sebelum bila Portal / Cantol). Hasil kosong = sama dengan sebelum.
/// Dari Beton turun ke <= 250 kVA tanpa [pilihan] = 'Portal' sementara (layar mewajibkan pilihan lewat [perluPilihKonstruksiBa]).
String konstruksiSesudahMenurutKva(String konstruksi, String pilihan, double? kva) {
  if (kva == null || kva <= 0) return '';
  if (kva > batasBetonKva) return konstruksi == 'Beton' ? '' : 'Beton';
  if (pilihan == 'Portal' || pilihan == 'Cantol') return pilihan == konstruksi ? '' : pilihan;
  return konstruksi == 'Beton' ? 'Portal' : '';
}

/// Kapasitas sesudah <= 250 kVA: petugas wajib memilih Portal atau Cantol (tanpa bawaan dari konstruksi sebelum, supaya tidak terlewat karena sudah terisi).
bool perluPilihKonstruksiBa(String konstruksi, String pilihan, double? kva) =>
    kva != null && kva > 0 && kva <= batasBetonKva && pilihan != 'Portal' && pilihan != 'Cantol';

/// Konstruksi sesudah (Penggantian): kosong = sama dengan sebelum.
String konstruksiSesudahBa(String konstruksi, String sesudah) => sesudah.isEmpty ? konstruksi : sesudah;

/// Beton -> Portal / Cantol: PHB-TR baru wajib.
bool phbBaruBa(String konstruksi, String sesudah) => konstruksi == 'Beton' && konstruksiSesudahBa(konstruksi, sesudah) != 'Beton';

/// PHB-TR sesudah dipakai: konstruksi sesudah bukan Beton dan (dicentang diganti, atau berubah dari Beton).
bool phbGantiBa(String konstruksi, String sesudah, bool phbDiganti) =>
    konstruksiSesudahBa(konstruksi, sesudah) != 'Beton' && (phbDiganti || phbBaruBa(konstruksi, sesudah));

/// Kubikel sesudah wajib (isian + foto): konstruksi sesudah Beton dan (berubah ke Beton, atau kubikel diganti).
bool kubikelBaruBa(String konstruksi, String sesudah, bool kubikelDiganti) =>
    konstruksiSesudahBa(konstruksi, sesudah) == 'Beton' && (konstruksi != 'Beton' || kubikelDiganti);

/// Slot foto Pengoperasian per konstruksi (Beton = kubikel menggantikan PHB-TR). Semua wajib.
List<(String, String)> slotFotoPengoperasianBa(String konstruksi) => [
      ('NAMEPLATE', 'Nameplate Trafo'),
      ('FULL_GARDU', 'Foto Full Gardu'),
      if (konstruksi == 'Beton') ...slotKubikelBa else ...[('NAMEPLATE_PHB', 'Nameplate PHB-TR'), ('BOX_PHB', 'Box PHB-TR')],
    ];

/// Slot foto Penggantian yang tampil: dua nameplate + konstruksi sebelum / sesudah + PHB-TR atau kubikel sesudah bila dipakai.
/// [wajib] = slot yang wajib terisi.
({List<(String, String)> slot, Set<String> wajib}) slotFotoPenggantianBa({
  required String konstruksi,
  required String konstruksiSesudah,
  required bool phbDiganti,
  required bool kubikelDiganti,
}) {
  final phb = phbGantiBa(konstruksi, konstruksiSesudah, phbDiganti);
  final kub = kubikelBaruBa(konstruksi, konstruksiSesudah, kubikelDiganti);
  final slot = <(String, String)>[
    ('NAMEPLATE', 'Nameplate Trafo Sebelum'),
    ('NAMEPLATE_SESUDAH', 'Nameplate Trafo Sesudah'),
    ('FULL_GARDU', 'Konstruksi Trafo Sebelum'),
    ('FULL_GARDU_SESUDAH', 'Konstruksi Trafo Sesudah'),
    if (phb) ...slotPhbSesudahBa,
    if (kub) ...slotKubikelSesudahBa,
  ];
  final wajib = <String>{
    'NAMEPLATE',
    'NAMEPLATE_SESUDAH',
    if (kub) for (final s in slotKubikelSesudahBa) s.$1 else if (phbBaruBa(konstruksi, konstruksiSesudah)) for (final s in slotPhbSesudahBa) s.$1,
  };
  return (slot: slot, wajib: wajib);
}

/// Slot foto Pemeriksaan Kubikel: nameplate trafo + dua nameplate kubikel wajib, lampiran 1..6 opsional.
const slotFotoPemeriksaanKubikelBa = <(String, String)>[
  ('NAMEPLATE', 'Nameplate Trafo'),
  ('NAMEPLATE_KUBIKEL_INCOMING', 'Nameplate Kubikel Incoming'),
  ('NAMEPLATE_KUBIKEL_OUTGOING', 'Nameplate Kubikel Outgoing'),
  ('LAMPIRAN_1', 'Lampiran 1'),
  ('LAMPIRAN_2', 'Lampiran 2'),
  ('LAMPIRAN_3', 'Lampiran 3'),
  ('LAMPIRAN_4', 'Lampiran 4'),
  ('LAMPIRAN_5', 'Lampiran 5'),
  ('LAMPIRAN_6', 'Lampiran 6'),
];

/// "merk / seri / tahun" satu arah kubikel dari `kubikel` getBaGardu (kosong = '-'). arah: 'Incoming' | 'Outgoing'.
String ringkasKubikelBa(Map<String, dynamic>? k, String arah, {bool sesudah = false}) {
  final sf = sesudah ? 'Sesudah' : '';
  final v = [for (final f in ['merk', 'seri', 'tahun']) '${k?['${f}Kubikel$arah$sf'] ?? ''}'.trim()];
  return v.every((x) => x.isEmpty) ? '-' : v.map((x) => x.isEmpty ? '-' : x).join(' / ');
}

/// Dua belas kolom teks kubikel (sebelum + sesudah). Dibuat sekali per layar, dibuang di dispose.
class KubikelCtrl {
  KubikelCtrl() : c = {for (final k in kunciKubikelBa) ...{k: TextEditingController(), '${k}Sesudah': TextEditingController()}};
  final Map<String, TextEditingController> c;

  void dispose() {
    for (final e in c.values) {
      e.dispose();
    }
  }

  String _t(Object? v) => v == null ? '' : (v is num && v == v.roundToDouble() ? '${v.toInt()}' : '$v');

  /// Isi dari `kubikel` getBaGardu (kunci server, sebelum + Sesudah).
  void dariDetail(Map<String, dynamic>? k) {
    if (k == null) return;
    for (final e in c.entries) {
      e.value.text = _t(k[e.key]);
    }
  }

  /// Isi dari Master Gardu: sebelum = master, sesudah = salinan sampai kubikel dicentang diganti.
  void dariMaster(Map<String, String> m) {
    for (final k in kunciKubikelBa) {
      c[k]!.text = m[k] ?? '';
      c['${k}Sesudah']!.text = m[k] ?? '';
    }
  }

  /// Isian server (sufiks '' = sebelum, 'Sesudah'). Kosong tidak dikirim; tahun = bilangan bulat.
  Map<String, dynamic> payload(String sufiks) => {
        for (final k in kunciKubikelBa)
          if (c['$k$sufiks']!.text.trim().isNotEmpty)
            '$k$sufiks': k.startsWith('tahun') ? angkaIsianBa(c['$k$sufiks']!.text)?.toInt() : c['$k$sufiks']!.text.trim(),
      };

  /// Isian salah pertama (urut form): pesan "Label: alasan", atau null. wajib = semua enam isian harus terisi.
  String? cek(String sufiks, {required bool wajib, required int tahunIni}) {
    for (final k in kunciKubikelBa) {
      final v = c['$k$sufiks']!.text;
      final label = labelKubikelBa(k, sesudah: sufiks.isNotEmpty);
      final e = k.startsWith('tahun')
          ? cekAngkaBa(v, min: 1950, max: tahunIni + 1, wajib: wajib, bulat: true)
          : (wajib && kosongIsianBa(v) ? 'Wajib diisi' : null);
      if (e != null) return '$label: $e';
    }
    return null;
  }
}

/// Kolom isian kubikel: satu kartu kecil per arah (Incoming hijau, Outgoing kuning) berisi merk, nomor seri, tahun, lalu foto arah itu
/// ([fotoArah] membangun kotak foto layar untuk 'INCOMING' / 'OUTGOING'; kosong = tanpa foto). Tanda * bila wajib.
List<Widget> kolomKubikelBa(
  KubikelCtrl k, {
  String sufiks = '',
  required bool wajib,
  required int tahunIni,
  required VoidCallback onUbah,
  List<Widget> Function(String arah)? fotoArah,
}) {
  final s = sufiks.isNotEmpty;
  final b = wajib ? ' *' : '';
  Widget arah(String a) {
    final masuk = a == 'Incoming';
    final warna = masuk ? AppColors.brand600 : AppColors.accent600;
    final foto = fotoArah?.call(a.toUpperCase()) ?? const <Widget>[];
    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: AppColors.neutral50,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.neutral200),
      ),
      child: IntrinsicHeight(
        child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Container(width: 5, color: warna),
          Expanded(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 12, 12, 12),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Text('Kubikel $a${s ? ' Sesudah' : ''}', style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800, color: AppColors.navy900)),
                const SizedBox(height: 10),
                TextFormField(
                  controller: k.c['merkKubikel$a$sufiks'],
                  decoration: sisiInput('Merk$b'),
                  validator: (v) => wajib && kosongIsianBa(v) ? 'Wajib diisi' : null,
                  onChanged: (_) => onUbah(),
                ),
                const SizedBox(height: 12),
                Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Expanded(
                    flex: 3,
                    child: TextFormField(
                      controller: k.c['seriKubikel$a$sufiks'],
                      decoration: sisiInput('Nomor Seri$b'),
                      validator: (v) => wajib && kosongIsianBa(v) ? 'Wajib diisi' : null,
                      onChanged: (_) => onUbah(),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    flex: 2,
                    child: TextFormField(
                      controller: k.c['tahunKubikel$a$sufiks'],
                      keyboardType: TextInputType.number,
                      decoration: sisiInput('Tahun$b'),
                      validator: (v) => cekAngkaBa(v, min: 1950, max: tahunIni + 1, wajib: wajib, bulat: true),
                      onChanged: (_) => onUbah(),
                    ),
                  ),
                ]),
                ...gridFotoBa(foto),
              ]),
            ),
          ),
        ]),
      ),
    );
  }

  return [arah('Incoming'), const SizedBox(height: 12), arah('Outgoing')];
}
