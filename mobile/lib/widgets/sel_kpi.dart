/// Satu sel KPI zona hijau (Dart murni, dipakai juga oleh berkas bantuan tanpa Flutter): [bahaya] = angka perhatian
/// (merah muda), selain itu emas. Digambar oleh ZonaHijau (zona_hijau.dart).
class SelKpi {
  const SelKpi(this.label, this.nilai, {this.sub = '', this.bahaya = false});
  final String label, nilai, sub;
  final bool bahaya;
}
