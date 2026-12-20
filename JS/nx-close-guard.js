/* Old file name kept so existing game pages and saved links still work.
   The code lives in /JS/leave-game-confirmation.js. */
(function () {
  var src = '/JS/leave-game-confirmation.js?v=20261220names1';
  if (document.readyState === 'loading') {
    document.write('<script src="' + src + '"><\/script>');
    return;
  }
  var s = document.createElement('script');
  s.src = src;
  s.async = false;
  (document.head || document.documentElement).appendChild(s);
})();
