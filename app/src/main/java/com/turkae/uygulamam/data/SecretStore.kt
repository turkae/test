package com.turkae.uygulamam.data

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.withContext
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Hassas değerler (API anahtarı) için Android Keystore destekli AES-256-GCM şifreleme.
 * Anahtar cihazdan dışarı çıkarılamaz; şifreli metin yalnızca bu uygulamanın özel alanında durur.
 */
class SecretStore(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences("nexus_secure", Context.MODE_PRIVATE)

    private val _hasAnthropicKey = MutableStateFlow(prefs.contains(ANTHROPIC_KEY))
    val hasAnthropicKey: StateFlow<Boolean> = _hasAnthropicKey
    private val _hasGeminiKey = MutableStateFlow(prefs.contains(GEMINI_KEY))
    val hasGeminiKey: StateFlow<Boolean> = _hasGeminiKey

    private fun flag(name: String, present: Boolean) {
        when (name) {
            ANTHROPIC_KEY -> _hasAnthropicKey.value = present
            GEMINI_KEY -> _hasGeminiKey.value = present
        }
    }

    private fun secretKey(): SecretKey {
        val ks = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
        (ks.getEntry(ALIAS, null) as? KeyStore.SecretKeyEntry)?.let { return it.secretKey }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
        generator.init(
            KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build(),
        )
        return generator.generateKey()
    }

    suspend fun put(name: String, value: String?) = withContext(Dispatchers.IO) {
        if (value.isNullOrBlank()) {
            prefs.edit().remove(name).apply()
        } else {
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.ENCRYPT_MODE, secretKey())
            val encrypted = cipher.doFinal(value.toByteArray(Charsets.UTF_8))
            val packed = Base64.encodeToString(cipher.iv, Base64.NO_WRAP) + ":" + Base64.encodeToString(encrypted, Base64.NO_WRAP)
            prefs.edit().putString(name, packed).apply()
        }
        flag(name, !value.isNullOrBlank())
    }

    /** Çözülemeyen değer (ör. Keystore sıfırlandıysa) silinir ve null döner. */
    suspend fun get(name: String): String? = withContext(Dispatchers.IO) {
        val packed = prefs.getString(name, null) ?: return@withContext null
        try {
            val (iv, data) = packed.split(':', limit = 2).let { Base64.decode(it[0], Base64.NO_WRAP) to Base64.decode(it[1], Base64.NO_WRAP) }
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, secretKey(), GCMParameterSpec(128, iv))
            String(cipher.doFinal(data), Charsets.UTF_8)
        } catch (e: Exception) {
            prefs.edit().remove(name).apply()
            flag(name, false)
            null
        }
    }

    companion object {
        const val ANTHROPIC_KEY = "anthropic_api_key"
        const val GEMINI_KEY = "gemini_api_key"
        private const val ANDROID_KEYSTORE = "AndroidKeyStore"
        private const val ALIAS = "nexus_secret_key_v1"
        private const val TRANSFORMATION = "AES/GCM/NoPadding"
    }
}
