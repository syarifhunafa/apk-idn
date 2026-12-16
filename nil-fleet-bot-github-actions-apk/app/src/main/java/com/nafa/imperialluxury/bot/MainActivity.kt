package com.nafa.imperialluxury.bot

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.view.ViewGroup
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var cachedBotScript: String? = null

    // Ganti URL di bawah ini ke alamat web game lu
    private val targetGameUrl = "https://game.idnbusmanager.com/"

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        requestNotificationPermissionIfNeeded()
        startKeepAliveService()

        webView = WebView(this).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.databaseEnabled = true
            settings.cacheMode = WebSettings.LOAD_DEFAULT
            settings.mediaPlaybackRequiresUserGesture = false
            webChromeClient = WebChromeClient()

            webViewClient = object : WebViewClient() {
                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    injectBotScript(view)
                }
            }
        }

        setContentView(webView)
        cachedBotScript = loadAssetScript("content-webview.js")
        webView.loadUrl(targetGameUrl)
    }

    override fun onResume() {
        super.onResume()
        startKeepAliveService()
        webView.onResume()
        webView.resumeTimers()
    }

    override fun onPause() {
        super.onPause()
        // Biarkan WebView dan timer tetap berjalan saat layar dimatikan
        webView.onResume()
        webView.resumeTimers()
    }

    override fun onDestroy() {
        if (isFinishing) {
            stopKeepAliveService()
        }
        webView.destroy()
        super.onDestroy()
    }

    private fun startKeepAliveService() {
        val intent = Intent(this, BotKeepAliveService::class.java)
        ContextCompat.startForegroundService(this, intent)
    }

    private fun stopKeepAliveService() {
        val intent = Intent(this, BotKeepAliveService::class.java).apply {
            action = BotKeepAliveService.ACTION_STOP
        }
        startService(intent)
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED
            ) {
                ActivityCompat.requestPermissions(
                    this,
                    arrayOf(Manifest.permission.POST_NOTIFICATIONS),
                    2001
                )
            }
        }
    }

    private fun loadAssetScript(fileName: String): String {
        return try {
            assets.open(fileName).bufferedReader(Charsets.UTF_8).use { it.readText() }
        } catch (_: Exception) {
            ""
        }
    }

    private fun injectBotScript(view: WebView?) {
        val script = cachedBotScript ?: loadAssetScript("content-webview.js").also { cachedBotScript = it }
        if (script.isBlank() || view == null) return

        val guardedScript = """
            (function() {
                if (window.__NAFA_IMPERIAL_LUXURY_BOT__) return;
                $script
            })();
        """.trimIndent()

        view.evaluateJavascript(guardedScript, null)
    }
}
