BUNDEL PROYEK WEBVIEW + FOREGROUND SERVICE + WAKELOCK + GITHUB ACTIONS (NIL FLEET BOT)
========================================================================================

Sudah dikonfigurasi untuk target URL: https://game.idnbusmanager.com/
Laptop lu tidak perlu meng-compile berat secara lokal kalau pakai GitHub Actions.

Cara pakai paling enteng:
1. Ekstrak file ZIP ini ke sebuah folder di laptop lu.
2. Buat repository baru di GitHub (bisa Private), lalu upload semua isi folder hasil ekstrak ke repo tersebut (pastikan folder tersembunyi `.github` juga ikut ter-upload).
3. Di halaman repo GitHub, buka tab **Actions** -> pilih workflow **Build NIL Fleet Bot APK** -> klik **Run workflow** (atau otomatis jalan saat di-push).
4. Tunggu proses *build* di server GitHub selesai, lalu buka hasil *run*-nya dan download file di bagian **Artifacts** (`nil-fleet-bot-debug-apk`).
5. Ekstrak artifact tersebut untuk mendapatkan file `.apk`, pindahkan ke HP, lalu instal.
6. Setelah terinstal di HP:
   - Izinkan notifikasi (agar status Foreground Service tampil).
   - Buka Pengaturan HP -> Aplikasi -> NIL Fleet Bot -> Baterai -> pilih **Tidak dibatasi** (Unrestricted).
