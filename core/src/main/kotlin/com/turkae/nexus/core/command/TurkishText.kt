package com.turkae.nexus.core.command

import java.util.Locale

object TurkishText {
    private val TR = Locale.forLanguageTag("tr")
    private val FOLD = mapOf(
        'ç' to 'c', 'ğ' to 'g', 'ı' to 'i', 'ö' to 'o', 'ş' to 's', 'ü' to 'u',
        'â' to 'a', 'î' to 'i', 'û' to 'u', 'é' to 'e',
    )
    private val APOSTROPHE_SUFFIX = Regex("['’`]\\p{L}*")
    private val SPACES = Regex("\\s+")

    /**
     * Karşılaştırma için metni sadeleştirir: Türkçe küçük harf, aksan katlama,
     * kesme işaretli ekleri atma ("WhatsApp'ı" -> "whatsapp").
     */
    fun normalize(input: String): String {
        val lower = input.lowercase(TR)
        val folded = buildString(lower.length) {
            for (c in lower) append(FOLD[c] ?: c)
        }
        // "i̇" (i + birleşik nokta) gibi artıkları temizle
        val cleaned = folded.replace("̇", "")
        return cleaned.replace(APOSTROPHE_SUFFIX, "").replace(SPACES, " ").trim()
    }

    private val SUFFIXES = listOf(
        "larina", "lerine", "larini", "lerini", "lari", "leri", "lara", "lere",
        "sina", "sine", "suna", "sune", "sini", "sunu",
        "nin", "nun", "ina", "ine", "una", "une", "ini", "unu",
        "ya", "ye", "yi", "yu", "na", "ne", "ni", "nu", "da", "de", "ta", "te",
        "a", "e", "i", "u",
    )

    /** Ek almış bir kelimenin olası kökleri: "ayarlara" -> [ayarlara, ayarlar, ...]. */
    fun stemCandidates(word: String): List<String> {
        val w = normalize(word)
        val result = linkedSetOf(w)
        for (s in SUFFIXES) {
            if (w.length - s.length >= 3 && w.endsWith(s)) result += w.removeSuffix(s)
        }
        return result.toList()
    }

    /** a metni b'yi kelime ön eki toleransıyla içeriyor mu ("calisma modumu" ~ "calisma modu"). */
    fun wordsMatch(phrase: String, candidate: String, maxSuffix: Int = 4): Boolean {
        val pw = normalize(phrase).split(' ').filter { it.isNotEmpty() }
        val cw = normalize(candidate).split(' ').filter { it.isNotEmpty() }
        if (pw.isEmpty() || cw.isEmpty() || pw.size != cw.size) return false
        return pw.indices.all { i ->
            val p = pw[i]; val c = cw[i]
            p == c || (p.startsWith(c) && p.length - c.length <= maxSuffix && c.length >= 2)
        }
    }
}
