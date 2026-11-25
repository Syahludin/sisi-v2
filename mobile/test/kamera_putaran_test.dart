import 'package:flutter/services.dart' show DeviceOrientation;
import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/kamera/kamera_bebas_screen.dart';

void main() {
  test('putaranFisik: layar potret + HP miring memutar pratinjau; layar sudah lanskap / HP tegak tidak', () {
    expect(putaranFisik(DeviceOrientation.landscapeLeft, false), 1);
    expect(putaranFisik(DeviceOrientation.landscapeRight, false), 3);
    expect(putaranFisik(DeviceOrientation.portraitUp, false), 0);
    expect(putaranFisik(DeviceOrientation.portraitDown, false), 0);
    expect(putaranFisik(DeviceOrientation.landscapeRight, true), 0);
  });

  test('arahDariGravitasi: tegak, miring kiri / kanan, histeresis, datar mempertahankan arah', () {
    const p = DeviceOrientation.portraitUp;
    expect(arahDariGravitasi(0, 9.8, 0, p), p);
    expect(arahDariGravitasi(9.8, 0, 0, p), DeviceOrientation.landscapeLeft);
    expect(arahDariGravitasi(-9.8, 0, 0, p), DeviceOrientation.landscapeRight);
    expect(arahDariGravitasi(5, 4, 0, p), p); // belum jelas: tetap potret
    expect(arahDariGravitasi(5, 4, 0, DeviceOrientation.landscapeLeft), DeviceOrientation.landscapeLeft); // tetap lanskap
    expect(arahDariGravitasi(0.3, 0.2, 9.8, DeviceOrientation.landscapeRight), DeviceOrientation.landscapeRight); // datar
  });

  test('putaranVideo: arah fisik HP -> Surface.ROTATION_* untuk arah file video (miring kiri 1, kanan 3, sama dengan putaranFisik)', () {
    expect(putaranVideo(DeviceOrientation.portraitUp), 0);
    expect(putaranVideo(DeviceOrientation.landscapeLeft), 1);
    expect(putaranVideo(DeviceOrientation.portraitDown), 2);
    expect(putaranVideo(DeviceOrientation.landscapeRight), 3);
    for (final o in [DeviceOrientation.landscapeLeft, DeviceOrientation.landscapeRight]) {
      expect(putaranVideo(o), putaranFisik(o, false));
    }
  });
}
