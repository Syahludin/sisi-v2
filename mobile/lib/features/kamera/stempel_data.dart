import '../../core/sesi.dart';
import '../../core/wib.dart';

/// Isi stempel pada foto kamera: semua teks sudah jadi, tinggal digambar.
/// Hari / bulan ditulis sendiri di sini (tidak memakai locale perangkat).
class DataStempel {
  DataStempel({
    required this.unit,
    required this.rincian,
    required this.waktu,
    required this.namaPetugas,
    this.lat,
    this.lng,
    this.akurasiM,
    this.barisLain,
    this.denganPeta = true,
    this.lebarRasio,
    this.tambahWib = false,
    this.tagModul,
    this.satuBaris = false,
  });

  DataStempel.dariSesi(Sesi s, {required String rincian, required DateTime waktu, double? lat, double? lng, double? akurasiM})
      : this(unit: s.ulp, rincian: rincian, waktu: waktu, namaPetugas: s.nama, lat: lat, lng: lng, akurasiM: akurasiM);

  final String unit;
  final String rincian;
  final DateTime waktu;
  final double? lat;
  final double? lng;
  final double? akurasiM;
  final String namaPetugas;

  /// Baris isi pengganti [koordinat] / [akurasi] / [petugas] (foto modul: Kode Eksekusi, Tim, Penyulang, ...). null = tiga baris kamera bebas.
  final List<String>? barisLain;

  /// false = tanpa kotak peta mini (foto modul).
  final bool denganPeta;

  /// Lebar blok maksimum (pecahan lebar foto); null = batas bawaan menurut orientasi.
  final double? lebarRasio;

  /// true = tanggal diberi keterangan WIB (foto modul, jamnya dipakai sebagai bukti kerja).
  final bool tambahWib;

  /// Label modul asal foto (ROW, P0, ...) di kanan judul; null = foto menu Kamera (tanpa label).
  final String? tagModul;

  /// true = sub-judul satu baris penuh (tidak turun, tidak terpotong): blok melebar sesuai isi, huruf mengecil bila isi melebihi batas lebar.
  final bool satuBaris;

  static const _hari = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
  static const _bulan = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];

  DateTime get _wib => Wib.dinding(waktu);

  String get judul => 'ULP $unit';

  /// Rincian pekerjaan; null bila kosong.
  String? get subJudul {
    final r = rincian.trim();
    return r.isEmpty ? null : r;
  }

  String get jam => '${_wib.hour.toString().padLeft(2, '0')}:${_wib.minute.toString().padLeft(2, '0')}';

  String get hari => _hari[_wib.weekday - 1];

  String get tanggal => '${_wib.day} ${_bulan[_wib.month - 1]} ${_wib.year}${tambahWib ? ' · WIB' : ''}';

  bool get adaKoordinat => lat != null && lng != null;

  String get koordinat {
    if (!adaKoordinat) return 'Koordinat belum didapat';
    final a = lat!, b = lng!;
    return '${a.abs().toStringAsFixed(6)}°${a < 0 ? 'S' : 'N'}, ${b.abs().toStringAsFixed(6)}°${b < 0 ? 'W' : 'E'}';
  }

  String get akurasi => akurasiM == null ? 'Akurasi GPS tidak tersedia' : 'Akurasi GPS ±${akurasiM!.round()} m';

  String get petugas => 'Petugas: $namaPetugas';

  /// Baris isi yang digambar di bawah jam.
  List<String> get baris => barisLain ?? [koordinat, akurasi, petugas];

  /// Seluruh teks yang tampil: berubah = gambar ulang (pratinjau).
  String get tanda => [unit, subJudul, jam, hari, tanggal, ...baris, denganPeta, lebarRasio, tagModul, satuBaris].join('|');
}
