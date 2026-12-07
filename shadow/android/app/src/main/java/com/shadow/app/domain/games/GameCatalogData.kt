// OTOMATİK ÜRETİLDİ — ELLE DEĞİŞTİRMEYİN. Kaynak: shadow/web/src/shared/games/catalog.data.json
// Yeniden üretmek için: cd shadow/web && node scripts/androidCatalog.mjs   (web testi dosyanın güncelliğini doğrular)
package com.shadow.app.domain.games

object GameCatalogData {
    val games: List<GameDef> = listOf(
        GameDef(
            id = "truth_or_dare", answerKind = AnswerKind.TRUTH_DARE, order = 1,
            title = Bilingual("Doğruluk mu Cesaret mi?", "Truth or Dare"),
            desc = Bilingual("Doğruluk ya da cesaret seç, bana bir soru veya görev ver.", "Pick truth or dare and give me a question or a task."),
            prompts = listOf(
                PromptDef("tod1", "Bana sormak istediğin cesur bir soru yaz!", "Write a bold question you want to ask me!"),
                PromptDef("tod2", "Bana vermek istediğin komik bir görev yaz!", "Write a funny dare you want to give me!"),
                PromptDef("tod3", "Doğruluk: en çok merak ettiğin şeyi sor.", "Truth: ask what you are most curious about."),
                PromptDef("tod4", "Cesaret: bana imkânsız ama eğlenceli bir görev ver.", "Dare: give me an impossible but fun task."),
                PromptDef("tod5", "Beni zorlayacak bir soru sor.", "Ask a question that will challenge me."),
                PromptDef("tod6", "Bugün yapabileceğim küçük bir cesaret görevi öner.", "Suggest a small dare I can do today."),
            ),
        ),
        GameDef(
            id = "know_me", answerKind = AnswerKind.TEXT, order = 2,
            title = Bilingual("Beni Ne Kadar Tanıyorsun?", "How Well Do You Know Me?"),
            desc = Bilingual("Soruyu tahmin et; kim doğru bildi, ben görürüm.", "Guess the answer; I will see who got it right."),
            prompts = listOf(
                PromptDef("km1", "En sevdiğim yemek ne?", "What is my favorite food?"),
                PromptDef("km2", "Hafta sonu en çok ne yaparım?", "What do I do most on weekends?"),
                PromptDef("km3", "En büyük korkum ne sence?", "What do you think is my biggest fear?"),
                PromptDef("km4", "Hangi şarkıyı en çok dinlerim?", "Which song do I listen to the most?"),
                PromptDef("km5", "Hayalimdeki tatil yeri neresi?", "Where is my dream holiday?"),
                PromptDef("km6", "Beni en çok ne güldürür?", "What makes me laugh the most?"),
            ),
        ),
        GameDef(
            id = "confessions", answerKind = AnswerKind.TEXT, order = 3,
            title = Bilingual("İtiraf Kutusu", "Confession Box"),
            desc = Bilingual("İtirafını bırak; kim olduğun gizli kalır.", "Drop a confession; who you are stays hidden."),
            prompts = listOf(
                PromptDef("cf1", "Bana söylemek isteyip söyleyemediğin bir şey var mı?", "Is there something you wanted to tell me but never did?"),
                PromptDef("cf2", "Hakkımda gizli bir itirafın var mı?", "Do you have a secret confession about me?"),
                PromptDef("cf3", "Kimsenin bilmediği bir sırrını bırak.", "Leave a secret nobody knows."),
                PromptDef("cf4", "Hiç pişman olduğun bir şey?", "Something you regret?"),
                PromptDef("cf5", "Bugün itiraf etmek istediğin küçük bir şey?", "A small thing you want to confess today?"),
                PromptDef("cf6", "Utandığın ama gülünç bir anını anlat.", "Tell a funny moment you were embarrassed by."),
            ),
        ),
        GameDef(
            id = "flags", answerKind = AnswerKind.FLAG, order = 4,
            title = Bilingual("Red Flag / Green Flag", "Red Flag / Green Flag"),
            desc = Bilingual("Bende gördüğün bir özelliği işaretle: kırmızı ya da yeşil bayrak.", "Mark a trait you see in me: red flag or green flag."),
            prompts = listOf(
                PromptDef("fl1", "Bende gördüğün bir yeşil bayrak ne?", "What is a green flag you see in me?"),
                PromptDef("fl2", "Bende gördüğün bir kırmızı bayrak ne?", "What is a red flag you see in me?"),
                PromptDef("fl3", "Bir özelliğimi etiketle ve bayrağını seç.", "Label one of my traits and pick its flag."),
                PromptDef("fl4", "Arkadaş olarak bende en iyi/en kötü ne?", "As a friend, my best/worst trait?"),
                PromptDef("fl5", "İlk tanıştığımızda hangi bayrağı fark ettin?", "Which flag did you notice when we first met?"),
                PromptDef("fl6", "Beni tek özellikle ve bir bayrakla anlat.", "Describe me with one trait and one flag."),
            ),
        ),
        GameDef(
            id = "first_impression", answerKind = AnswerKind.THREE_WORDS, order = 5,
            title = Bilingual("İlk İzlenim / 3 Kelime", "First Impression / 3 Words"),
            desc = Bilingual("Beni tam üç kelimeyle anlat.", "Describe me in exactly three words."),
            prompts = listOf(
                PromptDef("fi1", "Beni üç kelimeyle anlat.", "Describe me in three words."),
                PromptDef("fi2", "İlk izlenimin üç kelimeyle neydi?", "What was your first impression, in three words?"),
                PromptDef("fi3", "Beni üç kelimeyle bir film olarak anlat.", "Describe me as a movie in three words."),
                PromptDef("fi4", "Bugünkü ruh halimi üç kelimeyle anlat.", "Describe my mood today in three words."),
                PromptDef("fi5", "Bana bir slogan ver (üç kelime).", "Give me a slogan (three words)."),
                PromptDef("fi6", "Beni uzaktan tanıyan biri nasıl anlatır? (üç kelime)", "How would a stranger describe me? (three words)"),
            ),
        ),
    )

    val packTeasers: List<PackTeaser> = listOf(
        PackTeaser("vip_deep", 10, Bilingual("VIP Derin Sorular", "VIP Deep Questions"), Bilingual("Daha derin ve düşündüren özel soru paketi.", "A deeper, more thoughtful premium question pack.")),
        PackTeaser("vip_fun", 11, Bilingual("VIP Eğlence & Cesaret", "VIP Fun & Dares"), Bilingual("Eğlenceli ve cesur görevlerden oluşan özel paket.", "A premium pack of fun and daring tasks.")),
    )
}
