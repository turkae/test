/** Hazır soru önerileri ("zar"). Kimlik (`questionId`) mesajla birlikte saklanır; metin istemcide çözülür. TR/EN. Android ile aynı kimlikler. */
import { cardFromQuestionId } from "./cards";
export interface Question { id: string; tr: string; en: string }

export const QUESTIONS: readonly Question[] = [
  { id: "q01", tr: "Bende en çok neyi merak ediyorsun?", en: "What are you most curious about me?" },
  { id: "q02", tr: "Seninle ilgili ilk izlenimim şuydu…", en: "My first impression of you was…" },
  { id: "q03", tr: "Bana söylemek isteyip de söyleyemediğin bir şey var mı?", en: "Is there something you've wanted to tell me but never did?" },
  { id: "q04", tr: "Beni üç kelimeyle anlat.", en: "Describe me in three words." },
  { id: "q05", tr: "Sence en büyük güçlü yanım ne?", en: "What do you think is my biggest strength?" },
  { id: "q06", tr: "Seni en çok güldüren anımız hangisiydi?", en: "What's the funniest moment we've shared?" },
  { id: "q07", tr: "Bende değiştirmemi istediğin bir şey var mı?", en: "Is there anything you'd like me to change?" },
  { id: "q08", tr: "Sence hangi dizideki karaktere benziyorum?", en: "Which TV character do you think I am?" },
  { id: "q09", tr: "Bana bir tavsiyen var mı?", en: "Do you have any advice for me?" },
  { id: "q10", tr: "Hakkımda kimsenin bilmediğini düşündüğün bir şey söyle.", en: "Tell me something about me you think nobody knows." },
  { id: "q11", tr: "Beni en son ne zaman düşündün?", en: "When did you last think of me?" },
  { id: "q12", tr: "Bana bir itirafın var mı?", en: "Do you have a confession for me?" },
  { id: "q13", tr: "Sence ben nerede 10 yıl sonra olurum?", en: "Where do you think I'll be in 10 years?" },
  { id: "q14", tr: "Bende en çok takdir ettiğin şey ne?", en: "What do you admire most about me?" },
  { id: "q15", tr: "Bana bir şarkı öner.", en: "Recommend me a song." },
  { id: "q16", tr: "Hakkımda en komik varsayımın ne?", en: "What's your funniest assumption about me?" },
  { id: "q17", tr: "Beni tanımasaydın ne düşünürdün?", en: "What would you think of me if you didn't know me?" },
  { id: "q18", tr: "Benimle ilgili bir hayalin var mı?", en: "Do you have a daydream about me?" },
  { id: "q19", tr: "Bir gün birlikte ne yapmak isterdin?", en: "What would you like us to do together some day?" },
  { id: "q20", tr: "Bana bugün güzel bir şey söyle.", en: "Tell me something nice today." },
];

export const questionById = (id: string | undefined): Question | undefined => QUESTIONS.find((q) => q.id === id);
export const questionText = (id: string | undefined, locale: "tr" | "en"): string | null => {
  const c = cardFromQuestionId(id);
  if (c) return `${c.mark[locale]} · ${c.prompt[locale]}`;
  const q = questionById(id); return q ? q[locale] : null;
};

/** Rastgele soru; mümkünse bir öncekinden farklı. `rnd` test için enjekte edilebilir. */
export function pickRandomQuestion(exceptId?: string, rnd: () => number = Math.random): Question {
  const pool = QUESTIONS.length > 1 ? QUESTIONS.filter((q) => q.id !== exceptId) : QUESTIONS;
  return pool[Math.min(pool.length - 1, Math.floor(rnd() * pool.length))]!;
}

export const PROMPT_MAX = 80;
/** Soru kartı hazır metinleri (sahibi seçer ya da kendi metnini yazar). */
export const PROMPT_PRESETS: readonly { tr: string; en: string }[] = [
  { tr: "Bana anonim bir mesaj gönder!", en: "Send me an anonymous message!" },
  { tr: "Hakkımda en dürüst düşüncen ne?", en: "What's your most honest thought about me?" },
  { tr: "Bana itiraf etmek istediğin bir şey var mı?", en: "Is there something you want to confess to me?" },
  { tr: "Bende en çok neyi merak ediyorsun?", en: "What are you most curious about me?" },
  { tr: "Bana anonim bir itirafta bulun", en: "Make an anonymous confession to me" },
  { tr: "Hakkımdaki ilk düşüncen neydi?", en: "What was your first impression of me?" },
  { tr: "Bana sormaya çekindiğin şey ne?", en: "What are you too shy to ask me?" },
  { tr: "Beni 3 kelimeyle anlat", en: "Describe me in 3 words" },
  { tr: "Benimle ilgili en büyük sırrın ne?", en: "What's your biggest secret about me?" },
  { tr: "Bende değiştirmemi istediğin bir şey var mı?", en: "Is there something you'd change about me?" },
  { tr: "Bana bir soru sor, dürüstçe cevaplayacağım", en: "Ask me anything, I'll answer honestly" },
  { tr: "Sence beni en iyi ne tanımlar?", en: "What do you think defines me best?" },
];
export const cardPrompt = (prompt: string | undefined, locale: "tr" | "en"): string => (prompt && prompt.trim() ? prompt.trim() : PROMPT_PRESETS[0]![locale]);
