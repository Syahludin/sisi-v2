import 'dart:async';

import 'package:flutter/material.dart';
import 'package:uuid/uuid.dart';

import '../../core/api_client.dart';
import '../../core/deps.dart';
import '../../core/kode_error.dart';
import '../../core/sesi.dart';
import '../../core/wib.dart';
import '../../theme/app_colors.dart';
import '../../widgets/kolom_pilih.dart';
import '../../widgets/sisi_widgets.dart';
import '../row/row_model.dart';
import 'ba_form_bersama.dart';
import 'ba_bantu.dart';
import 'ba_kubikel.dart';
import 'ba_repository.dart';
import 'gardu_model.dart';

/// Pilihan asal trafo standar pada BA Penggantian Trafo. "Lainnya" = ketik sendiri.
const asalTrafoBa = <String>[
  'Gudang UP3 (Baru)',
  'Gudang UP3 (Rekondisi)',
  'Gudang ULP',
  asalEksGarduBa,
];

/// Asal "Eks Bongkaran Gardu Lain": nomor gardu asal dipilih dari Master Gardu, Asal Trafo yang dikirim = nomor gardu itu (sama web).
const asalEksGarduBa = 'Eks Bongkaran Gardu Lain';

/// Slot foto wajib Penggantian Trafo (sesuai contoh PDF lampiran 2 foto: Nameplate Sebelum & Nameplate Sesudah).
const slotFotoPenggantianWajib = <(String, String)>[
  ('NAMEPLATE', 'Nameplate Trafo Sebelum'),
  ('NAMEPLATE_SESUDAH', 'Nameplate Trafo Sesudah'),
];

/// Slot foto konstruksi sebelum & sesudah (kolom Rekap_BA: Foto Konstruksi & Foto Konstruksi Sesudah).
const slotFotoPenggantianKonstruksi = <(String, String)>[
  ('FULL_GARDU', 'Konstruksi Trafo Sebelum'),
  ('FULL_GARDU_SESUDAH', 'Konstruksi Trafo Sesudah'),
];

/// Slot foto opsional tambahan bila PHB-TR ikut diganti.
const slotFotoPenggantianPhb = <(String, String)>[
  ('NAMEPLATE_PHB_SESUDAH', 'Nameplate PHB-TR Sesudah'),
  ('BOX_PHB_SESUDAH', 'Box PHB-TR Sesudah'),
];

const slotFotoPenggantianSemua = <(String, String)>[
  ('NAMEPLATE', 'Nameplate Trafo Sebelum'),
  ('NAMEPLATE_SESUDAH', 'Nameplate Trafo Sesudah'),
  ('FULL_GARDU', 'Konstruksi Trafo Sebelum'),
  ('FULL_GARDU_SESUDAH', 'Konstruksi Trafo Sesudah'),
  ('NAMEPLATE_PHB_SESUDAH', 'Nameplate PHB-TR Sesudah'),
  ('BOX_PHB_SESUDAH', 'Box PHB-TR Sesudah'),
];

/// Cek kelengkapan BA Penggantian Trafo. null = siap simpan.
String? cekKelengkapanPenggantianBa({
  required String? garduId,
  required String? petugas1Id,
  required Set<String> slotTerisi,
  Set<String>? slotWajib, // 19 Nov 2026: kubikel / PHB-TR sesudah wajib mengikuti konstruksi (ba_kubikel.dart); kosong = dua nameplate
}) {
  if (garduId == null || garduId.isEmpty) return 'Pilih gardu dari Master Gardu dulu.';
  final kurang = [
    for (final s in slotFotoPenggantianSemua.followedBy([...slotKubikelSesudahBa]))
      if ((slotWajib ?? {for (final w in slotFotoPenggantianWajib) w.$1}).contains(s.$1) && !slotTerisi.contains(s.$1)) s.$2,
  ];
  if (kurang.isNotEmpty) return 'Foto belum lengkap: ${kurang.join(', ')}.';
  if (petugas1Id == null) return 'Pilih Petugas 1.';
  return null;
}

/// v0.98.0: Form Berita Acara Penggantian Trafo (format cetak sesuai contoh BA Penggantian Trafo ULP Toboali).
/// Memilih gardu dari Master Gardu (data trafo & PHB-TR sebelum terisi otomatis dan bisa dikoreksi),
/// mengisi Data Trafo Sesudah + Asal Trafo + Data PHB-TR Sesudah, serta foto Nameplate Sebelum & Sesudah.
class BaPenggantianScreen extends StatefulWidget {
  const BaPenggantianScreen({super.key, required this.deps, required this.sesi, this.ubahBaId});
  final Deps deps;
  final Sesi sesi;
  final String? ubahBaId;

  @override
  State<BaPenggantianScreen> createState() => _BaPenggantianScreenState();
}

class _BaPenggantianScreenState extends State<BaPenggantianScreen> {
  static const _jenis = 'Penggantian Trafo';
  static const _lainnya = '__LAINNYA__';

  final _form = GlobalKey<FormState>();
  late final String _baId = widget.ubahBaId ?? const Uuid().v4();
  bool get _edit => widget.ubahBaId != null;
  Map<String, dynamic>? _detail;
  String? _galatDetail;
  late final BaRepository _repo = BaRepository(widget.deps.api);

  // Data Trafo Sebelum (dari Master Gardu, boleh dikoreksi)
  final _alamat = TextEditingController();
  final _koordinat = TextEditingController();
  final _kvaSeb = TextEditingController();
  final _merkSebLain = TextEditingController();
  final _seriSeb = TextEditingController();
  final _tahunSeb = TextEditingController();
  final _jurusanSeb = TextEditingController();
  final _merkPhbSeb = TextEditingController();
  final _seriPhbSeb = TextEditingController();
  final _tahunPhbSeb = TextEditingController();
  final _kub = KubikelCtrl(); // kubikel sebelum + sesudah (gardu Beton)

  // Data Trafo Sesudah
  final _kvaSes = TextEditingController();
  final _merkSesLain = TextEditingController();
  final _seriSes = TextEditingController();
  final _tahunSes = TextEditingController();
  final _asalLain = TextEditingController();

  // Data PHB-TR Sesudah
  final _merkPhbSes = TextEditingController();
  final _seriPhbSes = TextEditingController();
  final _tahunPhbSes = TextEditingController();
  final _jurusanSes = TextEditingController();

  final _vendor = TextEditingController();
  final _catatan = TextEditingController();

  List<Gardu> _daftarGardu = const [];
  String? _garduId;
  String _noGardu = '';
  String _tglBa = Wib.tanggal(DateTime.now());
  String _tglKerja = Wib.tanggal(DateTime.now());
  String _konstruksi = 'Portal';
  String _kepemilikan = 'PLN';
  String? _kvaSebPilih;
  String? _merkSeb;
  String? _kvaSesPilih;
  String? _merkSes;
  String? _asalPilih = 'Gudang UP3 (Rekondisi)';
  String? _asalGardu; // nomor gardu asal bila "Eks Bongkaran Gardu Lain" (nilai Asal Trafo yang dikirim)
  // penyulang / section gardu: ikut diperbarui di Master Gardu (OwnerId dihitung ulang server bila section berubah)
  List<String> _penyulang = const [];
  List<({String id, String nama})> _section = const [];
  String? _pny, _sectionId;
  bool _phbDiganti = false;
  String _pilihKons = ''; // pilihan Portal / Cantol saat kapasitas sesudah <= 250 kVA
  bool _kvaSesDiAtasBeton = false;

  /// Kapasitas sesudah berpindah sisi batas Beton (250 kVA): pilihan Portal / Cantol lama dikosongkan, wajib dipilih lagi.
  void _periksaBatasKva() {
    final atas = (_kvaSesNilai ?? 0) > batasBetonKva;
    if (atas != _kvaSesDiAtasBeton) _pilihKons = '';
    _kvaSesDiAtasBeton = atas;
  }

  double? get _kvaSesNilai => _kvaSesPilih == _lainnya ? angkaIsianBa(_kvaSes.text)?.toDouble() : double.tryParse(_kvaSesPilih ?? '');

  /// Konstruksi sesudah menurut Kapasitas Sesudah (> 250 kVA Beton, selain itu Portal / Cantol); kosong = sama dengan sebelum.
  String get _konsSes => konstruksiSesudahMenurutKva(_konstruksi, _pilihKons, _kvaSesNilai);
  bool _kubikelDiganti = false;

  bool get _phbPakai => phbGantiBa(_konstruksi, _konsSes, _phbDiganti);
  bool get _kubBaru => kubikelBaruBa(_konstruksi, _konsSes, _kubikelDiganti);
  ({List<(String, String)> slot, Set<String> wajib}) get _fotoAtur =>
      slotFotoPenggantianBa(konstruksi: _konstruksi, konstruksiSesudah: _konsSes, phbDiganti: _phbDiganti, kubikelDiganti: _kubikelDiganti);
  List<int> _kvaOpsi = kvaStandarBa;
  String? _wmSlot;
  final _scroll = ScrollController();
  final _kunci = {
    for (final k in ['identitas', 'sebelum', 'sesudah', 'phb', 'foto', 'pemeriksa']) k: GlobalKey(),
  };
  final Map<String, FotoBa> _foto = {};
  List<Map<String, dynamic>> _pejabat = const [];
  String? _petugas1;
  String? _petugas2;
  bool _kirim = false;
  bool _kotor = false;

  @override
  void initState() {
    super.initState();
    unawaited(_muatMaster().then((_) => _edit ? _muatDetail() : null));
  }

  @override
  void dispose() {
    for (final c in [
      _alamat,
      _koordinat,
      _kvaSeb,
      _merkSebLain,
      _seriSeb,
      _tahunSeb,
      _jurusanSeb,
      _merkPhbSeb,
      _seriPhbSeb,
      _tahunPhbSeb,
      _kvaSes,
      _merkSesLain,
      _seriSes,
      _tahunSes,
      _asalLain,
      _merkPhbSes,
      _seriPhbSes,
      _tahunPhbSes,
      _jurusanSes,
      _vendor,
      _catatan,
    ]) {
      c.dispose();
    }
    _kub.dispose();
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _muatMaster() async {
    final p = await widget.deps.master.penyulang();
    final pj = await widget.deps.gardu.pejabatBa();
    var gardu = const <Gardu>[];
    var kva = kvaStandarBa;
    try {
      gardu = await widget.deps.gardu.semua();
      kva = pilihanKvaBa(gardu.map((g) => g.kva));
    } catch (_) {/* master gardu belum diunduh */}
    if (!mounted) return;
    setState(() {
      _daftarGardu = gardu;
      _penyulang = p;
      _pejabat = pj;
      _kvaOpsi = kva;
    });
  }

  Future<void> _muatDetail() async {
    setState(() => _galatDetail = null);
    try {
      final d = await _repo.detail(widget.sesi, _baId);
      final foto = await unduhFotoBa(_repo, widget.sesi, _baId, d['foto'] as List<dynamic>?);
      // lokasi SESUDAH (BA lama tanpa kolom sesudah: server mengirim penyulang / section yang sama)
      final pnyD = '${d['penyulangSesudah'] ?? d['penyulang'] ?? ''}';
      final secIdD = '${d['sectionIdSesudah'] ?? d['sectionId'] ?? ''}';
      final secD = pnyD.isEmpty ? const <({String id, String nama})>[] : await widget.deps.master.section(pnyD);
      if (!mounted) return;
      String t(String k) => '${d[k] ?? ''}';
      String angka(Object? v) => v == null ? '' : (v is num && v == v.roundToDouble() ? '${v.toInt()}' : '$v'.replaceAll('.', ','));
      void aturKva(Object? raw, void Function(String?) setPilih, TextEditingController ctrl) {
        final n = raw is num ? raw : num.tryParse('$raw');
        final bulat = n != null && n == n.roundToDouble() ? n.toInt() : null;
        if (bulat != null && _kvaOpsi.contains(bulat)) {
          setPilih('$bulat');
        } else if (n != null) {
          setPilih(_lainnya);
          ctrl.text = angka(n);
        }
      }

      void aturMerk(String m, void Function(String?) setPilih, TextEditingController ctrl) {
        if (m.isEmpty) return;
        if (merkTrafoBa.contains(m)) {
          setPilih(m);
        } else {
          setPilih(_lainnya);
          ctrl.text = m;
        }
      }

      final asal = t('asalTrafo');
      setState(() {
        _detail = d;
        _garduId = t('garduId');
        _noGardu = t('noGardu');
        _tglBa = t('tanggalBa').isEmpty ? _tglBa : t('tanggalBa');
        _tglKerja = t('tanggalPekerjaan').isEmpty ? _tglKerja : t('tanggalPekerjaan');
        _alamat.text = t('alamat');
        _koordinat.text = t('koordinat');
        _pny = pnyD.isEmpty ? null : pnyD;
        _section = secD;
        _sectionId = secD.any((x) => x.id == secIdD) ? secIdD : null;
        _konstruksi = t('konstruksi') == 'Beton' ? 'Beton' : t('konstruksi') == 'Cantol' ? 'Cantol' : 'Portal';
        _kepemilikan = t('kepemilikan').startsWith('Non') ? 'Non-PLN' : 'PLN';
        aturKva(d['kva'], (v) => _kvaSebPilih = v, _kvaSeb);
        aturMerk(t('merk'), (v) => _merkSeb = v, _merkSebLain);
        _seriSeb.text = t('seri');
        _tahunSeb.text = angka(d['tahun']);
        _jurusanSeb.text = angka(d['jurusan']);
        _merkPhbSeb.text = t('merkPhb');
        _seriPhbSeb.text = t('seriPhb');
        _tahunPhbSeb.text = angka(d['tahunPhb']);

        aturKva(d['kvaSesudah'], (v) => _kvaSesPilih = v, _kvaSes);
        aturMerk(t('merkSesudah'), (v) => _merkSes = v, _merkSesLain);
        _seriSes.text = t('seriSesudah');
        _tahunSes.text = angka(d['tahunSesudah']);
        if (asal.isNotEmpty) {
          if (asalTrafoBa.contains(asal)) {
            _asalPilih = asal;
          } else if (RegExp(r'^(TB|PY|TL|PG)\d+$').hasMatch(asal)) {
            _asalPilih = asalEksGarduBa;
            _asalGardu = asal;
          } else {
            _asalPilih = _lainnya;
            _asalLain.text = asal;
          }
        }
        _phbDiganti = d['phbDiganti'] == true;
        final kd = d['kubikel'] as Map<String, dynamic>?;
        _kub.dariDetail(kd);
        final ks = '${kd?['konstruksiSesudah'] ?? ''}';
        _pilihKons = ks == 'Portal' || ks == 'Cantol' ? ks : '';
        _kubikelDiganti = kd?['kubikelDiganti'] == true;
        _merkPhbSes.text = t('merkPhbSesudah');
        _seriPhbSes.text = t('seriPhbSesudah');
        _tahunPhbSes.text = angka(d['tahunPhbSesudah']);
        _jurusanSes.text = angka(d['jurusanSesudah']).isEmpty ? _jurusanSeb.text : angka(d['jurusanSesudah']);
        _vendor.text = t('vendor');
        _catatan.text = t('catatan');
        _petugas1 = t('petugas1Id').isEmpty ? null : t('petugas1Id');
        _petugas2 = t('petugas2Id').isEmpty ? null : t('petugas2Id');
        _foto
          ..clear()
          ..addAll(foto);
      });
    } catch (e) {
      if (mounted) setState(() => _galatDetail = _pesanGagal(e));
    }
  }

  List<Map<String, dynamic>> get _mengetahui => _pejabat.where((p) => p['peran'] == 'MENGETAHUI').toList();

  void _ubah(VoidCallback f) => setState(() {
        f();
        _kotor = true;
      });

  String _pesanGagal(Object e) => e is ApiException ? KodeError.pesan(e.kode) : 'Gagal terhubung. Cek sinyal lalu coba lagi.';

  /// Penyulang dipilih (atau terisi dari gardu): daftar section dimuat ulang. [reset] = section dikosongkan.
  Future<void> _pilihPenyulang(String p, {bool reset = true}) async {
    _ubah(() {
      _pny = p;
      if (reset) _sectionId = null;
      _section = const [];
    });
    final s = await widget.deps.master.section(p);
    if (!mounted || _pny != p) return;
    setState(() {
      _section = s;
      if (!s.any((x) => x.id == _sectionId)) _sectionId = null; // section gardu tidak ada di master jaringan = pilih ulang
    });
  }

  void _pilihGardu(String id) {
    final g = _daftarGardu.where((x) => x.id == id).firstOrNull;
    if (g == null) return;
    _pny = g.penyulang.isEmpty ? null : g.penyulang;
    _sectionId = g.sectionId.isEmpty ? null : g.sectionId;
    _section = const [];
    if (_pny != null) unawaited(_pilihPenyulang(_pny!, reset: false));
    _ubah(() {
      _garduId = g.id;
      _noGardu = g.no;
      _alamat.text = g.alamat;
      _koordinat.text = g.adaKoordinat ? Koordinat.format(g.lat!, g.lng!) : '';
      _konstruksi = g.konstruksi.toLowerCase() == 'beton' ? 'Beton' : g.konstruksi.toLowerCase() == 'cantol' ? 'Cantol' : 'Portal';
      _kepemilikan = g.kepemilikan.startsWith('Non') ? 'Non-PLN' : 'PLN';
      final kvaBulat = g.kva != null && g.kva == g.kva!.roundToDouble() ? g.kva!.toInt() : null;
      if (kvaBulat != null && _kvaOpsi.contains(kvaBulat)) {
        _kvaSebPilih = '$kvaBulat';
        _kvaSeb.clear();
      } else if (g.kva != null) {
        _kvaSebPilih = _lainnya;
        _kvaSeb.text = angkaId(g.kva);
      } else {
        _kvaSebPilih = null;
        _kvaSeb.clear();
      }
      if (g.merk.isNotEmpty) {
        if (merkTrafoBa.contains(g.merk)) {
          _merkSeb = g.merk;
          _merkSebLain.clear();
        } else {
          _merkSeb = _lainnya;
          _merkSebLain.text = g.merk;
        }
      } else {
        _merkSeb = null;
        _merkSebLain.clear();
      }
      _seriSeb.text = g.seri;
      _tahunSeb.text = g.tahun == null ? '' : '${g.tahun}';
      _jurusanSeb.text = g.jurusan;
      _merkPhbSeb.text = g.merkPhb;
      _seriPhbSeb.text = g.seriPhb;
      _tahunPhbSeb.text = g.tahunPhb == null ? '' : '${g.tahunPhb}';
      _pilihKons = '';
      _kubikelDiganti = false;
      _kub.dariMaster(g.kubikel);
      if (!_phbDiganti) {
        _merkPhbSes.text = g.merkPhb;
        _seriPhbSes.text = g.seriPhb;
        _tahunPhbSes.text = g.tahunPhb == null ? '' : '${g.tahunPhb}';
        _jurusanSes.text = g.jurusan;
      }
    });
  }

Future<void> _pilihTanggal(bool ba) async {
    final s = await pilihTanggalBa(context, ba: ba, tglBa: _tglBa, tglKerja: _tglKerja);
    if (s == null || !mounted) return;
    _ubah(() {
      if (ba) {
        _tglBa = s;
        if (_tglKerja.compareTo(s) > 0) _tglKerja = s;
      } else {
        _tglKerja = s;
      }
    });
  }

Future<void> _ambilFoto(String slot, String label) => ambilFotoBa(
        context,
        slot: slot,
        label: label,
        foto: _foto[slot],
        jenis: _jenis,
        ulp: widget.sesi.ulp,
        baId: _baId,
        nama: _noGardu,
        belumSiap: _noGardu.isEmpty ? 'Pilih gardu dari Master Gardu dulu supaya nomor gardu masuk watermark foto.' : null,
        koordinat: _koordinat.text,
        onUbah: (f) => _ubah(() {
          if (f == null) {
            _foto.remove(slot);
          } else {
            _foto[slot] = f;
          }
        }),
        onSibuk: (b) => setState(() => _wmSlot = b ? slot : null),
      );

  String? _wajib(String? v) => (v ?? '').trim().isEmpty ? 'Wajib diisi' : null;

  ({String kartu, String pesan})? _isianSalah() {
    final tahunIni = DateTime.now().year;
    final aturan = <(String, String, String? Function())>[
      ('sebelum', 'Kapasitas Sebelum',
          () => _kvaSebPilih == null ? 'Wajib dipilih' : (_kvaSebPilih == _lainnya ? cekAngkaBa(_kvaSeb.text, min: 1, max: 5000) : null)),
      ('sebelum', 'Merk Trafo Sebelum',
          () => _merkSeb == null ? 'Wajib dipilih' : (_merkSeb == _lainnya && _merkSebLain.text.trim().isEmpty ? 'Wajib diisi' : null)),
      ('sebelum', 'Nomor Seri Sebelum', () => _wajib(_seriSeb.text)),
      ('sebelum', 'Tahun Trafo Sebelum', () => cekAngkaBa(_tahunSeb.text, min: 1950, max: tahunIni + 1, bulat: true)),
      ('sebelum', 'Alamat', () => _wajib(_alamat.text)),
      ('sebelum', 'Jumlah Jurusan Sebelum', () => cekAngkaBa(_jurusanSeb.text, min: 1, max: 12, bulat: true)),
      if (_konstruksi == 'Beton')
        ('sebelum', 'Kubikel Sebelum', () => _kub.cek('', wajib: false, tahunIni: tahunIni))
      else
        ...[
          ('sebelum', 'Merk PHB-TR Sebelum', () => _wajib(_merkPhbSeb.text)),
          ('sebelum', 'Nomor Seri PHB-TR Sebelum', () => _wajib(_seriPhbSeb.text)),
          ('sebelum', 'Tahun PHB-TR Sebelum', () => cekAngkaBa(_tahunPhbSeb.text, min: 1950, max: tahunIni + 1, bulat: true)),
        ],
      ('sesudah', 'Kapasitas Sesudah',
          () => _kvaSesPilih == null ? 'Wajib dipilih' : (_kvaSesPilih == _lainnya ? cekAngkaBa(_kvaSes.text, min: 1, max: 5000) : null)),
      ('sesudah', 'Merk Trafo Sesudah',
          () => _merkSes == null ? 'Wajib dipilih' : (_merkSes == _lainnya && _merkSesLain.text.trim().isEmpty ? 'Wajib diisi' : null)),
      ('sesudah', 'Nomor Seri Sesudah', () => _wajib(_seriSes.text)),
      ('sesudah', 'Tahun Trafo Sesudah', () => cekAngkaBa(_tahunSes.text, min: 1950, max: tahunIni + 1, bulat: true)),
      ('sesudah', 'Asal Trafo',
          () => _asalPilih == null ? 'Wajib dipilih' : (_asalPilih == _lainnya && _asalLain.text.trim().isEmpty ? 'Wajib diisi' : null)),
      if (_asalPilih == asalEksGarduBa) ('sesudah', 'Nomor Gardu Asal', () => _asalGardu == null ? 'Pilih gardu asal trafo bongkaran' : null),
      ('sesudah', 'Section Sesudah', () => _sectionId == null ? 'Pilih penyulang dan section sesudah' : null),
      ('sesudah', 'Konstruksi Sesudah', () => perluPilihKonstruksiBa(_konstruksi, _pilihKons, _kvaSesNilai) ? 'Pilih Portal atau Cantol' : null),
      if (_phbPakai) ...[
        ('phb', 'Merk PHB-TR Sesudah', () => _wajib(_merkPhbSes.text)),
        ('phb', 'Nomor Seri PHB-TR Sesudah', () => _wajib(_seriPhbSes.text)),
        ('phb', 'Tahun PHB-TR Sesudah', () => cekAngkaBa(_tahunPhbSes.text, min: 1950, max: tahunIni + 1, bulat: true)),
        ('phb', 'Jumlah Jurusan Sesudah', () => cekAngkaBa(_jurusanSes.text, min: 1, max: 12, bulat: true)),
      ],
      if (_kubBaru) ('phb', 'Kubikel Sesudah', () => _kub.cek('Sesudah', wajib: true, tahunIni: tahunIni)),
    ];
    for (final a in aturan) {
      final e = a.$3();
      if (e != null) return (kartu: a.$1, pesan: '${a.$2}: $e');
    }
    return null;
  }

  void _gulirKe(String kartu) {
    final c = _kunci[kartu]?.currentContext;
    if (c != null) unawaited(Scrollable.ensureVisible(c, duration: const Duration(milliseconds: 400), alignment: .05));
  }

  Map<String, dynamic> _isi() {
    double? angka(TextEditingController c) => angkaIsianBa(c.text)?.toDouble();
    int? bulat(TextEditingController c) => angkaIsianBa(c.text)?.toInt();
    final merkSeb = _merkSeb == _lainnya ? _merkSebLain.text.trim() : (_merkSeb ?? '');
    final merkSes = _merkSes == _lainnya ? _merkSesLain.text.trim() : (_merkSes ?? '');
    final asal = _asalPilih == _lainnya ? _asalLain.text.trim() : _asalPilih == asalEksGarduBa ? (_asalGardu ?? '') : (_asalPilih ?? '');
    final jurSeb = bulat(_jurusanSeb);
    final ganti = _phbPakai;
    final jurSes = ganti ? (bulat(_jurusanSes) ?? jurSeb) : jurSeb;
    final mPhbSeb = _merkPhbSeb.text.trim();
    final sPhbSeb = _seriPhbSeb.text.trim();
    final tPhbSeb = bulat(_tahunPhbSeb);
    return {
      'baId': _baId,
      'jenis': _jenis,
      'garduId': _garduId,
      'tanggalBa': _tglBa,
      'tanggalPekerjaan': _tglKerja,
      if (_sectionId != null) 'sectionIdSesudah': _sectionId,   // 21 Nov 2026: OwnerId dihitung ulang server bila section berubah
      'alamat': _alamat.text.trim(),
      if (Koordinat.cek(_koordinat.text, wajib: true) == null) 'koordinat': _koordinat.text.trim(),
      'konstruksi': _konstruksi,
      'kva': _kvaSebPilih == _lainnya ? angka(_kvaSeb) : double.tryParse(_kvaSebPilih ?? ''),
      'merk': merkSeb,
      'seri': _seriSeb.text.trim(),
      'tahun': bulat(_tahunSeb),
      'jurusan': jurSeb,
      if (_konstruksi == 'Beton') ..._kub.payload('') else ...{
        if (mPhbSeb.isNotEmpty) 'merkPhb': mPhbSeb,
        if (sPhbSeb.isNotEmpty) 'seriPhb': sPhbSeb,
        if (tPhbSeb != null) 'tahunPhb': tPhbSeb,
      },
      'kepemilikan': _kepemilikan,
      'kvaSesudah': _kvaSesPilih == _lainnya ? angka(_kvaSes) : double.tryParse(_kvaSesPilih ?? ''),
      'merkSesudah': merkSes,
      'seriSesudah': _seriSes.text.trim(),
      'tahunSesudah': bulat(_tahunSes),
      'asalTrafo': asal,
      'phbDiganti': ganti,
      'konstruksiSesudah': konstruksiSesudahBa(_konstruksi, _konsSes),
      'kubikelDiganti': _konstruksi == 'Beton' && konstruksiSesudahBa(_konstruksi, _konsSes) == 'Beton' && _kubikelDiganti,
      if (_kubBaru) ..._kub.payload('Sesudah'),
      if (ganti && _merkPhbSes.text.trim().isNotEmpty) 'merkPhbSesudah': _merkPhbSes.text.trim() else if (mPhbSeb.isNotEmpty) 'merkPhbSesudah': mPhbSeb,
      if (ganti && _seriPhbSes.text.trim().isNotEmpty) 'seriPhbSesudah': _seriPhbSes.text.trim() else if (sPhbSeb.isNotEmpty) 'seriPhbSesudah': sPhbSeb,
      if (ganti && bulat(_tahunPhbSes) != null) 'tahunPhbSesudah': bulat(_tahunPhbSes) else if (tPhbSeb != null) 'tahunPhbSesudah': tPhbSeb,
      if (jurSes != null) 'jurusanSesudah': jurSes,
      if (_vendor.text.trim().isNotEmpty) 'vendor': _vendor.text.trim(),
      if (_catatan.text.trim().isNotEmpty) 'catatan': _catatan.text.trim(),
      'petugas1Id': _petugas1,
      if (_petugas2 != null) 'petugas2Id': _petugas2,
    };
  }

Map<String, dynamic> _isiUbah() => isiUbahBa(_isi(), _baId, _detail, const {'baId', 'jenis', 'garduId', 'tanggalBa'});

  Future<void> _simpan() async {
    if (_kirim) return;
    _form.currentState?.validate();
    final salah = _isianSalah();
    final kurang = cekKelengkapanPenggantianBa(garduId: _garduId, petugas1Id: _petugas1, slotTerisi: _foto.keys.toSet(), slotWajib: _fotoAtur.wajib);
    if (salah != null || kurang != null) {
      tampilPesan(context, salah?.pesan ?? kurang!);
      _gulirKe(salah?.kartu ?? (_garduId == null ? 'identitas' : _fotoAtur.wajib.any((w) => _foto[w] == null) ? 'foto' : 'pemeriksa'));
      return;
    }
    await kirimFormBa(
      context,
      deps: widget.deps,
      sesi: widget.sesi,
      baId: _baId,
      jenis: _jenis,
      judul: '$_noGardu · $_jenis',
      edit: _edit,
      kotor: _kotor,
      jumlahMengetahui: _mengetahui.length,
      slot: _fotoAtur.slot,
      foto: _foto,
      isi: () => _edit ? _isiUbah() : _isi(),
      onKirim: (v) => setState(() => _kirim = v),
      onTerkirim: () => _kotor = false,
    );
  }

Future<bool> _bolehKeluar() async => !_kotor || await konfirmasiBuangBa(context);

  @override
  Widget build(BuildContext context) {
    final tahunIni = DateTime.now().year;
    return PopScope(
      canPop: !_kotor && !_kirim,
      onPopInvokedWithResult: (didPop, _) async {
        if (didPop || _kirim) return;
        if (await _bolehKeluar() && context.mounted) {
          _kotor = false;
          Navigator.pop(context);
        }
      },
      child: Scaffold(
        backgroundColor: const Color(0xFFF1F5F2),
        appBar: sisiAppBar(_edit ? 'Edit BA Penggantian' : 'BA Penggantian Trafo',
            subjudul: _edit ? '${_detail?['noGardu'] ?? 'Memuat'} · ${_detail?['idBa'] ?? ''}' : 'Pilih dari Master Gardu'),
        body: _edit && _detail == null
            ? (_galatDetail == null
                ? const SisiLoading(pesan: 'Memuat isian & foto BA...')
                : SisiKosong(ikon: Icons.cloud_off_rounded, judul: 'BA tidak termuat', pesan: _galatDetail, tombol: 'Coba lagi', onTombol: _muatDetail))
            : Form(
                key: _form,
                child: SingleChildScrollView(
                  controller: _scroll,
                  padding: const EdgeInsets.fromLTRB(16, 14, 16, 120),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    KeyedSubtree(key: _kunci['identitas'], child: _kartuIdentitas()),
                    const SizedBox(height: 12),
                    KeyedSubtree(key: _kunci['sebelum'], child: _kartuSebelum(tahunIni)),
                    const SizedBox(height: 12),
                    KeyedSubtree(key: _kunci['sesudah'], child: _kartuSesudah(tahunIni)),
                    const SizedBox(height: 12),
                    KeyedSubtree(key: _kunci['phb'], child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                      _kartuPhbSesudah(tahunIni),
                    ])),
                    const SizedBox(height: 12),
                    if (fotoKartuBa(_fotoAtur.slot, '').isNotEmpty) ...[
                      KeyedSubtree(key: _kunci['foto'], child: _kartuFoto()),
                      const SizedBox(height: 12),
                    ],
                    KeyedSubtree(key: _kunci['pemeriksa'], child: _kartuPemeriksa()),
                    const SizedBox(height: 18),
                    FilledButton.icon(
                      onPressed: _kirim ? null : _simpan,
                      icon: const Icon(Icons.save_rounded),
                      label: Text(_edit ? 'Simpan Perubahan' : 'Simpan Berita Acara'),
                      style: FilledButton.styleFrom(
                        minimumSize: const Size.fromHeight(50),
                        backgroundColor: AppColors.navy700,
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      _edit
                          ? 'Nomor Gardu, ID BA, No BA, dan Tanggal BA tetap. Dikirim di latar belakang, PDF dibuat ulang otomatis.'
                          : 'Dikirim di latar belakang: nomor BA dibuat server, Master Gardu diperbarui ke trafo baru, lalu PDF otomatis.',
                      textAlign: TextAlign.center,
                      style: const TextStyle(fontSize: 11, color: AppColors.neutral500),
                    ),
                  ]),
                ),
              ),
      ),
    );
  }

  Widget _kartuIdentitas() {
    return SectionCard(judul: 'Identitas Berita Acara', ikon: Icons.badge_outlined, children: [
      if (!_edit)
        KolomPilih(
          key: ValueKey('grd-${_daftarGardu.length}-$_garduId'),
          label: 'Pilih Gardu (Master Gardu) *',
          judulSheet: 'Pilih Gardu yang Diganti',
          keteranganSheet: 'Data Trafo & PHB-TR Sebelum otomatis terisi dari Master Gardu.',
          pilihan: [
            for (final g in _daftarGardu)
              PilihanItem(g.id, '${g.no} · ${g.kva == null ? '-' : '${angkaId(g.kva)} kVA'} · ${g.alamat.isEmpty ? g.penyulang : g.alamat}'),
          ],
          nilaiAwal: _garduId,
          selaluCari: true,
          validator: (v) => v == null ? 'Wajib dipilih' : null,
          onChanged: _pilihGardu,
        )
      else
        Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(color: AppColors.cyan100, borderRadius: BorderRadius.circular(12)),
          child: Row(children: [
            const Icon(Icons.tag_rounded, color: AppColors.navy700),
            const SizedBox(width: 10),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(_noGardu, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w900, color: AppColors.navy900)),
                if ('${_detail?['noBaFull'] ?? ''}'.isNotEmpty)
                  Text('${_detail!['noBaFull']}', style: const TextStyle(fontSize: 11, color: AppColors.neutral700)),
              ]),
            ),
          ]),
        ),
      const SizedBox(height: 12),
      Row(children: [
        Expanded(child: KolomTanggalBa(label: 'Tanggal BA', nilai: _tglBa, onTap: _edit ? null : () => _pilihTanggal(true))),
        const SizedBox(width: 10),
        Expanded(child: KolomTanggalBa(label: 'Tanggal Pekerjaan', nilai: _tglKerja, onTap: () => _pilihTanggal(false))),
      ]),
    ]);
  }

  Widget _kartuSebelum(int tahunIni) {
    return SectionCard(judul: 'Data Trafo & PHB-TR Sebelum', ikon: Icons.history_rounded, children: [
      KolomPilih(
        key: ValueKey('kva-seb-${_kvaOpsi.length}-$_kvaSebPilih'),
        label: 'Kapasitas Sebelum (kVA) *',
        judulSheet: 'Kapasitas trafo sebelum',
        pilihan: [for (final k in _kvaOpsi) PilihanItem('$k', '$k kVA'), const PilihanItem(_lainnya, 'Lainnya (ketik)')],
        nilaiAwal: _kvaSebPilih,
        validator: (v) => v == null ? 'Wajib dipilih' : null,
        onChanged: (v) => _ubah(() => _kvaSebPilih = v),
      ),
      if (_kvaSebPilih == _lainnya) ...[
        const SizedBox(height: 10),
        TextFormField(
          controller: _kvaSeb,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          decoration: sisiInput('Kapasitas sebelum lainnya (kVA) *'),
          validator: (v) => cekAngkaBa(v, min: 1, max: 5000),
          onChanged: (_) => _kotor = true,
        ),
      ],
      const SizedBox(height: 12),
      KolomPilih(
        key: ValueKey('merk-seb-$_merkSeb'),
        label: 'Merk Sebelum *',
        judulSheet: 'Merk trafo sebelum',
        pilihan: [for (final m in merkTrafoBa) PilihanItem(m, m), const PilihanItem(_lainnya, 'Lainnya (ketik)')],
        nilaiAwal: _merkSeb,
        selaluCari: true,
        validator: (v) => v == null ? 'Wajib dipilih' : null,
        onChanged: (v) => _ubah(() => _merkSeb = v),
      ),
      if (_merkSeb == _lainnya) ...[
        const SizedBox(height: 10),
        TextFormField(controller: _merkSebLain, decoration: sisiInput('Merk sebelum lainnya *'), validator: _wajib, onChanged: (_) => _kotor = true),
      ],
      const SizedBox(height: 12),
      Row(children: [
        Expanded(
          flex: 3,
          child: TextFormField(controller: _seriSeb, decoration: sisiInput('Nomor Seri Sebelum *'), validator: _wajib, onChanged: (_) => _kotor = true),
        ),
        const SizedBox(width: 10),
        Expanded(
          flex: 2,
          child: TextFormField(
            controller: _tahunSeb,
            keyboardType: TextInputType.number,
            decoration: sisiInput('Tahun Sebelum *'),
            validator: (v) => cekAngkaBa(v, min: 1950, max: tahunIni + 1, bulat: true),
            onChanged: (_) => _kotor = true,
          ),
        ),
      ]),
      ..._fotoDi('TRAFO'),
      const SizedBox(height: 12),
      const Text('Konstruksi', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: AppColors.neutral500)),
      const SizedBox(height: 6),
      SegmentedButton<String>(
        showSelectedIcon: false,
        segments: const [ButtonSegment(value: 'Portal', label: Text('Portal')), ButtonSegment(value: 'Cantol', label: Text('Cantol')), ButtonSegment(value: 'Beton', label: Text('Beton'))],
        selected: {_konstruksi},
        onSelectionChanged: (v) => _ubah(() => _konstruksi = v.first),
      ),
      const SizedBox(height: 12),
      TextFormField(controller: _alamat, maxLines: 2, decoration: sisiInput('Alamat *'), validator: _wajib, onChanged: (_) => _kotor = true),
      const SizedBox(height: 12),
      const Divider(),
      const SizedBox(height: 6),
      if (_konstruksi == 'Beton') ..._blokKubikelSebelum(tahunIni) else ...[
      const Text('DATA PHB-TR SEBELUM', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: AppColors.navy700)),
      const SizedBox(height: 8),
      Row(children: [
        Expanded(
          child: TextFormField(controller: _merkPhbSeb, decoration: sisiInput('Merk PHB-TR Sebelum *'), validator: _wajib, onChanged: (_) => _kotor = true),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: TextFormField(controller: _seriPhbSeb, decoration: sisiInput('Nomor Seri PHB-TR *'), validator: _wajib, onChanged: (_) => _kotor = true),
        ),
      ]),
      const SizedBox(height: 10),
      Row(children: [
        Expanded(
          child: TextFormField(
            controller: _tahunPhbSeb,
            keyboardType: TextInputType.number,
            decoration: sisiInput('Tahun PHB-TR Sebelum *'),
            validator: (v) => cekAngkaBa(v, min: 1950, max: tahunIni + 1, bulat: true),
            onChanged: (_) => _kotor = true,
          ),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: TextFormField(
            controller: _jurusanSeb,
            keyboardType: TextInputType.number,
            decoration: sisiInput('Jumlah Jurusan *'),
            validator: (v) => cekAngkaBa(v, min: 1, max: 12, bulat: true),
            onChanged: (v) {
              _kotor = true;
              if (!_phbDiganti) _jurusanSes.text = v;
            },
          ),
        ),
      ]),
      ],
    ]);
  }

  /// Gardu Beton: kubikel sebelum (dari master, boleh dikoreksi) + jumlah jurusan.
  List<Widget> _blokKubikelSebelum(int tahunIni) => [
        const Text('DATA KUBIKEL SEBELUM', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: AppColors.navy700)),
        const SizedBox(height: 8),
        ...kolomKubikelBa(_kub, wajib: false, tahunIni: tahunIni, onUbah: () => _kotor = true),
        const SizedBox(height: 12),
        TextFormField(
          controller: _jurusanSeb,
          keyboardType: TextInputType.number,
          decoration: sisiInput('Jumlah Jurusan *'),
          validator: (v) => cekAngkaBa(v, min: 1, max: 12, bulat: true),
          onChanged: (v) {
            _kotor = true;
            if (!_phbDiganti) _jurusanSes.text = v;
          },
        ),
      ];

  /// Konstruksi sesudah, di dalam kartu Data Trafo Sesudah. Selalu tampil dan kosong sampai dipilih: > 250 kVA Beton otomatis,
  /// <= 250 kVA wajib dipilih Portal / Cantol (tanpa bawaan dari konstruksi sebelum). Beton -> Portal / Cantol = PHB-TR baru wajib; ke Beton = kubikel baru wajib.
  List<Widget> _kolomKonstruksiSesudah() {
    final kva = _kvaSesNilai;
    final ada = kva != null && kva > 0;
    return [
      const Text('Konstruksi Sesudah *', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: AppColors.navy900)),
      const SizedBox(height: 6),
      if (ada && kva > batasBetonKva)
        Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(color: AppColors.brand50, borderRadius: BorderRadius.circular(12)),
          child: const Text('Beton',
              style: TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: AppColors.brand800)),
        )
      else ...[
        SegmentedButton<String>(
          showSelectedIcon: false,
          emptySelectionAllowed: true,
          segments: const [ButtonSegment(value: 'Portal', label: Text('Portal')), ButtonSegment(value: 'Cantol', label: Text('Cantol'))],
          selected: {if (ada && (_pilihKons == 'Portal' || _pilihKons == 'Cantol')) _pilihKons},
          onSelectionChanged: ada ? (v) => _ubah(() => _pilihKons = v.isEmpty ? '' : v.first) : null,
        ),
        const SizedBox(height: 6),
        Text(
          ada ? 'Pilih Portal atau Cantol.' : 'Isi kapasitas sesudah dahulu.',
          style: TextStyle(
              fontSize: 11.5,
              fontWeight: FontWeight.w600,
              color: ada && perluPilihKonstruksiBa(_konstruksi, _pilihKons, kva) ? AppColors.red700 : AppColors.neutral500),
        ),
      ],
    ];
  }

  /// Gardu (sesudah) Beton: kubikel sesudah wajib bila konstruksi berubah ke Beton, opsional (dicentang) bila tetap Beton.
  Widget _kartuKubikelSesudah(int tahunIni) {
    return SectionCard(judul: 'Data Kubikel Sesudah', ikon: Icons.inventory_2_outlined, children: [
      if (_konstruksi == 'Beton')
        toggleYaTidakBa(judul: 'Apakah kubikel diganti?', nilai: _kubikelDiganti, onUbah: _kirim ? null : (v) => _ubah(() => _kubikelDiganti = v))
      else
        const Text('Konstruksi berubah ke Beton: data kubikel baru dan foto wajib diisi.',
            style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.accent700)),
      if (_kubBaru) ...[
        const SizedBox(height: 10),
        ...kolomKubikelBa(
          _kub,
          sufiks: 'Sesudah',
          wajib: true,
          tahunIni: tahunIni,
          onUbah: () => _kotor = true,
          fotoArah: (arah) => [
            for (final s in slotKubikelArah(_fotoAtur.slot, arah, sesudah: true))
              KotakFotoBa(
                label: s.$2,
                wajib: _fotoAtur.wajib.contains(s.$1),
                foto: _foto[s.$1],
                sibuk: _wmSlot == s.$1,
                onTap: _kirim || _wmSlot != null ? null : () => _ambilFoto(s.$1, s.$2),
              ),
          ],
        ),
      ],
    ]);
  }

  Widget _kartuSesudah(int tahunIni) {
    return SectionCard(judul: 'Data Trafo Sesudah (Pengganti)', ikon: Icons.swap_horiz_rounded, children: [
      KolomPilih(
        key: ValueKey('kva-ses-${_kvaOpsi.length}-$_kvaSesPilih'),
        label: 'Kapasitas Sesudah (kVA) *',
        judulSheet: 'Kapasitas trafo pengganti',
        pilihan: [for (final k in _kvaOpsi) PilihanItem('$k', '$k kVA'), const PilihanItem(_lainnya, 'Lainnya (ketik)')],
        nilaiAwal: _kvaSesPilih,
        validator: (v) => v == null ? 'Wajib dipilih' : null,
        onChanged: (v) => _ubah(() {
          _kvaSesPilih = v;
          _periksaBatasKva();
        }),
      ),
      if (_kvaSesPilih == _lainnya) ...[
        const SizedBox(height: 10),
        TextFormField(
          controller: _kvaSes,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          decoration: sisiInput('Kapasitas sesudah lainnya (kVA) *'),
          validator: (v) => cekAngkaBa(v, min: 1, max: 5000),
          onChanged: (_) => _ubah(_periksaBatasKva),
        ),
      ],
      const SizedBox(height: 12),
      KolomPilih(
        key: ValueKey('merk-ses-$_merkSes'),
        label: 'Merk Sesudah *',
        judulSheet: 'Merk trafo pengganti',
        pilihan: [for (final m in merkTrafoBa) PilihanItem(m, m), const PilihanItem(_lainnya, 'Lainnya (ketik)')],
        nilaiAwal: _merkSes,
        selaluCari: true,
        validator: (v) => v == null ? 'Wajib dipilih' : null,
        onChanged: (v) => _ubah(() => _merkSes = v),
      ),
      if (_merkSes == _lainnya) ...[
        const SizedBox(height: 10),
        TextFormField(controller: _merkSesLain, decoration: sisiInput('Merk sesudah lainnya *'), validator: _wajib, onChanged: (_) => _kotor = true),
      ],
      const SizedBox(height: 12),
      Row(children: [
        Expanded(
          flex: 3,
          child: TextFormField(controller: _seriSes, decoration: sisiInput('Nomor Seri Sesudah *'), validator: _wajib, onChanged: (_) => _kotor = true),
        ),
        const SizedBox(width: 10),
        Expanded(
          flex: 2,
          child: TextFormField(
            controller: _tahunSes,
            keyboardType: TextInputType.number,
            decoration: sisiInput('Tahun Sesudah *'),
            validator: (v) => cekAngkaBa(v, min: 1950, max: tahunIni + 1, bulat: true),
            onChanged: (_) => _kotor = true,
          ),
        ),
      ]),
      const SizedBox(height: 12),
      ..._kolomKonstruksiSesudah(),
      ..._fotoDi('TRAFO_SESUDAH'),
      const SizedBox(height: 12),
      KolomPilih(
        key: ValueKey('asal-$_asalPilih'),
        label: 'Asal Trafo *',
        judulSheet: 'Asal trafo pengganti',
        pilihan: [for (final a in asalTrafoBa) PilihanItem(a, a), const PilihanItem(_lainnya, 'Lainnya (ketik)')],
        nilaiAwal: _asalPilih,
        validator: (v) => v == null ? 'Wajib dipilih' : null,
        onChanged: (v) => _ubah(() {
          _asalPilih = v;
          if (v != asalEksGarduBa) _asalGardu = null;
        }),
      ),
      if (_asalPilih == asalEksGarduBa) ...[
        const SizedBox(height: 10),
        KolomPilih(
          key: ValueKey('asal-gardu-${_daftarGardu.length}-$_asalGardu'),
          label: 'Nomor Gardu Asal *',
          judulSheet: 'Gardu asal trafo bongkaran',
          pilihan: [for (final g in _daftarGardu) if (g.id != _garduId) PilihanItem(g.no, g.no)],
          nilaiAwal: _asalGardu,
          selaluCari: true,
          validator: (v) => v == null ? 'Wajib dipilih' : null,
          onChanged: (v) => _ubah(() => _asalGardu = v),
        ),
      ],
      if (_asalPilih == _lainnya) ...[
        const SizedBox(height: 10),
        TextFormField(controller: _asalLain, decoration: sisiInput('Asal trafo lainnya *'), validator: _wajib, onChanged: (_) => _kotor = true),
      ],
      const SizedBox(height: 12),
      KolomPilih(
        key: ValueKey('pny-${_penyulang.length}-$_pny'),
        label: 'Penyulang Sesudah *',
        judulSheet: 'Pilih penyulang',
        pilihan: [for (final p in _penyulang) PilihanItem(p, p)],
        nilaiAwal: _pny,
        selaluCari: true,
        validator: (v) => v == null ? 'Wajib dipilih' : null,
        onChanged: (v) => unawaited(_pilihPenyulang(v)),
      ),
      const SizedBox(height: 12),
      KolomPilih(
        key: ValueKey('sec-$_pny-${_section.length}-$_sectionId'),
        label: 'Section Sesudah *',
        judulSheet: 'Pilih section',
        pilihan: [for (final s in _section) PilihanItem(s.id, s.nama)],
        nilaiAwal: _sectionId,
        selaluCari: true,
        validator: (v) => v == null ? 'Wajib dipilih' : null,
        onChanged: (v) => _ubah(() => _sectionId = v),
      ),
      const SizedBox(height: 12),
      TextFormField(controller: _catatan, maxLines: 2, decoration: sisiInput('Catatan'), onChanged: (_) => _kotor = true),
    ]);
  }

  Widget _kartuPhbSesudah(int tahunIni) {
    if (konstruksiSesudahBa(_konstruksi, _konsSes) == 'Beton') return _kartuKubikelSesudah(tahunIni);
    final baru = phbBaruBa(_konstruksi, _konsSes);
    return SectionCard(judul: 'Data PHB-TR Sesudah', ikon: Icons.inventory_2_outlined, children: [
      toggleYaTidakBa(
        judul: 'Apakah PHB-TR diganti?',
        nilai: _phbPakai,
        ket: baru ? 'Konstruksi berubah dari Beton: PHB-TR baru wajib diisi.' : '',
        onUbah: baru || _kirim ? null : (v) => _ubah(() {
          _phbDiganti = v;
          if (!v) {
            _merkPhbSes.text = _merkPhbSeb.text;
            _seriPhbSes.text = _seriPhbSeb.text;
            _tahunPhbSes.text = _tahunPhbSeb.text;
            _jurusanSes.text = _jurusanSeb.text;
          }
        }),
      ),
      if (_phbPakai) ...[
        const SizedBox(height: 8),
        TextFormField(controller: _merkPhbSes, decoration: sisiInput('Merk PHB-TR Sesudah *'), validator: _wajib, onChanged: (_) => _kotor = true),
        const SizedBox(height: 12),
        Row(children: [
          Expanded(
            flex: 3,
            child: TextFormField(controller: _seriPhbSes, decoration: sisiInput('Nomor Seri PHB-TR Sesudah *'), validator: _wajib, onChanged: (_) => _kotor = true),
          ),
          const SizedBox(width: 10),
          Expanded(
            flex: 2,
            child: TextFormField(
              controller: _tahunPhbSes,
              keyboardType: TextInputType.number,
              decoration: sisiInput('Tahun PHB-TR *'),
              validator: (v) => cekAngkaBa(v, min: 1950, max: tahunIni + 1, bulat: true),
              onChanged: (_) => _kotor = true,
            ),
          ),
        ]),
        const SizedBox(height: 12),
        TextFormField(
          controller: _jurusanSes,
          keyboardType: TextInputType.number,
          decoration: sisiInput('Jumlah Jurusan Sesudah *'),
          validator: (v) => cekAngkaBa(v, min: 1, max: 12, bulat: true),
          onChanged: (_) => _kotor = true,
        ),
        ..._fotoDi('PHB_SESUDAH'),
      ],
    ]);
  }

  /// Foto yang tampil di kartu data ([kartuFotoBa]): nameplate trafo, PHB-TR sesudah.
  List<Widget> _fotoDi(String kartu) => gridFotoBa([
        for (final s in fotoKartuBa(_fotoAtur.slot, kartu))
          KotakFotoBa(
            label: s.$2,
            wajib: _fotoAtur.wajib.contains(s.$1),
            foto: _foto[s.$1],
            sibuk: _wmSlot == s.$1,
            onTap: _kirim || _wmSlot != null ? null : () => _ambilFoto(s.$1, s.$2),
          ),
      ]);

  Widget _kartuFoto() {
    final daftarSlot = fotoKartuBa(_fotoAtur.slot, ''); // nameplate trafo / PHB-TR / kubikel ada di kartu datanya
    final wajibSlot = {for (final w in _fotoAtur.wajib) if (kartuFotoBa(w).isEmpty) w};
    final terisiWajib = wajibSlot.where((s) => _foto[s] != null).length;
    return SectionCard(
        judul: 'Foto Lampiran ($terisiWajib/${wajibSlot.length} wajib)',
        ikon: Icons.photo_camera_outlined,
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(6),
            child: LinearProgressIndicator(
              value: terisiWajib / wajibSlot.length,
              minHeight: 6,
              backgroundColor: AppColors.neutral100,
              color: terisiWajib == wajibSlot.length ? AppColors.success600 : AppColors.brand500,
            ),
          ),
          const SizedBox(height: 10),
          GridView.count(
            crossAxisCount: 2,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            mainAxisSpacing: 10,
            crossAxisSpacing: 10,
            childAspectRatio: 1.05,
            children: [
              for (final s in daftarSlot)
                KotakFotoBa(
                  label: s.$2,
                  wajib: wajibSlot.contains(s.$1),
                  foto: _foto[s.$1],
                  sibuk: _wmSlot == s.$1,
                  onTap: _kirim || _wmSlot != null ? null : () => _ambilFoto(s.$1, s.$2),
                ),
            ],
          ),
        ]);
  }

Widget _kartuPemeriksa() => KartuPemeriksaBa(
        pejabat: _pejabat,
        petugas1: _petugas1,
        petugas2: _petugas2,
        onPetugas1: (v) => _ubah(() {
          _petugas1 = v;
          if (_petugas2 == v) _petugas2 = null;
        }),
        onPetugas2: (v) => _ubah(() => _petugas2 = v),
        onUnduh: () async {
          try {
            await widget.deps.gardu.segarkan(widget.sesi);
            await _muatMaster();
          } catch (e) {
            if (mounted) tampilPesan(context, _pesanGagal(e));
          }
        },
      );
}

