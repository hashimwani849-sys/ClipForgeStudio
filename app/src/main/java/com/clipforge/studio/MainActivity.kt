package com.clipforge.studio

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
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
import java.io.InputStream
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.ServerSocket
import java.net.URL
import java.net.URLDecoder
import java.net.URLEncoder
import java.nio.charset.StandardCharsets
import java.security.KeyFactory
import java.security.KeyStore
import java.security.MessageDigest
import java.security.SecureRandom
import java.security.Signature
import java.security.spec.X509EncodedKeySpec
import java.util.concurrent.Executors
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec

class MainActivity : Activity() {

    private var webView: WebView? = null
    private val executor = Executors.newCachedThreadPool()

    @Volatile
    private var activeOAuthSocket: ServerSocket? = null

    @Volatile
    private var unlockedUid: String? = null

    @Volatile
    private var unlockedHasPin: Boolean = false

    @Volatile
    private var backgroundedAtMs: Long = 0L

    @Volatile
    private var failedPinAttempts: Int = 0

    @Volatile
    private var lockCooldownUntilMs: Long = 0L

    companion object {
        private const val KEY_ALIAS = "clipforge_master_aes_v1"
        private const val PREF_INDEX = "clipforge_profile_index_v2"
        private const val PREF_VAULTS = "clipforge_encrypted_vaults_v2"
        private const val PREF_LICENSE = "clipforge_license_v1"
        private const val AUTO_LOCK_MS = 180_000L
        private const val PBKDF2_ITERATIONS = 100_000
        private const val APP_HOST = "clipforge.local"
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        try {
            val root = FrameLayout(this)
            root.setBackgroundColor(Color.parseColor("#07090E"))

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
            wv.setBackgroundColor(Color.parseColor("#07090E"))
            wv.overScrollMode = View.OVER_SCROLL_NEVER

            val ws = wv.settings
            ws.javaScriptEnabled = true
            ws.domStorageEnabled = false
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
                            WebResourceResponse(mime, "UTF-8", stream)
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
                    window.statusBarColor = Color.parseColor("#07090E")
                    window.navigationBarColor = Color.parseColor("#07090E")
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
            revalidateDodoInBackground()
        } catch (t: Throwable) {
            showCrashFallback(t)
        }
    }

    private fun showCrashFallback(t: Throwable) {
        try {
            val scroll = ScrollView(this)
            scroll.setBackgroundColor(Color.parseColor("#07090E"))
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
        if (unlockedUid != null && unlockedHasPin && activeOAuthSocket == null) {
            backgroundedAtMs = System.currentTimeMillis()
        }
    }

    override fun onResume() {
        super.onResume()
        val pausedAt = backgroundedAtMs
        backgroundedAtMs = 0L
        if (pausedAt > 0L && unlockedUid != null && unlockedHasPin && activeOAuthSocket == null) {
            if (System.currentTimeMillis() - pausedAt > AUTO_LOCK_MS) {
                unlockedUid = null
                unlockedHasPin = false
                webView?.evaluateJavascript("window.__onSessionAutoLocked && window.__onSessionAutoLocked();", null)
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
        closeOAuthSocket()
        executor.shutdownNow()
        webView?.destroy()
        webView = null
        super.onDestroy()
    }

    private fun closeOAuthSocket() {
        try { activeOAuthSocket?.close() } catch (_: Exception) {}
        activeOAuthSocket = null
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

    // ---- Hardware-Encrypted Pro License / Billing Verification ----
    private fun readLicenseObj(): JSONObject {
        return try {
            val enc = getSharedPreferences(PREF_LICENSE, Context.MODE_PRIVATE).getString("lic", "") ?: ""
            if (enc.isEmpty()) JSONObject() else JSONObject(decryptString(enc))
        } catch (_: Throwable) {
            JSONObject()
        }
    }

    private fun saveLicenseObj(obj: JSONObject) {
        getSharedPreferences(PREF_LICENSE, Context.MODE_PRIVATE)
            .edit()
            .putString("lic", encryptString(obj.toString()))
            .apply()
    }

    private fun isProActive(): Boolean {
        val lic = readLicenseObj()
        return lic.optString("tier", "free") == "pro"
    }

    private fun verifySignedProCert(certStr: String): JSONObject? {
        return try {
            val parts = certStr.trim().split(".")
            if (parts.size != 3 || parts[0] != "CFPRO") return null
            val payloadB64 = parts[1]
            val sigBytes = Base64.decode(parts[2], Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
            val pubBytes = Base64.decode(BillingConfig.OWNER_PUBLIC_KEY_B64, Base64.DEFAULT)
            val pubKey = KeyFactory.getInstance("EC").generatePublic(X509EncodedKeySpec(pubBytes))
            val verifier = Signature.getInstance("SHA256withECDSA")
            verifier.initVerify(pubKey)
            verifier.update(payloadB64.toByteArray(StandardCharsets.US_ASCII))
            if (!verifier.verify(sigBytes)) return null

            val payloadJson = String(
                Base64.decode(payloadB64, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING),
                StandardCharsets.UTF_8
            )
            val obj = JSONObject(payloadJson)
            if (obj.optString("tier", "") == "pro") obj else null
        } catch (_: Throwable) {
            null
        }
    }

    private fun revalidateDodoInBackground() {
        val lic = readLicenseObj()
        if (lic.optString("tier") != "pro" || lic.optString("source") != "dodo") return
        val lastCheck = lic.optLong("verifiedAtMs", 0L)
        if (System.currentTimeMillis() - lastCheck < 86_400_000L) return
        val key = lic.optString("licenseKey", "")
        if (key.isEmpty()) return

        executor.execute {
            try {
                val headers = JSONObject().put("Content-Type", "application/json")
                val body = JSONObject().put("license_key", key).toString()
                val (code, resp) = executeHttpWithRedirects(
                    "https://live.dodopayments.com/licenses/validate",
                    "POST",
                    headers,
                    body,
                    0
                )
                if (code in 200..299) {
                    val json = JSONObject(resp)
                    if (json.optBoolean("valid", false)) {
                        lic.put("verifiedAtMs", System.currentTimeMillis())
                        saveLicenseObj(lic)
                    } else {
                        saveLicenseObj(JSONObject().put("tier", "free"))
                    }
                }
            } catch (_: Throwable) {}
        }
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
    }

    inner class ClipForgeBridge {

        @JavascriptInterface
        fun getAppInfo(): String {
            return JSONObject()
                .put("name", "ClipForge Studio")
                .put("version", "1.4.0")
                .put("package", packageName)
                .put("encryption", "Keystore-AES256 + PBKDF2 + Libsodium")
                .toString()
        }

        @JavascriptInterface
        fun getBillingInfo(): String {
            val lic = readLicenseObj()
            return JSONObject()
                .put("isPro", lic.optString("tier", "free") == "pro")
                .put("plan", lic.optString("plan", "free"))
                .put("source", lic.optString("source", ""))
                .put("priceDisplay", BillingConfig.PRO_PRICE_DISPLAY)
                .put("hasCheckoutUrl", BillingConfig.PRO_CHECKOUT_URL.isNotBlank())
                .put("checkoutUrl", BillingConfig.PRO_CHECKOUT_URL)
                .toString()
        }

        @JavascriptInterface
        fun activateProLicense(reqId: String, rawKey: String) {
            executor.execute {
                val out = JSONObject()
                try {
                    val key = rawKey.trim()
                    if (key.isEmpty()) throw RuntimeException("Enter a license key first.")

                    // 1) Try ECDSA P-256 signed Pro certificate (CFPRO...)
                    if (key.startsWith("CFPRO.")) {
                        val cert = verifySignedProCert(key)
                            ?: throw RuntimeException("Invalid or tampered Pro certificate signature.")
                        val licObj = JSONObject()
                            .put("tier", "pro")
                            .put("plan", cert.optString("plan", "lifetime_pro"))
                            .put("source", "signed")
                            .put("licenseKey", key.take(24) + "...")
                            .put("verifiedAtMs", System.currentTimeMillis())
                        saveLicenseObj(licObj)
                        out.put("ok", true)
                        out.put("plan", licObj.optString("plan"))
                    } else {
                        // 2) Verify against live Dodo Payments Public License API
                        val headers = JSONObject().put("Content-Type", "application/json")
                        val valBody = JSONObject().put("license_key", key).toString()
                        val (vCode, vResp) = executeHttpWithRedirects(
                            "https://live.dodopayments.com/licenses/validate",
                            "POST",
                            headers,
                            valBody,
                            0
                        )
                        val vJson = try { JSONObject(vResp) } catch (_: Exception) { JSONObject() }
                        if (vCode !in 200..299 || !vJson.optBoolean("valid", false)) {
                            val err = vJson.optString("message", vJson.optString("error", "License key not valid (HTTP $vCode)"))
                            throw RuntimeException(err)
                        }
                        if (BillingConfig.DODO_PRODUCT_ID.isNotBlank()) {
                            val pid = vJson.optString("product_id", "")
                            if (pid.isNotBlank() && pid != BillingConfig.DODO_PRODUCT_ID) {
                                throw RuntimeException("License key belongs to a different product.")
                            }
                        }

                        // Record device activation instance cleanly
                        val devId = Settings.Secure.getString(contentResolver, Settings.Secure.ANDROID_ID) ?: "android"
                        val actBody = JSONObject()
                            .put("license_key", key)
                            .put("name", "ClipForge-${devId.take(8)}")
                            .toString()
                        executeHttpWithRedirects(
                            "https://live.dodopayments.com/licenses/activate",
                            "POST",
                            headers,
                            actBody,
                            0
                        )

                        val licObj = JSONObject()
                            .put("tier", "pro")
                            .put("plan", "dodo_lifetime")
                            .put("source", "dodo")
                            .put("licenseKey", key)
                            .put("verifiedAtMs", System.currentTimeMillis())
                        saveLicenseObj(licObj)
                        out.put("ok", true)
                        out.put("plan", "dodo_lifetime")
                    }
                } catch (e: Throwable) {
                    out.put("ok", false)
                    out.put("error", e.message ?: "Activation failed")
                }

                val jsPayload = JSONObject.quote(out.toString())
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
        fun deactivateProLicense() {
            saveLicenseObj(JSONObject().put("tier", "free"))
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
                        .put("accent", p.optString("accent", "violet"))
                        .put("layoutMode", p.optString("layoutMode", "youtube"))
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

                // Native Pro enforcement: Free tier allows 1 account only
                if (existingObj == null && arr.length() >= 1 && !isProActive()) {
                    return JSONObject()
                        .put("ok", false)
                        .put("code", "PRO_REQUIRED")
                        .put("error", "Free tier supports 1 account. Upgrade to ClipForge Pro for unlimited accounts.")
                        .toString()
                }

                if (existingObj != null && existingObj.optBoolean("hasPin", false) && unlockedUid != uid) {
                    return JSONObject().put("ok", false).put("error", "Profile is locked").toString()
                }

                val requestedLayout = meta.optString("layoutMode", "youtube")
                val requestedAccent = meta.optString("accent", "violet")
                val effectiveLayout = if (!isProActive() && requestedLayout == "dual") "youtube" else requestedLayout
                val effectiveAccent = if (!isProActive()) "violet" else requestedAccent

                val entry = existingObj ?: JSONObject()
                entry.put("uid", uid)
                entry.put("name", meta.optString("name", "Creator"))
                entry.put("email", meta.optString("email", ""))
                entry.put("avatarUrl", meta.optString("avatarUrl", ""))
                entry.put("accent", effectiveAccent)
                entry.put("layoutMode", effectiveLayout)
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

                val encVault = encryptString(vaultJson)
                getSharedPreferences(PREF_VAULTS, Context.MODE_PRIVATE)
                    .edit()
                    .putString("vault_$uid", encVault)
                    .apply()

                getSharedPreferences(PREF_INDEX, Context.MODE_PRIVATE)
                    .edit()
                    .putString("last_uid", uid)
                    .apply()

                unlockedUid = uid
                unlockedHasPin = entry.optBoolean("hasPin", false)
                JSONObject()
                    .put("ok", true)
                    .put("hasPin", unlockedHasPin)
                    .put("layoutMode", effectiveLayout)
                    .put("accent", effectiveAccent)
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
                val vault = if (enc.isNotEmpty()) JSONObject(decryptString(enc)) else JSONObject()

                unlockedUid = uid
                unlockedHasPin = meta.optBoolean("hasPin", false)
                getSharedPreferences(PREF_INDEX, Context.MODE_PRIVATE)
                    .edit()
                    .putString("last_uid", uid)
                    .apply()

                JSONObject()
                    .put("ok", true)
                    .put("hasPin", unlockedHasPin)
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
            backgroundedAtMs = 0L
            runOnUiThread { webView?.clearFormData() }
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
                    .apply()
                if (unlockedUid == uid) {
                    unlockedUid = null
                    unlockedHasPin = false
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
                    if (!isProActive()) {
                        throw RuntimeException("1-Tap Libsodium Secret Sync requires ClipForge Pro.")
                    }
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
        fun cancelGoogleLogin() {
            closeOAuthSocket()
        }

        @JavascriptInterface
        fun startGoogleLogin(clientId: String, clientSecret: String, port: Int) {
            executor.execute {
                closeOAuthSocket()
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
                    "prompt" to "consent select_account",
                    "code_challenge" to codeChallenge,
                    "code_challenge_method" to "S256",
                    "state" to expectedState
                ).joinToString("&") { (k, v) ->
                    "${URLEncoder.encode(k, "UTF-8")}=${URLEncoder.encode(v, "UTF-8")}"
                }

                try {
                    val server = ServerSocket(usePort, 4, InetAddress.getByName("127.0.0.1"))
                    server.soTimeout = 180_000
                    activeOAuthSocket = server

                    runOnUiThread { openExternalUrl(authUrl) }

                    var handled = false
                    while (!handled && !server.isClosed) {
                        val sock = server.accept()
                        try {
                            val reader = BufferedReader(InputStreamReader(sock.getInputStream(), StandardCharsets.UTF_8))
                            val reqLine = reader.readLine() ?: ""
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
                                continue
                            }

                            val params = parseQueryParams(queryStr)
                            val err = params["error"]
                            if (!err.isNullOrEmpty()) {
                                handled = true
                                sendHttpHtml(sock, 400, "Google Login Cancelled", "Error: ${escapeHtml(err)}. Return to ClipForge Studio.")
                                emitOAuthResult(JSONObject().put("ok", false).put("error", err))
                                break
                            }

                            val code = params["code"] ?: ""
                            val state = params["state"] ?: ""
                            if (code.isEmpty() || state != expectedState) {
                                sendHttpHtml(sock, 400, "Invalid OAuth State", "Please try signing in again from ClipForge Studio.")
                                continue
                            }

                            handled = true
                            val result = exchangeGoogleCode(
                                clientId.trim(),
                                clientSecret.trim(),
                                redirectUri,
                                code,
                                codeVerifier
                            )
                            if (result.optBoolean("ok", false)) {
                                val uName = result.optJSONObject("user")?.optString("name", "Creator") ?: "Creator"
                                sendHttpHtml(
                                    sock,
                                    200,
                                    "Connected: ${escapeHtml(uName)}",
                                    "Encrypted session updated. Returning to <b>ClipForge Studio</b>."
                                )
                            } else {
                                val msg = result.optString("error", "Token exchange failed")
                                sendHttpHtml(sock, 500, "Google Login Failed", escapeHtml(msg))
                            }
                            emitOAuthResult(result)
                            bringAppToFront()
                        } finally {
                            try { sock.close() } catch (_: Exception) {}
                        }
                    }
                } catch (e: Exception) {
                    emitOAuthResult(JSONObject().put("ok", false).put("error", e.message ?: "OAuth listener closed"))
                } finally {
                    closeOAuthSocket()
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

        private fun emitOAuthResult(payload: JSONObject) {
            val quoted = JSONObject.quote(payload.toString())
            runOnUiThread {
                webView?.evaluateJavascript(
                    "window.__onGoogleOAuthComplete && window.__onGoogleOAuthComplete(JSON.parse($quoted));",
                    null
                )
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
            }

            return JSONObject()
                .put("ok", true)
                .put("accessToken", accessToken)
                .put("refreshToken", refreshToken)
                .put("expiresIn", expiresIn)
                .put("user", userObj)
                .put("channels", channelsArr)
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

        private fun sendHttpHtml(sock: java.net.Socket, status: Int, title: String, msg: String) {
            val html = """<!doctype html><html><body style="background:#07090E;color:#F2F5FA;font-family:sans-serif;max-width:460px;margin:48px auto;padding:24px;border:1px solid #232A3E;border-radius:16px"><h2>$title</h2><p style="color:#94A3B8">$msg</p></body></html>"""
            val bodyBytes = html.toByteArray(StandardCharsets.UTF_8)
            val statusTxt = if (status == 200) "OK" else "Error"
            val resp = "HTTP/1.1 $status $statusTxt\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: ${bodyBytes.size}\r\nConnection: close\r\n\r\n"
            val os = sock.getOutputStream()
            os.write(resp.toByteArray(StandardCharsets.UTF_8))
            os.write(bodyBytes)
            os.flush()
        }

        private fun escapeHtml(s: String): String {
            return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;")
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
                connectTimeout = 15000
                readTimeout = 25000
                instanceFollowRedirects = false
                setRequestProperty("User-Agent", "ClipForgeStudio-Android/1.4.0")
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
}
