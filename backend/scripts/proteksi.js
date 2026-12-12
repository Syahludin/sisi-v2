#!/usr/bin/env node
/**
 * Pengaman PRODUCTION (permintaan Ketua, 9 Des 2026): push / deploy ke script production (dan unit lain selain
 * staging) WAJIB mengisi password. Password disimpan di `backend/.env` sebagai `PROD_DEPLOY_PASSWORD` supaya Ketua
 * selalu tahu kapan perintah itu menyentuh production.
 *
 * Aturan:
 * - staging TIDAK dikunci (aman untuk uji).
 * - production / ulpmentok: baca password dari environment `PROD_DEPLOY_PASSWORD` (untuk skrip otomatis) atau
 *   tanya interaktif sampai 3 kali. Salah 3 kali = batal (exit 1).
 * - `.env` tidak ikut git (sudah ada di .gitignore).
 */
const fs = require('fs');
const path = require('path');

const ENV_TERLINDUNG = ['production', 'ulpmentok'];

/** Baca .env sederhana: KEY=VALUE, komentar (#) dan baris kosong dilewati, kutip pembungkus dibuang. */
function bacaEnv(teks) {
  const hasil = {};
  String(teks || '').split(/\r?\n/).forEach((baris) => {
    const s = baris.trim();
    if (!s || s.startsWith('#')) return;
    const i = s.indexOf('=');
    if (i <= 0) return;
    const kunci = s.slice(0, i).trim();
    let nilai = s.slice(i + 1).trim();
    if (nilai.length > 1 && ((nilai.startsWith('"') && nilai.endsWith('"')) || (nilai.startsWith("'") && nilai.endsWith("'")))) {
      nilai = nilai.slice(1, -1);
    }
    if (kunci) hasil[kunci] = nilai;
  });
  return hasil;
}

/** true = env ini wajib password. */
function perlindungan(env) { return ENV_TERLINDUNG.indexOf(String(env)) !== -1; }

/** Password ACUAN dari berkas backend/.env. Kosong = belum diisi. (environment hanya calon isian, bukan acuan.) */
function passwordTersimpan(root) {
  try {
    return String(bacaEnv(fs.readFileSync(path.join(root, '.env'), 'utf8')).PROD_DEPLOY_PASSWORD || '');
  } catch (e) {
    return '';
  }
}

const NAMA_IZIN = '.izin-production';

/**
 * Berkas izin sekali pakai untuk dipakai dari chat/otomatis: Ketua menulis sendiri isi berkas
 * `backend/.izin-production` (persis password di .env), lalu perintah push/deploy dari chat cukup dijalankan.
 * Berkas dipakai sekali lalu dihapus (diganti nama `.izin-production.terpakai`).
 */
function bacaIzin(root) {
  // Notepad Windows ikut menambah ".txt" saat "Save as" -> terima dua nama
  const nama = [NAMA_IZIN, NAMA_IZIN + '.txt'].filter((n) => {
    try { return fs.existsSync(path.join(root, n)); } catch (e) { return false; }
  })[0] || NAMA_IZIN;
  try {
    const buf = fs.readFileSync(path.join(root, nama));
    // Notepad Windows kadang menyimpan UTF-16LE (ada byte 0 tiap huruf) atau menambah BOM UTF-8
    const utf16 = buf.length > 2 && buf[0] !== 0 && buf[1] === 0;
    let teks = String(utf16 ? buf.toString('utf16le') : buf.toString('utf8')).replace(/^\uFEFF/u, '');
    // terima dua bentuk: hanya nilainya, atau baris lengkap `PROD_DEPLOY_PASSWORD=...` hasil salin dari .env
    if (/^\s*PROD_DEPLOY_PASSWORD\s*=/mu.test(teks)) {
      const isi = bacaEnv(teks);
      return isi.PROD_DEPLOY_PASSWORD !== undefined ? String(isi.PROD_DEPLOY_PASSWORD) : teks;
    }
    return teks;
  } catch (e) {
    return '';
  }
}

function pakaiIzin(root) {
  // tandai waktu pakai (dasar jendela 15 menit) lalu buang berkas izinnya; Windows menolak rename bila target ada
  try { fs.writeFileSync(path.join(root, NAMA_IZIN + '.terpakai'), String(Date.now())); } catch (e) { /* abaikan */ }
  [NAMA_IZIN, NAMA_IZIN + '.txt'].forEach((n) => {
    try { if (fs.existsSync(path.join(root, n))) fs.unlinkSync(path.join(root, n)); } catch (e) { /* abaikan */ }
  });
}

/** Bandingkan tanpa membocorkan panjang saat gagal cepat; kosong tidak pernah cocok. */
function cocok(masuk, tersimpan) {
  const a = String(masuk || ''), b = String(tersimpan || '');
  if (!a || !b || a.length !== b.length) return false;
  let beda = 0;
  for (let i = 0; i < a.length; i += 1) beda |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return beda === 0;
}

/** Tanya password tanpa menampilkan huruf yang diketik. */
function tanyaRahasia(pertanyaan) {
  return new Promise((selesai) => {
    const stdin = process.stdin;
    process.stdout.write(pertanyaan);
    if (!stdin.isTTY) {
      // stdin bukan terminal (mis. pipe): baca satu baris biasa
      let buf = '';
      stdin.setEncoding('utf8');
      const onData = (c) => {
        buf += c;
        const i = buf.indexOf('\n');
        if (i === -1) return;
        stdin.removeListener('data', onData);
        stdin.pause();
        process.stdout.write('\n');
        selesai(buf.slice(0, i).replace(/\r$/, ''));
      };
      stdin.on('data', onData);
      stdin.resume();
      return;
    }
    let buf = '';
    const bersih = () => {
      stdin.removeListener('data', onData);
      try { stdin.setRawMode(false); } catch (e) { /* abaikan */ }
      stdin.pause();
      process.stdout.write('\n');
    };
    const onData = (c) => {
      const t = String(c);
      if (t === '\u0003') { bersih(); process.exit(130); }
      if (t === '\r' || t === '\n' || t === '\u0004') { bersih(); selesai(buf); return; }
      if (t === '\u007f' || t === '\b') { buf = buf.slice(0, -1); return; }
      buf += t;
    };
    try { stdin.setRawMode(true); } catch (e) { /* abaikan */ }
    stdin.setEncoding('utf8');
    stdin.on('data', onData);
    stdin.resume();
  });
}

/** Gerbang utama: dipanggil push.js / deploy.js sebelum menyentuh production. */
async function wajibPassword(env, root) {
  if (!perlindungan(env)) return;
  const tersimpan = passwordTersimpan(root);
  if (!tersimpan) {
    console.error('❌ ' + String(env).toUpperCase() + ' terkunci: isi PROD_DEPLOY_PASSWORD di backend/.env lebih dulu.');
    process.exit(1);
  }
  // satu izin berlaku untuk SATU rilis: push lalu deploy dalam 15 menit tidak perlu menulis ulang berkas
  const bekas = path.join(root, NAMA_IZIN + '.terpakai');
  try {
    const umurMenit = (Date.now() - fs.statSync(bekas).mtimeMs) / 60000;
    if (umurMenit <= 15) {
      console.log('Izin production masih berlaku (' + Math.round(umurMenit) + ' menit) — lanjut.');
      return;
    }
  } catch (e) { /* belum ada izin sebelumnya */ }
  const izin = bacaIzin(root).trim();
  if (izin) {
    if (cocok(izin, tersimpan.trim())) {
      pakaiIzin(root);
      console.log('Berkas izin production diterima (sekali pakai) — berkas dihapus.');
      return;
    }
    const acuan = String(tersimpan).trim();
    console.error('❌ Isi backend/' + NAMA_IZIN + ' tidak cocok dengan PROD_DEPLOY_PASSWORD di .env. Batal.'
      + ' (isian ' + izin.length + ' karakter, acuan ' + acuan.length + ' karakter — harus sama persis, tanpa baris tambahan)');
    process.exit(1);
  }
  if (process.env.PROD_DEPLOY_PASSWORD) {
    // skrip otomatis: pakai environment; salah = langsung batal (jangan menggantung menunggu input)
    if (cocok(process.env.PROD_DEPLOY_PASSWORD, tersimpan)) {
      console.log('Password ' + String(env).toUpperCase() + ' berasal dari environment (diterima).');
      return;
    }
    console.error('❌ PROD_DEPLOY_PASSWORD di environment salah. Push/deploy ' + String(env).toUpperCase() + ' DIBATALKAN.');
    process.exit(1);
  }
  if (!process.stdin.isTTY) {
    console.error('❌ ' + String(env).toUpperCase() + ' butuh password: jalankan di terminal interaktif, atau set PROD_DEPLOY_PASSWORD.');
    process.exit(1);
  }
  for (let coba = 1; coba <= 3; coba += 1) {
    const masuk = await tanyaRahasia('Password ' + String(env).toUpperCase() + ' (' + coba + '/3): ');
    if (cocok(masuk, tersimpan)) {
      console.log('Password benar. Lanjut ke ' + String(env).toUpperCase() + '.');
      return;
    }
    console.log('Password salah.');
  }
  console.error('❌ Password salah 3 kali. Push/deploy ' + String(env).toUpperCase() + ' DIBATALKAN (tidak ada yang dikirim).');
  process.exit(1);
}

module.exports = { ENV_TERLINDUNG, NAMA_IZIN, bacaEnv, bacaIzin, perlindungan, passwordTersimpan, cocok, wajibPassword };
