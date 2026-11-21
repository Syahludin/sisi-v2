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
import 'ba_repository.dart';
import 'ba_kubikel.dart';
import 'gardu_model.dart';

/// v1.0.46: lampiran BA Pemeriksaan Trafo (v1: foto megger 1..6), semua opsional. PDF hanya memuat yang terisi.
/// 21 Nov 2026: + nameplate trafo (wajib, tampil di kartu data trafo).
const slotFotoPemeriksaan = <(String, String)>[
  ('NAMEPLATE', 'Nameplate Trafo'),
  ('LAMPIRAN_1', 'Lampiran 1'),
  ('LAMPIRAN_2', 'Lampiran 2'),
  ('LAMPIRAN_3', 'Lampiran 3'),
  ('LAMPIRAN_4', 'Lampiran 4'),
  ('LAMPIRAN_5', 'Lampiran 5'),
  ('LAMPIRAN_6', 'Lampiran 6'),
];

/// 21 Nov 2026: BA Relokasi Trafo (gardu pindah lokasi, trafo + PHB-TR tetap). Nameplate + konstruksi lokasi baru wajib.
const slotFotoRelokasiBa = <(String, String)>[
  ('NAMEPLATE', 'Nameplate Trafo'),
  ('FULL_GARDU', 'Konstruksi Lokasi Lama'),
  ('FULL_GARDU_SESUDAH', 'Konstruksi Lokasi Baru'),
  ('NAMEPLATE_PHB', 'Nameplate PHB-TR'),
  ('BOX_PHB', 'Box PHB-TR'),
];

/// 21 Nov 2026: BA Pembongkaran (sementara / permanen). Nameplate + gardu sebelum dibongkar wajib.
const slotFotoBongkarBa = <(String, String)>[
  ('NAMEPLATE', 'Nameplate Trafo'),
  ('FULL_GARDU', 'Gardu Sebelum Dibongkar'),
  ('FULL_GARDU_SESUDAH', 'Lokasi Sesudah Dibongkar'),
  ('NAMEPLATE_PHB', 'Nameplate PHB-TR'),
];

/// Jenis BA pembongkaran: status gardu sesudah BA (sama BA_JENIS_BONGKAR_ server).
const jenisBaBongkar = {'Pembongkaran Sementara Trafo': 'TIDAK AKTIF', 'Pembongkaran Trafo': 'BATAL'};

/// Slot foto BA yang memakai layar ini (gardu dari Master Gardu, data trafo boleh dikoreksi).
List<(String, String)> slotFotoGarduBa(String jenis) => switch (jenis) {
      'Pemeriksaan Kubikel' => slotFotoPemeriksaanKubikelBa,
      'Relokasi Trafo' => slotFotoRelokasiBa,
      _ when jenisBaBongkar.containsKey(jenis) => slotFotoBongkarBa,
      _ => slotFotoPemeriksaan,
    };

/// Slot foto wajib (sama wajibFotoBa_ server). Nameplate trafo wajib di semua jenis.
Set<String> wajibFotoGarduBa(String jenis) => switch (jenis) {
      'Pemeriksaan Kubikel' => const {'NAMEPLATE', 'NAMEPLATE_KUBIKEL_INCOMING', 'NAMEPLATE_KUBIKEL_OUTGOING'},
      'Relokasi Trafo' => const {'NAMEPLATE', 'FULL_GARDU_SESUDAH'},
      _ when jenisBaBongkar.containsKey(jenis) => const {'NAMEPLATE', 'FULL_GARDU'},
      _ => const {'NAMEPLATE'},
    };

/// Cek kelengkapan BA Pemeriksaan / Relokasi / Pembongkaran. null = siap simpan. [jenis] kosong = Pemeriksaan Trafo / Kubikel.
String? cekKelengkapanPemeriksaanBa(
    {required String? garduId, required String? petugas1Id, Set<String>? slotTerisi, bool kubikel = false, String? jenis}) {
  if (garduId == null || garduId.isEmpty) return 'Pilih gardu dari Master Gardu dulu.';
  final j = jenis ?? (kubikel ? 'Pemeriksaan Kubikel' : 'Pemeriksaan Trafo');
  final wajib = wajibFotoGarduBa(j);
  final kurang = [
    for (final s in slotFotoGarduBa(j))
      if (wajib.contains(s.$1) && !(slotTerisi ?? const <String>{}).contains(s.$1)) s.$2
  ];
  if (kurang.isNotEmpty) return 'Foto belum lengkap: ${kurang.join(', ')}.';
  if (petugas1Id == null) return 'Pilih Petugas 1.';
  return null;
}

/// v1.0.46: Form Berita Acara Pemeriksaan Trafo, sama v1 (SIE-BeritaAcara.html + simpanBaPemeriksaanTrafo).
/// Gardu dari Master Gardu (data trafo & PHB-TR terisi otomatis, boleh dikoreksi), Kesimpulan + Catatan, Lampiran 1..6
/// opsional. Master Gardu tidak diubah.
/// 21 Nov 2026: layar yang sama untuk [jenis] Relokasi Trafo (kartu Lokasi Baru) dan Pembongkaran Sementara / Pembongkaran
/// Trafo (kartu Pembongkaran); keduanya memperbarui Master Gardu.
class BaPemeriksaanScreen extends StatefulWidget {
  const BaPemeriksaanScreen({super.key, required this.deps, required this.sesi, this.ubahBaId, this.kubikel = false, this.jenis});
  final Deps deps;
  final Sesi sesi;
  final String? ubahBaId;

  /// true = jenis BA "Pemeriksaan Kubikel" (gardu Beton, kubikel menggantikan PHB-TR).
  final bool kubikel;

  /// Relokasi Trafo / Pembongkaran Sementara Trafo / Pembongkaran Trafo; null = Pemeriksaan ([kubikel]).
  final String? jenis;

  @override
  State<BaPemeriksaanScreen> createState() => _BaPemeriksaanScreenState();
}

class _BaPemeriksaanScreenState extends State<BaPemeriksaanScreen> {
  String get _jenis => widget.jenis ?? (widget.kubikel ? 'Pemeriksaan Kubikel' : 'Pemeriksaan Trafo');
  List<(String, String)> get _slotFoto => slotFotoGarduBa(_jenis);
  Set<String> get _wajibFoto => wajibFotoGarduBa(_jenis);
  bool get _periksa => widget.jenis == null;
  bool get _relokasi => _jenis == 'Relokasi Trafo';
  bool get _bongkar => jenisBaBongkar.containsKey(_jenis);
  // gardu Beton memakai kubikel, bukan PHB-TR (Pemeriksaan Trafo tetap memakai PHB-TR seperti v1)
  bool get _pakaiKubikel => widget.kubikel || (!_periksa && _konstruksi == 'Beton');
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
  final _kub = KubikelCtrl(); // kubikel (Pemeriksaan Kubikel)

  final _kesimpulan = TextEditingController();
  final _catatan = TextEditingController();
  // Relokasi: lokasi baru; Pembongkaran: alasan + lokasi penyimpanan trafo
  final _alamatBaru = TextEditingController();
  final _koordinatBaru = TextEditingController();
  final _alasan = TextEditingController();
  final _penyimpanan = TextEditingController();
  final _vendor = TextEditingController();
  List<String> _penyulang = const [];
  List<({String id, String nama})> _sectionBaru = const [];
  String? _pnyBaru, _sectionIdBaru;

  List<Gardu> _daftarGardu = const [];
  Gardu? _gardu;
  String? _garduId;
  String _noGardu = '';
  String _tglBa = Wib.tanggal(DateTime.now());
  String _tglKerja = Wib.tanggal(DateTime.now());
  String _konstruksi = 'Portal';
  String? _kvaSebPilih;
  String? _merkSeb;
  List<int> _kvaOpsi = kvaStandarBa;
  String? _wmSlot;
  final _scroll = ScrollController();
  final _kunci = {
    for (final k in ['identitas', 'trafo', 'kesimpulan', 'foto', 'pemeriksa']) k: GlobalKey(),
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
      _kesimpulan,
      _catatan,
      _alamatBaru,
      _koordinatBaru,
      _alasan,
      _penyimpanan,
      _vendor,
    ]) {
      c.dispose();
    }
    _kub.dispose();
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _muatMaster() async {
    final pj = await widget.deps.gardu.pejabatBa();
    final pny = _relokasi ? await widget.deps.master.penyulang() : const <String>[];
    var gardu = const <Gardu>[];
    var kva = kvaStandarBa;
    try {
      gardu = await widget.deps.gardu.semua();
      kva = pilihanKvaBa(gardu.map((g) => g.kva));
    } catch (_) {/* master gardu belum diunduh */}
    if (!mounted) return;
    setState(() {
      _daftarGardu = gardu;
      _pejabat = pj;
      _penyulang = pny;
      _kvaOpsi = kva;
    });
  }

  /// Penyulang sesudah (Relokasi) dipilih / terisi: daftar section dimuat; section yang tidak ada di daftar dikosongkan.
  Future<void> _pilihPenyulangBaru(String p, {bool reset = true}) async {
    _ubah(() {
      _pnyBaru = p;
      if (reset) _sectionIdBaru = null;
      _sectionBaru = const [];
    });
    final s = await widget.deps.master.section(p);
    if (!mounted || _pnyBaru != p) return;
    setState(() {
      _sectionBaru = s;
      if (!s.any((x) => x.id == _sectionIdBaru)) _sectionIdBaru = null;
    });
  }

  Future<void> _muatDetail() async {
    setState(() => _galatDetail = null);
    try {
      final d = await _repo.detail(widget.sesi, _baId);
      final foto = await unduhFotoBa(_repo, widget.sesi, _baId, d['foto'] as List<dynamic>?);
      final pnyD = _relokasi ? '${d['penyulangSesudah'] ?? ''}' : '';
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

      setState(() {
        _detail = d;
        _garduId = t('garduId');
        _noGardu = t('noGardu');
        _gardu = _daftarGardu.where((g) => g.id == _garduId || g.no == _noGardu).firstOrNull;
        _tglBa = t('tanggalBa').isEmpty ? _tglBa : t('tanggalBa');
        _tglKerja = t('tanggalPekerjaan').isEmpty ? _tglKerja : t('tanggalPekerjaan');
        _alamat.text = t('alamat');
        _koordinat.text = t('koordinat');
        _konstruksi = t('konstruksi') == 'Beton'
            ? 'Beton'
            : t('konstruksi') == 'Cantol'
                ? 'Cantol'
                : 'Portal';
        aturKva(d['kva'], (v) => _kvaSebPilih = v, _kvaSeb);
        aturMerk(t('merk'), (v) => _merkSeb = v, _merkSebLain);
        _seriSeb.text = t('seri');
        _tahunSeb.text = angka(d['tahun']);
        _jurusanSeb.text = angka(d['jurusan']);
        _merkPhbSeb.text = t('merkPhb');
        _seriPhbSeb.text = t('seriPhb');
        _tahunPhbSeb.text = angka(d['tahunPhb']);
        _kub.dariDetail(d['kubikel'] as Map<String, dynamic>?);

        _kesimpulan.text = t('kesimpulan');
        _catatan.text = t('catatan');
        _vendor.text = t('vendor');
        _alamatBaru.text = t('alamatSesudah');
        _koordinatBaru.text = t('koordinatSesudah');
        _alasan.text = t('alasanBongkar');
        _penyimpanan.text = t('lokasiPenyimpanan');
        _pnyBaru = pnyD.isEmpty ? null : pnyD;
        _sectionBaru = secD;
        _sectionIdBaru = secD.any((x) => x.id == t('sectionIdSesudah')) ? t('sectionIdSesudah') : null;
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

  void _pilihGardu(String id) {
    final g = _daftarGardu.where((x) => x.id == id).firstOrNull;
    if (g == null) return;
    _ubah(() {
      _gardu = g;
      _garduId = g.id;
      _noGardu = g.no;
      _alamat.text = g.alamat;
      _koordinat.text = g.adaKoordinat ? Koordinat.format(g.lat!, g.lng!) : '';
      _konstruksi = g.konstruksi.toLowerCase() == 'beton'
          ? 'Beton'
          : g.konstruksi.toLowerCase() == 'cantol'
              ? 'Cantol'
              : 'Portal';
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
      _kub.dariMaster(g.kubikel);
      if (_relokasi) {
        _pnyBaru = g.penyulang.isEmpty ? null : g.penyulang;
        _sectionIdBaru = g.sectionId.isEmpty ? null : g.sectionId;
      }
    });
    if (_relokasi && _pnyBaru != null) unawaited(_pilihPenyulangBaru(_pnyBaru!, reset: false));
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
      (
        'trafo',
        'Kapasitas',
        () => _kvaSebPilih == null ? 'Wajib dipilih' : (_kvaSebPilih == _lainnya ? cekAngkaBa(_kvaSeb.text, min: 1, max: 5000) : null)
      ),
      (
        'trafo',
        'Merk Trafo',
        () => _merkSeb == null ? 'Wajib dipilih' : (_merkSeb == _lainnya && _merkSebLain.text.trim().isEmpty ? 'Wajib diisi' : null)
      ),
      ('trafo', 'Nomor Seri', () => _wajib(_seriSeb.text)),
      ('trafo', 'Tahun Trafo', () => cekAngkaBa(_tahunSeb.text, min: 1950, max: tahunIni + 1, bulat: true)),
      ('trafo', 'Alamat', () => _wajib(_alamat.text)),
      ('trafo', 'Jumlah Jurusan', () => cekAngkaBa(_jurusanSeb.text, min: 1, max: 12, bulat: true)),
      if (widget.kubikel) ('trafo', 'Konstruksi', () => _konstruksi == 'Beton' ? null : 'Pemeriksaan Kubikel hanya untuk gardu berkonstruksi Beton'),
      if (_pakaiKubikel)
        ('trafo', 'Kubikel', () => _kub.cek('', wajib: false, tahunIni: tahunIni))
      else ...[
        ('trafo', 'Merk PHB-TR', () => _wajib(_merkPhbSeb.text)),
        ('trafo', 'Nomor Seri PHB-TR', () => _wajib(_seriPhbSeb.text)),
        ('trafo', 'Tahun PHB-TR', () => cekAngkaBa(_tahunPhbSeb.text, min: 1950, max: tahunIni + 1, bulat: true)),
      ],
      if (_relokasi) ...[
        ('kesimpulan', 'Alamat Baru', () => _wajib(_alamatBaru.text)),
        ('kesimpulan', 'Koordinat Baru', () => Koordinat.cek(_koordinatBaru.text, wajib: true)),
        ('kesimpulan', 'Section Sesudah', () => _sectionIdBaru == null ? 'Pilih penyulang dan section sesudah' : null),
      ],
      if (_bongkar) ...[
        ('kesimpulan', 'Alasan Pembongkaran', () => _wajib(_alasan.text)),
        ('kesimpulan', 'Lokasi Penyimpanan Trafo', () => _wajib(_penyimpanan.text)),
      ],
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
    final merk = _merkSeb == _lainnya ? _merkSebLain.text.trim() : (_merkSeb ?? '');
    final tPhb = bulat(_tahunPhbSeb);
    return {
      'baId': _baId,
      'jenis': _jenis,
      'garduId': _garduId,
      'tanggalBa': _tglBa,
      'tanggalPekerjaan': _tglKerja,
      if (_gardu != null && _gardu!.sectionId.isNotEmpty) 'sectionId': _gardu!.sectionId,
      'alamat': _alamat.text.trim(),
      if (Koordinat.cek(_koordinat.text, wajib: true) == null) 'koordinat': _koordinat.text.trim(),
      'konstruksi': _konstruksi,
      'kva': _kvaSebPilih == _lainnya ? angka(_kvaSeb) : double.tryParse(_kvaSebPilih ?? ''),
      'merk': merk,
      'seri': _seriSeb.text.trim(),
      'tahun': bulat(_tahunSeb),
      'jurusan': bulat(_jurusanSeb),
      if (_pakaiKubikel)
        ..._kub.payload('')
      else ...{
        'merkPhb': _merkPhbSeb.text.trim(),
        'seriPhb': _seriPhbSeb.text.trim(),
        if (tPhb != null) 'tahunPhb': tPhb,
      },
      if (_periksa) 'kesimpulan': _kesimpulan.text.trim(),
      'catatan': _catatan.text.trim(),
      if (!_periksa) 'vendor': _vendor.text.trim(),
      if (_relokasi) ...{
        'alamatSesudah': _alamatBaru.text.trim(),
        if (Koordinat.cek(_koordinatBaru.text, wajib: true) == null) 'koordinatSesudah': _koordinatBaru.text.trim(),
        if (_sectionIdBaru != null) 'sectionIdSesudah': _sectionIdBaru,
      },
      if (_bongkar) ...{'alasanBongkar': _alasan.text.trim(), 'lokasiPenyimpanan': _penyimpanan.text.trim()},
      'petugas1Id': _petugas1,
      if (_petugas2 != null) 'petugas2Id': _petugas2,
    };
  }

Map<String, dynamic> _isiUbah() => isiUbahBa(_isi(), _baId, _detail, const {'baId', 'jenis', 'garduId', 'tanggalBa'});

  Future<void> _simpan() async {
    if (_kirim) return;
    _form.currentState?.validate();
    final salah = _isianSalah();
    final kurang = cekKelengkapanPemeriksaanBa(garduId: _garduId, petugas1Id: _petugas1, slotTerisi: _foto.keys.toSet(), jenis: _jenis);
    if (salah != null || kurang != null) {
      tampilPesan(context, salah?.pesan ?? kurang!);
      _gulirKe(salah?.kartu ??
          (_garduId == null
              ? 'identitas'
              : kurang!.startsWith('Foto')
                  ? 'trafo'
                  : 'pemeriksa'));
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
      slot: _slotFoto,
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
        appBar: sisiAppBar(_edit ? 'Edit BA ${_periksa ? 'Pemeriksaan' : _jenis}' : 'BA $_jenis',
            subjudul: _edit ? '${_detail?['noGardu'] ?? 'Memuat'} · ${_detail?['idBa'] ?? ''}' : 'Pilih dari Master Gardu'),
        body: _edit && _detail == null
            ? (_galatDetail == null
                ? const SisiLoading(pesan: 'Memuat isian & foto BA...')
                : SisiKosong(
                    ikon: Icons.cloud_off_rounded, judul: 'BA tidak termuat', pesan: _galatDetail, tombol: 'Coba lagi', onTombol: _muatDetail))
            : Form(
                key: _form,
                child: SingleChildScrollView(
                  controller: _scroll,
                  padding: const EdgeInsets.fromLTRB(16, 14, 16, 120),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    KeyedSubtree(key: _kunci['identitas'], child: _kartuIdentitas()),
                    const SizedBox(height: 12),
                    KeyedSubtree(key: _kunci['trafo'], child: _kartuTrafo(tahunIni)),
                    const SizedBox(height: 12),
                    KeyedSubtree(
                        key: _kunci['kesimpulan'],
                        child: _relokasi
                            ? _kartuLokasiBaru()
                            : _bongkar
                                ? _kartuBongkar()
                                : _kartuKesimpulan()),
                    const SizedBox(height: 12),
                    if (fotoKartuBa(_slotFoto, '').isNotEmpty) ...[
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
                          : _periksa
                              ? 'Dikirim di latar belakang: nomor BA dibuat server lalu PDF otomatis. Master Gardu tidak berubah.'
                              : 'Dikirim di latar belakang: nomor BA dibuat server, Master Gardu diperbarui, lalu PDF otomatis.',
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
          judulSheet: _periksa ? 'Pilih Gardu yang Diperiksa' : 'Pilih Gardu',
          keteranganSheet: 'Data Trafo & PHB-TR otomatis terisi dari Master Gardu.',
          pilihan: [
            for (final g in _daftarGardu.where((g) =>
                (!widget.kubikel || g.konstruksi.toLowerCase() == 'beton') &&
                (_jenis != 'Pembongkaran Sementara Trafo' || g.status != 'TIDAK AKTIF')))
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

  Widget _kartuTrafo(int tahunIni) {
    return SectionCard(judul: 'Data Trafo & PHB-TR', ikon: Icons.electrical_services_rounded, children: [
      KolomPilih(
        key: ValueKey('kva-seb-${_kvaOpsi.length}-$_kvaSebPilih'),
        label: 'Kapasitas (kVA) *',
        judulSheet: 'Kapasitas trafo',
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
          decoration: sisiInput('Kapasitas lainnya (kVA) *'),
          validator: (v) => cekAngkaBa(v, min: 1, max: 5000),
          onChanged: (_) => _kotor = true,
        ),
      ],
      const SizedBox(height: 12),
      KolomPilih(
        key: ValueKey('merk-seb-$_merkSeb'),
        label: 'Merk *',
        judulSheet: 'Merk trafo',
        pilihan: [for (final m in merkTrafoBa) PilihanItem(m, m), const PilihanItem(_lainnya, 'Lainnya (ketik)')],
        nilaiAwal: _merkSeb,
        selaluCari: true,
        validator: (v) => v == null ? 'Wajib dipilih' : null,
        onChanged: (v) => _ubah(() => _merkSeb = v),
      ),
      if (_merkSeb == _lainnya) ...[
        const SizedBox(height: 10),
        TextFormField(controller: _merkSebLain, decoration: sisiInput('Merk lainnya *'), validator: _wajib, onChanged: (_) => _kotor = true),
      ],
      const SizedBox(height: 12),
      Row(children: [
        Expanded(
          flex: 3,
          child: TextFormField(controller: _seriSeb, decoration: sisiInput('Nomor Seri *'), validator: _wajib, onChanged: (_) => _kotor = true),
        ),
        const SizedBox(width: 10),
        Expanded(
          flex: 2,
          child: TextFormField(
            controller: _tahunSeb,
            keyboardType: TextInputType.number,
            decoration: sisiInput('Tahun *'),
            validator: (v) => cekAngkaBa(v, min: 1950, max: tahunIni + 1, bulat: true),
            onChanged: (_) => _kotor = true,
          ),
        ),
      ]),
      ...gridFotoBa([
        for (final s in fotoKartuBa(_slotFoto, 'TRAFO'))
          KotakFotoBa(
            label: s.$2,
            wajib: _wajibFoto.contains(s.$1),
            foto: _foto[s.$1],
            sibuk: _wmSlot == s.$1,
            onTap: _kirim || _wmSlot != null ? null : () => _ambilFoto(s.$1, s.$2),
          ),
      ]),
      const SizedBox(height: 12),
      const Text('Konstruksi', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: AppColors.neutral500)),
      const SizedBox(height: 6),
      SegmentedButton<String>(
        showSelectedIcon: false,
        segments: const [
          ButtonSegment(value: 'Portal', label: Text('Portal')),
          ButtonSegment(value: 'Cantol', label: Text('Cantol')),
          ButtonSegment(value: 'Beton', label: Text('Beton'))
        ],
        selected: {_konstruksi},
        onSelectionChanged: (v) => _ubah(() => _konstruksi = v.first),
      ),
      const SizedBox(height: 12),
      TextFormField(
          controller: _alamat,
          maxLines: 2,
          decoration: sisiInput(_relokasi ? 'Alamat Lama *' : 'Alamat *'),
          validator: _wajib,
          onChanged: (_) => _kotor = true),
      const SizedBox(height: 12),
      const Divider(),
      const SizedBox(height: 6),
      if (_pakaiKubikel) ...[
        const Text('DATA KUBIKEL', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: AppColors.navy700)),
        const SizedBox(height: 8),
        ...kolomKubikelBa(
          _kub,
          wajib: false,
          tahunIni: tahunIni,
          onUbah: () => _kotor = true,
          fotoArah: (arah) => [
            for (final s in slotKubikelArah(_slotFoto, arah, sesudah: false))
              KotakFotoBa(
                label: s.$2,
                wajib: true,
                foto: _foto[s.$1],
                sibuk: _wmSlot == s.$1,
                onTap: _kirim || _wmSlot != null ? null : () => _ambilFoto(s.$1, s.$2),
              ),
          ],
        ),
        const SizedBox(height: 12),
        TextFormField(
          controller: _jurusanSeb,
          keyboardType: TextInputType.number,
          decoration: sisiInput('Jumlah Jurusan *'),
          validator: (v) => cekAngkaBa(v, min: 1, max: 12, bulat: true),
          onChanged: (_) => _kotor = true,
        ),
      ] else ...[
        const Text('DATA PHB-TR', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: AppColors.navy700)),
        const SizedBox(height: 8),
        Row(children: [
          Expanded(
            child: TextFormField(controller: _merkPhbSeb, decoration: sisiInput('Merk PHB-TR *'), validator: _wajib, onChanged: (_) => _kotor = true),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: TextFormField(
                controller: _seriPhbSeb, decoration: sisiInput('Nomor Seri PHB-TR *'), validator: _wajib, onChanged: (_) => _kotor = true),
          ),
        ]),
        const SizedBox(height: 10),
        Row(children: [
          Expanded(
            child: TextFormField(
              controller: _tahunPhbSeb,
              keyboardType: TextInputType.number,
              decoration: sisiInput('Tahun PHB-TR *'),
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
              onChanged: (_) => _kotor = true,
            ),
          ),
        ]),
        ..._fotoDi('PHB'),
      ],
    ]);
  }

  /// Foto yang tampil di kartu data ([kartuFotoBa]): PHB-TR, lokasi baru / sesudah dibongkar.
  List<Widget> _fotoDi(String kartu) => gridFotoBa([
        for (final s in fotoKartuBa(_slotFoto, kartu))
          KotakFotoBa(
            label: s.$2,
            wajib: _wajibFoto.contains(s.$1),
            foto: _foto[s.$1],
            sibuk: _wmSlot == s.$1,
            onTap: _kirim || _wmSlot != null ? null : () => _ambilFoto(s.$1, s.$2),
          ),
      ]);

  Widget _vendorCatatan() => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        const SizedBox(height: 12),
        TextFormField(controller: _vendor, maxLength: 100, decoration: sisiInput('Vendor Pelaksana'), onChanged: (_) => _kotor = true),
        TextFormField(
            controller: _catatan, minLines: 2, maxLines: 6, maxLength: 1000, decoration: sisiInput('Catatan'), onChanged: (_) => _kotor = true),
      ]);

  /// Relokasi: lokasi baru gardu (alamat, koordinat, penyulang, section). OwnerId dihitung ulang server bila section berubah.
  Widget _kartuLokasiBaru() {
    return SectionCard(judul: 'Lokasi Sesudah (Relokasi)', ikon: Icons.place_outlined, children: [
      TextFormField(controller: _alamatBaru, maxLines: 2, decoration: sisiInput('Alamat Baru *'), validator: _wajib, onChanged: (_) => _kotor = true),
      const SizedBox(height: 12),
      TextFormField(
        controller: _koordinatBaru,
        decoration: sisiInput('Koordinat Baru *', hint: '-3.012345, 106.456789'),
        validator: (v) => Koordinat.cek(v ?? '', wajib: true),
        onChanged: (_) => _kotor = true,
      ),
      const SizedBox(height: 12),
      KolomPilih(
        key: ValueKey('pny-baru-${_penyulang.length}-$_pnyBaru'),
        label: 'Penyulang Sesudah *',
        judulSheet: 'Pilih penyulang',
        pilihan: [for (final p in _penyulang) PilihanItem(p, p)],
        nilaiAwal: _pnyBaru,
        selaluCari: true,
        validator: (v) => v == null ? 'Wajib dipilih' : null,
        onChanged: (v) => unawaited(_pilihPenyulangBaru(v)),
      ),
      const SizedBox(height: 12),
      KolomPilih(
        key: ValueKey('sec-baru-$_pnyBaru-${_sectionBaru.length}-$_sectionIdBaru'),
        label: 'Section Sesudah *',
        judulSheet: 'Pilih section',
        pilihan: [for (final s in _sectionBaru) PilihanItem(s.id, s.nama)],
        nilaiAwal: _sectionIdBaru,
        selaluCari: true,
        validator: (v) => v == null ? 'Wajib dipilih' : null,
        onChanged: (v) => _ubah(() => _sectionIdBaru = v),
      ),
      ..._fotoDi('TRAFO_SESUDAH'),
      _vendorCatatan(),
    ]);
  }

  /// Pembongkaran sementara (gardu TIDAK AKTIF) / permanen (nomor BATAL, bisa dipakai ulang).
  Widget _kartuBongkar() {
    return SectionCard(judul: 'Pembongkaran', ikon: Icons.construction_rounded, children: [
      Text(
          _jenis == 'Pembongkaran Trafo'
              ? 'Gardu menjadi BATAL; nomor gardu bisa dipakai ulang untuk Pengoperasian.'
              : 'Gardu menjadi TIDAK AKTIF; nomor gardu tetap.',
          style: const TextStyle(fontSize: 11.5, color: AppColors.neutral500)),
      const SizedBox(height: 10),
      TextFormField(
          controller: _alasan,
          maxLines: 3,
          maxLength: 300,
          decoration: sisiInput('Alasan Pembongkaran *'),
          validator: _wajib,
          onChanged: (_) => _kotor = true),
      TextFormField(
        controller: _penyimpanan,
        maxLength: 200,
        decoration: sisiInput('Lokasi Penyimpanan Trafo *', hint: 'mis. Gudang ULP Toboali'),
        validator: _wajib,
        onChanged: (_) => _kotor = true,
      ),
      ..._fotoDi('TRAFO_SESUDAH'),
      _vendorCatatan(),
    ]);
  }

  Widget _kartuKesimpulan() {
    return SectionCard(judul: 'Kesimpulan & Catatan', ikon: Icons.fact_check_outlined, children: [
      TextFormField(
        controller: _kesimpulan,
        minLines: 3,
        maxLines: 8,
        maxLength: 1000,
        decoration: sisiInput('Kesimpulan'),
        onChanged: (_) => _kotor = true,
      ),
      const SizedBox(height: 6),
      TextFormField(
        controller: _catatan,
        minLines: 2,
        maxLines: 6,
        maxLength: 1000,
        decoration: sisiInput('Catatan'),
        onChanged: (_) => _kotor = true,
      ),
      const Text('Kosong = tidak dicetak di PDF.', style: TextStyle(fontSize: 11, color: AppColors.neutral500)),
    ]);
  }

  Widget _kartuFoto() {
    final umum = fotoKartuBa(_slotFoto, ''); // nameplate kubikel ada di kartu kubikel arahnya
    final terisi = umum.where((s) => _foto[s.$1] != null).length;
    return SectionCard(judul: 'Lampiran Pemeriksaan ($terisi/${umum.length}, opsional)', ikon: Icons.photo_camera_outlined, children: [
      const Text('Foto hasil pengujian (mis. megger). Yang tidak diisi tidak dicetak; PDF tanpa lampiran = 1 halaman.',
          style: TextStyle(fontSize: 11.5, color: AppColors.neutral500)),
      const SizedBox(height: 10),
      GridView.count(
        crossAxisCount: 2,
        shrinkWrap: true,
        physics: const NeverScrollableScrollPhysics(),
        mainAxisSpacing: 10,
        crossAxisSpacing: 10,
        childAspectRatio: 1.05,
        children: [
          for (final s in umum)
            KotakFotoBa(
              label: s.$2,
              wajib: false,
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

