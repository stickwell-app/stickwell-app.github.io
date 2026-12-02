// Настройки синхронизации для страниц account.html и buy.html. Заполнить при запуске (см. stickwell-sync/SETUP.md).
// Paddle: боевые платежи. Для теста с песочницей откройте buy.html с ?sandbox=1 (тестовые карты, деньги ненастоящие).
const PADDLE = {
  live:    { token: 'live_f1ce37cc87ed99ea56093cf68b1',
             prices: { year: 'pri_01m8vy05zqcz5y974qdjzb7gqs', month: 'pri_01m8vy0n59db3yjj9vgd2yr7q1' } },
  sandbox: { token: 'test_dbccf078e95f749c05b86c1ba01',
             prices: { year: 'pri_01m8vqyjzysyynag4w22mk61r1', month: 'pri_01m8vqzpqy3zmw8wp3mc9ntqy0' } }
};
const SANDBOX = new URLSearchParams(location.search).get('sandbox') === '1';
const SYNC = {
  supabaseUrl: 'https://awkjcfuxqaamqflsblgx.supabase.co',
  anonKey: 'sb_publishable_rtMwGUWW8EaKdaVCKIgv5Q_0lApQihh',               // публичный ключ Supabase, его можно показывать
  paddleToken: (SANDBOX ? PADDLE.sandbox : PADDLE.live).token,              // client-side token Paddle (публичный)
  paddleSandbox: SANDBOX,
  prices: (SANDBOX ? PADDLE.sandbox : PADDLE.live).prices                   // id цен из Paddle → Catalog (pri_...)
};
// Язык страницы: ?lang=ru или язык браузера
const RU = /^ru/i.test(new URLSearchParams(location.search).get('lang') || navigator.language || '');
const T = (en, ru) => RU ? ru : en;
