const escape = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export function loginPage({ error = '', setup = false } = {}) {
  const form = setup
    ? '<p class="notice">Admin setup is required. Follow START_HERE_GUJARATI.txt in your download, add the environment settings and restart the app.</p>'
    : '<form method="post" action="/admin/login"><label for="email">Email address</label><input id="email" name="email" type="email" autocomplete="username" maxlength="180" required><label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" maxlength="1024" required><button type="submit">Sign in</button></form>';
  return [
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
    '<meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#0e3852"><title>Sign in | Dhanaakshi Corporation</title>',
    '<link rel="icon" href="/assets/favicon.svg"><style>',
    '*{box-sizing:border-box}body{min-height:100svh;margin:0;display:grid;place-items:center;background:#f5f7fa;color:#0e3852;font:16px/1.5 system-ui,sans-serif;padding:20px}',
    'main{width:min(100%,440px);border:1px solid #dce5eb;background:#fff;padding:clamp(24px,5vw,42px);border-radius:12px;box-shadow:0 18px 48px #0e385216}',
    '.logo{display:block;width:210px;max-width:100%;aspect-ratio:756/201;background:#0e3852;mask:url(/assets/logo-white.png) center/contain no-repeat}',
    'h1{margin:20px 0 6px;font-size:clamp(26px,5vw,32px)}p{margin:0 0 18px;color:#455a67}form{display:grid;gap:8px}label{font-size:14px;font-weight:650}',
    'input,button{font:inherit;width:100%;min-height:45px;border-radius:5px}input{border:1px solid #b4c3cd;padding:8px 12px;margin-bottom:7px}',
    'input:focus-visible,button:focus-visible,a:focus-visible{outline:2px solid #286586;outline-offset:3px}button{border:0;background:#0e3852;color:white;cursor:pointer;font-weight:700}',
    'a{color:inherit}.return{display:inline-block;margin-top:20px;font-size:14px}.notice{padding:10px 12px;border-left:3px solid #9e4934;background:#fff5ed;color:#762e1c}',
    '</style></head><body><main><a class="logo" href="/" aria-label="Dhanaakshi Corporation home"></a><h1>Website Admin</h1><p>Sign in to manage the website.</p>',
    error ? '<p class="notice" role="alert">' + escape(error) + '</p>' : '', form,
    '<a class="return" href="/">← Back to the website</a></main></body></html>',
  ].join('');
}
