import { THEMES, themeAccent } from "../../shared/domain/validators";
import { Avatar } from "./ui";

/** NGL tarzı soru kartı: avatar + @kullanıcıadı + soru metni; tema rengine göre gradyan. Hem sahip hem ziyaretçi görünümünde kullanılır. */
export function QuestionCard({ username, avatarId, prompt, themeId, children }: { username: string; avatarId: string; prompt: string; themeId: string; children?: React.ReactNode }) {
  const accent = themeAccent(themeId);
  return (
    <section className="qcard" data-testid="question-card" data-theme={themeId} style={{ ["--accent" as string]: accent }}>
      <div className="qcard-top">
        <Avatar id={avatarId} size={84} />
        <div className="qcard-user">@{username}</div>
      </div>
      <h2 className="qcard-prompt" data-testid="card-prompt">{prompt}</h2>
      {children}
    </section>
  );
}

export const FREE_THEMES = THEMES.filter((t) => !t.premium);
