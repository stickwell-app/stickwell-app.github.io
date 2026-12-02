// Настройки синхронизации для страниц account.html и buy.html. Заполнить при запуске (см. stickwell-sync/SETUP.md).
const SYNC = {
  supabaseUrl: 'https://awkjcfuxqaamqflsblgx.supabase.co',
  anonKey: 'sb_publishable_rtMwGUWW8EaKdaVCKIgv5Q_0lApQihh',               // публичный ключ Supabase (anon), его можно показывать
  paddleToken: 'test_dbccf078e95f749c05b86c1ba01',                        // client-side token из Paddle → Developer tools → Authentication
  paddleSandbox: true,                    // true — тестовые платежи; перед запуском поставить false
  prices: { year: 'pri_01m8vqyjzysyynag4w22mk61r1', month: 'pri_01m8vqzpqy3zmw8wp3mc9ntqy0' }         // id цен из Paddle → Catalog (pri_...)
};
// Язык страницы: ?lang=ru или язык браузера
const RU = /^ru/i.test(new URLSearchParams(location.search).get('lang') || navigator.language || '');
const T = (en, ru) => RU ? ru : en;
