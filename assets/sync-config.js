// Настройки синхронизации для страниц account.html и buy.html. Заполнить при запуске (см. stickwell-sync/SETUP.md).
const SYNC = {
  supabaseUrl: 'https://awkjcfuxqaamqflsblgx.supabase.co',
  anonKey: 'sb_publishable_rtMwGUWW8EaKdaVCKIgv5Q_0lApQihh',               // публичный ключ Supabase (anon), его можно показывать
  paddleToken: '',                        // client-side token из Paddle → Developer tools → Authentication
  paddleSandbox: true,                    // true — тестовые платежи; перед запуском поставить false
  prices: { year: '', month: '' }         // id цен из Paddle → Catalog (pri_...)
};
// Язык страницы: ?lang=ru или язык браузера
const RU = /^ru/i.test(new URLSearchParams(location.search).get('lang') || navigator.language || '');
const T = (en, ru) => RU ? ru : en;
