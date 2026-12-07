package com.shadow.app.domain

/** Android'den bağımsız saf metin yerleşimi (birim testlidir). Web: shared/share/storyCard.ts → wrapLines/clampLines ile aynı mantık. */
object TextWrap {
    fun wrapLines(measure: (String) -> Float, text: String, maxW: Float): List<String> {
        val out = mutableListOf<String>()
        for (para in text.replace("\r\n", "\n").replace('\r', '\n').split("\n")) {
            if (para.isBlank()) { out += ""; continue }
            var line = ""
            for (word in para.split(Regex("\\s+")).filter { it.isNotEmpty() }) {
                val tryLine = if (line.isEmpty()) word else "$line $word"
                if (measure(tryLine) <= maxW) { line = tryLine; continue }
                if (line.isNotEmpty()) { out += line; line = "" }
                if (measure(word) <= maxW) { line = word; continue }
                // Tek kelime sığmıyor: kod noktası sınırlarından böl (emoji ortadan kesilmez).
                var chunk = ""
                word.codePoints().forEach { cp ->
                    val ch = String(Character.toChars(cp))
                    if (measure(chunk + ch) > maxW && chunk.isNotEmpty()) { out += chunk; chunk = ch } else chunk += ch
                }
                line = chunk
            }
            out += line
        }
        return out
    }

    /** En çok [maxLines] satır; kesilirse son satıra "…" eklenir. */
    fun clampLines(lines: List<String>, maxLines: Int): List<String> {
        if (lines.size <= maxLines) return lines
        val kept = lines.take(maxLines).toMutableList()
        kept[maxLines - 1] = kept[maxLines - 1].trimEnd().dropLast(1).trimEnd() + "…"
        return kept
    }
}
