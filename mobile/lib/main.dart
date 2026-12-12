import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:intl/date_symbol_data_local.dart';

import 'app.dart';
import 'core/deps.dart';
import 'core/diagnosis.dart';
import 'core/env.dart';
import 'core/sinkron_latar.dart';

Future<void> main() async {
  Env.pastikanValid(); // gagal di sini = build salah env, jangan lanjut
  WidgetsFlutterBinding.ensureInitialized();
  SinkronLatar.siapkan(); // v1.0.12: layanan sinkron latar (Android)
  // 25 Nov 2026: galat yang tak tertangkap dicatat sebagai kejadian diagnosis (petugas ditanya di Beranda), perilaku bawaan tetap jalan
  final galatLama = FlutterError.onError;
  FlutterError.onError = (d) {
    unawaited(Diagnosis.aktif.catatGalat(d.exception, d.stack));
    if (galatLama != null) galatLama(d);
  };
  PlatformDispatcher.instance.onError = (e, s) {
    unawaited(Diagnosis.aktif.catatGalat(e, s));
    return false;
  };
  unawaited(Diagnosis.aktif.muat());
  Diagnosis.catat('app dibuka ${Env.name}');
  await initializeDateFormatting('id_ID');
  final deps = await Deps.siapkan();
  runApp(SisiApp(deps: deps));
}
