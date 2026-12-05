# Fin. Management Khayalan Grup — Fondasi V2

## File dalam paket
- `index.html`
- `assets/css/style.css`
- `assets/js/app.js`

## Penting: jangan hapus database
Paket ini **tidak** berisi SQL reset, drop table, penghapusan akun, atau penghapusan wallet.
File koneksi dan autentikasi yang sudah ada tetap dipakai:
- `assets/js/supabase.js`
- `assets/js/auth.js`
- `assets/js/database.js`
- `assets/js/language.js`

Jangan mengganti atau menghapus empat file tersebut saat memasang fondasi ini.

## Pasang satu per satu
1. Buat salinan/backup repo GitHub terlebih dahulu.
2. Ganti `index.html` dengan file `index.html` dari paket.
3. Ganti `assets/css/style.css`.
4. Ganti `assets/js/app.js`.
5. Commit perubahan, tunggu Cloudflare selesai deploy, lalu buka dashboard.

## Catatan tahap fondasi
- Menggunakan API `window.FinDB` yang ditemukan pada kode database lama: `initialize`, `getTransactions`, `addTransaction`, `getTransactionLogs`, `createWalletInvite`, `getCurrentWallet`, `getCurrentUser`.
- Aktivitas transaksi dipindahkan ke dialog khusus.
- Riwayat transaksi menampilkan seluruh tanggal, tidak hanya bulan aktif.
- Laporan memisahkan pemasukan dan pengeluaran serta menghitung saldo awal/akhir berdasarkan riwayat yang tersedia.
- Anggaran, pengingat, catatan, tema, bahasa, dan pilihan mata uang pada tahap fondasi ini tersimpan di browser perangkat (localStorage), belum tersinkron antaranggota keluarga.
- Scan struk memakai Tesseract.js melalui CDN. Bahasa Jepang, Indonesia, Inggris, Mandarin, Korea, Thailand, Vietnam, Arab, Jerman, Prancis, dan Spanyol tersedia dalam pilihan OCR.
- Hasil OCR wajib diperiksa. Untuk mata uang yang berbeda dengan mata uang dompet, nominal konversi harus dimasukkan manual. Tidak ada konversi kurs otomatis.
- Foto struk pada tahap fondasi hanya dipakai sebagai input OCR di browser; penyimpanan bukti foto ke Supabase Storage belum diaktifkan karena bucket dan kebijakan akses belum diverifikasi.
- Tombol PDF memakai dialog cetak browser; pilih "Save as PDF".

## Batasan yang perlu diselesaikan di tahap berikutnya
Sebelum fitur keluarga dipakai lintas perangkat, anggaran, tagihan, catatan, dan lampiran bukti perlu tabel/bucket Supabase yang diverifikasi terlebih dahulu. Tidak ada perubahan skema otomatis di paket ini.
