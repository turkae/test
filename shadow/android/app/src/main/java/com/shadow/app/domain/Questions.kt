package com.shadow.app.domain

/** Hazır soru kataloğu; kimlikler web ile AYNIDIR (shadow/web/src/shared/domain/questions.ts). Mesajla yalnızca kimlik saklanır. */
object Questions {
    data class Q(val id: String, val tr: String, val en: String)

    val ALL: List<Q> = listOf(
        Q("q01", "Bende en çok neyi merak ediyorsun?", "What are you most curious about me?"),
        Q("q02", "Seninle ilgili ilk izlenimim şuydu…", "My first impression of you was…"),
        Q("q03", "Bana söylemek isteyip de söyleyemediğin bir şey var mı?", "Is there something you've wanted to tell me but never did?"),
        Q("q04", "Beni üç kelimeyle anlat.", "Describe me in three words."),
        Q("q05", "Sence en büyük güçlü yanım ne?", "What do you think is my biggest strength?"),
        Q("q06", "Seni en çok güldüren anımız hangisiydi?", "What's the funniest moment we've shared?"),
        Q("q07", "Bende değiştirmemi istediğin bir şey var mı?", "Is there anything you'd like me to change?"),
        Q("q08", "Sence hangi dizideki karaktere benziyorum?", "Which TV character do you think I am?"),
        Q("q09", "Bana bir tavsiyen var mı?", "Do you have any advice for me?"),
        Q("q10", "Hakkımda kimsenin bilmediğini düşündüğün bir şey söyle.", "Tell me something about me you think nobody knows."),
        Q("q11", "Beni en son ne zaman düşündün?", "When did you last think of me?"),
        Q("q12", "Bana bir itirafın var mı?", "Do you have a confession for me?"),
        Q("q13", "Sence ben nerede 10 yıl sonra olurum?", "Where do you think I'll be in 10 years?"),
        Q("q14", "Bende en çok takdir ettiğin şey ne?", "What do you admire most about me?"),
        Q("q15", "Bana bir şarkı öner.", "Recommend me a song."),
        Q("q16", "Hakkımda en komik varsayımın ne?", "What's your funniest assumption about me?"),
        Q("q17", "Beni tanımasaydın ne düşünürdün?", "What would you think of me if you didn't know me?"),
        Q("q18", "Benimle ilgili bir hayalin var mı?", "Do you have a daydream about me?"),
        Q("q19", "Bir gün birlikte ne yapmak isterdin?", "What would you like us to do together some day?"),
        Q("q20", "Bana bugün güzel bir şey söyle.", "Tell me something nice today."),
    )

    /** Bilinmeyen kimlik için null (eski/yeni sürüm uyumsuzluğunda sessizce gizlenir). */
    fun text(id: String?, english: Boolean): String? = ALL.firstOrNull { it.id == id }?.let { if (english) it.en else it.tr }
}
