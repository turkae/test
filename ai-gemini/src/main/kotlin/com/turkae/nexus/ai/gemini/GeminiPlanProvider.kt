package com.turkae.nexus.ai.gemini

import com.turkae.nexus.core.ai.AiPlanPrompt
import com.turkae.nexus.core.ai.AiPlanProvider
import com.turkae.nexus.core.ai.AiPlanRequest
import com.turkae.nexus.core.ai.AiPlanResult
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

/** HTTP katmanı; testlerde sahte bir uygulama verilir. */
fun interface GeminiTransport {
    /** [body] null ise GET yapılır. Dönen: HTTP durum kodu ve yanıt gövdesi. */
    fun send(url: String, apiKey: String, body: String?): Pair<Int, String>
}

object HttpGeminiTransport : GeminiTransport {
    override fun send(url: String, apiKey: String, body: String?): Pair<Int, String> {
        val conn = URL(url).openConnection() as HttpURLConnection
        try {
            conn.connectTimeout = 20_000
            conn.readTimeout = 90_000
            // Anahtar URL'de değil başlıkta gönderilir (kayıtlara/geçmişe düşmesin).
            conn.setRequestProperty("x-goog-api-key", apiKey)
            conn.setRequestProperty("Accept", "application/json")
            if (body != null) {
                conn.requestMethod = "POST"
                conn.doOutput = true
                conn.setRequestProperty("Content-Type", "application/json; charset=utf-8")
                conn.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
            }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            return code to text
        } finally {
            conn.disconnect()
        }
    }
}

/**
 * Google Gemini API ile komut planlama. Anahtar uygulamaya gömülmez; kullanıcının
 * Keystore ile şifrelenmiş anahtarı her çağrıda [apiKeyProvider] ile okunur.
 * Plan biçimi ve doğrulaması Claude sağlayıcısıyla aynıdır ([AiPlanPrompt]).
 */
class GeminiPlanProvider(
    private val apiKeyProvider: suspend () -> String?,
    private val model: String = DEFAULT_MODEL,
    private val transport: GeminiTransport = HttpGeminiTransport,
    /** Model bulunamayıp otomatik olarak başka bir modele geçildiğinde çağrılır (ayarlara kaydetmek için). */
    private val onModelResolved: suspend (String) -> Unit = {},
) : AiPlanProvider {

    override val displayName: String = "Gemini ($model)"

    override suspend fun plan(request: AiPlanRequest): AiPlanResult {
        val key = apiKeyProvider()?.trim()
        if (key.isNullOrEmpty()) return AiPlanResult.Error("Gemini API anahtarı eklenmemiş")
        val requested = model.trim().removePrefix("models/").ifBlank { AUTO }
        return withContext(Dispatchers.IO) {
            try {
                var modelId = if (requested == AUTO) resolveModel(key) ?: return@withContext noModelError() else requested
                var (code, text) = generate(key, modelId, request)
                // Model kaldırılmış/yanlış yazılmışsa: anahtarın erişebildiği en uygun modele geç ve bir kez tekrar dene.
                if (code == 404) {
                    val alt = resolveModel(key)?.takeIf { it != modelId } ?: return@withContext httpError(code, text)
                    val retry = generate(key, alt, request)
                    if (retry.first in 200..299) {
                        modelId = alt
                        onModelResolved(alt)
                    }
                    code = retry.first; text = retry.second
                } else if (requested == AUTO && code in 200..299) {
                    onModelResolved(modelId)
                }
                if (code !in 200..299) return@withContext httpError(code, text)
                parseResponse(text)
            } catch (e: IOException) {
                AiPlanResult.Error("İnternet bağlantısı kurulamadı", retryable = true)
            }
        }
    }

    private fun generate(key: String, modelId: String, request: AiPlanRequest): Pair<Int, String> =
        transport.send("$BASE/models/${URLEncoder.encode(modelId, "UTF-8")}:generateContent", key, requestBody(request))

    private fun resolveModel(key: String): String? {
        val (code, text) = transport.send("$BASE/models?pageSize=1000", key, null)
        if (code !in 200..299) return null
        return pickBest(runCatching { parseModelList(text) }.getOrDefault(emptyList()))
    }

    private fun noModelError() = AiPlanResult.Error("Bu anahtarla kullanılabilir Gemini modeli bulunamadı")

    /** Anahtarın erişebildiği ve içerik üretebilen modeller (ayarlar ekranı için). */
    suspend fun listModels(): Result<List<String>> {
        val key = apiKeyProvider()?.trim()
        if (key.isNullOrEmpty()) return Result.failure(IllegalStateException("Gemini API anahtarı eklenmemiş"))
        return withContext(Dispatchers.IO) {
            runCatching {
                val (code, text) = transport.send("$BASE/models?pageSize=1000", key, null)
                if (code !in 200..299) error((httpError(code, text) as AiPlanResult.Error).message)
                val list = parseModelList(text)
                // Önerilen model listenin başında gelir.
                pickBest(list)?.let { best -> listOf(best) + (list - best) } ?: list
            }
        }
    }

    companion object {
        /** "auto": anahtarın erişebildiği en uygun flash modeli otomatik seçilir. */
        const val AUTO = "auto"
        const val DEFAULT_MODEL = AUTO

        private val excluded = listOf("preview", "exp", "image", "tts", "audio", "live", "embedding", "thinking", "learnlm", "gemma", "robotics", "computer-use", "native")

        /**
         * Ücretsiz kullanım için en uygun model: önce "gemini-flash-latest" takma adı, yoksa en yüksek sürümlü
         * kararlı (preview/exp olmayan) flash modeli, o da yoksa flash-lite, en son herhangi bir kararlı model.
         */
        fun pickBest(models: List<String>): String? {
            if (models.isEmpty()) return null
            if ("gemini-flash-latest" in models) return "gemini-flash-latest"
            val stable = models.filter { m -> excluded.none { m.contains(it) } && !m.endsWith("-latest") }
            fun version(m: String): Double = Regex("""gemini-(\d+(?:\.\d+)?)""").find(m)?.groupValues?.get(1)?.toDoubleOrNull() ?: 0.0
            val byVersion = compareBy<String>({ version(it) }, { -it.length })
            stable.filter { it.contains("flash") && !it.contains("lite") }.maxWithOrNull(byVersion)?.let { return it }
            if ("gemini-flash-lite-latest" in models) return "gemini-flash-lite-latest"
            stable.filter { it.contains("flash") }.maxWithOrNull(byVersion)?.let { return it }
            return stable.maxWithOrNull(byVersion) ?: models.first()
        }
        private const val BASE = "https://generativelanguage.googleapis.com/v1beta"
        private val json = Json { ignoreUnknownKeys = true; isLenient = true }

        fun requestBody(request: AiPlanRequest): String = buildJsonObject {
            put("systemInstruction", buildJsonObject {
                put("parts", buildJsonArray { add(buildJsonObject { put("text", AiPlanPrompt.system) }) })
            })
            put("contents", buildJsonArray {
                add(buildJsonObject {
                    put("role", "user")
                    put("parts", buildJsonArray { add(buildJsonObject { put("text", AiPlanPrompt.userMessage(request)) }) })
                })
            })
            put("generationConfig", buildJsonObject {
                put("temperature", 0.2)
                put("responseMimeType", "application/json")
            })
        }.toString()

        fun parseResponse(text: String): AiPlanResult {
            val root = runCatching { json.parseToJsonElement(text).jsonObject }.getOrNull()
                ?: return AiPlanResult.Error("Gemini yanıtı okunamadı", retryable = true)
            (root["promptFeedback"] as? JsonObject)?.get("blockReason")?.jsonPrimitive?.contentOrNull?.let {
                return AiPlanResult.Error("Gemini isteği güvenlik nedeniyle engelledi ($it)")
            }
            val candidate = (root["candidates"] as? JsonArray)?.firstOrNull()?.jsonObject
                ?: return AiPlanResult.Error("Gemini boş yanıt döndürdü", retryable = true)
            val finish = candidate["finishReason"]?.jsonPrimitive?.contentOrNull
            val parts = (candidate["content"] as? JsonObject)?.get("parts") as? JsonArray
            val out = parts.orEmpty()
                .mapNotNull { p -> (p as? JsonObject)?.takeIf { it["thought"]?.jsonPrimitive?.contentOrNull != "true" }?.get("text")?.jsonPrimitive?.contentOrNull }
                .joinToString("\n")
            if (out.isBlank()) {
                return when (finish) {
                    "SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII" -> AiPlanResult.Error("Gemini yanıtı güvenlik nedeniyle engelledi ($finish)")
                    "MAX_TOKENS" -> AiPlanResult.Error("Yanıt yarıda kesildi", retryable = true)
                    else -> AiPlanResult.Error("Gemini boş yanıt döndürdü${finish?.let { " ($it)" }.orEmpty()}", retryable = true)
                }
            }
            return AiPlanPrompt.parse(out)
        }

        fun httpError(code: Int, body: String): AiPlanResult {
            val err = runCatching { json.parseToJsonElement(body).jsonObject["error"]?.jsonObject }.getOrNull()
            val status = err?.get("status")?.jsonPrimitive?.contentOrNull
            val msg = err?.get("message")?.jsonPrimitive?.contentOrNull.orEmpty().take(200)
            return when {
                code == 400 && (status == "INVALID_ARGUMENT" && msg.contains("API key", ignoreCase = true)) ->
                    AiPlanResult.Error("API anahtarı geçersiz (400)")
                code == 400 && status == "FAILED_PRECONDITION" ->
                    AiPlanResult.Error("Gemini API bu bölgede veya bu hesapta ücretsiz kullanılamıyor: $msg")
                code == 401 || code == 403 -> AiPlanResult.Error("API anahtarı geçersiz veya bu modele erişim izni yok ($code)")
                code == 404 -> AiPlanResult.Error("Model bulunamadı (404). Ayarlardan model olarak \"auto\" seçin veya \"Modelleri getir\" ile listeden seçin. Google: $msg")
                code == 429 -> AiPlanResult.Error("Ücretsiz kullanım veya istek sınırına ulaşıldı, biraz sonra tekrar deneyin (429)", retryable = true)
                code >= 500 -> AiPlanResult.Error("Google sunucu hatası ($code), tekrar deneyin", retryable = true)
                else -> AiPlanResult.Error("API hatası ($code): $msg")
            }
        }

        fun parseModelList(text: String): List<String> {
            val models = json.parseToJsonElement(text).jsonObject["models"]?.jsonArray.orEmpty()
            return models.mapNotNull { m ->
                val o = m.jsonObject
                val methods = o["supportedGenerationMethods"]?.jsonArray?.mapNotNull { (it as? JsonPrimitive)?.contentOrNull }.orEmpty()
                if ("generateContent" !in methods) return@mapNotNull null
                o["name"]?.jsonPrimitive?.contentOrNull?.removePrefix("models/")
            }.filter { it.startsWith("gemini") }.distinct().sorted()
        }
    }
}
