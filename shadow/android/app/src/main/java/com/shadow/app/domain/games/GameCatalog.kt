package com.shadow.app.domain.games

/** Web `shared/games/catalog.ts` ile aynı mantık. Yerleşik içerik `GameCatalogData` (otomatik üretilir). */
enum class AnswerKind { TEXT, TRUTH_DARE, FLAG, THREE_WORDS }

data class Bilingual(val tr: String, val en: String) {
    fun of(turkish: Boolean): String = if (turkish) tr else en
}

data class PromptDef(val id: String, val tr: String, val en: String)

data class GameDef(
    val id: String, val answerKind: AnswerKind, val order: Int,
    val title: Bilingual, val desc: Bilingual, val prompts: List<PromptDef>,
)

data class PackTeaser(val id: String, val order: Int, val title: Bilingual, val desc: Bilingual)

enum class ShowcaseKind { GAME, PACK }

/** Vitrin öğesi. locked = Premium kademe ve kullanıcı Premium değil → kilit rozeti (içerik kurallarla da kapalıdır). */
data class ShowcaseItem(
    val id: String, val kind: ShowcaseKind, val premiumTier: Boolean, val order: Int,
    val title: Bilingual, val desc: Bilingual, val locked: Boolean,
)

/** game_catalog/{slug} belgesi (yalnızca etkin olanlar sorgulanır). */
data class CatalogDoc(
    val slug: String, val kind: ShowcaseKind, val title: Bilingual, val desc: Bilingual,
    val premiumTier: Boolean, val enabled: Boolean, val order: Int,
)

object GameCatalog {
    val builtinGameIds: List<String> get() = GameCatalogData.games.map { it.id }

    fun gameById(id: String): GameDef? = GameCatalogData.games.firstOrNull { it.id == id }

    /** Yerleşik oyunlar + paket ipuçları + Firestore belgeleri. Yerleşik ücretsiz modlar Firestore ile geçersiz kılınamaz/kapatılamaz. */
    fun mergeShowcase(docs: List<CatalogDoc>, premium: Boolean): List<ShowcaseItem> {
        val map = LinkedHashMap<String, ShowcaseItem>()
        GameCatalogData.games.forEach { map[it.id] = ShowcaseItem(it.id, ShowcaseKind.GAME, false, it.order, it.title, it.desc, false) }
        GameCatalogData.packTeasers.forEach { map[it.id] = ShowcaseItem(it.id, ShowcaseKind.PACK, true, it.order, it.title, it.desc, !premium) }
        for (d in docs) {
            if (d.slug in builtinGameIds) continue
            if (!d.enabled) { map.remove(d.slug); continue }
            map[d.slug] = ShowcaseItem(d.slug, d.kind, d.premiumTier, d.order, d.title, d.desc, d.premiumTier && !premium)
        }
        return map.values.sortedWith(compareBy({ it.order }, { it.id }))
    }

    /** Paket sorusu biçimi "TR ‖ EN"; ayraç yoksa her iki dil için aynı metin. */
    fun splitQuestion(q: String, turkish: Boolean): String {
        val parts = q.split("‖").map { it.trim() }
        val tr = parts.firstOrNull() ?: q
        return if (turkish) tr else parts.getOrNull(1) ?: tr
    }
}

const val PROMPT_MAX = 200

/** Özel istem: boşsa null (rastgele/yok); 200 karakteri aşarsa geçersiz (kurallar da reddeder). */
fun normalizePrompt(input: String): Result<String?> {
    val t = input.trim()
    return if (t.codePointCount(0, t.length) > PROMPT_MAX) Result.failure(IllegalArgumentException("too-long")) else Result.success(t.ifEmpty { null })
}
