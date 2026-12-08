import { getLocale } from "../../shared/i18n";

/** NGL tarzı arayüz metinleri (TR/EN). Genel i18n sözlüğünden bağımsız tutulur. */
const D = {
  start: { tr: "Başlat!", en: "Get started!" },
  terms: { tr: "Devam ederek Kullanım Şartları'nı ve Gizlilik Bildirimi'ni kabul etmiş olursun.", en: "By continuing you accept the Terms of Use and the Privacy Notice." },
  termsLink: { tr: "Gizlilik bildirimi", en: "Privacy notice" },
  haveAccount: { tr: "Zaten hesabım var", en: "I already have an account" },
  wherePlatform: { tr: "SHADOW'u nerede kullanmak istiyorsun?", en: "Where do you want to use SHADOW?" },
  next: { tr: "Devam etmek", en: "Continue" },
  pickUsername: { tr: "Bir kullanıcı adı seç", en: "Pick a username" },
  usernameHint: { tr: "3–20 karakter: küçük harf, rakam, alt çizgi", en: "3–20 characters: lowercase letters, digits, underscore" },
  pickPassword: { tr: "Bir şifre seç", en: "Choose a password" },
  passwordHint: { tr: "En az 8 karakter. Şifreni unutursan hesabı kurtaramayız.", en: "At least 8 characters. We cannot recover the account if you forget it." },
  pickAvatar: { tr: "Bir profil avatarı seç", en: "Pick a profile avatar" },
  skip: { tr: "geç", en: "skip" },
  pickAvatarBtn: { tr: "Avatarı seç", en: "Choose avatar" },
  create: { tr: "Hesabı oluştur", en: "Create account" },
  share: { tr: "paylaş", en: "share" },
  message: { tr: "mesajla", en: "inbox" },
  step1: { tr: "1. Adım: Bağlantını kopyala", en: "Step 1: Copy your link" },
  copy: { tr: "bağlantıyı kopyala", en: "copy link" },
  copied: { tr: "kopyalandı ✓", en: "copied ✓" },
  shareBtn: { tr: "Paylaş!", en: "Share!" },
  locked: { tr: "Premium'a özel kart", en: "Premium-only card" },
  unlock: { tr: "Kilidi aç", en: "Unlock" },
  editCard: { tr: "Kartı düzenle", en: "Edit card" },
  whoSent: { tr: "Bunları kim gönderdi? 👀", en: "Who sent these? 👀" },
  dice: { tr: "Rastgele soru", en: "Random question" },
  cardStyle: { tr: "Kart tasarımı", en: "Card style" },
  reset: { tr: "Sıfırla", en: "Reset" },
  notifyTitle: { tr: "Bildirimleri aç", en: "Turn on notifications" },
  notifySub: { tr: "Yeni mesaj gelince sesli bildirim al", en: "Get a sound alert when a new message arrives" },
  notifyNote: { tr: "Bildirimler yalnızca SHADOW açıkken (arka sekmede de) çalışır.", en: "Notifications work only while SHADOW is open (also in a background tab)." },
  notifyDenied: { tr: "Tarayıcı bildirim iznini reddetti.", en: "The browser denied notification permission." },
  emptyTitle: { tr: "Gelen kutun boş", en: "Your inbox is empty" },
  emptySub: { tr: "Gelen kutuna soruları almak için bağlantını paylaş!", en: "Share your link to get questions in your inbox!" },
  getMessages: { tr: "Mesajları al!", en: "Get messages!" },
  profile: { tr: "Profil", en: "Profile" },
  messages: { tr: "Mesajlar", en: "Messages" },
  replies: { tr: "Yanıtlar", en: "Replies" },
  views: { tr: "Görüntüleme sayısı", en: "Views" },
  moreTitle: { tr: "Daha fazla mesaj al", en: "Get more messages" },
  moreSub: { tr: "Aşağıdaki adımları tamamlayarak gelen kutunu daha fazla mesajla doldur", en: "Complete the steps below to fill your inbox with more messages" },
  basics: { tr: "Temel Bilgiler", en: "The basics" },
  taskAvatar: { tr: "Profil avatarı seç", en: "Pick a profile avatar" },
  taskShare: { tr: "Anonim bağlantıyı paylaş", en: "Share your anonymous link" },
  taskReply: { tr: "Bir mesaja yanıt ver", en: "Reply to a message" },
  taskBio: { tr: "Instagram biyografine bağlantı ekle", en: "Add the link to your Instagram bio" },
  bioHint: { tr: "Bağlantı kopyalandı. Instagram > Profili düzenle > Bağlantılar bölümüne yapıştır.", en: "Link copied. Paste it in Instagram > Edit profile > Links." },
  levelUp: { tr: "Çabalarını bir üst seviyeye taşı!", en: "Take it up a level!" },
  gameSub: { tr: "Arkadaşının en gizli sırlarını öğren", en: "Find out your friends' deepest secrets" },
  gameShare: { tr: "Oyunu paylaş", en: "Share the game" },
  editProfile: { tr: "Profili düzenle", en: "Edit profile" },
  back: { tr: "Geri", en: "Back" },
  sendTo: { tr: "için anonim mesaj", en: "anonymous message" },
  anonNote: { tr: "Kimliğin gizli kalır. Kayıt ya da uygulama gerekmez.", en: "Your identity stays hidden. No sign-up or app needed." },
  platformIg: { tr: "Hikâyende", en: "Story" },
} as const;
export type NglKey = keyof typeof D;
export const ngl = (k: NglKey): string => D[k][getLocale()];

export type Platform = "instagram" | "snapchat" | "whatsapp" | "x";
export const PLATFORMS: ReadonlyArray<{ id: Platform; label: string; mark: string; bg: string }> = [
  { id: "instagram", label: "Instagram", mark: "IG", bg: "linear-gradient(135deg,#f9ce34,#ee2a7b 55%,#6228d7)" },
  { id: "snapchat", label: "Snapchat", mark: "👻", bg: "#fffc00" },
  { id: "whatsapp", label: "WhatsApp", mark: "WA", bg: "#25d366" },
  { id: "x", label: "X (eski Twitter)", mark: "X", bg: "#000" },
];
/** "2. Adım" başlığı platforma göre. */
export const stepTwo = (p: Platform): string => {
  const l = getLocale();
  const name = PLATFORMS.find((x) => x.id === p)!.label.replace(" (eski Twitter)", "");
  if (l === "en") return p === "whatsapp" ? "Step 2: Share the link in your WhatsApp Status" : p === "x" ? "Step 2: Post the link on X" : `Step 2: Share the link in your ${name} Story`;
  return p === "whatsapp" ? "2. Adım: Bağlantıyı WhatsApp Durumunda paylaş" : p === "x" ? "2. Adım: Bağlantıyı X'te paylaş" : `2. Adım: Bağlantıyı ${name} Hikâyende paylaş`;
};
