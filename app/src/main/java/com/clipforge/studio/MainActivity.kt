package com.clipforge.studio

import android.Manifest
import android.accounts.AccountManager
import android.annotation.SuppressLint
import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.backup.BackupManager
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import android.view.View
import android.view.WindowInsets
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import com.goterl.lazysodium.LazySodiumAndroid
import com.goterl.lazysodium.SodiumAndroid
import com.goterl.lazysodium.interfaces.Box
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import java.io.InputStreamReader
import java.net.BindException
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.SocketTimeoutException
import java.net.URL
import java.net.URLDecoder
import java.net.URLEncoder
import java.nio.charset.StandardCharsets
import java.security.KeyStore
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

class MainActivity : Activity() {

    private var webView: WebView? = null
    private val executor = Executors.newCachedThreadPool()

    @Volatile
    private var activeOAuthSocket: ServerSocket? = null

    private val oauthSessionSeq = AtomicLong(0L)

    @Volatile
    private var activeOAuthSessionId: Long = 0L

    @Volatile
    private var cancelledOAuthSessionId: Long = 0L

    private data class PendingOAuth(
        val sessionId: Long,
        val slot: String,
        val clientId: String,
        val clientSecret: String,
        val redirectUri: String,
        val expectedState: String,
        val codeVerifier: String
    )

    @Volatile
    private var pendingOAuth: PendingOAuth? = null

    @Volatile
    private var activeAccountPicker: Boolean = false

    @Volatile
    private var activeSystemPicker: Boolean = false

    @Volatile
    private var unlockedUid: String? = null

    @Volatile
    private var unlockedHasPin: Boolean = false

    @Volatile
    private var unlockedPin: String? = null

    @Volatile
    private var pendingExportPassphrase: String? = null

    @Volatile
    private var pendingExportUid: String? = null

    @Volatile
    private var backgroundedAtMs: Long = 0L

    @Volatile
    private var failedPinAttempts: Int = 0

    @Volatile
    private var lockCooldownUntilMs: Long = 0L

    @Volatile
    private var pendingUpdateInstallReady: Boolean = false

    @Volatile
    private var updateDownloadInProgress: Boolean = false

    companion object {
        private const val KEY_ALIAS = "clipforge_master_aes_v1"
        private const val PREF_INDEX = "clipforge_profile_index_v2"
        private const val PREF_VAULTS = "clipforge_encrypted_vaults_v2"
        private const val PREF_CLOUD_BACKUP = "clipforge_cloud_backup_v1"
        private const val AUTO_LOCK_MS = 180_000L
        private const val PBKDF2_ITERATIONS = 100_000
        private const val APP_HOST = "clipforge.local"
        private const val REQ_GOOGLE_PICKER = 9101
        private const val REQ_EXPORT_BACKUP = 9102
        private const val REQ_IMPORT_BACKUP = 9103
        private const val REQ_INSTALL_PERM = 9104
        private const val REQ_NOTIF_PERM = 9105
        private const val UPDATE_CHANNEL_ID = "clipforge_updates"
        private const val UPDATE_NOTIF_ID = 9201
        private const val LATEST_RELEASE_API = "https://api.github.com/repos/hashimwani849-sys/ClipForgeStudio/releases/latest"
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        try {
            val root = FrameLayout(this)
            root.setBackgroundColor(Color.parseColor("#1E1612"))

            root.setOnApplyWindowInsetsListener { v, insets ->
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                        val sys = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.ime())
                        v.setPadding(sys.left, sys.top, sys.right, sys.bottom)
                    } else {
                        @Suppress("DEPRECATION")
                        v.setPadding(
                            insets.systemWindowInsetLeft,
                            insets.systemWindowInsetTop,
                            insets.systemWindowInsetRight,
                            insets.systemWindowInsetBottom
                        )
                    }
                } catch (_: Throwable) {}
                insets
            }

            val wv = WebView(this)
            webView = wv
            wv.setBackgroundColor(Color.parseColor("#1E1612"))
            wv.overScrollMode = View.OVER_SCROLL_NEVER

            val ws = wv.settings
            ws.javaScriptEnabled = true
            ws.domStorageEnabled = false
            ws.cacheMode = WebSettings.LOAD_NO_CACHE
            ws.allowFileAccess = false
            ws.setGeolocationEnabled(false)
            @Suppress("DEPRECATION")
            ws.saveFormData = false
            ws.loadsImagesAutomatically = true
            ws.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            @Suppress("DEPRECATION")
            ws.allowFileAccessFromFileURLs = false
            @Suppress("DEPRECATION")
            ws.allowUniversalAccessFromFileURLs = false

            wv.addJavascriptInterface(ClipForgeBridge(), "ClipForgeBridge")
            wv.webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView?,
                    request: WebResourceRequest?
                ): WebResourceResponse? {
                    val uri = request?.url ?: return null
                    if (uri.scheme == "https" && uri.host == APP_HOST) {
                        val path = (uri.path ?: "/www/index.html").trimStart('/')
                        val assetPath = if (path.startsWith("www/")) path else "www/$path"
                        return try {
                            val stream = assets.open(assetPath)
                            val mime = when {
                                assetPath.endsWith(".html") -> "text/html"
                                assetPath.endsWith(".css") -> "text/css"
                                assetPath.endsWith(".js") -> "application/javascript"
                                assetPath.endsWith(".svg") -> "image/svg+xml"
                                assetPath.endsWith(".png") -> "image/png"
                                else -> "application/octet-stream"
                            }
                            WebResourceResponse(
                                mime,
                                "UTF-8",
                                200,
                                "OK",
                                mapOf("Cache-Control" to "no-store, no-cache, must-revalidate"),
                                stream
                            )
                        } catch (_: Throwable) {
                            WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", emptyMap(), "".byteInputStream())
                        }
                    }
                    return null
                }

                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                    val url = request?.url?.toString() ?: return false
                    if (url.startsWith("https://$APP_HOST/")) return false
                    openExternalUrl(url)
                    return true
                }
            }

            root.addView(
                wv,
                FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.MATCH_PARENT
                )
            )
            setContentView(root)

            root.post {
                try {
                    window.statusBarColor = Color.parseColor("#1E1612")
                    window.navigationBarColor = Color.parseColor("#1E1612")
                    @Suppress("DEPRECATION")
                    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
                        window.decorView.systemUiVisibility = 0
                    } else {
                        window.insetsController?.setSystemBarsAppearance(
                            0,
                            android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or
                                android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
                        )
                    }
                } catch (_: Throwable) {}
            }

            wv.loadUrl("https://$APP_HOST/www/index.html")
            root.postDelayed({
                executor.execute { performUpdateCheck(silentIfCurrent = true) }
            }, 2600L)
            if (intent?.getStringExtra("extra_action") == "open_update") {
                root.postDelayed({
                    emitJsCallback("__openUpdateFromNotif", JSONObject().put("open", true))
                }, 1400L)
            }
        } catch (t: Throwable) {
            showCrashFallback(t)
        }
    }

    private fun showCrashFallback(t: Throwable) {
        try {
            val scroll = ScrollView(this)
            scroll.setBackgroundColor(Color.parseColor("#1E1612"))
            val tv = TextView(this)
            tv.setTextColor(Color.parseColor("#FDA4AF"))
            tv.setPadding(36, 64, 36, 64)
            tv.textSize = 13f
            tv.text = "ClipForge Studio Startup Error:\n\n${t.javaClass.name}: ${t.message}\n\n${t.stackTraceToString().take(3000)}"
            scroll.addView(tv)
            setContentView(scroll)
        } catch (_: Throwable) {}
    }

    override fun onPause() {
        super.onPause()
        if (unlockedUid != null && unlockedHasPin && activeOAuthSocket == null && !activeAccountPicker && !activeSystemPicker) {
            backgroundedAtMs = System.currentTimeMillis()
        }
    }

    override fun onNewIntent(intent: Intent?) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (intent?.getStringExtra("extra_action") == "open_update") {
            emitJsCallback("__openUpdateFromNotif", JSONObject().put("open", true))
            return
        }
        val uri = intent?.data
        if (uri != null && uri.scheme == "clipforge" && uri.host == "oauth") {
            val code = uri.getQueryParameter("code").orEmpty()
            val pending = pendingOAuth
            if (code.isNotEmpty() && pending != null) {
                finishOAuthCodeManual(uri.toString())
            }
        }
    }

    override fun onResume() {
        super.onResume()
        if (activeAccountPicker) {
            activeAccountPicker = false
            emitJsCallback(
                "__onGoogleAccountPicked",
                JSONObject().put("ok", false).put("cancelled", true).put("error", "cancelled")
            )
        }
        val pausedAt = backgroundedAtMs
        backgroundedAtMs = 0L
        if (pausedAt > 0L && unlockedUid != null && unlockedHasPin && activeOAuthSocket == null && !activeAccountPicker && !activeSystemPicker) {
            if (System.currentTimeMillis() - pausedAt > AUTO_LOCK_MS) {
                unlockedUid = null
                unlockedHasPin = false
                unlockedPin = null
                webView?.evaluateJavascript("window.__onSessionAutoLocked && window.__onSessionAutoLocked();", null)
            }
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        @Suppress("DEPRECATION")
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQ_GOOGLE_PICKER) {
            activeAccountPicker = false
            val payload = JSONObject()
            if (resultCode == RESULT_OK && data != null) {
                val email = data.getStringExtra(AccountManager.KEY_ACCOUNT_NAME)?.trim().orEmpty()
                val accountType = data.getStringExtra(AccountManager.KEY_ACCOUNT_TYPE) ?: "com.google"
                if (email.isNotEmpty()) {
                    payload.put("ok", true)
                    payload.put("email", email)
                    payload.put("accountType", accountType)
                } else {
                    payload.put("ok", false).put("error", "No Google account returned")
                }
            } else {
                payload.put("ok", false).put("cancelled", true).put("error", "cancelled")
            }
            emitJsCallback("__onGoogleAccountPicked", payload)
            return
        }
        if (requestCode == REQ_EXPORT_BACKUP) {
            activeSystemPicker = false
            val pass = pendingExportPassphrase
            val uid = pendingExportUid
            pendingExportPassphrase = null
            pendingExportUid = null
            if (resultCode == RESULT_OK && data?.data != null && !pass.isNullOrEmpty() && !uid.isNullOrEmpty()) {
                val uri = data.data!!
                executor.execute {
                    try {
                        try {
                            contentResolver.takePersistableUriPermission(
                                uri,
                                Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                            )
                        } catch (_: Exception) {}
                        writeEncryptedBackupFile(uri, uid, pass)
                        saveAutoSyncBackupTarget(uid, uri.toString(), pass)
                        emitJsCallback(
                            "__onBackupResult",
                            JSONObject()
                                .put("ok", true)
                                .put("action", "export")
                                .put("autoSync", true)
                        )
                    } catch (e: Exception) {
                        emitJsCallback(
                            "__onBackupResult",
                            JSONObject()
                                .put("ok", false)
                                .put("action", "export")
                                .put("error", e.message ?: "Export failed")
                        )
                    }
                }
            } else {
                emitJsCallback("__onBackupResult", JSONObject().put("ok", false).put("action", "export").put("cancelled", true))
            }
            return
        }
        if (requestCode == REQ_IMPORT_BACKUP) {
            activeSystemPicker = false
            if (resultCode == RESULT_OK && data?.data != null) {
                val uri = data.data!!
                executor.execute {
                    try {
                        val raw = contentResolver.openInputStream(uri)?.use {
                            it.bufferedReader(StandardCharsets.UTF_8).readText()
                        } ?: throw RuntimeException("Could not read selected file")
                        val env = JSONObject(raw)
                        if (env.optString("format") != "clipforge-vault-backup") {
                            throw RuntimeException("Not a valid ClipForge Studio (.cfvault) backup file")
                        }
                        emitJsCallback(
                            "__onBackupResult",
                            JSONObject()
                                .put("ok", true)
                                .put("action", "need_passphrase")
                                .put("uri", uri.toString())
                                .put("emailHints", env.optJSONArray("emailHints") ?: JSONArray())
                        )
                    } catch (e: Exception) {
                        emitJsCallback(
                            "__onBackupResult",
                            JSONObject()
                                .put("ok", false)
                                .put("action", "import")
                                .put("error", e.message ?: "Invalid backup file")
                        )
                    }
                }
            } else {
                emitJsCallback("__onBackupResult", JSONObject().put("ok", false).put("action", "import").put("cancelled", true))
            }
            return
        }
        if (requestCode == REQ_INSTALL_PERM) {
            activeSystemPicker = false
            if (pendingUpdateInstallReady) {
                if (packageManager.canRequestPackageInstalls()) {
                    pendingUpdateInstallReady = false
                    launchApkInstaller()
                } else {
                    emitJsCallback(
                        "__onAppUpdateProgress",
                        JSONObject().put("phase", "error").put("error", "Allow 'Install unknown apps' for ClipForge Studio to install updates.")
                    )
                }
            }
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        val wv = webView
        if (wv == null) {
            @Suppress("DEPRECATION")
            super.onBackPressed()
            return
        }
        wv.evaluateJavascript(
            "(function(){ return window.__handleBackButton ? window.__handleBackButton() : false; })()"
        ) { result ->
            if (result != "true") {
                runOnUiThread {
                    @Suppress("DEPRECATION")
                    super.onBackPressed()
                }
            }
        }
    }

    override fun onDestroy() {
        unlockedUid = null
        unlockedHasPin = false
        unlockedPin = null
        closeOAuthSocket()
        executor.shutdownNow()
        webView?.destroy()
        webView = null
        super.onDestroy()
    }

    private fun emitJsCallback(fnName: String, payload: JSONObject) {
        val quoted = JSONObject.quote(payload.toString())
        runOnUiThread {
            webView?.evaluateJavascript(
                "window.$fnName && window.$fnName(JSON.parse($quoted));",
                null
            )
        }
    }

    private fun closeOAuthSocket(expectedServer: ServerSocket? = null) {
        val sockToClose = if (expectedServer == null) {
            val s = activeOAuthSocket
            activeOAuthSocket = null
            s
        } else {
            if (activeOAuthSocket === expectedServer) {
                activeOAuthSocket = null
            }
            expectedServer
        }
        try { sockToClose?.close() } catch (_: Exception) {}
        if (activeOAuthSocket == null) {
            OAuthKeepAliveService.stop(this)
        }
    }

    private fun openOAuthInCustomTab(url: String) {
        try {
            val ctIntent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
                val extras = Bundle().apply {
                    putBinder("android.support.customtabs.extra.SESSION", null)
                }
                putExtras(extras)
                putExtra("android.support.customtabs.extra.TOOLBAR_COLOR", Color.parseColor("#1E1612"))
                putExtra("android.support.customtabs.extra.SHOW_TITLE", true)
                addFlags(Intent.FLAG_ACTIVITY_NO_HISTORY)
            }
            startActivity(ctIntent)
        } catch (_: Exception) {
            openExternalUrl(url)
        }
    }

    private fun openExternalUrl(url: String) {
        try {
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            startActivity(intent)
        } catch (e: Exception) {
            Toast.makeText(this, "Cannot open link: ${e.message}", Toast.LENGTH_SHORT).show()
        }
    }

    private fun bringAppToFront() {
        runOnUiThread {
            try {
                val intent = Intent(this, MainActivity::class.java)
                intent.addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                startActivity(intent)
            } catch (_: Exception) {}
        }
    }

    // ---- Android Keystore AES-256-GCM Encryption ----
    private fun getOrCreateMasterKey(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore")
        ks.load(null)
        val existing = ks.getEntry(KEY_ALIAS, null) as? KeyStore.SecretKeyEntry
        if (existing != null) return existing.secretKey

        val keyGen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        val spec = KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build()
        keyGen.init(spec)
        return keyGen.generateKey()
    }

    private fun encryptString(plaintext: String): String {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateMasterKey())
        val iv = cipher.iv
        val cipherBytes = cipher.doFinal(plaintext.toByteArray(StandardCharsets.UTF_8))
        val combined = ByteArray(1 + iv.size + cipherBytes.size)
        combined[0] = iv.size.toByte()
        System.arraycopy(iv, 0, combined, 1, iv.size)
        System.arraycopy(cipherBytes, 0, combined, 1 + iv.size, cipherBytes.size)
        return Base64.encodeToString(combined, Base64.NO_WRAP)
    }

    private fun decryptString(encoded: String): String {
        val raw = Base64.decode(encoded, Base64.NO_WRAP)
        val ivLen = raw[0].toInt() and 0xFF
        val iv = raw.copyOfRange(1, 1 + ivLen)
        val cipherBytes = raw.copyOfRange(1 + ivLen, raw.size)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, getOrCreateMasterKey(), GCMParameterSpec(128, iv))
        val plain = cipher.doFinal(cipherBytes)
        return String(plain, StandardCharsets.UTF_8)
    }

    private fun hashPinPbkdf2(saltB64: String, pin: String): String {
        val salt = Base64.decode(saltB64, Base64.NO_WRAP)
        val spec = PBEKeySpec(pin.toCharArray(), salt, PBKDF2_ITERATIONS, 256)
        val skf = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
        val hash = skf.generateSecret(spec).encoded
        return Base64.encodeToString(hash, Base64.NO_WRAP)
    }

    private fun hashPinLegacySha256(saltB64: String, pin: String): String {
        val digest = MessageDigest.getInstance("SHA-256")
            .digest("$saltB64:$pin".toByteArray(StandardCharsets.UTF_8))
        return Base64.encodeToString(digest, Base64.NO_WRAP)
    }

    private fun verifyPinMatch(meta: JSONObject, pin: String): Boolean {
        if (!meta.optBoolean("hasPin", false)) return true
        if (pin.isEmpty()) return false
        val salt = meta.optString("pinSalt", "")
        val expected = meta.optString("pinHash", "")
        val algo = meta.optString("pinAlgo", "sha256")
        val computed = if (algo == "pbkdf2") hashPinPbkdf2(salt, pin) else hashPinLegacySha256(salt, pin)
        return MessageDigest.isEqual(computed.toByteArray(), expected.toByteArray())
    }

    private fun readProfileIndex(): JSONArray {
        val prefs = getSharedPreferences(PREF_INDEX, Context.MODE_PRIVATE)
        val raw = prefs.getString("profiles", "[]") ?: "[]"
        return try { JSONArray(raw) } catch (_: Exception) { JSONArray() }
    }

    private fun writeProfileIndex(arr: JSONArray) {
        getSharedPreferences(PREF_INDEX, Context.MODE_PRIVATE)
            .edit()
            .putString("profiles", arr.toString())
            .apply()
        notifyAndroidBackup()
    }

    private fun notifyAndroidBackup() {
        try {
            BackupManager.dataChanged(packageName)
        } catch (_: Throwable) {}
    }

    private fun derivePortableAesKey(secret: String, salt: ByteArray, iterations: Int = PBKDF2_ITERATIONS): SecretKeySpec {
        val spec = PBEKeySpec(secret.toCharArray(), salt, iterations, 256)
        val skf = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
        return SecretKeySpec(skf.generateSecret(spec).encoded, "AES")
    }

    private fun encryptPortableJson(plaintext: String, secret: String): JSONObject {
        val salt = ByteArray(16)
        SecureRandom().nextBytes(salt)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, derivePortableAesKey(secret, salt))
        val cipherBytes = cipher.doFinal(plaintext.toByteArray(StandardCharsets.UTF_8))
        return JSONObject()
            .put("salt", Base64.encodeToString(salt, Base64.NO_WRAP))
            .put("iv", Base64.encodeToString(cipher.iv, Base64.NO_WRAP))
            .put("iterations", PBKDF2_ITERATIONS)
            .put("cipher", Base64.encodeToString(cipherBytes, Base64.NO_WRAP))
    }

    private fun decryptPortableJson(envelope: JSONObject, secret: String): String {
        val salt = Base64.decode(envelope.getString("salt"), Base64.NO_WRAP)
        val iv = Base64.decode(envelope.getString("iv"), Base64.NO_WRAP)
        val iter = envelope.optInt("iterations", PBKDF2_ITERATIONS)
        val cipherBytes = Base64.decode(envelope.getString("cipher"), Base64.NO_WRAP)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, derivePortableAesKey(secret, salt, iter), GCMParameterSpec(128, iv))
        return String(cipher.doFinal(cipherBytes), StandardCharsets.UTF_8)
    }

    private fun cloudBackupPassphrase(uid: String, email: String, hasPin: Boolean, pin: String): String {
        return if (hasPin && pin.isNotEmpty()) {
            "cf_pin|$uid|$pin"
        } else {
            "cf_auto|$uid|${email.trim().lowercase()}"
        }
    }

    private fun syncCloudBackupForProfile(meta: JSONObject, vaultJson: String, pinSecret: String) {
        val uid = meta.optString("uid", "")
        if (uid.isEmpty()) return
        val hasPin = meta.optBoolean("hasPin", false)
        if (hasPin && pinSecret.isEmpty()) return
        val secret = cloudBackupPassphrase(uid, meta.optString("email", ""), hasPin, pinSecret)
        val payload = JSONObject().put("meta", meta).put("vault", JSONObject(vaultJson)).toString()
        val envelope = encryptPortableJson(payload, secret)
        getSharedPreferences(PREF_CLOUD_BACKUP, Context.MODE_PRIVATE)
            .edit()
            .putString("backup_$uid", envelope.toString())
            .apply()
        notifyAndroidBackup()
    }

    private fun restoreFromCloudBackup(uid: String, meta: JSONObject, pin: String): JSONObject? {
        val raw = getSharedPreferences(PREF_CLOUD_BACKUP, Context.MODE_PRIVATE)
            .getString("backup_$uid", "") ?: ""
        if (raw.isEmpty()) return null
        val env = JSONObject(raw)
        val secret = cloudBackupPassphrase(uid, meta.optString("email", ""), meta.optBoolean("hasPin", false), pin)
        val plain = decryptPortableJson(env, secret)
        val decoded = JSONObject(plain)
        return decoded.optJSONObject("vault") ?: JSONObject()
    }

    private fun saveAutoSyncBackupTarget(uid: String, uriStr: String, passphrase: String) {
        getSharedPreferences(PREF_VAULTS, Context.MODE_PRIVATE)
            .edit()
            .putString("auto_uri_$uid", encryptString(uriStr))
            .putString("auto_pass_$uid", encryptString(passphrase))
            .apply()
    }

    private fun hasAutoSyncBackupTarget(uid: String): Boolean {
        val prefs = getSharedPreferences(PREF_VAULTS, Context.MODE_PRIVATE)
        return !prefs.getString("auto_uri_$uid", "").isNullOrEmpty()
    }

    private fun tryAutoSyncLinkedBackupFile(uid: String) {
        executor.execute {
            try {
                val prefs = getSharedPreferences(PREF_VAULTS, Context.MODE_PRIVATE)
                val encUri = prefs.getString("auto_uri_$uid", "") ?: ""
                val encPass = prefs.getString("auto_pass_$uid", "") ?: ""
                if (encUri.isEmpty() || encPass.isEmpty()) return@execute
                writeEncryptedBackupFile(Uri.parse(decryptString(encUri)), uid, decryptString(encPass))
            } catch (_: Exception) {}
        }
    }

    private fun scheduleCloudAndFileBackup(meta: JSONObject, vaultJson: String, pinSecret: String, uid: String, alsoSyncFile: Boolean) {
        val metaCopy = JSONObject(meta.toString())
        executor.execute {
            try {
                syncCloudBackupForProfile(metaCopy, vaultJson, pinSecret)
            } catch (_: Exception) {}
            if (alsoSyncFile) {
                try {
                    val prefs = getSharedPreferences(PREF_VAULTS, Context.MODE_PRIVATE)
                    val encUri = prefs.getString("auto_uri_$uid", "") ?: ""
                    val encPass = prefs.getString("auto_pass_$uid", "") ?: ""
                    if (encUri.isNotEmpty() && encPass.isNotEmpty()) {
                        writeEncryptedBackupFile(Uri.parse(decryptString(encUri)), uid, decryptString(encPass))
                    }
                } catch (_: Exception) {}
            }
        }
    }

    private fun writeEncryptedBackupFile(uri: Uri, uid: String, passphrase: String) {
        val arr = readProfileIndex()
        var targetMeta: JSONObject? = null
        for (i in 0 until arr.length()) {
            if (arr.getJSONObject(i).optString("uid") == uid) {
                targetMeta = arr.getJSONObject(i)
                break
            }
        }
        val metaObj = targetMeta ?: throw RuntimeException("Active workspace not found")
        val encVault = getSharedPreferences(PREF_VAULTS, Context.MODE_PRIVATE).getString("vault_$uid", "") ?: ""
        val vaultObj = if (encVault.isNotEmpty()) JSONObject(decryptString(encVault)) else JSONObject()
        val innerPayload = JSONObject()
            .put("profiles", JSONArray().put(metaObj))
            .put("vaults", JSONObject().put(uid, vaultObj))
            .toString()
        val encrypted = encryptPortableJson(innerPayload, passphrase)
        val out = JSONObject()
            .put("format", "clipforge-vault-backup")
            .put("version", 1)
            .put("createdAt", System.currentTimeMillis())
            .put("profilesCount", 1)
            .put("emailHints", JSONArray().put(metaObj.optString("email", "")))
            .put("salt", encrypted.getString("salt"))
            .put("iv", encrypted.getString("iv"))
            .put("iterations", encrypted.getInt("iterations"))
            .put("cipher", encrypted.getString("cipher"))

        val os = contentResolver.openOutputStream(uri, "wt")
            ?: contentResolver.openOutputStream(uri)
            ?: throw RuntimeException("Cannot open backup file for writing")
        os.use {
            it.write(out.toString(2).toByteArray(StandardCharsets.UTF_8))
            it.flush()
        }
    }

    inner class ClipForgeBridge {

        @JavascriptInterface
        fun getAppInfo(): String {
            val ver = try {
                @Suppress("DEPRECATION")
                packageManager.getPackageInfo(packageName, 0).versionName ?: "2.6.0"
            } catch (_: Exception) {
                "2.6.0"
            }
            val uid = unlockedUid ?: ""
            val hasFileSync = if (uid.isNotEmpty()) hasAutoSyncBackupTarget(uid) else false
            return JSONObject()
                .put("name", "ClipForge Studio")
                .put("version", ver)
                .put("package", packageName)
                .put("encryption", "Keystore-AES256 + PBKDF2 + CloudBackup")
                .put("autoBackupEnabled", true)
                .put("fileSyncLinked", hasFileSync)
                .toString()
        }

        @JavascriptInterface
        fun setPrivacyShield(enabled: Boolean) {
            runOnUiThread {
                try {
                    if (enabled) window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
                    else window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
                } catch (_: Throwable) {}
            }
        }

        @JavascriptInterface
        fun listProfiles(): String {
            val arr = readProfileIndex()
            val safe = JSONArray()
            for (i in 0 until arr.length()) {
                val p = arr.getJSONObject(i)
                safe.put(
                    JSONObject()
                        .put("uid", p.optString("uid"))
                        .put("name", p.optString("name"))
                        .put("email", p.optString("email"))
                        .put("avatarUrl", p.optString("avatarUrl"))
                        .put("accent", p.optString("accent", "tangerine"))
                        .put("uiMode", p.optString("uiMode", "light"))
                        .put("layoutMode", p.optString("layoutMode", "dual"))
                        .put("authType", p.optString("authType", "profile"))
                        .put("hasPin", p.optBoolean("hasPin", false))
                )
            }
            return safe.toString()
        }

        @JavascriptInterface
        fun getLastUid(): String {
            return getSharedPreferences(PREF_INDEX, Context.MODE_PRIVATE).getString("last_uid", "") ?: ""
        }

        @JavascriptInterface
        fun saveProfileAndVault(metaJson: String, vaultJson: String, newPin: String): String {
            return try {
                val meta = JSONObject(metaJson)
                val uid = meta.getString("uid")
                val arr = readProfileIndex()
                var existingIdx = -1
                var existingObj: JSONObject? = null
                for (i in 0 until arr.length()) {
                    if (arr.getJSONObject(i).optString("uid") == uid) {
                        existingIdx = i
                        existingObj = arr.getJSONObject(i)
                        break
                    }
                }

                if (existingObj != null && existingObj.optBoolean("hasPin", false) && unlockedUid != uid) {
                    return JSONObject().put("ok", false).put("error", "Profile is locked").toString()
                }

                val entry = existingObj ?: JSONObject()
                entry.put("uid", uid)
                entry.put("name", meta.optString("name", "Creator"))
                entry.put("email", meta.optString("email", ""))
                entry.put("avatarUrl", meta.optString("avatarUrl", ""))
                entry.put("accent", meta.optString("accent", "tangerine"))
                entry.put("uiMode", meta.optString("uiMode", "light"))
                entry.put("layoutMode", meta.optString("layoutMode", "dual"))
                entry.put("authType", meta.optString("authType", "profile"))

                if (newPin == "__REMOVE_PIN__") {
                    entry.put("hasPin", false)
                    entry.remove("pinSalt")
                    entry.remove("pinHash")
                    entry.remove("pinAlgo")
                } else if (newPin.isNotEmpty()) {
                    val saltBytes = ByteArray(16)
                    SecureRandom().nextBytes(saltBytes)
                    val salt = Base64.encodeToString(saltBytes, Base64.NO_WRAP)
                    entry.put("hasPin", true)
                    entry.put("pinAlgo", "pbkdf2")
                    entry.put("pinSalt", salt)
                    entry.put("pinHash", hashPinPbkdf2(salt, newPin))
                } else if (!entry.has("hasPin")) {
                    entry.put("hasPin", false)
                }

                if (existingIdx >= 0) arr.put(existingIdx, entry) else arr.put(entry)
                writeProfileIndex(arr)

                val effectivePinForBackup = when {
                    newPin == "__REMOVE_PIN__" -> ""
                    newPin.isNotEmpty() -> newPin
                    else -> unlockedPin ?: ""
                }
                if (newPin == "__REMOVE_PIN__") unlockedPin = ""
                else if (newPin.isNotEmpty()) unlockedPin = newPin

                val encVault = encryptString(vaultJson)
                getSharedPreferences(PREF_VAULTS, Context.MODE_PRIVATE)
                    .edit()
                    .putString("vault_$uid", encVault)
                    .apply()

                scheduleCloudAndFileBackup(entry, vaultJson, effectivePinForBackup, uid, true)

                getSharedPreferences(PREF_INDEX, Context.MODE_PRIVATE)
                    .edit()
                    .putString("last_uid", uid)
                    .apply()

                unlockedUid = uid
                unlockedHasPin = entry.optBoolean("hasPin", false)
                JSONObject()
                    .put("ok", true)
                    .put("hasPin", unlockedHasPin)
                    .put("layoutMode", entry.optString("layoutMode"))
                    .put("accent", entry.optString("accent"))
                    .put("uiMode", entry.optString("uiMode"))
                    .toString()
            } catch (e: Exception) {
                JSONObject().put("ok", false).put("error", e.message ?: "Save failed").toString()
            }
        }

        @JavascriptInterface
        fun unlockVault(uid: String, pin: String): String {
            return try {
                val now = System.currentTimeMillis()
                if (now < lockCooldownUntilMs) {
                    val rem = ((lockCooldownUntilMs - now) / 1000L) + 1L
                    return JSONObject().put("ok", false).put("error", "Too many attempts. Wait ${rem}s").toString()
                }
                val arr = readProfileIndex()
                var meta: JSONObject? = null
                for (i in 0 until arr.length()) {
                    if (arr.getJSONObject(i).optString("uid") == uid) {
                        meta = arr.getJSONObject(i)
                        break
                    }
                }
                if (meta == null) {
                    return JSONObject().put("ok", false).put("error", "Account not found").toString()
                }
                if (meta.optBoolean("hasPin", false)) {
                    if (!verifyPinMatch(meta, pin)) {
                        failedPinAttempts++
                        if (failedPinAttempts >= 5) {
                            lockCooldownUntilMs = now + 30_000L
                            failedPinAttempts = 0
                            return JSONObject().put("ok", false).put("error", "5 wrong PINs — locked for 30s").toString()
                        }
                        return JSONObject().put("ok", false).put("error", "Incorrect passcode").toString()
                    }
                }
                failedPinAttempts = 0

                val enc = getSharedPreferences(PREF_VAULTS, Context.MODE_PRIVATE)
                    .getString("vault_$uid", "") ?: ""
                var restoredFromCloud = false
                val vault = if (enc.isNotEmpty()) {
                    try {
                        JSONObject(decryptString(enc))
                    } catch (_: Exception) {
                        val cloudVault = restoreFromCloudBackup(uid, meta, pin)
                            ?: throw RuntimeException("Vault could not be decrypted after reinstall; restore from .cfvault backup.")
                        restoredFromCloud = true
                        cloudVault
                    }
                } else {
                    val cloudVault = restoreFromCloudBackup(uid, meta, pin)
                    if (cloudVault != null) {
                        restoredFromCloud = true
                        cloudVault
                    } else {
                        JSONObject()
                    }
                }

                if (restoredFromCloud || (vault.length() > 0 && getSharedPreferences(PREF_CLOUD_BACKUP, Context.MODE_PRIVATE).getString("backup_$uid", "").isNullOrEmpty())) {
                    val vaultStr = vault.toString()
                    if (restoredFromCloud) {
                        getSharedPreferences(PREF_VAULTS, Context.MODE_PRIVATE)
                            .edit()
                            .putString("vault_$uid", encryptString(vaultStr))
                            .apply()
                    }
                    scheduleCloudAndFileBackup(meta, vaultStr, if (meta.optBoolean("hasPin", false)) pin else "", uid, false)
                }

                unlockedUid = uid
                unlockedHasPin = meta.optBoolean("hasPin", false)
                unlockedPin = if (unlockedHasPin) pin else ""
                getSharedPreferences(PREF_INDEX, Context.MODE_PRIVATE)
                    .edit()
                    .putString("last_uid", uid)
                    .apply()

                JSONObject()
                    .put("ok", true)
                    .put("hasPin", unlockedHasPin)
                    .put("restoredFromBackup", restoredFromCloud)
                    .put("vault", vault)
                    .toString()
            } catch (e: Exception) {
                JSONObject().put("ok", false).put("error", e.message ?: "Unlock failed").toString()
            }
        }

        @JavascriptInterface
        fun lockSession() {
            unlockedUid = null
            unlockedHasPin = false
            unlockedPin = null
            backgroundedAtMs = 0L
            runOnUiThread { webView?.clearFormData() }
        }

        @JavascriptInterface
        fun exportBackupFile(passphrase: String) {
            val uid = unlockedUid
            if (uid.isNullOrEmpty()) {
                emitJsCallback("__onBackupResult", JSONObject().put("ok", false).put("action", "export").put("error", "Unlock a workspace first"))
                return
            }
            if (passphrase.trim().length < 4) {
                emitJsCallback("__onBackupResult", JSONObject().put("ok", false).put("action", "export").put("error", "Use at least 4 characters for your Backup Password"))
                return
            }
            pendingExportUid = uid
            pendingExportPassphrase = passphrase.trim()
            runOnUiThread {
                try {
                    val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "application/octet-stream"
                        putExtra(Intent.EXTRA_TITLE, "ClipForge-Studio-Backup.cfvault")
                    }
                    activeSystemPicker = true
                    @Suppress("DEPRECATION")
                    startActivityForResult(intent, REQ_EXPORT_BACKUP)
                } catch (e: Exception) {
                    activeSystemPicker = false
                    pendingExportUid = null
                    pendingExportPassphrase = null
                    emitJsCallback("__onBackupResult", JSONObject().put("ok", false).put("action", "export").put("error", e.message ?: "Cannot open file saver"))
                }
            }
        }

        @JavascriptInterface
        fun importBackupFile() {
            runOnUiThread {
                try {
                    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "*/*"
                    }
                    activeSystemPicker = true
                    @Suppress("DEPRECATION")
                    startActivityForResult(intent, REQ_IMPORT_BACKUP)
                } catch (e: Exception) {
                    activeSystemPicker = false
                    emitJsCallback("__onBackupResult", JSONObject().put("ok", false).put("action", "import").put("error", e.message ?: "Cannot open file picker"))
                }
            }
        }

        @JavascriptInterface
        fun completeRestoreFromUri(uriStr: String, passphrase: String) {
            executor.execute {
                try {
                    val uri = Uri.parse(uriStr)
                    val raw = contentResolver.openInputStream(uri)?.use {
                        it.bufferedReader(StandardCharsets.UTF_8).readText()
                    } ?: throw RuntimeException("Cannot read selected backup file")
                    val env = JSONObject(raw)
                    if (env.optString("format") != "clipforge-vault-backup") {
                        throw RuntimeException("Unsupported backup file")
                    }
                    val plain = decryptPortableJson(env, passphrase.trim())
                    val bundle = JSONObject(plain)
                    val restoredProfiles = bundle.optJSONArray("profiles") ?: JSONArray()
                    val restoredVaults = bundle.optJSONObject("vaults") ?: JSONObject()
                    if (restoredProfiles.length() == 0) {
                        throw RuntimeException("Backup contains no profiles")
                    }

                    val existingArr = readProfileIndex()
                    val vaultPrefs = getSharedPreferences(PREF_VAULTS, Context.MODE_PRIVATE).edit()
                    var count = 0
                    var firstUid = ""
                    var firstMeta: JSONObject? = null
                    var firstVault: JSONObject? = null

                    for (i in 0 until restoredProfiles.length()) {
                        val meta = restoredProfiles.getJSONObject(i)
                        val uid = meta.optString("uid", "")
                        if (uid.isEmpty()) continue
                        val vaultObj = restoredVaults.optJSONObject(uid) ?: JSONObject()
                        val vaultStr = vaultObj.toString()

                        var replaced = false
                        for (j in 0 until existingArr.length()) {
                            if (existingArr.getJSONObject(j).optString("uid") == uid) {
                                existingArr.put(j, meta)
                                replaced = true
                                break
                            }
                        }
                        if (!replaced) existingArr.put(meta)

                        vaultPrefs.putString("vault_$uid", encryptString(vaultStr))
                        val hasPin = meta.optBoolean("hasPin", false)
                        if (!hasPin || verifyPinMatch(meta, passphrase.trim())) {
                            try {
                                syncCloudBackupForProfile(meta, vaultStr, if (hasPin) passphrase.trim() else "")
                            } catch (_: Exception) {}
                        }
                        if (firstUid.isEmpty()) {
                            firstUid = uid
                            firstMeta = meta
                            firstVault = vaultObj
                        }
                        count++
                    }
                    vaultPrefs.apply()
                    writeProfileIndex(existingArr)

                    var autoUnlocked = false
                    if (firstMeta != null && firstVault != null) {
                        val hasPin = firstMeta.optBoolean("hasPin", false)
                        if (!hasPin || verifyPinMatch(firstMeta, passphrase.trim())) {
                            unlockedUid = firstUid
                            unlockedHasPin = hasPin
                            unlockedPin = if (hasPin) passphrase.trim() else ""
                            autoUnlocked = true
                            getSharedPreferences(PREF_INDEX, Context.MODE_PRIVATE)
                                .edit()
                                .putString("last_uid", firstUid)
                                .apply()
                        }
                    }

                    val out = JSONObject()
                        .put("ok", true)
                        .put("action", "import")
                        .put("count", count)
                        .put("primaryUid", firstUid)
                        .put("autoUnlocked", autoUnlocked)
                    if (autoUnlocked && firstMeta != null && firstVault != null) {
                        out.put("meta", firstMeta).put("vault", firstVault)
                    }
                    emitJsCallback("__onBackupResult", out)
                } catch (_: javax.crypto.AEADBadTagException) {
                    emitJsCallback("__onBackupResult", JSONObject().put("ok", false).put("action", "import").put("error", "Wrong Backup Password / PIN"))
                } catch (e: Exception) {
                    emitJsCallback("__onBackupResult", JSONObject().put("ok", false).put("action", "import").put("error", e.message ?: "Restore failed"))
                }
            }
        }

        @JavascriptInterface
        fun deleteProfile(uid: String, pin: String): String {
            return try {
                val arr = readProfileIndex()
                val next = JSONArray()
                for (i in 0 until arr.length()) {
                    val p = arr.getJSONObject(i)
                    if (p.optString("uid") == uid) {
                        if (p.optBoolean("hasPin", false) && unlockedUid != uid && !verifyPinMatch(p, pin)) {
                            return JSONObject().put("ok", false).put("error", "Passcode required to delete").toString()
                        }
                    } else {
                        next.put(p)
                    }
                }
                writeProfileIndex(next)
                getSharedPreferences(PREF_VAULTS, Context.MODE_PRIVATE)
                    .edit()
                    .remove("vault_$uid")
                    .remove("auto_uri_$uid")
                    .remove("auto_pass_$uid")
                    .apply()
                getSharedPreferences(PREF_CLOUD_BACKUP, Context.MODE_PRIVATE)
                    .edit()
                    .remove("backup_$uid")
                    .apply()
                notifyAndroidBackup()
                if (unlockedUid == uid) {
                    unlockedUid = null
                    unlockedHasPin = false
                    unlockedPin = null
                }
                JSONObject().put("ok", true).toString()
            } catch (e: Exception) {
                JSONObject().put("ok", false).put("error", e.message ?: "Delete failed").toString()
            }
        }

        @JavascriptInterface
        fun syncGitHubSecrets(reqId: String, repo: String, ghToken: String, secretsJson: String) {
            executor.execute {
                val results = JSONObject()
                try {
                    val lazySodium = LazySodiumAndroid(SodiumAndroid(), StandardCharsets.UTF_8)
                    val authHeaders = JSONObject()
                        .put("Accept", "application/vnd.github+json")
                        .put("Authorization", "Bearer ${ghToken.trim()}")

                    val (pkCode, pkBody) = executeHttpWithRedirects(
                        "https://api.github.com/repos/${repo.trim()}/actions/secrets/public-key",
                        "GET",
                        authHeaders,
                        "",
                        0
                    )
                    if (pkCode !in 200..299) {
                        throw RuntimeException("Cannot fetch repo public key (HTTP $pkCode). Check repo name & PAT scopes.")
                    }
                    val pkJson = JSONObject(pkBody)
                    val keyId = pkJson.getString("key_id")
                    val pubKeyBytes = Base64.decode(pkJson.getString("key"), Base64.NO_WRAP)

                    val secretsObj = JSONObject(secretsJson)
                    val keys = secretsObj.keys()
                    val synced = JSONArray()
                    val failed = JSONArray()

                    while (keys.hasNext()) {
                        val sName = keys.next()
                        val sVal = secretsObj.optString(sName, "")
                        if (sVal.isEmpty()) continue

                        val msgBytes = sVal.toByteArray(StandardCharsets.UTF_8)
                        val cipherBytes = ByteArray(msgBytes.size + Box.SEALBYTES)
                        val okSeal = lazySodium.cryptoBoxSeal(cipherBytes, msgBytes, msgBytes.size.toLong(), pubKeyBytes)
                        if (!okSeal) {
                            failed.put("$sName: seal failed")
                            continue
                        }
                        val encB64 = Base64.encodeToString(cipherBytes, Base64.NO_WRAP)
                        val putBody = JSONObject()
                            .put("encrypted_value", encB64)
                            .put("key_id", keyId)
                            .toString()

                        val putHeaders = JSONObject(authHeaders.toString())
                            .put("Content-Type", "application/json")
                        val (putCode, putResp) = executeHttpWithRedirects(
                            "https://api.github.com/repos/${repo.trim()}/actions/secrets/$sName",
                            "PUT",
                            putHeaders,
                            putBody,
                            0
                        )
                        if (putCode in 200..299) synced.put(sName) else failed.put("$sName: HTTP $putCode ${putResp.take(80)}")
                    }

                    results.put("ok", failed.length() == 0)
                    results.put("synced", synced)
                    results.put("failed", failed)
                } catch (e: Throwable) {
                    results.put("ok", false)
                    results.put("error", e.message ?: "Secret sync failed")
                }

                val jsPayload = JSONObject.quote(results.toString())
                val jsId = JSONObject.quote(reqId)
                runOnUiThread {
                    webView?.evaluateJavascript(
                        "window.__nativeHttpCallback && window.__nativeHttpCallback($jsId, JSON.parse($jsPayload));",
                        null
                    )
                }
            }
        }

        @JavascriptInterface
        fun openUrl(url: String) {
            runOnUiThread { openExternalUrl(url) }
        }

        @JavascriptInterface
        fun copyText(label: String, text: String) {
            runOnUiThread {
                val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                cm.setPrimaryClip(ClipData.newPlainText(label, text))
                Toast.makeText(this@MainActivity, "$label copied", Toast.LENGTH_SHORT).show()
            }
        }

        @JavascriptInterface
        fun showToast(msg: String) {
            runOnUiThread {
                Toast.makeText(this@MainActivity, msg, Toast.LENGTH_SHORT).show()
            }
        }

        @JavascriptInterface
        fun pickGoogleAccount() {
            runOnUiThread {
                try {
                    val intent = AccountManager.newChooseAccountIntent(
                        null,
                        null,
                        arrayOf("com.google"),
                        null,
                        null,
                        null,
                        null
                    )
                    activeAccountPicker = true
                    @Suppress("DEPRECATION")
                    startActivityForResult(intent, REQ_GOOGLE_PICKER)
                } catch (e: Exception) {
                    activeAccountPicker = false
                    emitJsCallback(
                        "__onGoogleAccountPicked",
                        JSONObject()
                            .put("ok", false)
                            .put("error", "no_account_picker")
                            .put("detail", e.message ?: "Account picker unavailable")
                    )
                }
            }
        }

        @JavascriptInterface
        fun cancelGoogleLogin() {
            cancelledOAuthSessionId = activeOAuthSessionId
            pendingOAuth = null
            closeOAuthSocket()
        }

        @JavascriptInterface
        fun completeOAuthFromUrl(callbackUrl: String) {
            finishOAuthCodeManual(callbackUrl)
        }

        @JavascriptInterface
        fun startGoogleLogin(clientId: String, clientSecret: String, port: Int) {
            startGoogleLoginWithSlot(clientId, clientSecret, port, "primary")
        }

        @JavascriptInterface
        fun startGoogleLoginSlot(clientId: String, clientSecret: String, port: Int, slot: String) {
            startGoogleLoginWithSlot(clientId, clientSecret, port, slot, viaLocalhostHub = false)
        }

        @JavascriptInterface
        fun launchLocalhostRefresh(clientId: String, clientSecret: String, port: Int, slot: String) {
            val usePort = if (port in 1024..65535) port else 8765
            val hubUrl = "http://127.0.0.1:$usePort/"
            executor.execute {
                // If an external localhost OAuth hub (e.g. Termux/PeakCut) is already listening, launch it directly!
                val externalRunning = try {
                    java.net.Socket().use { s ->
                        s.connect(InetSocketAddress(InetAddress.getByName("127.0.0.1"), usePort), 350)
                        true
                    }
                } catch (_: Exception) {
                    false
                }
                if (externalRunning && activeOAuthSocket == null) {
                    runOnUiThread { openExternalUrl(hubUrl) }
                    emitOAuthResult(
                        JSONObject()
                            .put("ok", false)
                            .put("cancelled", true)
                            .put("externalHub", true)
                            .put("error", "external_hub")
                    )
                    return@execute
                }
                if (clientId.trim().isEmpty()) {
                    // Open localhost URL even if no Client ID is entered yet (in case user starts external hub or bookmarks it)
                    runOnUiThread { openExternalUrl(hubUrl) }
                    emitOAuthResult(
                        JSONObject()
                            .put("ok", false)
                            .put("cancelled", true)
                            .put("externalHub", true)
                            .put("error", "Enter Google OAuth Client ID first if using ClipForge built-in server.")
                    )
                    return@execute
                }
                startGoogleLoginWithSlot(clientId, clientSecret, usePort, slot, viaLocalhostHub = true)
            }
        }

        private fun startGoogleLoginWithSlot(
            clientId: String,
            clientSecret: String,
            port: Int,
            slot: String,
            viaLocalhostHub: Boolean = false
        ) {
            val cleanSlot = if (slot == "clips" || slot == "town") slot else "primary"
            val sessionId = oauthSessionSeq.incrementAndGet()
            activeOAuthSessionId = sessionId

            executor.execute {
                val hadOpenSocket = activeOAuthSocket != null
                closeOAuthSocket()
                if (hadOpenSocket) {
                    try { Thread.sleep(120) } catch (_: InterruptedException) {}
                }
                if (activeOAuthSessionId != sessionId) return@execute

                val usePort = if (port in 1024..65535) port else 8765
                val redirectUri = "http://127.0.0.1:$usePort/oauth/youtube/callback"
                val stateBytes = ByteArray(18)
                SecureRandom().nextBytes(stateBytes)
                val expectedState = Base64.encodeToString(stateBytes, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)

                val verifierBytes = ByteArray(32)
                SecureRandom().nextBytes(verifierBytes)
                val codeVerifier = Base64.encodeToString(verifierBytes, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
                val digest = MessageDigest.getInstance("SHA-256").digest(codeVerifier.toByteArray(StandardCharsets.US_ASCII))
                val codeChallenge = Base64.encodeToString(digest, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)

                val scopes = listOf(
                    "openid",
                    "email",
                    "profile",
                    "https://www.googleapis.com/auth/youtube.readonly",
                    "https://www.googleapis.com/auth/youtube.upload",
                    "https://www.googleapis.com/auth/youtube.force-ssl"
                ).joinToString(" ")

                val authUrl = "https://accounts.google.com/o/oauth2/v2/auth?" + listOf(
                    "client_id" to clientId.trim(),
                    "redirect_uri" to redirectUri,
                    "response_type" to "code",
                    "scope" to scopes,
                    "access_type" to "offline",
                    "prompt" to "select_account consent",
                    "code_challenge" to codeChallenge,
                    "code_challenge_method" to "S256",
                    "state" to expectedState
                ).joinToString("&") { (k, v) ->
                    "${URLEncoder.encode(k, "UTF-8")}=${URLEncoder.encode(v, "UTF-8")}"
                }

                var server: ServerSocket? = null
                val handled = AtomicBoolean(false)
                try {
                    var boundServer: ServerSocket? = null
                    for (attempt in 0..2) {
                        val candidate = ServerSocket()
                        try {
                            candidate.reuseAddress = true
                            candidate.bind(InetSocketAddress(InetAddress.getByName("127.0.0.1"), usePort), 8)
                            candidate.soTimeout = 300_000
                            boundServer = candidate
                            break
                        } catch (be: BindException) {
                            try { candidate.close() } catch (_: Exception) {}
                            if (attempt == 2) throw be
                            try { Thread.sleep(250) } catch (_: InterruptedException) {}
                        }
                    }
                    server = boundServer ?: throw BindException("Could not bind OAuth port $usePort")
                    if (activeOAuthSessionId != sessionId) {
                        closeOAuthSocket(server)
                        return@execute
                    }
                    activeOAuthSocket = server
                    pendingOAuth = PendingOAuth(
                        sessionId = sessionId,
                        slot = cleanSlot,
                        clientId = clientId.trim(),
                        clientSecret = clientSecret.trim(),
                        redirectUri = redirectUri,
                        expectedState = expectedState,
                        codeVerifier = codeVerifier
                    )
                    OAuthKeepAliveService.start(this@MainActivity)

                    val openTarget = if (viaLocalhostHub) "http://127.0.0.1:$usePort/" else authUrl
                    runOnUiThread { openOAuthInCustomTab(openTarget) }

                    while (!handled.get() && !server.isClosed && activeOAuthSessionId == sessionId) {
                        val sock = server.accept()
                        executor.execute {
                            try {
                                sock.soTimeout = 6_000
                                val reader = BufferedReader(InputStreamReader(sock.getInputStream(), StandardCharsets.UTF_8))
                                val reqLine = reader.readLine() ?: ""
                                if (reqLine.isBlank()) {
                                    return@execute
                                }
                                while (true) {
                                    val line = reader.readLine()
                                    if (line.isNullOrEmpty()) break
                                }

                                val pathAndQuery = reqLine.split(" ").getOrNull(1) ?: "/"
                                val qIdx = pathAndQuery.indexOf('?')
                                val path = if (qIdx >= 0) pathAndQuery.substring(0, qIdx) else pathAndQuery
                                val queryStr = if (qIdx >= 0) pathAndQuery.substring(qIdx + 1) else ""

                                if (path == "/favicon.ico") {
                                    sendHttpHtml(sock, 404, "Not Found", "")
                                    return@execute
                                }
                                if (path == "/" || path == "/start") {
                                    if (path == "/start") {
                                        val resp = "HTTP/1.1 302 Found\r\nLocation: $authUrl\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
                                        sock.getOutputStream().write(resp.toByteArray(StandardCharsets.UTF_8))
                                        sock.getOutputStream().flush()
                                    } else {
                                        sendHttpHtml(
                                            sock,
                                            200,
                                            "Localhost OAuth Refresh ($usePort)",
                                            """Tap below to sign in with Google and generate a fresh YouTube Refresh Token cleanly into <b>ClipForge Studio</b>.<p style="margin-top:16px"><a href="/start" style="display:inline-block;padding:12px 20px;background:#FF8B33;color:#2A1A12;border-radius:10px;text-decoration:none;font-weight:700">Continue with Google →</a></p><p style="font-size:12px;color:#84756D;margin-top:12px">Redirect URI: <code>${escapeHtml(redirectUri)}</code></p>"""
                                        )
                                    }
                                    return@execute
                                }

                                val params = parseQueryParams(queryStr)
                                val err = params["error"]
                                if (!err.isNullOrEmpty()) {
                                    if (!handled.compareAndSet(false, true)) {
                                        sendHttpHtml(sock, 200, "Already Handled", "Return to <b>ClipForge Studio</b>.")
                                        return@execute
                                    }
                                    sendHttpHtml(
                                        sock,
                                        400,
                                        "Google Login Cancelled",
                                        "Error: ${escapeHtml(err)}. Return to ClipForge Studio.",
                                        returnToApp = true
                                    )
                                    emitOAuthResult(
                                        JSONObject()
                                            .put("ok", false)
                                            .put("slot", cleanSlot)
                                            .put("cancelled", err == "access_denied")
                                            .put("error", err)
                                    )
                                    closeOAuthSocket(server)
                                    bringAppToFront()
                                    return@execute
                                }

                                val code = params["code"] ?: ""
                                val state = params["state"] ?: ""
                                if (path != "/oauth/youtube/callback" && code.isEmpty()) {
                                    sendHttpHtml(sock, 404, "Not Found", "")
                                    return@execute
                                }
                                if (code.isEmpty() || state != expectedState) {
                                    sendHttpHtml(sock, 400, "Invalid OAuth State", "Please try signing in again from ClipForge Studio.")
                                    return@execute
                                }

                                if (!handled.compareAndSet(false, true)) {
                                    sendHttpHtml(sock, 200, "Already Connected", "You can return to <b>ClipForge Studio</b>.", returnToApp = true)
                                    return@execute
                                }
                                // Respond to Chrome in <1ms before outbound HTTPS calls so Chrome never hangs while app is backgrounded
                                sendHttpHtml(
                                    sock,
                                    200,
                                    "Google Sign-In Received",
                                    "Returning to <b>ClipForge Studio</b> to finish encrypted token sync…",
                                    returnToApp = true
                                )
                                closeClientSocketCleanly(sock)
                                closeOAuthSocket(server)
                                bringAppToFront()
                                val currentPending = pendingOAuth ?: PendingOAuth(
                                    sessionId = sessionId,
                                    slot = cleanSlot,
                                    clientId = clientId.trim(),
                                    clientSecret = clientSecret.trim(),
                                    redirectUri = redirectUri,
                                    expectedState = expectedState,
                                    codeVerifier = codeVerifier
                                )
                                completePendingTokenExchange(currentPending, code)
                            } catch (_: Exception) {
                                // Ignore aborted browser pre-connects / timeouts while keeping listener alive
                            } finally {
                                try { sock.close() } catch (_: Exception) {}
                            }
                        }
                    }
                } catch (e: Exception) {
                    if (!handled.get() && activeOAuthSessionId == sessionId) {
                        if (cancelledOAuthSessionId == sessionId) {
                            emitOAuthResult(
                                JSONObject()
                                    .put("ok", false)
                                    .put("slot", cleanSlot)
                                    .put("cancelled", true)
                                    .put("error", "cancelled")
                            )
                        } else if (e is SocketTimeoutException) {
                            emitOAuthResult(
                                JSONObject()
                                    .put("ok", false)
                                    .put("slot", cleanSlot)
                                    .put("error", "Timed out waiting for Google sign-in. Please tap Connect Google again.")
                            )
                        } else {
                            emitOAuthResult(
                                JSONObject()
                                    .put("ok", false)
                                    .put("slot", cleanSlot)
                                    .put("error", e.message ?: "OAuth listener closed")
                            )
                        }
                    }
                } finally {
                    closeOAuthSocket(server)
                }
            }
        }

        @JavascriptInterface
        fun httpRequest(
            reqId: String,
            urlStr: String,
            method: String,
            headersJson: String,
            bodyStr: String
        ) {
            executor.execute {
                val result = JSONObject()
                try {
                    val headers = if (headersJson.isNotBlank()) JSONObject(headersJson) else JSONObject()
                    val (status, respBody) = executeHttpWithRedirects(urlStr, method, headers, bodyStr, 0)
                    result.put("ok", status in 200..299)
                    result.put("status", status)
                    result.put("body", respBody)
                } catch (e: Exception) {
                    result.put("ok", false)
                    result.put("status", 0)
                    result.put("error", e.message ?: e.javaClass.simpleName)
                    result.put("body", "")
                }

                val jsPayload = JSONObject.quote(result.toString())
                val jsId = JSONObject.quote(reqId)
                runOnUiThread {
                    webView?.evaluateJavascript(
                        "window.__nativeHttpCallback && window.__nativeHttpCallback($jsId, JSON.parse($jsPayload));",
                        null
                    )
                }
            }
        }

        @JavascriptInterface
        fun checkAppUpdate(silentIfCurrent: Boolean) {
            executor.execute {
                performUpdateCheck(silentIfCurrent)
            }
        }

        @JavascriptInterface
        fun requestNotificationPermission() {
            runOnUiThread {
                if (Build.VERSION.SDK_INT >= 33) {
                    if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                        requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQ_NOTIF_PERM)
                    }
                }
            }
        }

        @JavascriptInterface
        fun downloadAndInstallUpdate(apkUrl: String, tagName: String) {
            val cleanUrl = apkUrl.trim()
            if (!cleanUrl.startsWith("https://github.com/") &&
                !cleanUrl.startsWith("https://objects.githubusercontent.com/") &&
                !cleanUrl.startsWith("https://release-assets.githubusercontent.com/")
            ) {
                emitJsCallback(
                    "__onAppUpdateProgress",
                    JSONObject().put("phase", "error").put("error", "Untrusted update download URL blocked.")
                )
                return
            }
            if (updateDownloadInProgress) return
            updateDownloadInProgress = true
            executor.execute {
                try {
                    val dir = File(filesDir, "updates").apply { mkdirs() }
                    val tmpFile = File(dir, "ClipForge-Studio-update.tmp")
                    val outFile = File(dir, "ClipForge-Studio-update.apk")
                    if (tmpFile.exists()) tmpFile.delete()
                    emitJsCallback("__onAppUpdateProgress", JSONObject().put("phase", "downloading").put("pct", 0))
                    postUpdateNotification("Downloading ClipForge $tagName…", "Preparing download…", 0)
                    downloadApkWithRedirects(cleanUrl, tmpFile, tagName, 0)
                    if (tmpFile.length() < 100_000L) {
                        throw RuntimeException("Downloaded APK appears incomplete (${tmpFile.length()} bytes)")
                    }
                    if (outFile.exists()) outFile.delete()
                    if (!tmpFile.renameTo(outFile)) {
                        tmpFile.copyTo(outFile, overwrite = true)
                        tmpFile.delete()
                    }
                    postUpdateNotification("Update Ready: $tagName", "Tap to install ClipForge Studio $tagName", -1)
                    emitJsCallback("__onAppUpdateProgress", JSONObject().put("phase", "ready").put("pct", 100))
                    runOnUiThread {
                        if (packageManager.canRequestPackageInstalls()) {
                            pendingUpdateInstallReady = false
                            launchApkInstaller()
                        } else {
                            pendingUpdateInstallReady = true
                            activeSystemPicker = true
                            emitJsCallback("__onAppUpdateProgress", JSONObject().put("phase", "need_install_perm").put("pct", 100))
                            try {
                                val permIntent = Intent(
                                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                    Uri.parse("package:$packageName")
                                )
                                @Suppress("DEPRECATION")
                                startActivityForResult(permIntent, REQ_INSTALL_PERM)
                            } catch (e: Exception) {
                                activeSystemPicker = false
                                emitJsCallback("__onAppUpdateProgress", JSONObject().put("phase", "error").put("error", e.message ?: "Cannot open install settings"))
                            }
                        }
                    }
                } catch (e: Exception) {
                    postUpdateNotification("Update Download Failed", e.message ?: "Tap to retry inside app", -1)
                    emitJsCallback("__onAppUpdateProgress", JSONObject().put("phase", "error").put("error", e.message ?: "Download failed"))
                } finally {
                    updateDownloadInProgress = false
                }
            }
        }

        private fun emitOAuthResult(payload: JSONObject) {
            emitJsCallback("__onGoogleOAuthComplete", payload)
        }

        private fun sendHttpHtml(sock: java.net.Socket, status: Int, title: String, msg: String, returnToApp: Boolean = false) {
            val redirectSnippet = if (returnToApp) {
                """<p style="margin-top:18px"><a href="clipforge://oauth" style="display:inline-block;padding:12px 20px;background:#FF8B33;color:#2A1A12;border-radius:10px;text-decoration:none;font-weight:700">Return to ClipForge Studio →</a></p><script>window.location.replace('clipforge://oauth');setTimeout(function(){window.location.href='clipforge://oauth';},250);</script>"""
            } else ""
            val html = """<!doctype html><html><body style="background:#1E1612;color:#F4EEEA;font-family:sans-serif;max-width:460px;margin:48px auto;padding:24px;border:1px solid #3A2E27;border-radius:16px"><h2>$title</h2><p style="color:#A99A91">$msg</p>$redirectSnippet</body></html>"""
            val bodyBytes = html.toByteArray(StandardCharsets.UTF_8)
            val statusTxt = if (status == 200) "OK" else "Error"
            val resp = "HTTP/1.1 $status $statusTxt\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: ${bodyBytes.size}\r\nConnection: close\r\n\r\n"
            val os = sock.getOutputStream()
            os.write(resp.toByteArray(StandardCharsets.UTF_8))
            os.write(bodyBytes)
            os.flush()
        }

        private fun closeClientSocketCleanly(sock: java.net.Socket) {
            try { sock.shutdownOutput() } catch (_: Exception) {}
            try { Thread.sleep(60) } catch (_: InterruptedException) {}
            try { sock.close() } catch (_: Exception) {}
        }

        private fun escapeHtml(s: String): String {
            return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;")
        }
    }

    private fun parseQueryParams(query: String): Map<String, String> {
        val map = mutableMapOf<String, String>()
        if (query.isBlank()) return map
        for (pair in query.split("&")) {
            val idx = pair.indexOf('=')
            if (idx > 0) {
                val k = URLDecoder.decode(pair.substring(0, idx), "UTF-8")
                val v = URLDecoder.decode(pair.substring(idx + 1), "UTF-8")
                map[k] = v
            }
        }
        return map
    }

    private fun completePendingTokenExchange(pending: PendingOAuth, code: String) {
        pendingOAuth = null
        emitJsCallback(
            "__onGoogleOAuthProgress",
            JSONObject().put("slot", pending.slot).put("stage", "Exchanging Google token…")
        )
        try { Thread.sleep(100) } catch (_: InterruptedException) {}
        val result = exchangeGoogleCode(
            pending.clientId,
            pending.clientSecret,
            pending.redirectUri,
            code,
            pending.codeVerifier
        )
        result.put("slot", pending.slot)
        result.put("clientId", pending.clientId)
        result.put("clientSecret", pending.clientSecret)
        emitJsCallback("__onGoogleOAuthComplete", result)
        bringAppToFront()
    }

    private fun finishOAuthCodeManual(rawUrl: String) {
        executor.execute {
            val pending = pendingOAuth
            if (pending == null) {
                emitJsCallback(
                    "__onGoogleOAuthComplete",
                    JSONObject().put("ok", false).put("error", "No active Google sign-in session. Tap Connect Google first.")
                )
                return@execute
            }
            val qIdx = rawUrl.indexOf('?')
            val queryStr = if (qIdx >= 0) rawUrl.substring(qIdx + 1) else rawUrl
            val params = parseQueryParams(queryStr)
            val err = params["error"]
            val code = params["code"] ?: ""
            val state = params["state"] ?: ""
            if (!err.isNullOrEmpty()) {
                pendingOAuth = null
                closeOAuthSocket()
                emitJsCallback(
                    "__onGoogleOAuthComplete",
                    JSONObject().put("ok", false).put("slot", pending.slot).put("error", err)
                )
                return@execute
            }
            if (code.isEmpty() || (state.isNotEmpty() && state != pending.expectedState)) {
                emitJsCallback(
                    "__onGoogleOAuthComplete",
                    JSONObject().put("ok", false).put("error", "Missing or invalid callback code/state in pasted URL.")
                )
                return@execute
            }
            closeOAuthSocket()
            completePendingTokenExchange(pending, code)
        }
    }

    private fun exchangeGoogleCode(
        clientId: String,
        clientSecret: String,
        redirectUri: String,
        code: String,
        codeVerifier: String
    ): JSONObject {
        val formPairs = mutableListOf(
            "code" to code,
            "client_id" to clientId,
            "redirect_uri" to redirectUri,
            "grant_type" to "authorization_code",
            "code_verifier" to codeVerifier
        )
        if (clientSecret.isNotEmpty()) formPairs.add("client_secret" to clientSecret)
        val formBody = formPairs.joinToString("&") { (k, v) ->
            "${URLEncoder.encode(k, "UTF-8")}=${URLEncoder.encode(v, "UTF-8")}"
        }
        val headers = JSONObject().put("Content-Type", "application/x-www-form-urlencoded")
        val (tokCode, tokBody) = executeHttpWithRedirects(
            "https://oauth2.googleapis.com/token",
            "POST",
            headers,
            formBody,
            0
        )
        val tokJson = try { JSONObject(tokBody) } catch (_: Exception) { JSONObject() }
        if (tokCode !in 200..299 || !tokJson.has("access_token")) {
            val err = tokJson.optString("error_description", tokJson.optString("error", "HTTP $tokCode"))
            return JSONObject().put("ok", false).put("error", err)
        }

        val accessToken = tokJson.getString("access_token")
        val refreshToken = tokJson.optString("refresh_token", "")
        val expiresIn = tokJson.optLong("expires_in", 3600L)

        val authHeaders = JSONObject().put("Authorization", "Bearer $accessToken")
        val (uCode, uBody) = executeHttpWithRedirects(
            "https://www.googleapis.com/oauth2/v2/userinfo",
            "GET",
            authHeaders,
            "",
            0
        )
        val userObj = if (uCode in 200..299) {
            try { JSONObject(uBody) } catch (_: Exception) { JSONObject() }
        } else {
            JSONObject()
        }

        val channelsArr = JSONArray()
        val (chCode, chBody) = executeHttpWithRedirects(
            "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true",
            "GET",
            authHeaders,
            "",
            0
        )
        var channelError = ""
        if (chCode in 200..299) {
            val items = try { JSONObject(chBody).optJSONArray("items") } catch (_: Exception) { null }
            if (items != null) {
                for (i in 0 until items.length()) {
                    val it = items.getJSONObject(i)
                    val snip = it.optJSONObject("snippet") ?: JSONObject()
                    val stats = it.optJSONObject("statistics") ?: JSONObject()
                    channelsArr.put(
                        JSONObject()
                            .put("id", it.optString("id", ""))
                            .put("title", snip.optString("title", "YouTube Channel"))
                            .put("customUrl", snip.optString("customUrl", ""))
                            .put("thumb", snip.optJSONObject("thumbnails")?.optJSONObject("default")?.optString("url", "") ?: "")
                            .put("subs", stats.optString("subscriberCount", "0"))
                            .put("views", stats.optString("viewCount", "0"))
                            .put("videos", stats.optString("videoCount", "0"))
                    )
                }
            }
        } else {
            val errObj = try { JSONObject(chBody).optJSONObject("error") } catch (_: Exception) { null }
            channelError = errObj?.optString("message", "")?.ifBlank { "YouTube API HTTP $chCode" } ?: "YouTube API HTTP $chCode"
        }

        return JSONObject()
            .put("ok", true)
            .put("accessToken", accessToken)
            .put("refreshToken", refreshToken)
            .put("expiresIn", expiresIn)
            .put("user", userObj)
            .put("channels", channelsArr)
            .put("channelError", channelError)
    }

    private fun installedVersionName(): String {
        return try {
            @Suppress("DEPRECATION")
            packageManager.getPackageInfo(packageName, 0).versionName ?: "3.1.0"
        } catch (_: Exception) {
            "3.1.0"
        }
    }

    private fun compareSemver(a: String, b: String): Int {
        fun parts(s: String): List<Int> {
            return s.trim().removePrefix("v").removePrefix("V")
                .split("-", limit = 2)[0]
                .split(".")
                .map { it.toIntOrNull() ?: 0 }
        }
        val pa = parts(a)
        val pb = parts(b)
        val n = maxOf(pa.size, pb.size)
        for (i in 0 until n) {
            val va = pa.getOrElse(i) { 0 }
            val vb = pb.getOrElse(i) { 0 }
            if (va != vb) return va.compareTo(vb)
        }
        return 0
    }

    private fun performUpdateCheck(silentIfCurrent: Boolean) {
        try {
            val headers = JSONObject().put("Accept", "application/vnd.github+json")
            val (code, body) = executeHttpWithRedirects(LATEST_RELEASE_API, "GET", headers, "", 0)
            if (code !in 200..299) {
                if (!silentIfCurrent) {
                    emitJsCallback("__onAppUpdateStatus", JSONObject().put("ok", false).put("error", "GitHub HTTP $code"))
                }
                return
            }
            val rel = JSONObject(body)
            val latestTag = rel.optString("tag_name", "")
            val currentVer = installedVersionName()
            val assets = rel.optJSONArray("assets") ?: JSONArray()
            var apkUrl = ""
            var apkSize = 0L
            for (i in 0 until assets.length()) {
                val a = assets.optJSONObject(i) ?: continue
                val nm = a.optString("name", "")
                if (nm.endsWith(".apk", ignoreCase = true)) {
                    apkUrl = a.optString("browser_download_url", "")
                    apkSize = a.optLong("size", 0L)
                    break
                }
            }
            val hasUpdate = latestTag.isNotEmpty() && apkUrl.isNotEmpty() && compareSemver(latestTag, currentVer) > 0
            val payload = JSONObject()
                .put("ok", true)
                .put("hasUpdate", hasUpdate)
                .put("latestTag", latestTag)
                .put("latestVersion", latestTag.removePrefix("v").removePrefix("V"))
                .put("currentVersion", currentVer)
                .put("notes", rel.optString("body", ""))
                .put("apkUrl", apkUrl)
                .put("apkSize", apkSize)
                .put("htmlUrl", rel.optString("html_url", ""))

            if (hasUpdate) {
                postUpdateNotification(
                    "ClipForge Update Available: $latestTag",
                    "Tap to download & install the newest ClipForge Studio update.",
                    -1
                )
            }
            if (hasUpdate || !silentIfCurrent) {
                emitJsCallback("__onAppUpdateStatus", payload)
            }
        } catch (e: Exception) {
            if (!silentIfCurrent) {
                emitJsCallback("__onAppUpdateStatus", JSONObject().put("ok", false).put("error", e.message ?: "Update check failed"))
            }
        }
    }

    private fun downloadApkWithRedirects(urlStr: String, outFile: File, tagName: String, depth: Int) {
        if (depth > 6) throw RuntimeException("Too many download redirects")
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 15000
            readTimeout = 30000
            instanceFollowRedirects = false
            setRequestProperty("User-Agent", "ClipForgeStudio-Android/${installedVersionName()}")
        }
        val code = conn.responseCode
        if (code in 300..399) {
            val loc = conn.getHeaderField("Location")
            conn.disconnect()
            if (loc.isNullOrBlank()) throw RuntimeException("Empty redirect during download")
            downloadApkWithRedirects(URL(URL(urlStr), loc).toString(), outFile, tagName, depth + 1)
            return
        }
        if (code !in 200..299) {
            conn.disconnect()
            throw RuntimeException("Download failed (HTTP $code)")
        }
        val total = conn.contentLengthLong
        val buf = ByteArray(16384)
        var loaded = 0L
        var lastPct = -1
        conn.inputStream.use { input ->
            FileOutputStream(outFile).use { fos ->
                while (true) {
                    val n = input.read(buf)
                    if (n <= 0) break
                    fos.write(buf, 0, n)
                    loaded += n
                    val pct = if (total > 0) ((loaded * 100L) / total).toInt().coerceIn(0, 99) else 0
                    if (pct >= lastPct + 5) {
                        lastPct = pct
                        postUpdateNotification("Downloading ClipForge $tagName…", "$pct% downloaded", pct)
                        emitJsCallback(
                            "__onAppUpdateProgress",
                            JSONObject().put("phase", "downloading").put("pct", pct).put("loaded", loaded).put("total", total)
                        )
                    }
                }
                fos.flush()
            }
        }
        conn.disconnect()
    }

    private fun postUpdateNotification(title: String, message: String, progressPct: Int) {
        try {
            if (Build.VERSION.SDK_INT >= 33 &&
                checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
            ) {
                return
            }
            val mgr = getSystemService(NotificationManager::class.java) ?: return
            if (mgr.getNotificationChannel(UPDATE_CHANNEL_ID) == null) {
                val ch = NotificationChannel(
                    UPDATE_CHANNEL_ID,
                    "ClipForge App Updates",
                    NotificationManager.IMPORTANCE_DEFAULT
                ).apply {
                    description = "Notifies when a new ClipForge Studio APK update is ready."
                }
                mgr.createNotificationChannel(ch)
            }
            val tapIntent = Intent(this, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
                putExtra("extra_action", "open_update")
            }
            val pi = PendingIntent.getActivity(
                this,
                UPDATE_NOTIF_ID,
                tapIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val builder = Notification.Builder(this, UPDATE_CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(message)
                .setContentIntent(pi)
                .setOnlyAlertOnce(true)
                .setAutoCancel(progressPct < 0)
            if (progressPct in 0..99) {
                builder.setProgress(100, progressPct, false)
                builder.setOngoing(true)
            } else {
                builder.setProgress(0, 0, false)
                builder.setOngoing(false)
            }
            mgr.notify(UPDATE_NOTIF_ID, builder.build())
        } catch (_: Throwable) {}
    }

    private fun launchApkInstaller() {
        try {
            val contentUri = Uri.parse("content://${packageName}.apkprovider/updates/ClipForge-Studio-update.apk")
            val installIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(contentUri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startActivity(installIntent)
        } catch (e: Exception) {
            emitJsCallback(
                "__onAppUpdateProgress",
                JSONObject().put("phase", "error").put("error", e.message ?: "Could not open Android installer")
            )
        }
    }

    private fun executeHttpWithRedirects(
        urlStr: String,
        method: String,
        headers: JSONObject,
        bodyStr: String,
        depth: Int
    ): Pair<Int, String> {
        if (depth > 5) throw RuntimeException("Too many redirects")
        val url = URL(urlStr)
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = method.uppercase()
            connectTimeout = 10000
            readTimeout = 15000
            instanceFollowRedirects = false
            setRequestProperty("User-Agent", "ClipForgeStudio-Android/2.3.1")
            val keys = headers.keys()
            while (keys.hasNext()) {
                val k = keys.next()
                setRequestProperty(k, headers.optString(k, ""))
            }
        }

        if (bodyStr.isNotEmpty() && method.uppercase() in listOf("POST", "PUT", "PATCH")) {
            conn.doOutput = true
            conn.outputStream.use { os -> os.write(bodyStr.toByteArray(StandardCharsets.UTF_8)) }
        }

        val code = conn.responseCode
        if (code in 300..399) {
            val loc = conn.getHeaderField("Location")
            conn.disconnect()
            if (!loc.isNullOrBlank()) {
                val nextUrl = URL(url, loc)
                val nextHeaders = JSONObject(headers.toString())
                if (!nextUrl.host.equals(url.host, ignoreCase = true)) {
                    nextHeaders.remove("Authorization")
                }
                return executeHttpWithRedirects(nextUrl.toString(), "GET", nextHeaders, "", depth + 1)
            }
        }

        val stream: InputStream? = if (code >= 400) conn.errorStream else conn.inputStream
        val text = if (stream != null) readStreamTail(stream, 350_000) else ""
        conn.disconnect()
        return Pair(code, text)
    }

    private fun readStreamTail(stream: InputStream, maxBytes: Int): String {
        val buf = ByteArray(8192)
        val out = ByteArrayOutputStream()
        stream.use {
            while (true) {
                val n = it.read(buf)
                if (n <= 0) break
                out.write(buf, 0, n)
                if (out.size() > maxBytes * 2) {
                    val raw = out.toByteArray()
                    out.reset()
                    out.write(raw, raw.size - maxBytes, maxBytes)
                }
            }
        }
        val finalBytes = out.toByteArray()
        return if (finalBytes.size > maxBytes) {
            String(finalBytes, finalBytes.size - maxBytes, maxBytes, StandardCharsets.UTF_8)
        } else {
            String(finalBytes, StandardCharsets.UTF_8)
        }
    }
}
