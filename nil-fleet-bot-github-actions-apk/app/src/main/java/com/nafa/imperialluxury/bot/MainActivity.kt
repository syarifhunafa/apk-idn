package com.nafa.imperialluxury.bot

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import android.widget.FrameLayout
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat

class MainActivity : AppCompatActivity() {

    private lateinit var root: FrameLayout

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        requestNotificationPermissionIfNeeded()
        root = FrameLayout(this)
        setContentView(root)
        startKeepAliveService()
    }

    override fun onStart() {
        super.onStart()
        // WebView dipinjamkan ke Activity selama tampil di layar.
        BotHost.attachToActivity(this, root)
    }

    override fun onResume() {
        super.onResume()
        startKeepAliveService()
        askExtraPermissionsOnce()
    }

    override fun onStop() {
        // WebView dilepas dari Activity dan dipindah ke overlay -> tetap "visible" di background.
        BotHost.detachFromActivity(applicationContext)
        super.onStop()
    }

    override fun onDestroy() {
        // PENTING: JANGAN webView.destroy() dan JANGAN stop service di sini.
        // Dulu di sinilah sesi game ikut mati saat app ditutup / di-swipe dari recents.
        super.onDestroy()
    }

    // ------------------------------------------------------------ service

    private fun startKeepAliveService() {
        val intent = Intent(this, BotKeepAliveService::class.java)
        ContextCompat.startForegroundService(this, intent)
    }

    // ------------------------------------------------------------ permissions

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
            != PackageManager.PERMISSION_GRANTED
        ) {
            ActivityCompat.requestPermissions(
                this, arrayOf(Manifest.permission.POST_NOTIFICATIONS), 2001
            )
        }
    }

    /**
     * Minta 2 izin yang bikin bot tahan di background (masing-masing hanya sekali otomatis):
     *  1. "Tampil di atas aplikasi lain" -> dipakai overlay 1x1 px
     *  2. Abaikan optimasi baterai       -> supaya Doze / app standby tidak membekukan app
     * Kalau kepencet "tolak", aktifkan manual lewat Pengaturan > Aplikasi > NIL Fleet Bot.
     */
    @SuppressLint("BatteryLife")
    private fun askExtraPermissionsOnce() {
        val prefs = getSharedPreferences("bot_prefs", Context.MODE_PRIVATE)

        if (!BotHost.canOverlay(this) && !prefs.getBoolean("asked_overlay", false)) {
            prefs.edit().putBoolean("asked_overlay", true).apply()
            Toast.makeText(
                this,
                "Aktifkan \"Tampil di atas aplikasi lain\" agar bot tetap online di latar belakang",
                Toast.LENGTH_LONG
            ).show()
            startActivity(
                Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName"))
            )
            return // satu dialog per resume; battery diminta setelah kembali ke app
        }

        val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
        if (!pm.isIgnoringBatteryOptimizations(packageName) && !prefs.getBoolean("asked_battery", false)) {
            prefs.edit().putBoolean("asked_battery", true).apply()
            startActivity(
                Intent(
                    Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                    Uri.parse("package:$packageName")
                )
            )
        }
    }
}
