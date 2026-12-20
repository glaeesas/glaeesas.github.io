/* Old file name kept so existing game pages and saved links still work.
   The code lives in /JS/terms-of-service-gate.js. */
(function () {
  var src = '/JS/terms-of-service-gate.js?v=20261220names1';
  if (document.readyState === 'loading') {
    document.write('<script src="' + src + '"><\/script>');
    return;
  }
  var s = document.createElement('script');
  s.src = src;
  s.async = false;
  (document.head || document.documentElement).appendChild(s);
})();
