import '../tiang/tiang_api.dart' show AlamatTiang;

/// Alamat API inspeksi (`ping` -> versi.inspeksiApi) yang diingat di HP, seperti [AlamatTiang] (info server menang, start tanpa sinyal
/// tidak keliru). Kosong = jalur Apps Script lama (jalur mundur). Hanya kunci simpannya yang berbeda.
class AlamatInspeksi extends AlamatTiang {
  AlamatInspeksi(super.gudang) : super(kunciSimpan: 'inspeksi_api_url');
}
