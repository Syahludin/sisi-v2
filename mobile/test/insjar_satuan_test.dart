import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/insjar/insjar_form.dart';

void main() {
  test('MasterInsJar.satuanJenis: nama jenis -> satuan master, satuan kosong dilewati', () {
    final m = MasterInsJar({
      'jenisTemuan': [
        {'nama': 'Pangkas', 'jenisTemuanId': 'a', 'satuan': 'Gwg'},
        {'nama': ' Tiang Miring ', 'jenisTemuanId': 'b', 'satuan': ' Titik '},
        {'nama': 'Tanpa satuan', 'jenisTemuanId': 'c', 'satuan': ''},
        {'nama': 'Lama', 'jenisTemuanId': 'd'},
      ],
    });
    expect(m.satuanJenis, {'Pangkas': 'Gwg', 'Tiang Miring': 'Titik'});
  });
}
