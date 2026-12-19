import type { Language } from "./geography";

const copy = {
  title: ["My drafts", "我的草稿", "Meine Entwürfe"],
  note: [
    "Development account · Use fictional data only. Drafts are private by default. Only trips you add to the sandbox appear in its search.",
    "开发账户 · 请仅使用虚构数据。草稿默认私有，只有主动加入沙箱的行程才可被其他测试者搜到。",
    "Entwicklungskonto · Nur Testdaten verwenden. Entwürfe sind zunächst privat. Nur aktiv freigegebene Reisen erscheinen in der Sandbox-Suche.",
  ],
  logout: ["Log out", "退出登录", "Abmelden"],
  logoutRetry: [
    "Drafts are hidden. If sign-out did not finish, try again.",
    "草稿已隐藏。如果退出尚未完成，请重试。",
    "Entwürfe sind ausgeblendet. Versuche die Abmeldung bei Bedarf erneut.",
  ],
  cancel: ["Cancel", "取消", "Abbrechen"],
  save: ["Save draft", "保存草稿", "Entwurf speichern"],
  saved: ["Draft saved", "草稿已保存", "Entwurf gespeichert"],
  link: [
    "Open the confirmation link in your email in this browser. You can then access your drafts.",
    "请在当前浏览器打开邮件中的确认链接，验证后即可查看草稿。",
    "Öffne den Bestätigungslink aus deiner E-Mail in diesem Browser, um zu deinen Entwürfen zu gelangen.",
  ],
  useLink: ["Use an email link", "使用邮件链接", "E-Mail-Link verwenden"],
  usePassword: ["Use a password", "使用密码", "Passwort verwenden"],
  sendLink: ["Send email link", "发送邮件链接", "E-Mail-Link senden"],
  useCode: ["I received a code", "我收到的是验证码", "Ich habe einen Code erhalten"],
  linkFailed: [
    "We couldn't finish signing you in. Try logging in again from the same browser.",
    "未能自动登录。请在同一浏览器重新登录。",
    "Die automatische Anmeldung ist fehlgeschlagen. Melde dich im selben Browser erneut an.",
  ],
  verify: ["Enter the code from your confirmation email.", "输入确认邮件中的验证码。", "Gib den Code aus der Bestätigungsmail ein."],
  conflict: [
    "This draft has changed or is unavailable. Reload to see your latest drafts.",
    "草稿已被修改或不可用，请重新加载最新草稿。",
    "Der Entwurf wurde geändert oder ist nicht verfügbar. Lade deine Entwürfe neu.",
  ],
  offline: [
    "Account service unavailable. Check your local Supabase and database configuration.",
    "账户服务暂不可用。请检查本地 Supabase 和数据库配置。",
    "Kontodienst nicht verfügbar. Prüfe die lokale Supabase- und Datenbankkonfiguration.",
  ],
  invalid: [
    "Check the China–Germany route, dates and positive measurements. Arrival must be on or after departure.",
    "请检查中德路线、日期及大于零的重量和体积。到达日期不能早于出发日期。",
    "Prüfe die Strecke zwischen China und Deutschland, die Daten und die positiven Maße. Ankunft frühestens am Abreisetag.",
  ],
  reload: ["Reload drafts", "重新加载草稿", "Entwürfe neu laden"],
  changed: ["Your session changed. Sign in again.", "会话已变更，请重新登录。", "Deine Sitzung hat sich geändert. Melde dich erneut an."],
} as const;

export function privateCopy(lang: Language) {
  const index = { en: 0, zh: 1, de: 2 }[lang];
  return Object.fromEntries(Object.entries(copy).map(([key, values]) => [key, values[index]])) as Record<keyof typeof copy, string>;
}
