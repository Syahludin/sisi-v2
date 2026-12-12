import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/core/jeda_panggil.dart';

void main() {
  test('JedaPanggil: kedipan beruntun hanya meloloskan panggilan pertama; sesudah jeda lolos lagi; ulang() melonggarkan', () {
    var skr = DateTime(2026, 11, 26, 8, 30, 0);
    final j = JedaPanggil(const Duration(seconds: 30), jam: () => skr);
    expect(j.boleh(), isTrue);
    skr = skr.add(const Duration(seconds: 4));
    expect(j.boleh(), isFalse);
    skr = skr.add(const Duration(seconds: 4));
    expect(j.boleh(), isFalse);
    skr = skr.add(const Duration(seconds: 30));
    expect(j.boleh(), isTrue);
    expect(j.boleh(), isFalse);
    j.ulang();
    expect(j.boleh(), isTrue);
  });
}
