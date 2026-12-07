package com.turkae.nexus.core.ai

import com.turkae.nexus.core.command.AutomationRef
import com.turkae.nexus.core.model.NexusJson
import com.turkae.nexus.core.model.Step
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive

data class AiPlanRequest(
    val command: String,
    val automations: List<AutomationRef>,
    /** Cihazın yerel tarih/saati (ör. "7 Aralık 2026 Pazartesi 21:40"); boş olabilir. */
    val now: String = "",
    /** Aynı oturumdaki önceki komutlar ve yanıtları (en eskiden yeniye), takip soruları için. */
    val history: List<Pair<String, String>> = emptyList(),
)

sealed interface AiPlanResult {
    data class Plan(
        val steps: List<Step>,
        val explanation: String,
        /** Yapay zekânın uygulanamaz bulduğu istekler ve sebebi. */
        val unsupported: List<String>,
        /** Soru/bilgi isteklerine doğrudan verilen Türkçe yanıt; komut ekranında gösterilir. */
        val answer: String = "",
    ) : AiPlanResult

    data class Error(val message: String, val retryable: Boolean = false) : AiPlanResult
}

/** Sağlayıcıdan bağımsız arayüz. Yeni bir yapay zekâ sağlayıcısı bu arayüzü uygular. */
interface AiPlanProvider {
    val displayName: String
    suspend fun plan(request: AiPlanRequest): AiPlanResult
}

/** Tüm sağlayıcıların paylaştığı istem ve yanıt çözümleme mantığı. */
object AiPlanPrompt {

    val system: String = """
Sen NEXUS adlı kişisel bir Android otomasyon uygulamasının asistanı ve komut planlayıcısısın.
Kullanıcı NEXUS'un komut ekranında seninle konuşur. İki işin var:
1) Soru, bilgi, açıklama, hesap, çeviri, öneri gibi isteklere "answer" alanında doğrudan, kısa ve net Türkçe yanıt ver.
2) Telefonda bir işlem isteniyorsa bunu aşağıdaki adım türlerinden oluşan bir plana çevir.
Plan kullanıcıya gösterilir; değişiklik yapan adımlar kullanıcı onaylamadan çalışmaz. Sen hiçbir şeyi kendin çalıştırmazsın.

Kurallar:
- Sonuç NEXUS ekranında gösterilmeli: kullanıcı özellikle bir uygulamayı açmanı istemedikçe başka uygulama (Haritalar,
  tarayıcı, Google vb.) açan adım (open_app, open_url) YAZMA. Bildiğin bilgiyi "answer" içinde ver.
- Konum sorulduğunda ("konumum", "neredeyim", "konumu bul") get_location adımını kullan; haritayı açma.
- Pil, şarj, internet, depolama, bellek, ses durumu sorulduğunda status_report adımını kullan.
- Saat/tarih soruları için verilen "Şu an" bilgisini kullan ve "answer" ile yanıtla.
- Güncel veya cihaza özel bir bilgiyi bilmiyorsan uydurma; bilmediğini "answer" içinde söyle.
- Sadece sohbet/soru ise "steps" boş liste olsun.
- YALNIZCA aşağıdaki adım türlerini kullan. Listede olmayan bir yetenek uydurma.
- Android'in normal uygulamalara izin vermediği işleri (Wi-Fi/Bluetooth/mobil veri/uçak modunu doğrudan açıp kapatmak,
  sistem karanlık modunu değiştirmek, başka uygulamaları zorla kapatmak) adım olarak yazma; bunun yerine ilgili
  open_settings adımını kullan ve "unsupported" listesinde kısaca açıkla.
- Parola, PIN, kart veya ödeme bilgisi girmeyi, satın alma veya para transferi onaylamayı, mesaj göndermeyi
  kullanıcı açıkça belirtmeden planlama. Parola alanlarına asla yazı yazma.
- Uygulamaları paket adı yerine "label" ile belirt (ör. {"type":"open_app","label":"WhatsApp"}); eşleştirmeyi uygulama yapar.
- Kullanıcının kayıtlı otomasyonu komutla örtüşüyorsa run_automation adımını kullan.
- Ekranda bir öğeye dokunmadan önce gerekirse wait_for_text ile ekranın yüklenmesini bekle.
- Yanıtın SADECE tek bir JSON nesnesi olsun, başka metin ekleme:
  {"answer": "kullanıcıya doğrudan yanıt (yoksa boş)", "explanation": "plan varsa ne yapacağının kısa açıklaması", "steps": [ ... ], "unsupported": ["yapılamayan istek: sebep"]}

Adım türleri (JSON "type" alanı ve parametreleri):
- set_volume {stream: MEDIA|RING|NOTIFICATION|ALARM|CALL, percent: 0-100}
- adjust_volume {stream, deltaPercent: -100..100}
- set_ringer_mode {mode: NORMAL|VIBRATE|SILENT}
- set_brightness {percent: 0-100}
- set_auto_brightness {enabled: bool}
- set_screen_timeout {seconds: 5-1800}
- set_auto_rotate {enabled: bool}
- set_dnd {mode: OFF|PRIORITY|ALARMS|TOTAL_SILENCE}   (Rahatsız Etmeyin)
- set_torch {enabled: bool}   (el feneri)
- open_app {label: "Uygulama adı"}
- open_url {url: "https://..."}
- open_settings {panel: WIFI|BLUETOOTH|AIRPLANE|MOBILE_DATA|INTERNET_PANEL|VOLUME_PANEL|NFC|DISPLAY|DARK_THEME|BATTERY_SAVER|BATTERY_USAGE|LOCATION|DEFAULT_APPS|STORAGE|SOUND|DND|ACCESSIBILITY|APPS|DATE_TIME|SETTINGS_HOME}
- open_app_settings {label: "Uygulama adı"}   (uygulama bilgisi / izinler ekranı)
- global_action {action: BACK|HOME|RECENTS|NOTIFICATIONS|QUICK_SETTINGS|LOCK_SCREEN|SCREENSHOT|POWER_DIALOG}
- tap_text {text: "ekranda görünen yazı", exact: bool}
- input_text {text: "yazılacak metin", fieldHint: "alanın ipucu veya etiketi (isteğe bağlı)"}
- scroll {direction: UP|DOWN|LEFT|RIGHT}
- wait_for_text {text, timeoutMs: 500-120000}
- wait {millis: 0-600000}
- capture_screen {}   (ekrandaki öğeleri rapora yazar)
- status_report {}   (pil, bağlantı, depolama, bellek ve ses özetini NEXUS ekranında gösterir)
- get_location {}   (cihazın konumunu ve adresini NEXUS ekranında gösterir; konum izni gerekir)
- show_message {text}
- run_automation {automationId}
""".trimIndent()

    fun userMessage(request: AiPlanRequest): String = buildString {
        if (request.now.isNotBlank()) {
            appendLine("Şu an: ${request.now}")
            appendLine()
        }
        if (request.history.isNotEmpty()) {
            appendLine("Önceki konuşma (eskiden yeniye):")
            request.history.takeLast(MAX_HISTORY).forEach { (q, a) ->
                appendLine("Kullanıcı: ${q.take(300)}")
                if (a.isNotBlank()) appendLine("NEXUS: ${a.take(600)}")
            }
            appendLine()
        }
        if (request.automations.isNotEmpty()) {
            appendLine("Kullanıcının kayıtlı otomasyonları (id: ad):")
            request.automations.forEach { appendLine("- ${it.id}: ${it.name}") }
            appendLine()
        }
        append("Komut: ")
        append(request.command)
    }

    /** Model yanıtını plana çevirir. Tanınmayan adımlar atılır ve "unsupported" listesine eklenir. */
    fun parse(text: String): AiPlanResult {
        val start = text.indexOf('{')
        val end = text.lastIndexOf('}')
        if (start < 0 || end <= start) return AiPlanResult.Error("Yapay zekâ yanıtı plan biçiminde değil")
        val obj = try {
            NexusJson.json.parseToJsonElement(text.substring(start, end + 1)) as? JsonObject
        } catch (e: Exception) {
            null
        } ?: return AiPlanResult.Error("Yapay zekâ yanıtı okunamadı")

        val explanation = (obj["explanation"]?.let { runCatching { it.jsonPrimitive.contentOrNull }.getOrNull() }).orEmpty()
        val answer = (obj["answer"]?.let { runCatching { it.jsonPrimitive.contentOrNull }.getOrNull() }).orEmpty().take(MAX_ANSWER)
        val unsupported = mutableListOf<String>()
        (obj["unsupported"] as? JsonArray)?.forEach { el ->
            runCatching { el.jsonPrimitive.contentOrNull }.getOrNull()?.let { unsupported += it }
        }
        val steps = mutableListOf<Step>()
        (obj["steps"] as? JsonArray)?.forEach { el ->
            try {
                steps += NexusJson.json.decodeFromJsonElement(Step.serializer(), el)
            } catch (e: Exception) {
                val type = (el as? JsonObject)?.get("type")?.let { runCatching { it.jsonPrimitive.contentOrNull }.getOrNull() }
                unsupported += "Tanınmayan adım atlandı: ${type ?: "?"}"
            }
        }
        if (steps.size > MAX_STEPS) return AiPlanResult.Error("Plan çok uzun (${steps.size} adım)")
        return AiPlanResult.Plan(steps, explanation, unsupported, answer)
    }

    const val MAX_STEPS = 30
    const val MAX_ANSWER = 4000
    const val MAX_HISTORY = 4
}
