// 初回描画の前にテーマと動きの設定を反映し、画面のちらつきを防ぐ。
(function () {
  var storage = globalThis.localStorage;
  var mode = 'personal';
  try {
    var storedMode = storage.getItem('clouddrill:mode');
    if (storedMode === 'personal' || storedMode === 'demo') {
      mode = storedMode;
    } else {
      var legacy = JSON.parse(storage.getItem('clouddrill:preferences') || '{}');
      if (
        legacy &&
        legacy.state &&
        (legacy.state.mode === 'personal' || legacy.state.mode === 'demo')
      ) {
        mode = legacy.state.mode;
      }
    }
  } catch {
    mode = 'personal';
  }
  var state = (function () {
    try {
      var raw = storage.getItem('clouddrill:preferences:' + mode);
      if (!raw && mode === 'personal') raw = storage.getItem('clouddrill:preferences');
      return JSON.parse(raw || '{}').state || {};
    } catch {
      return {};
    }
  })();
  var theme = state.theme;
  if (theme !== 'light' && theme !== 'dark') {
    theme = globalThis.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  globalThis.document.documentElement.dataset.theme = theme;
  if (state.reduceMotion) globalThis.document.documentElement.dataset.reduceMotion = 'true';
})();
