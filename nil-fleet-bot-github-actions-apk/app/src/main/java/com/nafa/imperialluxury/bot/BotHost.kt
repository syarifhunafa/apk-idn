package com.nafa.imperialluxury.bot

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.MutableContextWrapper
import android.graphics.PixelFormat
import android.os.Build
import android.provider.Settings
import android.view.Gravity
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient

/**
 * Pemilik TUNGGAL WebView game.
 *
 * Kenapa object (singleton) dan bukan field di Activity?
 *  - WebView hidup di level proses, bukan di Activity. Jadi waktu Activity ditutup,
 *    di-swipe dari recents, atau layar mati, WebView (dan sesi login game) TIDAK ikut mati.
 *
 * Kenapa overlay 1x1 px?
 *  - Kalau WebView tidak punya window yang "visible", Chromium menandai halaman sebagai hidden:
 *    timer JS di-throttle / dibekukan, heartbeat ke server telat, lalu akun dianggap offline.
 *  - Dengan menempelkan WebView ke window overlay kecil (butuh izin "Tampil di atas aplikasi
 *    lain"), halaman tetap dianggap visible walau app sudah di background / layar mati.
 */
object BotHost {

    private const val GAME_URL = "https://game.idnbusmanager.com/"
    private const val BOT_ASSET = "content-webview.js"

    private var webView: WebView? = null
    private var ctx: MutableContextWrapper? = null
    private var botScript: String = ""
    private var overlayAttached = false

    @Volatile
    var activityVisible = false
        private set

    fun canOverlay(context: Context): Boolean =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(context)

    // ---------------------------------------------------------------- WebView

    @SuppressLint("SetJavaScriptEnabled")
    private fun get(context: Context): WebView {
        webView?.let { return it }

        val app = context.applicationContext
        val wrapper = MutableContextWrapper(app)
        ctx = wrapper
        botScript = readAsset(app, BOT_ASSET)

        val wv = WebView(wrapper)
        wv.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            cacheMode = WebSettings.LOAD_DEFAULT
            mediaPlaybackRequiresUserGesture = false
            // Sama seperti app yang sudah terbukti aman: layout tidak ikut menciut
            // waktu WebView dipindah ke window overlay 1x1 px.
            useWideViewPort = true
            loadWithOverviewMode = true
        }
        wv.webChromeClient = WebChromeClient()
        wv.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                if (view != null) injectBot(view)
            }
        }
        webView = wv
        wv.loadUrl(GAME_URL)
        return wv
    }

    private fun injectBot(view: WebView) {
        if (botScript.isBlank()) botScript = readAsset(view.context, BOT_ASSET)
        if (botScript.isBlank()) return
        val js = "(function(){\n" +
            "if (window.__NAFA_IMPERIAL_LUXURY_BOT__) return;\n" +
            botScript + "\n" +
            "})();"
        view.evaluateJavascript(js, null)
    }

    private fun readAsset(context: Context, name: String): String =
        try {
            context.assets.open(name).bufferedReader(Charsets.UTF_8).use { it.readText() }
        } catch (_: Exception) {
            ""
        }

    // ------------------------------------------------- Activity <-> background

    /** Dipanggil MainActivity.onStart: tampilkan WebView penuh layar di Activity. */
    fun attachToActivity(activity: Activity, container: ViewGroup) {
        val wv = get(activity)
        activityVisible = true
        removeFromCurrentParent(activity.applicationContext)
        ctx?.setBaseContext(activity)
        container.addView(
            wv,
            ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )
        wv.resumeTimers()
        wv.onResume()
    }

    /** Dipanggil MainActivity.onStop: lepas dari Activity, pindahkan ke overlay. */
    fun detachFromActivity(appContext: Context) {
        activityVisible = false
        val wv = webView ?: return
        val app = appContext.applicationContext
        removeFromCurrentParent(app)
        ctx?.setBaseContext(app)
        if (BotKeepAliveService.running) {
            if (canOverlay(app)) addOverlay(app)
            wv.resumeTimers()
        } else {
            wv.pauseTimers()
        }
    }

    fun onServiceStarted(context: Context) {
        val wv = get(context)
        wv.resumeTimers()
        if (!activityVisible && canOverlay(context) && !overlayAttached) addOverlay(context)
    }

    fun onServiceStopped(context: Context) {
        val wv = webView ?: return
        if (!activityVisible) {
            removeFromCurrentParent(context)
            wv.pauseTimers()
        }
    }

    // ---------------------------------------------------------------- Overlay

    private fun addOverlay(context: Context) {
        val wv = webView ?: return
        if (overlayAttached) return
        val wm = context.applicationContext.getSystemService(Context.WINDOW_SERVICE) as WindowManager

        val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }
        val lp = WindowManager.LayoutParams(
            1, 1, type,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.TRANSLUCENT
        )
        lp.gravity = Gravity.START or Gravity.TOP

        try {
            wm.addView(wv, lp)
            overlayAttached = true
            wv.resumeTimers()
        } catch (_: Exception) {
            overlayAttached = false
        }
    }

    private fun removeFromCurrentParent(context: Context) {
        val wv = webView ?: return
        if (overlayAttached) {
            try {
                val wm = context.applicationContext.getSystemService(Context.WINDOW_SERVICE) as WindowManager
                wm.removeViewImmediate(wv)
            } catch (_: Exception) {
            }
            overlayAttached = false
        }
        (wv.parent as? ViewGroup)?.removeView(wv)
    }
}
