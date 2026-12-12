import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { NAMA_IZIN, bacaEnv, bacaIzin, bacaEnv as _b, cocok, passwordTersimpan, perlindungan } from '../backend/scripts/proteksi.js';

const akar = path.join(path.resolve(import.meta.dirname, '..'));

test('bacaEnv: komentar & baris kosong dilewati, kutip dibuang', () => {
  const h = bacaEnv('# komentar\n\nPROD_DEPLOY_PASSWORD = "rahasia-1"\nLAIN=\'dua\'\ntanpa-sama-dengan\n');
  assert.equal(h.PROD_DEPLOY_PASSWORD, 'rahasia-1');
  assert.equal(h.LAIN, 'dua');
  assert.equal(Object.keys(h).length, 2);
});

test('perlindungan: hanya production dan ulpmentok yang dikunci', () => {
  assert.equal(perlindungan('staging'), false);
  assert.equal(perlindungan('production'), true);
  assert.equal(perlindungan('ulpmentok'), true);
});

test('cocok: sama persis, salah / beda panjang / kosong ditolak', () => {
  assert.equal(cocok('abc123', 'abc123'), true);
  assert.equal(cocok('abc124', 'abc123'), false);
  assert.equal(cocok('abc', 'abc123'), false);
  assert.equal(cocok('', ''), false);
  assert.equal(cocok('abc123', ''), false);
});

test('passwordTersimpan: ACUAN hanya dari backend/.env (environment bukan acuan)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sisi-proteksi-'));
  fs.writeFileSync(path.join(dir, '.env'), 'PROD_DEPLOY_PASSWORD= dari-file \n');
  assert.equal(passwordTersimpan(dir), 'dari-file');
  const kosong = fs.mkdtempSync(path.join(os.tmpdir(), 'sisi-proteksi2-'));
  assert.equal(passwordTersimpan(kosong), '');
});

test('push.js meminta password production SEBELUM clasp push; deploy.js lewat push.js', () => {
  const push = fs.readFileSync(path.join(akar, 'backend/scripts/push.js'), 'utf8');
  const deploy = fs.readFileSync(path.join(akar, 'backend/scripts/deploy.js'), 'utf8');
  assert.match(push, /wajibPassword\(env, root\)/u);
  assert.ok(push.indexOf('wajibPassword(env, root)') < push.indexOf("'push', '--force'"), 'password harus diminta sebelum clasp push');
  assert.match(deploy, /scripts', 'push\.js'/u, 'deploy production harus lewat push.js yang dikunci password');
  assert.match(fs.readFileSync(path.join(akar, '.gitignore'), 'utf8'), /^\.env$/mu, '.env tidak boleh ikut git');
});

test('berkas izin production: dibaca, cocok hanya bila persis, lalu dipakai sekali', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sisi-izin-'));
  assert.equal(NAMA_IZIN, '.izin-production');
  assert.equal(bacaIzin(dir), '');
  fs.writeFileSync(path.join(dir, NAMA_IZIN), 'kunci-uji-123\n');
  assert.equal(bacaIzin(dir).trim(), 'kunci-uji-123');
  assert.equal(cocok(bacaIzin(dir).trim(), 'kunci-uji-123'), true);
  assert.equal(cocok(bacaIzin(dir).trim(), 'kunci-uji-124'), false);
});

test('izin production tidak boleh ikut git', () => {
  const abaikan = fs.readFileSync(path.join(akar, '.gitignore'), 'utf8');
  assert.match(abaikan, /^\.izin-production/mu, '.izin-production harus di .gitignore');
});

test('bacaIzin: tahan BOM UTF-8 dan berkas UTF-16LE dari Notepad', () => {
  const dir8 = fs.mkdtempSync(path.join(os.tmpdir(), 'sisi-izin8-'));
  fs.writeFileSync(path.join(dir8, NAMA_IZIN), '\uFEFFkunci-uji\r\n');
  assert.equal(bacaIzin(dir8).trim(), 'kunci-uji');
  const dir16 = fs.mkdtempSync(path.join(os.tmpdir(), 'sisi-izin16-'));
  fs.writeFileSync(path.join(dir16, NAMA_IZIN), Buffer.from('kunci-uji\r\n', 'utf16le'));
  assert.equal(bacaIzin(dir16).trim(), 'kunci-uji');
});

test('bacaIzin: menerima baris lengkap PROD_DEPLOY_PASSWORD=... hasil salin dari .env', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sisi-izinbaris-'));
  fs.writeFileSync(path.join(dir, NAMA_IZIN), 'PROD_DEPLOY_PASSWORD = "kunci-uji"\r\n');
  assert.equal(bacaIzin(dir).trim(), 'kunci-uji');
});

test('izin production berlaku 15 menit (push lalu deploy satu rilis)', () => {
  const kode = fs.readFileSync(path.join(akar, 'backend/scripts/proteksi.js'), 'utf8');
  assert.match(kode, /umurMenit <= 15/u, 'izin .terpakai masih berlaku 15 menit');
  assert.match(kode, /NAMA_IZIN \+ '\.txt'/u, 'notepad menambah .txt tetap dikenali');
  assert.match(kode, /writeFileSync\(path\.join\(root, NAMA_IZIN \+ '\.terpakai'\)/u, 'waktu pakai ditulis ulang (Windows tidak bisa rename menimpa)');
});
