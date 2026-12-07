package com.turkae.nexus.core.command

import com.turkae.nexus.core.model.DndMode
import com.turkae.nexus.core.model.GlobalNav
import com.turkae.nexus.core.model.RingerMode
import com.turkae.nexus.core.model.ScrollDirection
import com.turkae.nexus.core.model.SettingsPanel
import com.turkae.nexus.core.model.Step
import com.turkae.nexus.core.model.VolumeStream

data class AppRef(val label: String, val packageName: String)
data class AutomationRef(val id: String, val name: String, val keywords: List<String> = emptyList())

data class ParsedCommand(
    val steps: List<Step>,
    /** Anlaşılamayan cümle parçaları (özgün yazımıyla). */
    val unknown: List<String>,
) {
    val fullyUnderstood: Boolean get() = unknown.isEmpty() && steps.isNotEmpty()
}

/**
 * Yapay zekâ gerektirmeyen, cihaz üzerinde çalışan Türkçe komut çözücü.
 * Komutu cümle parçalarına böler ve her parçayı bilinen bir adıma çevirmeye çalışır.
 */
class CommandParser(
    private val apps: List<AppRef>,
    private val automations: List<AutomationRef>,
) {
    private data class Clause(val text: String, val original: String, val quotes: List<String>)

    fun parse(input: String): ParsedCommand {
        val quotes = mutableListOf<String>()
        val masked = QUOTE.replace(input) { m ->
            quotes += m.groupValues[1]
            " qq${quotes.size - 1}qq "
        }
        val parts = SPLIT.split(masked).map { it.trim() }.filter { it.isNotEmpty() }
        val steps = mutableListOf<Step>()
        val unknown = mutableListOf<String>()
        for (part in parts) {
            val normalized = TurkishText.normalize(part)
                .replace(Regex("[!?;:]"), " ")
                .replace(Regex("\\.(?=\\s|$)"), "")
                .replace(Regex("\\s+"), " ").trim()
            if (normalized.isEmpty()) continue
            val clause = Clause(normalized, restoreQuotes(part, quotes).trim().trimEnd('.', '!', '?'), quotes)
            val parsed = parseClause(clause)
            if (parsed.isEmpty()) {
                unknown += clause.original
            } else {
                for (step in parsed) {
                    val prev = steps.lastOrNull()
                    if (step is Step.OpenUrl && prev is Step.OpenApp && prev.packageName != null && step.packageName == null) {
                        steps[steps.lastIndex] = step.copy(packageName = prev.packageName)
                    } else {
                        steps += step
                    }
                }
            }
        }
        return ParsedCommand(steps, unknown)
    }

    private fun restoreQuotes(text: String, quotes: List<String>): String =
        PLACEHOLDER.replace(text) { m -> "\"" + quotes[m.groupValues[1].toInt()] + "\"" }

    private fun quoteIn(c: Clause, nth: Int = 0): String? =
        PLACEHOLDER.findAll(c.text).map { c.quotes[it.groupValues[1].toInt()] }.elementAtOrNull(nth)

    private fun parseClause(c: Clause): List<Step> {
        val t = c.text
        matchAutomation(t)?.let { return listOf(Step.RunAutomation(it.id)) }

        // Metin girişi: arama alanına "kedi" yaz
        val quoted = quoteIn(c)
        if (quoted != null && Regex("\\b(yaz|gir|doldur)\\b").containsMatchIn(t) && !TAP.containsMatchIn(t)) {
            val hint = Regex("(\\p{L}+) (alan|kutu|bolum)\\p{L}*").find(t)?.groupValues?.get(1)
            return listOf(Step.InputText(quoted, hint))
        }
        // Dokunma: "Gönder"e dokun / ayarlar butonuna tıkla
        val tap = TAP.find(t)
        if (tap != null && !Regex("\\bgeri\\b").containsMatchIn(t)) {
            val target = quoted ?: t.substring(0, tap.range.first)
                .replace(Regex("\\b(butonuna|butona|buton|dugmesine|dugmeye|dugme|ogesine|yazisina|sekmesine|uzerine|simgesine)\\b"), " ")
                .replace(PLACEHOLDER, " ").trim()
            if (target.isNotEmpty()) return listOf(Step.TapText(target, exact = quoted != null))
        }

        scroll(t)?.let { return listOf(it) }
        waitStep(t)?.let { return listOf(it) }
        location(t)?.let { return listOf(it) }
        settingsPanel(t)?.let { return listOf(Step.OpenSettings(it)) }
        status(t)?.let { return listOf(it) }
        ringer(t)?.let { return listOf(it) }
        volume(t)?.let { return listOf(it) }
        brightness(t)?.let { return listOf(it) }
        torch(t)?.let { return listOf(it) }
        dnd(t)?.let { return listOf(it) }
        timeout(t)?.let { return listOf(it) }
        rotate(t)?.let { return listOf(it) }
        globalNav(t)?.let { return listOf(Step.GlobalAction(it)) }
        url(t)?.let { return listOf(it) }
        appSettings(t)?.let { return listOf(it) }
        openApp(t)?.let { return listOf(it) }
        return emptyList()
    }

    // ---- Otomasyon eşleştirme -------------------------------------------------

    private fun matchAutomation(t: String): AutomationRef? {
        val content = t.split(' ').filter { it.isNotEmpty() && it !in RUN_WORDS }.joinToString(" ")
        if (content.isEmpty()) return null
        return automations.firstOrNull { a ->
            (listOf(a.name) + a.keywords).any { cand ->
                val n = TurkishText.normalize(cand)
                n.length >= 3 && (content == n || TurkishText.wordsMatch(content, n))
            }
        }
    }

    // ---- Kurallar -------------------------------------------------------------

    private fun has(t: String, pattern: String) = Regex(pattern).containsMatchIn(t)
    private fun number(t: String): Int? = Regex("(\\d{1,4})").find(t)?.groupValues?.get(1)?.toIntOrNull()
    private fun off(t: String) = has(t, "\\b(kapat|kapa|sondur|devre ?disi|iptal|durdur)\\p{L}*")

    private fun scroll(t: String): Step? {
        if (!has(t, "\\bkaydir")) return null
        val dir = when {
            has(t, "\\byukari") -> ScrollDirection.UP
            has(t, "\\bsola") -> ScrollDirection.LEFT
            has(t, "\\bsaga") -> ScrollDirection.RIGHT
            else -> ScrollDirection.DOWN
        }
        return Step.Scroll(dir)
    }

    private fun waitStep(t: String): Step? {
        val m = Regex("(\\d{1,4})\\s*(saniye|sn|dakika|dk)\\p{L}*\\s+bekle").find(t) ?: return null
        val n = m.groupValues[1].toLong()
        val ms = if (m.groupValues[2].startsWith("d")) n * 60_000 else n * 1_000
        return Step.Wait(ms)
    }

    private fun settingsPanel(t: String): SettingsPanel? {
        val settingsWord = has(t, "\\b(ayar|panel)")
        return when {
            has(t, "\\b(wifi|wi fi|wi-fi|kablosuz)") && !has(t, "durum") -> SettingsPanel.WIFI
            has(t, "\\bbluetooth") && !has(t, "durum") -> SettingsPanel.BLUETOOTH
            has(t, "\\bucak mod") -> SettingsPanel.AIRPLANE
            has(t, "\\b(mobil veri|hucresel)") -> SettingsPanel.MOBILE_DATA
            has(t, "\\b(karanlik|koyu|aydinlik|acik) (mod|tema)") -> SettingsPanel.DARK_THEME
            has(t, "\\b(pil|guc) tasarruf") -> SettingsPanel.BATTERY_SAVER
            has(t, "\\b(konum|gps)\\b|\\bkonum") -> SettingsPanel.LOCATION
            has(t, "\\bvarsayilan uygulama") -> SettingsPanel.DEFAULT_APPS
            has(t, "\\bnfc") -> SettingsPanel.NFC
            has(t, "\\berisilebilirlik") -> SettingsPanel.ACCESSIBILITY
            settingsWord && has(t, "\\bses") -> SettingsPanel.SOUND
            settingsWord && has(t, "\\bekran") -> SettingsPanel.DISPLAY
            settingsWord && has(t, "\\b(depolama|hafiza)") -> SettingsPanel.STORAGE
            settingsWord && has(t, "\\b(pil|batarya)") -> SettingsPanel.BATTERY_USAGE
            settingsWord && has(t, "\\binternet") -> SettingsPanel.INTERNET_PANEL
            settingsWord && has(t, "\\b(tarih|saat)") -> SettingsPanel.DATE_TIME
            has(t, "^(telefon |sistem )?ayarlar\\p{L}*( ac\\p{L}*)?$") -> SettingsPanel.SETTINGS_HOME
            else -> null
        }
    }

    /** "konumumu bul", "neredeyim", "konum nedir" → konumu oku. "konumu aç/ayarları" → ayar ekranı (settingsPanel). */
    private fun location(t: String): Step? {
        if (has(t, "\\b(ayar|panel|kapat|kapa)") || has(t, "\\bac(\\b|ar|in|ik)")) return null
        val where = has(t, "\\b(nerdeyim|neredeyim|nerdeyiz|neredeyiz|bulundugum yer|su an nerede)")
        val ask = has(t, "\\b(konum|adresim|koordinat)") &&
            has(t, "\\b(bul|goster|nedir|ne|nere|ogren|getir|soyle|al|tespit|hangi|konumum|adresim|koordinat)")
        return if (where || ask) Step.GetLocation else null
    }

    private fun status(t: String): Step? {
        val subject = has(t, "\\b(pil|batarya|sarj|sistem|telefon|cihaz|internet|baglanti|depolama|hafiza|ram|wifi|bluetooth)")
        val ask = has(t, "\\b(durum|kontrol|ozet|kac|ne kadar|bilgi|nasil|goster|rapor)")
        return if (subject && ask) Step.StatusReport else null
    }

    private fun ringer(t: String): Step? = when {
        has(t, "\\btitresim") -> Step.SetRingerMode(RingerMode.VIBRATE)
        has(t, "\\b(sessize al|sessiz mod|telefonu sustur|zili sustur)") -> Step.SetRingerMode(RingerMode.SILENT)
        has(t, "\\b(normal mod|zil(i)? ac|sesli mod)") -> Step.SetRingerMode(RingerMode.NORMAL)
        else -> null
    }

    private fun volume(t: String): Step? {
        if (!has(t, "\\b(ses|volume)")) return null
        val stream = when {
            has(t, "\\bzil") -> VolumeStream.RING
            has(t, "\\bbildirim") -> VolumeStream.NOTIFICATION
            has(t, "\\balarm") -> VolumeStream.ALARM
            has(t, "\\b(arama|cagri|konusma)") -> VolumeStream.CALL
            else -> VolumeStream.MEDIA
        }
        number(t)?.let { return Step.SetVolume(stream, it.coerceIn(0, 100)) }
        return when {
            has(t, "\\b(maks|sonuna kadar|en yuksek|tam ses|full)") -> Step.SetVolume(stream, 100)
            off(t) || has(t, "\\b(sifirla|tamamen kis)") -> Step.SetVolume(stream, 0)
            has(t, "\\b(kis|azalt|dusur|alcalt)") -> Step.AdjustVolume(stream, -20)
            has(t, "\\b(artir|arttir|yukselt|ac|ac\\p{L}*)\\b") -> Step.AdjustVolume(stream, 20)
            else -> null
        }
    }

    private fun brightness(t: String): Step? {
        if (!has(t, "\\b(parlakli|ekran isi)")) return null
        if (has(t, "\\botomatik")) return Step.SetAutoBrightness(!off(t))
        number(t)?.let { return Step.SetBrightness(it.coerceIn(0, 100)) }
        return when {
            has(t, "\\b(maks|en yuksek|tam)") -> Step.SetBrightness(100)
            has(t, "\\b(en dusuk|minimum|min)") -> Step.SetBrightness(5)
            has(t, "\\b(azalt|dusur|kis)") -> Step.SetBrightness(20)
            has(t, "\\b(artir|arttir|yukselt)") -> Step.SetBrightness(80)
            else -> null
        }
    }

    private fun torch(t: String): Step? =
        if (has(t, "\\b(fener|flas)")) Step.SetTorch(!off(t)) else null

    private fun dnd(t: String): Step? {
        if (!has(t, "\\brahatsiz etme")) return null
        return Step.SetDnd(
            when {
                off(t) -> DndMode.OFF
                has(t, "\\bsadece alarm") -> DndMode.ALARMS
                has(t, "\\b(tam sessiz|tamamen)") -> DndMode.TOTAL_SILENCE
                else -> DndMode.PRIORITY
            },
        )
    }

    private fun timeout(t: String): Step? {
        if (!has(t, "\\b(zaman asimi|ekran kapanma|kapanma sure)")) return null
        val n = number(t) ?: return null
        val seconds = if (has(t, "\\b(dakika|dk)")) n * 60 else n
        return Step.SetScreenTimeout(seconds)
    }

    private fun rotate(t: String): Step? =
        if (has(t, "\\b(otomatik dondur|ekran dondur|rotasyon|ekran yonu)")) Step.SetAutoRotate(!off(t)) else null

    private fun globalNav(t: String): GlobalNav? = when {
        has(t, "\\bgeri\\b") -> GlobalNav.BACK
        has(t, "\\b(ana ekran|anasayfa|ana sayfa|home)") -> GlobalNav.HOME
        has(t, "\\b(son uygulama|son kullanilan|uygulamalar arasi)") -> GlobalNav.RECENTS
        has(t, "\\bhizli ayar") -> GlobalNav.QUICK_SETTINGS
        has(t, "\\bbildirim\\p{L}*") && has(t, "\\b(ac|goster|cek|panel)") -> GlobalNav.NOTIFICATIONS
        has(t, "\\bekran goruntu") -> GlobalNav.SCREENSHOT
        has(t, "\\bkilitle") -> GlobalNav.LOCK_SCREEN
        has(t, "\\bguc menu") -> GlobalNav.POWER_DIALOG
        else -> null
    }

    private fun url(t: String): Step? {
        val m = URL.find(t) ?: return null
        val raw = m.value.trimEnd('.', ',')
        val full = if (raw.startsWith("http://") || raw.startsWith("https://")) raw else "https://$raw"
        return Step.OpenUrl(full)
    }

    private fun appSettings(t: String): Step? {
        if (!has(t, "\\b(izin|uygulama bilgi)")) return null
        val phrase = t.replace(Regex("\\b(izin\\p{L}*|uygulama bilgi\\p{L}*|bilgi\\p{L}*|goster|ac\\p{L}*|ekran\\p{L}*|uygulamasi\\p{L}*)\\b"), " ").trim()
        val app = findApp(phrase) ?: return null
        return Step.OpenAppSettings(app.packageName, app.label)
    }

    private fun openApp(t: String): Step? {
        if (!has(t, "\\b(ac|baslat|calistir|gir|git|gec)\\p{L}*")) return null
        val phrase = t.split(' ')
            .filter { it.isNotEmpty() && it !in RUN_WORDS && !it.startsWith("uygulama") && !it.startsWith("qq") }
            .joinToString(" ")
        val app = findApp(phrase) ?: return null
        return Step.OpenApp(app.packageName, app.label)
    }

    fun findApp(phrase: String): AppRef? = findBestApp(apps, phrase)

    companion object {
        private val QUOTE = Regex("[\"“”«»]([^\"“”«»]{1,500})[\"“”«»]")
        private val PLACEHOLDER = Regex("qq(\\d+)qq")
        private val TAP = Regex("\\b(tikla\\p{L}*|dokun\\p{L}*|bas|basin|sec|secin)\\b")
        private val SPLIT = Regex("\\s*(?:,|;|\\bve\\b|\\bsonra\\b|\\bardindan\\b|\\bardından\\b|\\bdaha sonra\\b)\\s*", RegexOption.IGNORE_CASE)
        private val URL = Regex("(?:https?://)?(?:[a-z0-9-]+\\.)+(?:com|net|org|io|dev|app|gov|edu|tr|co|me|tv|info|ai|de|uk|eu)(?:\\.[a-z]{2})?(?:/\\S*)?")
        private val RUN_WORDS = setOf(
            "baslat", "baslatir", "calistir", "ac", "acar", "acabilir", "uygula", "yap", "et", "aktif", "etkinlestir",
            "devreye", "al", "gec", "git", "gir", "lutfen", "simdi", "hemen", "misin", "musun", "bana", "benim",
        )

        /** Uygulama etiketini kullanıcı ifadesiyle eşleştirir; en iyi skoru döndürür. */
        fun findBestApp(apps: List<AppRef>, phrase: String): AppRef? {
            val p = TurkishText.normalize(phrase)
            if (p.length < 2) return null
            var best: AppRef? = null
            var bestScore = 0
            for (app in apps) {
                val l = TurkishText.normalize(app.label)
                val score = when {
                    l == p -> 100
                    TurkishText.wordsMatch(p, l) -> 90
                    l.replace(" ", "") == p.replace(" ", "") -> 85
                    l.startsWith(p) -> 70
                    p.startsWith(l) && l.length >= 3 -> 60
                    l.contains(p) && p.length >= 3 -> 50
                    p.contains(l) && l.length >= 4 -> 40
                    else -> 0
                }
                if (score > bestScore) { bestScore = score; best = app }
            }
            return best
        }
    }
}
