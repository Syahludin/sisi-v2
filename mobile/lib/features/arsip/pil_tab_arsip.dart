import 'package:flutter/material.dart';

import '../../theme/app_colors.dart';

/// v1.0.92 (permintaan Ketua, 1 Des 2026): pil "Hari ini | Arsip" modul tim
/// (Hartek / Inspeksi Jaringan / Inspeksi Gardu) harus berada DI BAWAH header utama,
/// bukan menumpang di atasnya. Pil dipasang oleh [HalamanHeaderTetap] sehingga
/// selalu menempel di bawah header tiap layar yang dibungkus LaporanTimDenganArsip.
class TabArsipScope extends InheritedWidget {
  const TabArsipScope({super.key, required this.tab, required this.pilih, required super.child});

  final int tab;
  final ValueChanged<int> pilih;

  static TabArsipScope? of(BuildContext c) => c.dependOnInheritedWidgetOfExactType<TabArsipScope>();

  @override
  bool updateShouldNotify(TabArsipScope lama) => lama.tab != tab;
}

/// Pil dua tab. Tidak menggambar apa pun bila layar tidak dibungkus [TabArsipScope].
class PilTabArsip extends StatelessWidget {
  const PilTabArsip({super.key});

  Widget _pil(BuildContext context, String label, IconData ikon, int i) {
    final s = TabArsipScope.of(context)!;
    final aktif = s.tab == i;
    return Expanded(
      child: Semantics(
        button: true,
        selected: aktif,
        child: GestureDetector(
          onTap: () => s.pilih(i),
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 180),
            padding: const EdgeInsets.symmetric(vertical: 9),
            decoration: BoxDecoration(color: aktif ? AppColors.navy700 : Colors.transparent, borderRadius: BorderRadius.circular(999)),
            child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
              Icon(ikon, size: 16, color: aktif ? Colors.white : AppColors.neutral700),
              const SizedBox(width: 6),
              Text(label, style: TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: aktif ? Colors.white : AppColors.neutral700)),
            ]),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (TabArsipScope.of(context) == null) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 680),
          child: Container(
            padding: const EdgeInsets.all(4),
            decoration: BoxDecoration(color: AppColors.neutral150, borderRadius: BorderRadius.circular(999)),
            child: Row(children: [_pil(context, 'Hari ini', Icons.today_rounded, 0), _pil(context, 'Arsip', Icons.inventory_2_outlined, 1)]),
          ),
        ),
      ),
    );
  }
}
