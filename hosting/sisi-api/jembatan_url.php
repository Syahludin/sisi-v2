<?php
/** Alamat jembatan realisasi WO ROW / Yandal -> Apps Script. Dipakai inspeksi_jembatan.php bila config
 * (sisi-api-config.php di luar public_html) tidak memuat jembatan_url. Dipanggil langsung lewat HTTP = 404. */
if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }
return 'https://script.google.com/macros/s/AKfycbzKFPSuKkxtEylv_k-HixlEvgVwUo_6rDstk7e49V7R_NskA3cUiygbNZ7PrdM39FUleg/exec';
