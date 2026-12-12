/* Tema terang / gelap dipasang sebelum cat pertama (index.html, tanpa modul / bundel) agar tidak berkedip.
   Logika sama dengan tentukanTema + pasang di src/tema.js (diuji test/tema.test.js). Berkas terpisah, bukan skrip inline,
   karena CSP .htaccess memakai script-src 'self'. localStorage diblokir = terang. */
(function () {
  var tema;
  try {
    var p = localStorage.getItem('sisi.web.tema');
    tema = p === 'terang' || p === 'gelap' ? p : matchMedia('(prefers-color-scheme: dark)').matches ? 'gelap' : 'terang';
  } catch (e) {
    tema = 'terang';
  }
  document.documentElement.setAttribute('data-tema', tema);
  var warna = document.querySelector('meta[name="theme-color"]');
  if (warna) warna.content = tema === 'gelap' ? '#0b1510' : '#153f2c';
})();
