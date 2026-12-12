import 'dart:async';
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart';

import '../../core/gps.dart';
import '../../core/sesi.dart';
import '../../theme/app_colors.dart';
import '../../widgets/accurate_gps_button.dart';
import '../../widgets/sisi_loader.dart';
import '../../widgets/sisi_widgets.dart';
import '../hartek/foto_lapangan.dart';
import '../row/watermark.dart';
import '../switching/switching_model.dart' show jarakMeter, labelSwitching, proper;
import '../row/row_model.dart' show Koordinat;
import 'draf_tiang.dart';
import 'tiang_api.dart' show GalatIsian;
import 'induk_peta.dart';
import 'pilih_tiang.dart';
import 'pilih_titik_peta.dart';
import 'tiang_model.dart';
import 'tiang_repository.dart';

LatLng? _titikTiang(Tiang x) =>
    x.adaTitik ? LatLng(x.lat!, x.lng!) : (x.latAset == null || x.lngAset == null ? null : LatLng(x.latAset!, x.lngAset!));

/// Pilihan tiang hulu, terdekat dari tiang ini lebih dulu. Admin: hanya tiang terverifikasi (koordinatnya sudah pasti, server menolak hulu
/// yang belum terverifikasi). [semua] (petugas data awal): semua tiang, karena data awal dikirim sebelum jalurnya terverifikasi.
List<(Tiang, double?)> kandidatInduk(List<Tiang> daftar, {required String? diri, required LatLng? ini, required bool semua}) {
  final l = [
    for (final x in daftar)
      if (x.id != diri && (semua || x.status == 'TERVERIFIKASI'))
        (
          x,
          ini == null || _titikTiang(x) == null ? null : jarakMeter(ini.latitude, ini.longitude, _titikTiang(x)!.latitude, _titikTiang(x)!.longitude)
        )
  ];
  l.sort((a, b) => a.$2 == null || b.$2 == null ? a.$1.nama.compareTo(b.$1.nama) : a.$2!.compareTo(b.$2!));
  return l;
}

/// Teks pilihan tiang hulu per kandidat, disimpan menurut daftar kandidatnya (daftar yang sama sampai posisi / data berubah): dulu dibuat
/// ulang (ribuan teks + jarak) di setiap rebuild tiap kartu sirkuit.
String _jarakTeks(double? m) => m == null ? '' : (m >= 1000 ? '${(m / 1000).toStringAsFixed(1)} km' : '${m.round()} m');

final Expando<List<OpsiTiang>> _opsiKandidatSimpan = Expando<List<OpsiTiang>>('opsiKandidat');

List<OpsiTiang> _opsiKandidat(List<(Tiang, double?)> kandidat) => _opsiKandidatSimpan[kandidat] ??= [
      for (final (t, m) in kandidat) (t.id, t.nama, [t.nama, _jarakTeks(m)].where((x) => x.isNotEmpty).join(' · ')),
    ];

/// Kunci kelompok tiang di dropdown: 3 huruf pertama nama (huruf besar); nama kosong = LAINNYA.
String kelompokTiang(String nama) {
  final n = nama.trim().toUpperCase();
  return n.isEmpty ? 'LAINNYA' : (n.length <= 3 ? n : n.substring(0, 3));
}

/// Item dropdown tiang dikelompokkan per [kelompokTiang]: judul kelompok (tidak bisa dipilih, nilai berawalan NUL) lalu tiangnya.
/// Kelompok urut abjad (LAINNYA terakhir); di dalam kelompok urutan masuk dipertahankan (mis. terdekat dulu).
/// [isi]: (nilai, nama tiang untuk kelompok, teks tampilan).
List<DropdownMenuItem<String>> itemTiangBerkelompok(List<(String, String, String)> isi) {
  final kelompok = <String, List<(String, String)>>{};
  for (final (nilai, nama, teks) in isi) {
    kelompok.putIfAbsent(kelompokTiang(nama), () => []).add((nilai, teks));
  }
  final kunci = kelompok.keys.toList()..sort((a, b) => a == 'LAINNYA' ? 1 : (b == 'LAINNYA' ? -1 : a.compareTo(b)));
  return [
    for (final k in kunci) ...[
      DropdownMenuItem(
          value: '\u0000$k',
          enabled: false,
          child: Text('$k · ${kelompok[k]!.length} tiang', style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.brand950))),
      for (final (nilai, teks) in kelompok[k]!)
        DropdownMenuItem(value: nilai, child: Padding(padding: const EdgeInsets.only(left: 12), child: Text(teks, overflow: TextOverflow.ellipsis))),
    ],
  ];
}

/// Form verifikasi satu tiang (atau tiang baru dari lapangan). Urutan = urutan kerja di lokasi: hasil verifikasi, GPS, 2 foto, fisik
/// tiang, sisi jalan, lalu penyulang (1-3, tiap penyulang: posisi + konstruksi). Sirkuit kosong diusulkan dari tiang sebelumnya. Simpan = langsung berlaku, lalu foto dikirim.
class TiangFormScreen extends StatefulWidget {
  const TiangFormScreen({
    super.key,
    required this.sesi,
    required this.repo,
    required this.pilihan,
    required this.kode,
    this.tiang,
    this.contoh,
    this.daftar = const [],
    this.indukBaru = '',
    this.fotoAntre = const {},
    this.galatAwal = const [],
    this.modePetugas = false,
    this.modeUsulan = false,
    this.versiHp = '',
  });
  final Sesi sesi;
  final TiangRepository repo;
  final PilihanTiang pilihan;
  final String kode;
  final Tiang? tiang;
  final List<IsianSirkuit>? contoh;
  final List<Tiang> daftar;
  final String indukBaru;

  /// Foto di antrean HP yang belum diterima server (tiang menunggu / ditolak dibuka lagi): isian foto tidak hilang.
  final Map<String, String> fotoAntre;

  /// Masalah isian terakhir dari server untuk draf ini (draf perlu diperbaiki dibuka lagi): ditampilkan di isian yang bersangkutan.
  final List<GalatIsian> galatAwal;

  /// Petugas inspeksi jaringan (kirim data awal): tanpa hasil verifikasi, nomor tiang tampil tetapi tidak bisa diisi (admin yang menetapkan);
  /// tiang baru memakai kategori + tiang sebelum / sesudah. [daftar] = tiang yang bisa dipilih sebagai referensi.
  final bool modePetugas;

  /// 3 Des 2026: usulan perubahan tiang terverifikasi / data awal rekan (petugas inspeksi): isian terbuka, alasan wajib, tanpa foto;
  /// dikirim sebagai usulan (kirimUsulanTiang). [versiHp] = ringkasan isian HP yang tertahan (dicatat di catatan perubahan).
  final bool modeUsulan;
  final String versiHp;

  @override
  State<TiangFormScreen> createState() => _TiangFormScreenState();
}

class _TiangFormScreenState extends State<TiangFormScreen> {
  late final IsianTiang _i = IsianTiang(widget.tiang, kode: widget.kode, contoh: widget.contoh, petugas: widget.modePetugas, usulan: widget.modeUsulan)
    ..versiHp = widget.versiHp;
  /// 8 Des 2026 (Ketua): titik yang sudah ada SELALU dibuka lagi (apa pun sumbernya) beserta akurasi GPS-nya, supaya koordinat
  /// kiriman petugas tidak tampil kosong / ikut terhapus saat admin menyimpan.
  late final _awal = koordinatAwalTiang(widget.tiang);
  late final TextEditingController _koord = TextEditingController(text: _awal?.teks ?? '');
  late final TextEditingController _nomor = TextEditingController(text: _i.nomorTiang);

  /// Tiang terverifikasi = terkunci: dibuka baca-saja, admin membuka isian lewat tombol Edit.
  late bool _bacaSaja = widget.tiang?.terkunci == true && !widget.modeUsulan;

  /// Keterangan dari usulan nomor server (peringatan, mis. awalan belum dipetakan) dan usulannya.
  String _usulCatatan = '';
  String _usulNomor = '';
  final Map<String, String> _foto = {};
  final Map<String, Uint8List> _fotoServer = {};
  final Set<String> _muatFoto = {};

  /// true sesudah Simpan ditekan sekali: kolom wajib yang kosong ditandai merah dan hilang sendiri begitu diisi.
  bool _coba = false;

  /// Sedang menyimpan + mengirim satu paket ke server.
  bool _menyimpan = false;

  /// Masalah isian dari server (422): tampil di isian bersangkutan sampai Simpan ditekan lagi.
  Map<String, String> _galatServer = {};
  final _kunci = <String, GlobalKey>{};
  GlobalKey _k(String nama) => _kunci.putIfAbsent(nama, GlobalKey.new);

  @override
  void initState() {
    super.initState();
    _galatServer = {for (final g in widget.galatAwal) g.field: g.pesan};
    _i.ringkasPetugas = _petugasRingkas;
    Gps.mulaiHangat(); // satelit sudah terkunci saat tombol GPS ditekan (lebih cepat dan lebih akurat)
    if (_awal != null) _i.setKoordinat(_awal.teks, akurasiM: _awal.akurasi, sumber: _awal.sumber);
    widget.fotoAntre.forEach((slot, path) {
      if (File(path).existsSync()) _foto[slot] = path;
    });
    _muatFotoServer();
    _muatUsul();
    if (_i.baru && widget.indukBaru.isNotEmpty) {
      _i.sirkuit.first.t['indukTiangId'] = widget.indukBaru;
      _i.sirkuit.first.indukAsli = widget.indukBaru;
    }
    // tanpa switching hulu = keterangan bawaan terisi (boleh diubah), supaya tidak terlewat
    for (final s in _i.sirkuit) {
      if (s.t['switchingId']!.isEmpty) s.pilihSwitching('');
    }
  }

  bool get _admin => !widget.modePetugas && TiangRepository.bolehUbah(widget.sesi);

  /// 10 Des 2026 (Ketua): form petugas = tiga isian saja (foto tiang, foto konstruksi, titik otomatis);
  /// kartu/desain lain di layar tidak disentuh.
  bool get _petugasRingkas => widget.modePetugas && !widget.modeUsulan;

  /// Admin memverifikasi tiang yang belum bernomor: usulan nomor dari server mengisi kolom nomor (boleh diubah).
  Future<void> _muatUsul() async {
    final t = widget.tiang;
    if (!_admin || t == null || DrafTiang.sementara(t.id) || t.nomorTiang.isNotEmpty) return;
    try {
      final u = await widget.repo.usulNomor(widget.sesi, t.id);
      if (!mounted) return;
      final nomor = '${u['nomor'] ?? ''}', catatan = '${u['peringatan'] ?? ''}';
      setState(() {
        _usulNomor = nomor;
        _usulCatatan = catatan;
        if (nomor.isNotEmpty && _i.nomorTiang.isEmpty) {
          _i.nomorTiang = nomor;
          _nomor.text = nomor;
        }
      });
    } catch (_) {
      // tanpa sinyal: nomor boleh diisi manual
    }
  }

  /// Edit tiang yang sudah terinput: foto yang sudah di server ditampilkan (thumbnail; tanpa sinyal memakai salinan terakhir di HP).
  Future<void> _muatFotoServer() async {
    final t = widget.tiang;
    if (t == null || DrafTiang.sementara(t.id)) return;
    for (final (slot, _) in slotFotoTiang) {
      if (!t.adaFoto(slot) || _foto.containsKey(slot)) continue;
      setState(() => _muatFoto.add(slot));
      try {
        final b = await widget.repo.foto(widget.sesi, t.id, slot);
        if (mounted) setState(() => _fotoServer[slot] = Uint8List.fromList(b));
      } catch (_) {
        // tanpa sinyal dan belum pernah dimuat: kotak tetap bertanda foto sudah ada
      }
      if (mounted) setState(() => _muatFoto.remove(slot));
    }
  }

  Set<String> get _fotoAda => {
        for (final (slot, _) in slotFotoTiang)
          if (_foto[slot] != null || widget.tiang?.adaFoto(slot) == true) slot
      };

  LatLng? get _titikIni {
    final k = uraiKoordinat(_koord.text);
    if (k != null) return LatLng(k.$1, k.$2);
    final t = widget.tiang;
    return t == null
        ? null
        : (t.adaTitik ? LatLng(t.lat!, t.lng!) : (t.latAset == null || t.lngAset == null ? null : LatLng(t.latAset!, t.lngAset!)));
  }

  static LatLng? _titik(Tiang x) =>
      x.adaTitik ? LatLng(x.lat!, x.lng!) : (x.latAset == null || x.lngAset == null ? null : LatLng(x.latAset!, x.lngAset!));

  /// Titik tiang dipilih sendiri di peta; sumber dicatat 'PETA' (lebih kasar dari GPS di lokasi, tanpa akurasi).
  Future<void> _pilihDiPeta() async {
    final k = uraiKoordinat(_koord.text), t = widget.tiang;
    final aset = t?.latAset != null && t?.lngAset != null ? LatLng(t!.latAset!, t.lngAset!) : null;
    final p = await Navigator.push<LatLng>(
      context,
      MaterialPageRoute(builder: (_) => PilihTitikPetaScreen(awal: k == null ? null : LatLng(k.$1, k.$2), terdaftar: aset)),
    );
    if (p == null || !mounted) return;
    setState(() {
      _koord.text = Koordinat.format(p.latitude, p.longitude);
      _i.setKoordinat(_koord.text, sumber: 'PETA');
    });
  }

  /// Pilihan tiang hulu (lihat [kandidatInduk]); petugas data awal boleh memilih tiang yang belum terverifikasi.
  /// Pilihan tiang sebelum / sesudah (tiang baru): terdekat dulu. Disimpan seperti [_kandidat]; dulu diurutkan ulang di SETIAP rebuild
  /// (ribuan tiang x dua perhitungan jarak per perbandingan = ratusan milidetik tiap ketukan). Jarak dihitung sekali per tiang.
  List<(String, String)> _pilihanSekitarSimpan = const [];
  String _pilihanSekitarKunci = '';
  List<Tiang>? _pilihanSekitarDaftar;

  List<(String, String)> get _pilihanSekitar {
    final t = _titikIni;
    final kunci = '${widget.tiang?.id}|${t == null ? '-' : '${t.latitude.toStringAsFixed(4)},${t.longitude.toStringAsFixed(4)}'}';
    if (!identical(_pilihanSekitarDaftar, widget.daftar) || kunci != _pilihanSekitarKunci) {
      _pilihanSekitarDaftar = widget.daftar;
      _pilihanSekitarKunci = kunci;
      final l = <(Tiang, double?)>[
        for (final x in widget.daftar)
          if (x.id != widget.tiang?.id)
            (x, t == null || _titik(x) == null ? null : jarakMeter(t.latitude, t.longitude, _titik(x)!.latitude, _titik(x)!.longitude))
      ];
      l.sort((a, b) => a.$2 == null || b.$2 == null ? a.$1.nama.compareTo(b.$1.nama) : a.$2!.compareTo(b.$2!));
      _pilihanSekitarSimpan = [for (final (x, _) in l) (x.id, x.nama.isEmpty ? x.id : x.nama)];
    }
    return _pilihanSekitarSimpan;
  }

  /// Hasil disimpan: dihitung ulang hanya bila daftar / tiang ini / mode / titik (dibulatkan ~11 m) berubah. Dulu dihitung ulang (urut
  /// ribuan tiang + jarak) di SETIAP rebuild tiap kartu sirkuit, jadi isian terasa patah-patah (GPS memperbarui titik tiap detik).
  List<(Tiang, double?)> _kandidatSimpan = const [];
  String _kandidatKunci = '';
  List<Tiang>? _kandidatDaftar;

  List<(Tiang, double?)> get _kandidat {
    final t = _titikIni;
    final kunci = '${widget.tiang?.id}|${widget.modePetugas}|${t == null ? '-' : '${t.latitude.toStringAsFixed(4)},${t.longitude.toStringAsFixed(4)}'}';
    if (!identical(_kandidatDaftar, widget.daftar) || kunci != _kandidatKunci) {
      _kandidatDaftar = widget.daftar;
      _kandidatKunci = kunci;
      _kandidatSimpan = kandidatInduk(widget.daftar, diri: widget.tiang?.id, ini: t, semua: widget.modePetugas);
    }
    return _kandidatSimpan;
  }

  @override
  void dispose() {
    Gps.hentiHangat();
    _koord.dispose();
    _nomor.dispose();
    super.dispose();
  }

  String get _nama => widget.tiang?.nama ?? _i.nama;

  Future<void> _ambilFoto(String slot, String label) async {
    try {
      final p = await FotoLapangan.ambil(context,
          label: label,
          folder: 'tiang',
          pathAda: _foto[slot],
          pratinjau: DataWatermark(
            modul: 'TIANG',
            kodeEksekusi: _nama.isEmpty ? 'Tiang' : _nama,
            ulp: widget.sesi.ulp,
            tim: widget.sesi.timNama.isEmpty ? 'Admin' : widget.sesi.timNama,
            subTim: widget.sesi.nama,
            penyulang: _i.sirkuit.first.t['penyulang']!.isEmpty ? null : _i.sirkuit.first.t['penyulang'],
            section: null,
            waktu: DateTime.now(),
            koordinat: _i.koordinat.isEmpty ? null : _i.koordinat,
            diameter: null,
            jenis: 'Verifikasi Tiang',
            slot: label,
            labelKode: 'Tiang',
            tampilDiameter: false,
          ));
      if (p != null && mounted) setState(() => _foto[slot] = p);
    } catch (e) {
      if (mounted) tampilPesan(context, '$e'.replaceFirst('Exception: ', ''));
    }
  }

  /// Gulir ke isian wajib pertama yang masih kosong.
  void _keGalat(Map<String, String> g) {
    final urut = [
      'alasan',
      'status',
      'nama',
      'nomor',
      'kategori',
      'kategoriLain',
      'refSebelum',
      'refSesudah',
      'koordinat',
      'dasar',
      'foto',
      'jenis',
      'ukuran',
      'sisi',
      for (var n = 0; n < _i.sirkuit.length; n++) 'sirkuit$n',
      'posisi'
    ];
    final ctx = _kunci[urut.firstWhere(g.containsKey, orElse: () => '')]?.currentContext;
    if (ctx != null) Scrollable.ensureVisible(ctx, duration: const Duration(milliseconds: 320), curve: Curves.easeOut, alignment: 0.04);
  }

  /// Galat satu isian: tampil hanya sesudah Simpan ditekan, dan dihitung ulang tiap isian berubah.
  Map<String, String> get _galatKini => {..._galatServer, if (_coba) ..._i.cek(widget.pilihan.penyulang, _fotoAda)};

  Widget _pesan(String? t) => t == null
      ? const SizedBox.shrink()
      : Padding(
          padding: const EdgeInsets.only(top: 6, bottom: 4),
          child: Text(t, style: const TextStyle(color: AppColors.red700, fontWeight: FontWeight.w700)));

  /// Validasi lalu simpan: draf ditulis ke HP, lalu SATU paket (data + foto) dikirim. Terkirim / belum terkirim = tutup; ditolak server = tetap di sini.
  Future<void> _simpan() async {
    if (_menyimpan) return;
    _i.koordinat = _koord.text.trim();
    final g = _i.cek(widget.pilihan.penyulang, _fotoAda);
    setState(() {
      _coba = true;
      _galatServer = {};
    });
    if (g.isNotEmpty) {
      tampilPesan(context, g.values.first);
      _keGalat(g);
      return;
    }

    // 10 Des 2026 (Ketua): form petugas hanya tiga isian — foto + titik langsung menggantikan acuan db_Tiang.
    if (_petugasRingkas && widget.tiang != null && !_i.tiangBaru) {
      if (_foto['TIANG'] == null || _foto['KEPALA'] == null) {
        tampilPesan(context, 'Ambil ulang Foto Tiang dan Foto Konstruksi untuk mengganti foto tiang.');
        return;
      }
      setState(() => _menyimpan = true);
      try {
        await widget.repo.kirimFotoTiang(widget.sesi,
            tiangId: widget.tiang!.id,
            koordinat: _i.koordinat,
            akurasiM: _i.akurasiM,
            foto: {'TIANG': _foto['TIANG']!, 'KEPALA': _foto['KEPALA']!});
        if (!mounted) return;
        setState(() => _menyimpan = false);
        tampilPesan(context, 'Foto tiang, foto konstruksi, dan titik tersimpan.');
        Navigator.pop(context, true);
      } catch (e) {
        if (mounted) {
          setState(() => _menyimpan = false);
          tampilPesan(context, 'Gagal mengirim: ${'$e'.replaceFirst('Exception: ', '')}');
        }
      }
      return;
    }
    setState(() => _menyimpan = true);
    HasilKirim h;
    try {
      h = await widget.repo.simpanTiang(widget.sesi, _i, Map<String, String>.of(_foto), kode: widget.kode);
    } catch (e) {
      if (mounted) {
        setState(() => _menyimpan = false);
        tampilPesan(context, 'Gagal menyimpan di HP: ${'$e'.replaceFirst('Exception: ', '')}');
      }
      return;
    }
    if (!mounted) return;
    setState(() => _menyimpan = false);
    if (h is Ditolak) {
      final peta = <String, String>{};
      for (final x in h.galat) {
        peta.putIfAbsent(x.field, () => x.pesan);
      }
      setState(() => _galatServer = peta);
      tampilPesan(context, h.pesan);
      if (peta.isNotEmpty) _keGalat(peta);
      return;
    }
    Navigator.pop(context, h);
  }

  @override
  Widget build(BuildContext context) => PopScope(
        canPop: !_menyimpan,
        child: Stack(children: [
          _bangun(context),
          if (_menyimpan)
            const Positioned.fill(
              child: Material(
                color: Color(0x66000000),
                child: Center(
                    child: Column(mainAxisSize: MainAxisSize.min, children: [
                  SisiLoader(ukuran: 64),
                  SizedBox(height: 12),
                  Text('Menyimpan…', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 15))
                ])),
              ),
            ),
        ]),
      );

  Widget _bangun(BuildContext context) {
    final t = widget.tiang;
    final k = uraiKoordinat(_koord.text);
    final selisih = t == null || k == null ? null : selisihAset(t, k.$1, k.$2);
    final g = _galatKini;
    return PopScope(
      child: Scaffold(
        appBar: AppBar(title: Text(widget.modeUsulan ? 'Usulan Perubahan · $_nama' : (_i.baru ? 'Tambah Tiang' : (_nama.isEmpty ? 'Tiang Baru' : _nama))), actions: [
          if (_bacaSaja && _admin)
            TextButton.icon(onPressed: () => setState(() => _bacaSaja = false), icon: const Icon(Icons.edit_outlined), label: const Text('Edit')),
        ]),
        bottomNavigationBar: _bacaSaja
            ? null
            : SafeArea(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
                  child: FilledButton.icon(
                    style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52), backgroundColor: AppColors.brand700),
                    onPressed: _menyimpan ? null : _simpan,
                    icon: Icon(widget.modePetugas || widget.modeUsulan ? Icons.send_rounded : Icons.verified_outlined),
                    label: Text(widget.modeUsulan ? 'Kirim Usulan Perubahan' : (widget.modePetugas ? 'Kirim Data Awal' : 'Simpan Verifikasi')),
                  ),
                ),
              ),
        body: ColoredBox(
          color: Colors.transparent,
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
            child: IgnorePointer(
              ignoring: _bacaSaja,
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                if (_bacaSaja)
                  Container(
                    margin: const EdgeInsets.only(bottom: 12),
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                        color: AppColors.neutral50, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.neutral150)),
                    child: Text(
                        t?.nomorTiang.isNotEmpty == true
                            ? 'Tiang terverifikasi · ${t!.nomorTiang}. ${_admin ? 'Tekan Edit untuk mengubah.' : 'Hanya admin yang bisa mengubah.'}'
                            : 'Tiang terverifikasi. ${_admin ? 'Tekan Edit untuk mengubah.' : 'Hanya admin yang bisa mengubah.'}',
                        style: const TextStyle(fontWeight: FontWeight.w700, color: AppColors.neutral700)),
                  ),
                if (t != null) _InfoAset(t: t),
                if (widget.modeUsulan)
                  KeyedSubtree(
                    key: _k('alasan'),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                      Container(
                        margin: const EdgeInsets.only(bottom: 10),
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(color: AppColors.accent100, borderRadius: BorderRadius.circular(12)),
                        child: const Text('Perubahan dikirim sebagai usulan. Data lama tetap berlaku sampai admin menyetujui.',
                            style: TextStyle(fontWeight: FontWeight.w700, color: AppColors.emasTeks, fontSize: 12.5)),
                      ),
                      _jarak(TextFormField(
                        initialValue: _i.alasan,
                        maxLines: 2,
                        maxLength: 300,
                        decoration: InputDecoration(labelText: 'Alasan perubahan *', errorText: g['alasan'], border: const OutlineInputBorder()),
                        onChanged: (v) => setState(() => _i.alasan = v),
                      )),
                    ]),
                  ),
                if (_admin && t != null && !widget.modeUsulan) _bagianNomor(g),
                if (widget.modePetugas && !widget.modeUsulan && !_petugasRingkas) ...[
                  _NomorTiang(tiang: t),
                  if (_i.tiangBaru) ..._bagianTiangBaru(g),
                ],
                if (!widget.modePetugas && !widget.modeUsulan)
                  KeyedSubtree(
                    key: _k('status'),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                      const _Judul('Hasil Verifikasi *'),
                      SegmentedButton<String>(
                        segments: [
                          for (final (kode, label) in statusTiang) ButtonSegment(value: kode, label: Text(label, textAlign: TextAlign.center))
                        ],
                        selected: {if (_i.statusDipilih) _i.status},
                        emptySelectionAllowed: true,
                        showSelectedIcon: false,
                        onSelectionChanged: (v) => setState(() => _i.status = v.isEmpty ? '' : v.first),
                      ),
                      _pesan(g['status']),
                    ]),
                  ),
                const SizedBox(height: 16),
                if (_i.baru && !widget.modePetugas)
                  KeyedSubtree(
                    key: _k('nama'),
                    child: _jarak(TextFormField(
                      initialValue: _i.nama,
                      decoration: InputDecoration(
                          labelText: 'Nama Tiang *', hintText: 'mis. ${widget.kode}0003A', errorText: g['nama'], border: const OutlineInputBorder()),
                      textCapitalization: TextCapitalization.characters,
                      onChanged: (v) => setState(() => _i.nama = v),
                    )),
                  ),
                if (_i.hilang)
                  const Text('Tiang tidak ditemukan di lokasi. Hanya status yang dicatat, data lama tetap.',
                      style: TextStyle(color: AppColors.neutral700)),
                if (!_i.hilang) ...[
                  KeyedSubtree(
                    key: _k('koordinat'),
                    child: _petugasRingkas
                        ? _TitikOtomatis(
                            awal: _i.koordinat,
                            akurasiAwal: _i.akurasiM,
                            onHasil: (h) => setState(() => _i.setKoordinat(h.koordinat, akurasiM: h.akurasiM)),
                          )
                        : KolomKoordinat(
                            controller: _koord,
                            label: 'Koordinat Tiang',
                            akurasiM: _i.akurasiM,
                            wajib: true,
                            onHasil: (h) => setState(() => _i.setKoordinat(h.koordinat, akurasiM: h.akurasiM)),
                            onChanged: (v) => setState(() => _i.setKoordinat(v)),
                          ),
                  ),
                  if (!_petugasRingkas)
                  Align(
                    alignment: Alignment.centerLeft,
                    child: TextButton.icon(
                      onPressed: _pilihDiPeta,
                      icon: const Icon(Icons.edit_location_alt_outlined, size: 20),
                      label: const Text('Pilih di Peta', style: TextStyle(fontWeight: FontWeight.w700)),
                    ),
                  ),
                  _pesan(g['koordinat']),
                  if (!_petugasRingkas && selisih != null)
                    Padding(
                      padding: const EdgeInsets.only(top: 6),
                      child: Text('Selisih dari koordinat terdaftar: ${selisih.round()} m (batas ${toleransiKoordinatM.round()} m)',
                          style:
                              TextStyle(fontWeight: FontWeight.w700, color: selisih > toleransiKoordinatM ? AppColors.red700 : AppColors.neutral500)),
                    ),
                  if (!_petugasRingkas && _i.perluDasar)
                    KeyedSubtree(
                        key: _k('dasar'),
                        child: _PilihDasar(nilai: _i.dasarKoordinat, galat: g['dasar'], ubah: (v) => setState(() => _i.dasarKoordinat = v))),
                  const SizedBox(height: 16),
                  if (widget.modeUsulan)
                    const Padding(
                      padding: EdgeInsets.only(bottom: 4),
                      child: Text('Foto tiang tidak ikut usulan: foto terverifikasi tetap dipakai.',
                          style: TextStyle(fontSize: 12.5, color: AppColors.neutral500, fontWeight: FontWeight.w600)),
                    )
                  else
                  KeyedSubtree(
                    key: _k('foto'),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                      const _Judul('Foto Tiang & Konstruksi *'),
                      Row(children: [
                        for (final (slot, label) in slotFotoTiang) ...[
                          Expanded(child: _kotakFoto(slot, label, galat: g.containsKey('foto') && !_fotoAda.contains(slot))),
                          if (slot != slotFotoTiang.last.$1) const SizedBox(width: 12),
                        ],
                      ]),
                      _pesan(g['foto']),
                    ]),
                  ),
                  if (!_petugasRingkas) ...[
                  const SizedBox(height: 16),
                  const _Judul('Fisik Tiang *'),
                  KeyedSubtree(
                    key: _k('jenis'),
                    child: Wrap(spacing: 8, children: [
                      for (final j in jenisTiang)
                        ChoiceChip(label: Text(proper(j.toLowerCase())), selected: _i.jenis == j, onSelected: (_) => setState(() => _i.jenis = j)),
                    ]),
                  ),
                  _pesan(g['jenis']),
                  const SizedBox(height: 12),
                  KeyedSubtree(
                    key: _k('ukuran'),
                    child: _pilih(
                        'Ukuran Tiang *',
                        _i.ukuran,
                        [
                          for (final u in {...widget.pilihan.pilihanUkuran, if (_i.ukuran.isNotEmpty) _i.ukuran}) (u, u)
                        ],
                        (v) => _i.ukuran = v,
                        galat: g['ukuran']),
                  ),
                  KeyedSubtree(
                    key: _k('sisi'),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                      const _Judul('Lokasi Sisi Tiang *'),
                      const Padding(
                          padding: EdgeInsets.only(bottom: 8),
                          child: Text('Patokan penentuan Kiri dan Kanan dari sumber utama GI / PLTD',
                              style: TextStyle(fontSize: 12.5, color: AppColors.neutral500, fontWeight: FontWeight.w600))),
                      SegmentedButton<String>(
                        segments: [for (final (k, v) in sisiJalan) ButtonSegment(value: k, label: Text(v))],
                        selected: {if (_i.sisiJalan.isNotEmpty) _i.sisiJalan},
                        emptySelectionAllowed: true,
                        showSelectedIcon: false,
                        onSelectionChanged: (v) => setState(() => _i.sisiJalan = v.isEmpty ? '' : v.first),
                      ),
                      _pesan(g['sisi']),
                    ]),
                  ),
                  const SizedBox(height: 12),
                  // 1 Des 2026: peralatan di tiang; 3 Des 2026: hanya tingkat TIANG (GSW / IGSW), peralatan penyulang di kartu penyulang
                  KeyedSubtree(
                    key: _k('peralatan'),
                    child: _PeralatanPilih(
                      judul: 'Peralatan di Tiang',
                      pilihan: peralatanTingkat(widget.pilihan.peralatan, 'TIANG'),
                      terpilih: _i.peralatan,
                      keterangan: _i.peralatanKeterangan,
                      kunciKet: 'alatket',
                      ubahKet: (v) => _i.peralatanKeterangan = v,
                      ubah: () => setState(() {}),
                    ),
                  ),
                  const SizedBox(height: 12),
                  const _Judul('Jumlah Penyulang *'),
                  SegmentedButton<int>(
                    segments: const [
                      ButtonSegment(value: 1, label: Text('1')),
                      ButtonSegment(value: 2, label: Text('2')),
                      ButtonSegment(value: 3, label: Text('3'))
                    ],
                    selected: {_i.sirkuit.length},
                    showSelectedIcon: false,
                    onSelectionChanged: (v) => setState(() => _i.aturJumlahSirkuit(v.first)),
                  ),
                  const SizedBox(height: 12),
                  for (var n = 0; n < _i.sirkuit.length; n++)
                    KeyedSubtree(
                      key: _k('sirkuit$n'),
                      child: _KartuSirkuit(
                          no: n,
                          s: _i.sirkuit[n],
                          pilihan: widget.pilihan,
                          galat: g['sirkuit$n'],
                          kosong: _coba ? _i.sirkuit[n].kunciKosong(_i.sirkuit.length > 1) : const {},
                          ubah: () => setState(() {}),
                          posisiTerpakai: _i.posisiTerpakai(n),
                          tunggal: _i.sirkuit.length == 1,
                          kandidat: _kandidat,
                          daftar: widget.daftar,
                          ini: _titikIni),
                    ),
                  KeyedSubtree(key: _k('posisi'), child: _pesan(g['posisi'])),
                  ],
                ],
              ]),
            ),
          ),
        ),
      ),
    );
  }

  /// Kolom nomor tiang (admin): usulan server terisi, boleh diubah; pola dicek sebelum kirim, bentrok nomor dicek server.
  Widget _bagianNomor(Map<String, String> g) => KeyedSubtree(
        key: _k('nomor'),
        child: _jarak(TextFormField(
          controller: _nomor,
          textCapitalization: TextCapitalization.characters,
          decoration: InputDecoration(
              labelText: 'Nomor Tiang',
              hintText: 'mis. BIKANG.0071',
              errorText: g['nomor'],
              helperText: _usulCatatan.isNotEmpty ? _usulCatatan : (_usulNomor.isNotEmpty ? 'Usulan sistem: $_usulNomor' : null),
              helperMaxLines: 3,
              border: const OutlineInputBorder()),
          onChanged: (v) => setState(() => _i.nomorTiang = v),
        )),
      );

  /// Tiang baru dari lapangan (petugas): kategori + tiang sebelum / sesudah (nomor dibuat admin dari referensi ini).
  List<Widget> _bagianTiangBaru(Map<String, String> g) {
    final isi = _pilihanSekitar;
    return [
      KeyedSubtree(
        key: _k('kategori'),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const _Judul('Kategori Tiang *'),
          Wrap(spacing: 8, children: [
            for (final k in KategoriTiang.values)
              ChoiceChip(label: Text(k.label), selected: _i.kategori == k, onSelected: (_) => setState(() => _i.kategori = k)),
          ]),
          _pesan(g['kategori']),
        ]),
      ),
      if (_i.kategori == KategoriTiang.lainnya) ...[
        const SizedBox(height: 12),
        KeyedSubtree(
          key: _k('kategoriLain'),
          child: _jarak(TextFormField(
            initialValue: _i.kategoriLain,
            decoration: InputDecoration(labelText: 'Kategori Lain-lain *', errorText: g['kategoriLain'], border: const OutlineInputBorder()),
            maxLength: 80,
            onChanged: (v) => setState(() => _i.kategoriLain = v),
          )),
        ),
      ],
      const SizedBox(height: 12),
      KeyedSubtree(
          key: _k('refSebelum'),
          child: _pilih('Tiang Sebelum *', _i.refSebelumId, isi, (v) => _i.refSebelumId = v, galat: g['refSebelum'], kelompok: true)),
      KeyedSubtree(
          key: _k('refSesudah'),
          child: _pilih('Tiang Sesudah *', _i.refSesudahId, isi, (v) => _i.refSesudahId = v, galat: g['refSesudah'], kelompok: true)),
      const SizedBox(height: 4),
    ];
  }

  Widget _kotakFoto(String slot, String label, {bool galat = false}) {
    final path = _foto[slot], server = widget.tiang?.adaFoto(slot) ?? false, kecil = _fotoServer[slot];
    return Column(children: [
      AspectRatio(
        aspectRatio: 4 / 3,
        child: Material(
          color: AppColors.neutral100,
          shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(10), side: BorderSide(color: galat ? AppColors.red600 : Colors.transparent, width: 2)),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: () => _ambilFoto(slot, label),
            child: path != null
                ? Image.file(File(path), fit: BoxFit.cover)
                : kecil != null
                    ? Stack(fit: StackFit.expand, children: [
                        Image.memory(kecil, fit: BoxFit.cover, gaplessPlayback: true),
                        const Positioned(
                            right: 6,
                            top: 6,
                            child: Icon(Icons.cloud_done_rounded,
                                color: Colors.white, size: 20, shadows: [Shadow(color: Colors.black54, blurRadius: 4)])),
                      ])
                    : Center(
                        child: _muatFoto.contains(slot)
                            ? const SisiLoader(ukuran: 28)
                            : Icon(server ? Icons.cloud_done_outlined : Icons.add_a_photo_outlined,
                                color: server ? AppColors.success600 : (galat ? AppColors.red600 : AppColors.neutral400))),
          ),
        ),
      ),
      const SizedBox(height: 4),
      Text(
          path != null
              ? '$label (Baru)'
              : server
                  ? '$label ✓'
                  : label,
          textAlign: TextAlign.center,
          style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: galat ? AppColors.red700 : AppColors.neutral700)),
    ]);
  }

  Widget _pilih(String label, String nilai, List<(String, String)> isi, void Function(String) ubah,
          {String kosong = 'Pilih', String? galat, bool kelompok = false}) =>
      kelompok
          ? _jarak(PilihTiangField(
              label: label,
              nilai: nilai,
              pilihan: [for (final (k, v) in isi) (k, v, v)],
              kosong: kosong,
              galat: galat,
              onPilih: (v) => setState(() => ubah(v)),
            ))
          : _jarak(DropdownButtonFormField<String>(
        key: ValueKey('$label|${isi.length}|$nilai'),
        initialValue: isi.any((x) => x.$1 == nilai) ? nilai : '',
        isExpanded: true,
        decoration: InputDecoration(labelText: label, errorText: galat, border: const OutlineInputBorder()),
        items: [
          DropdownMenuItem(value: '', child: Text(kosong, style: const TextStyle(color: AppColors.neutral500))),
          for (final (k, v) in isi) DropdownMenuItem(value: k, child: Text(v, overflow: TextOverflow.ellipsis)),
        ],
        onChanged: (v) => setState(() => ubah(v ?? '')),
      ));
}

Widget _jarak(Widget w) => Padding(padding: const EdgeInsets.only(bottom: 14), child: w);

class _Judul extends StatelessWidget {
  const _Judul(this.teks);
  final String teks;

  @override
  Widget build(BuildContext context) => Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Text(teks, style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w900, color: AppColors.brand950)));
}

/// Nomor tiang berformat baru: tampil, tidak bisa diisi petugas (admin yang menetapkan saat verifikasi). Nomor ITB / GIS (nama) tetap tampil di info aset.
class _NomorTiang extends StatelessWidget {
  const _NomorTiang({required this.tiang});
  final Tiang? tiang;

  @override
  Widget build(BuildContext context) => _jarak(TextFormField(
        key: ValueKey('nomor|${tiang?.nomorTiang}'),
        enabled: false,
        initialValue: (tiang?.nomorTampil.isNotEmpty ?? false) ? tiang!.nomorTampil : 'Menunggu nomor dari admin',
        style: const TextStyle(color: AppColors.neutral500, fontWeight: FontWeight.w700),
        decoration: InputDecoration(
          labelText: 'Nomor Tiang',
          helperText: (tiang?.nomorLama.isNotEmpty ?? false) && tiang!.nomorLama != tiang!.nomorTampil ? 'Nomor lama: ${tiang!.nomorLama}' : null,
          suffixIcon: Icon(Icons.lock_outline_rounded, size: 18, color: AppColors.neutral400),
          filled: true,
          fillColor: AppColors.neutral100,
          border: OutlineInputBorder(),
          disabledBorder: OutlineInputBorder(borderSide: BorderSide(color: AppColors.neutral200)),
        ),
      ));
}

/// Ringkasan data aset (hasil migrasi ITB) + tanda cek, sebagai pembanding di lokasi.
class _InfoAset extends StatelessWidget {
  const _InfoAset({required this.t});
  final Tiang t;

  @override
  Widget build(BuildContext context) {
    final baris = [
      ('ID Aset', t.id),
      ('Jenis / Ukuran (Aset)', [t.teks('jenisTiangAset'), t.teks('ukuranTiangAset')].where((x) => x.isNotEmpty).join(' / ')),
      ('Segmen (Aset)', t.sirkuit.isEmpty ? '' : t.sirkuit.first.teks('segmenAset')),
      ('Tiang Hulu Usulan', t.induk),
      ('Gawang', t.sirkuit.isEmpty || t.sirkuit.first.angka('gawangM') == null ? '' : '${t.sirkuit.first.angka('gawangM')} m'),
    ];
    return Container(
      margin: const EdgeInsets.only(bottom: 16),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: AppColors.neutral50, borderRadius: BorderRadius.circular(14), border: Border.all(color: AppColors.neutral150)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        for (final (k, v) in baris)
          if (v.isNotEmpty)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 4),
              child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                SizedBox(
                    width: 140, child: Text(k, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: AppColors.neutral500))),
                const SizedBox(width: 12),
                Expanded(child: Text(v, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: AppColors.brand950))),
              ]),
            ),
        if (t.tanda.isNotEmpty) ...[
          const SizedBox(height: 6),
          Wrap(spacing: 6, runSpacing: 6, children: [
            for (final k in t.tanda)
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(color: AppColors.red100, borderRadius: BorderRadius.circular(99)),
                child: Text(labelTanda(k), style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: AppColors.red700)),
              ),
          ]),
        ],
      ]),
    );
  }
}

/// Isian satu sirkuit: penyulang wajib; section / segmen disaring menurut penyulang; induk diusulkan dari jalur.
class _KartuSirkuit extends StatelessWidget {
  const _KartuSirkuit(
      {required this.no,
      required this.s,
      required this.pilihan,
      required this.ubah,
      required this.kandidat,
      required this.daftar,
      required this.ini,
      required this.posisiTerpakai,
      required this.tunggal,
      this.kosong = const {},
      this.galat});
  final Set<String> posisiTerpakai;
  final bool tunggal;

  /// Kolom wajib yang masih kosong (ditandai merah sesudah Simpan ditekan).
  final Set<String> kosong;
  final List<(Tiang, double?)> kandidat;
  final List<Tiang> daftar;
  final LatLng? ini;
  final int no;
  final IsianSirkuit s;
  final PilihanTiang pilihan;
  final VoidCallback ubah;
  final String? galat;

  @override
  Widget build(BuildContext context) {
    final pny = s.t['penyulang']!;
    Widget pilih(String label, String kunci, List<(String, String)> isi, {String kosong = 'Pilih', VoidCallback? sesudah}) =>
        _jarak(DropdownButtonFormField<String>(
          key: ValueKey('$no|$kunci|${isi.length}|${s.t[kunci]}'),
          initialValue: isi.any((x) => x.$1 == s.t[kunci]) ? s.t[kunci] : '',
          isExpanded: true,
          decoration: InputDecoration(labelText: label, errorText: kosong.contains(kunci) ? 'Wajib diisi' : null, border: const OutlineInputBorder()),
          items: [
            DropdownMenuItem(value: '', child: Text(kosong, style: const TextStyle(color: AppColors.neutral500))),
            for (final (k, v) in isi) DropdownMenuItem(value: k, child: Text(v, overflow: TextOverflow.ellipsis)),
          ],
          onChanged: (v) {
            s.t[kunci] = v ?? '';
            sesudah?.call();
            ubah();
          },
        ));
    return Container(
      margin: const EdgeInsets.only(bottom: 14),
      padding: const EdgeInsets.fromLTRB(14, 12, 14, 0),
      decoration: BoxDecoration(color: AppColors.neutral50, borderRadius: BorderRadius.circular(14), border: Border.all(color: AppColors.neutral150)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text('Penyulang ${no + 1}', style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w900, color: AppColors.brand900)),
        if (galat != null)
          Padding(
              padding: const EdgeInsets.only(top: 4, bottom: 6),
              child: Text(galat!, style: const TextStyle(color: AppColors.red700, fontWeight: FontWeight.w700))),
        const SizedBox(height: 10),
        pilih('Penyulang *', 'penyulang', [for (final p in pilihan.penyulang) (p, p)], sesudah: () {
          s.t['sectionId'] = '';
          s.t['segmenId'] = '';
          s.t['switchingId'] = '';
        }),
        pilih('Section *', 'sectionId', [for (final x in pilihan.sectionDari(pny)) (x.sectionId, x.section)],
            kosong: pny.isEmpty ? 'Pilih penyulang dulu' : 'Pilih section', sesudah: () => s.t['segmenId'] = ''),
        pilih('Segmen *', 'segmenId', [for (final g in pilihan.segmenDari(pny, s.t['sectionId']!)) ('${g['segmenId']}', '${g['nama']}')],
            kosong: pilihan.segmenDari(pny, s.t['sectionId']!).isEmpty ? 'Belum ada segmen' : 'Pilih segmen'),
        Row(children: [
          Expanded(
              child: tunggal
                  ? _jarak(const InputDecorator(decoration: InputDecoration(labelText: 'Posisi', border: OutlineInputBorder()), child: Text('Atas')))
                  : pilih('Posisi *', 'posisi', [
                      for (final p in posisiSirkuit)
                        if (!posisiTerpakai.contains(p.$1)) p
                    ])),
          const SizedBox(width: 14),
          Expanded(child: pilih('Peran Titik *', 'peranTitik', peranTitik)),
        ]),
        pilih('Konstruksi *', 'konstruksiId', pilihan.konstruksi,
            kosong: pilihan.konstruksi.isEmpty ? 'Daftar konstruksi belum diisi admin' : 'Pilih konstruksi'),
        _BlokInduk(no: no, s: s, kandidat: kandidat, daftar: daftar, ini: ini, ubah: ubah, kosong: kosong),
        pilih('Switching Hulu *', 'switchingId',
            [for (final w in pilihan.switchingDari(pny)) ('${w['switchingId']}', labelSwitching('${w['jenis']}', '${w['nama']}'))],
            kosong: 'Tidak ada / langsung dari GI', sesudah: () => s.pilihSwitching(s.t['switchingId']!)),
        if (s.t['switchingId']!.isEmpty)
          _jarak(TextFormField(
            key: ValueKey('$no|ketswitching'),
            initialValue: s.t['switchingKeterangan'],
            decoration: InputDecoration(
                labelText: 'Keterangan Tanpa Switching *',
                errorText: kosong.contains('switching') ? 'Wajib diisi' : null,
                border: const OutlineInputBorder()),
            onChanged: (v) => s.t['switchingKeterangan'] = v,
          )),
        pilih('Switching di Tiang Ini', 'switchingDiTiang',
            [for (final w in pilihan.switchingDari(pny)) ('${w['switchingId']}', labelSwitching('${w['jenis']}', '${w['nama']}'))],
            kosong: 'Tidak ada'),
        Row(children: [
          Expanded(child: pilih('Jenis Kabel *', 'jenisKabel', [for (final x in jenisKabel) (x, x)])),
          const SizedBox(width: 14),
          Expanded(
            child: _jarak(DropdownButtonFormField<num>(
              key: ValueKey('$no|mm2|${s.ukuranMm2}'),
              initialValue: ukuranKabel.contains(s.ukuranMm2) ? s.ukuranMm2 : null,
              decoration: InputDecoration(
                  labelText: 'Ukuran mm² *', errorText: kosong.contains('ukuranMm2') ? 'Wajib diisi' : null, border: const OutlineInputBorder()),
              items: [for (final u in ukuranKabel) DropdownMenuItem(value: u, child: Text('$u'))],
              onChanged: (v) {
                s.ukuranMm2 = v;
                ubah();
              },
            )),
          ),
        ]),
        // 3 Des 2026 (aturan v19-7 / v21-J): peralatan tingkat PENYULANG (Arrester, Gardu, Switching, Lainnya) per penyulang
        _PeralatanPilih(
          judul: 'Peralatan di Penyulang ini',
          pilihan: peralatanTingkat(pilihan.peralatan, 'PENYULANG'),
          terpilih: s.peralatan,
          keterangan: s.peralatanKeterangan,
          kunciKet: '$no|alatket',
          ubahKet: (v) => s.peralatanKeterangan = v,
          ubah: ubah,
        ),
        const SizedBox(height: 4),
      ]),
    );
  }
}

/// Peralatan master menurut tingkat (TIANG / PENYULANG). Server lama tanpa kolom tingkat = semua peralatan tampil di keduanya.
List<Map<String, dynamic>> peralatanTingkat(List<Map<String, dynamic>> semua, String tingkat) => [
      for (final p in semua)
        if ('${p['tingkat'] ?? ''}'.isEmpty || '${p['tingkat']}' == tingkat) p,
    ];

/// Chip pilihan peralatan (pilih banyak, maks 10) + keterangan opsional.
class _PeralatanPilih extends StatelessWidget {
  const _PeralatanPilih(
      {required this.judul, required this.pilihan, required this.terpilih, required this.keterangan, required this.kunciKet, required this.ubahKet, required this.ubah});
  final String judul, keterangan, kunciKet;
  final List<Map<String, dynamic>> pilihan;
  final List<String> terpilih;
  final void Function(String) ubahKet;
  final VoidCallback ubah;

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        _Judul(judul),
        if (pilihan.isEmpty)
          const Padding(
            padding: EdgeInsets.only(bottom: 8),
            child: Text('Belum ada master peralatan (db_jenis_peralatan).', style: TextStyle(fontSize: 12, color: AppColors.neutral500, fontWeight: FontWeight.w600)),
          ),
        Wrap(spacing: 8, runSpacing: 4, children: [
          for (final p in pilihan)
            FilterChip(
              label: Text('${p['nama'] ?? ''}'),
              selected: terpilih.contains('${p['peralatanId'] ?? ''}'),
              onSelected: (on) {
                final id = '${p['peralatanId'] ?? ''}';
                if (on) {
                  if (terpilih.length < 10 && !terpilih.contains(id)) terpilih.add(id);
                } else {
                  terpilih.remove(id);
                }
                ubah();
              },
            ),
        ]),
        const SizedBox(height: 10),
        TextFormField(
          key: ValueKey(kunciKet),
          initialValue: keterangan,
          maxLength: 120,
          decoration: const InputDecoration(labelText: 'Keterangan peralatan (opsional)', border: OutlineInputBorder()),
          onChanged: ubahKet,
        ),
      ]);
}

/// Penentuan induk satu sirkuit: Induk Tiang (pilih dari tiang terverifikasi + peta; Induk Benar / Diganti) atau Tiang Awal SKTM
/// (tanpa induk, keterangan wajib).
class _BlokInduk extends StatelessWidget {
  const _BlokInduk(
      {required this.no,
      required this.s,
      required this.kandidat,
      required this.daftar,
      required this.ini,
      required this.ubah,
      this.kosong = const {}});
  final Set<String> kosong;
  final int no;
  final IsianSirkuit s;
  final List<(Tiang, double?)> kandidat;
  final List<Tiang> daftar;
  final LatLng? ini;
  final VoidCallback ubah;


  @override
  Widget build(BuildContext context) {
    final awal = s.t['indukStatus'] == 'TITIK_AWAL';
    final id = s.t['indukTiangId']!, status = s.t['indukStatus']!;
    final induk = daftar.where((x) => x.id == id).firstOrNull;
    final titikInduk = induk == null
        ? null
        : induk.adaTitik
            ? LatLng(induk.lat!, induk.lng!)
            : (induk.latAset == null || induk.lngAset == null ? null : LatLng(induk.latAset!, induk.lngAset!));
    final jarak = ini == null || titikInduk == null ? null : jarakMeter(ini!.latitude, ini!.longitude, titikInduk.latitude, titikInduk.longitude);

    final (labelStatus, warna) = switch (status) {
      'BENAR' => ('Tiang Hulu Benar', AppColors.success600),
      'DIGANTI' => ('Tiang Hulu Diganti', AppColors.success600),
      _ => ('Belum Dikonfirmasi', AppColors.red600),
    };
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      const _Judul('Tiang Hulu * (tiang sebelum ini, arah GI / PLTD)'),
      Wrap(spacing: 8, children: [
        ChoiceChip(
            label: const Text('Tiang Hulu'),
            selected: !awal,
            onSelected: (_) {
              if (awal) s.pilihInduk(s.indukAsli);
              ubah();
            }),
        ChoiceChip(
            label: const Text(ketTitikAwal),
            selected: awal,
            onSelected: (_) {
              s.jadikanTiangAwal();
              ubah();
            }),
      ]),
      const SizedBox(height: 10),
      if (awal)
        _jarak(TextFormField(
          key: ValueKey('$no|ketawal'),
          initialValue: s.t['indukKeterangan'],
          decoration: InputDecoration(
              labelText: 'Keterangan Tiang Awal *',
              errorText: kosong.contains('indukKeterangan') ? 'Wajib diisi' : null,
              border: const OutlineInputBorder()),
          onChanged: (v) => s.t['indukKeterangan'] = v,
        ))
      else ...[
        // pemilih cepat (kotak cari + daftar bertahap): dropdown dengan ribuan tiang membuka 3-5 detik
        _jarak(PilihTiangField(
          label: 'Pilih Tiang Hulu',
          nilai: id,
          kosong: 'Pilih tiang hulu',
          galat: kosong.contains('induk') && id.isEmpty ? 'Wajib diisi' : null,
          labelNilaiAsing: '${induk?.nama.isNotEmpty == true ? induk!.nama : id} (Belum Terverifikasi)',
          pilihan: _opsiKandidat(kandidat),
          onPilih: (v) {
            s.pilihInduk(v);
            ubah();
          },
        )),
        if (id.isNotEmpty && induk != null && titikInduk == null)
          const Padding(padding: EdgeInsets.only(bottom: 10), child: Text('Tiang hulu belum punya koordinat, peta tidak bisa ditampilkan.')),
        IndukPeta(ini: ini, induk: titikInduk),
        if (jarak != null)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Text('Jarak ke tiang hulu: ${_jarakTeks(jarak)}${jarak > 250 ? ' · Jauh, periksa lagi' : ''}',
                style: TextStyle(fontWeight: FontWeight.w700, color: jarak > 250 ? AppColors.accent700 : AppColors.neutral500)),
          ),
        _jarak(Row(children: [
          Icon(status.isEmpty ? Icons.help_outline : Icons.check_circle, size: 18, color: warna),
          const SizedBox(width: 6),
          Expanded(child: Text(labelStatus, style: TextStyle(fontWeight: FontWeight.w800, color: warna))),
          if (status.isEmpty && id.isNotEmpty)
            FilledButton.tonal(
                onPressed: () {
                  s.t['indukStatus'] = 'BENAR';
                  ubah();
                },
                child: const Text('Tiang Hulu Benar')),
        ])),
      ],
    ]);
  }
}

/// Selisih GPS dari koordinat terdaftar melebihi batas: admin memilih koordinat mana yang dipakai sebagai dasar tiang.
class _PilihDasar extends StatelessWidget {
  const _PilihDasar({required this.nilai, required this.ubah, this.galat});
  final String nilai;
  final String? galat;
  final void Function(String) ubah;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: 8),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const _Judul('Pilih Koordinat yang Dipakai *'),
          SegmentedButton<String>(
            emptySelectionAllowed: true,
            segments: const [
              ButtonSegment(value: 'TERDAFTAR', label: Text('Koordinat Terdaftar', textAlign: TextAlign.center)),
              ButtonSegment(value: 'LAPANGAN', label: Text('Koordinat GPS', textAlign: TextAlign.center)),
            ],
            selected: {if (nilai.isNotEmpty) nilai},
            showSelectedIcon: false,
            onSelectionChanged: (v) => ubah(v.isEmpty ? '' : v.first),
          ),
          if (galat != null)
            Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Text(galat!, style: const TextStyle(color: AppColors.red700, fontWeight: FontWeight.w700))),
        ]),
      );
}


/// Titik tiang OTOMATIS (10 Des 2026, Ketua): mengikuti posisi HP selama form terbuka — tanpa kolom ketik, tanpa "Pilih di Peta".
/// Tidak memblokir isian lain: langganan GPS jalan di latar, nilai terakhir yang dipakai saat simpan.
class _TitikOtomatis extends StatefulWidget {
  const _TitikOtomatis({required this.onHasil, this.awal = '', this.akurasiAwal});
  final void Function(({String koordinat, double? akurasiM}) h) onHasil;
  final String awal;
  final double? akurasiAwal;

  @override
  State<_TitikOtomatis> createState() => _TitikOtomatisState();
}

class _TitikOtomatisState extends State<_TitikOtomatis> {
  StreamSubscription<Position>? _sub;
  String _nilai = '';
  double? _akurasi;
  String _jam = '';

  @override
  void initState() {
    super.initState();
    _nilai = widget.awal;
    _akurasi = widget.akurasiAwal;
    _mulai();
  }

  Future<void> _mulai() async {
    await Gps.siapkan();
    if (!mounted) return;
    _sub = Gps.aliran().listen((p) {
      if (!Gps.layak(p) || !mounted) return;
      final teks = '${p.latitude.toStringAsFixed(6)}, ${p.longitude.toStringAsFixed(6)}';
      setState(() {
        _nilai = teks;
        _akurasi = p.accuracy;
        final j = DateTime.now();
        _jam = '${j.hour.toString().padLeft(2, '0')}:${j.minute.toString().padLeft(2, '0')}:${j.second.toString().padLeft(2, '0')}';
      });
      widget.onHasil((koordinat: teks, akurasiM: p.accuracy));
    });
  }

  @override
  void dispose() {
    _sub?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ada = _nilai.trim().isNotEmpty;
    return Container(
      padding: const EdgeInsets.fromLTRB(12, 10, 12, 11),
      decoration: BoxDecoration(color: AppColors.gadingTerang, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.garisGading)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          const Expanded(child: Text('Titik Tiang', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 13, color: AppColors.brand950))),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
            decoration: BoxDecoration(color: ada ? AppColors.success100 : AppColors.accent100, borderRadius: BorderRadius.circular(20)),
            child: Text(ada ? 'GPS aktif' : 'Mencari titik…', style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w800, color: ada ? AppColors.success700 : AppColors.emasTeks)),
          ),
        ]),
        const SizedBox(height: 5),
        Text(ada ? _nilai : 'Menunggu sinyal GPS', style: const TextStyle(fontFamily: 'monospace', fontSize: 13.5, fontWeight: FontWeight.w700, color: AppColors.neutral900)),
        if (ada)
          Padding(
            padding: const EdgeInsets.only(top: 2),
            child: Text('akurasi ±${_akurasi == null ? '-' : _akurasi!.round()} m${_jam.isEmpty ? '' : ' · diperbarui $_jam'}',
                style: const TextStyle(fontSize: 11, color: AppColors.neutral500, fontWeight: FontWeight.w600)),
          ),
      ]),
    );
  }
}
