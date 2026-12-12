/// Pembatas panggilan berulang. Dipakai oleh penangan siklus app: di sebagian Samsung seri S status inactive <-> resumed
/// berkedip tiap beberapa detik tanpa app benar-benar ke latar (26 Nov 2026); tanpa pembatas, tiap kedipan memicu panggilan
/// jaringan / GPS / pendaftaran token lagi.
class JedaPanggil {
  JedaPanggil(this.jeda, {DateTime Function()? jam}) : _jam = jam ?? DateTime.now;

  final Duration jeda;
  final DateTime Function() _jam;
  DateTime? _terakhir;

  /// true = boleh jalan sekarang (dan waktunya dicatat); false = masih dalam jeda sejak panggilan terakhir.
  bool boleh() {
    final skr = _jam();
    final t = _terakhir;
    if (t != null && skr.difference(t) < jeda) return false;
    _terakhir = skr;
    return true;
  }

  /// Lupakan panggilan terakhir: panggilan berikutnya langsung diizinkan (mis. sesudah login atau app benar-benar ke latar).
  void ulang() => _terakhir = null;
}
