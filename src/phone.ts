export type Phone = 'ios' | 'android'
/** المتصفح داخل تطبيق آخر، أو متصفح غير Safari على iPhone: لا تُضمن فيه الإضافة إلى الشاشة الرئيسية */
export function place(ua: string, touchMac = false): { phone: Phone | null; right: boolean } {
  const inApp = /FBAN|FBAV|Instagram|Line\/|Snapchat|Twitter|TikTok|musical_ly|LinkedInApp|GSA\//.test(ua)
  if (/iPhone|iPad|iPod/.test(ua) || (touchMac && /Mac/.test(ua))) return { phone: 'ios', right: !inApp && /Version\/[\d.]+.*Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo|Brave|YaBrowser/.test(ua) }
  return /Android/.test(ua) ? { phone: 'android', right: !inApp && !/; wv\)/.test(ua) } : { phone: null, right: false }
}
/** موضع زر المشاركة: في وسط شريط Safari السفلي على iPhone قبل iOS 26. بعده يختاره المستخدم من الإعدادات، وعلى iPad هو في الأعلى، فلا نشير إلى موضع لا نعرفه */
export function shareSpot(ua: string): 'bottom' | 'dots' | 'top' {
  if (!/iPhone|iPod/.test(ua)) return 'top'
  return Number(/Version\/(\d+)/.exec(ua)?.[1] ?? 0) >= 26 ? 'dots' : 'bottom'
}
