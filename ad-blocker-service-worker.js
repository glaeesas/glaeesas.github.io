/* Ad-network blocker and game hosting for the whole site.
 *
 * Served from the site root so it controls every page (a worker under /JS/ could only control
 * /JS/). Some games rebuild their page in a fresh document and re-create ad <script> tags there,
 * which an in-page blocker cannot always reach; those requests still pass through this worker.
 * Everything that is not an ad is fetched normally and never cached.
 *
 * Game files live in the nullx-games R2 bucket under the old Games/ keys. The public game
 * path is now /g/. Requests for /g/ are answered from the bucket (mapped to the old Games/
 * keys) or from the GitHub Pages copy, so a game keeps its saves (localStorage belongs to
 * this site) and the close guard / terms gate below. Old /Games/ links redirect to /g/.
 */
var AD_HOSTS = [
  'googlesyndication.com', 'googleadservices.com', 'doubleclick.net', 'googletagmanager.com',
  'google-analytics.com', 'googletagservices.com', 'imasdk.googleapis.com', '2mdn.net',
  'adinplay.com', 'adnplay.com', 'script.ac', 'adthrive.com', 'raptive.com', 'marmalade.tv',
  'taboola.com', 'outbrain.com', 'propellerads.com', 'adsterra.com', 'exoclick.com',
  'juicyads.com', 'popads.net', 'popcash.net', 'onclickads.net', 'monetag.com', 'adcash.com',
  'tsyndicate.com', 'hilltopads.net', 'ezoic.net', 'nitropay.com', 'playwire.com',
  'venatusmedia.com', 'gamemonetize.com', 'gamedistribution.com', 'adnxs.com', 'criteo.com',
  'revcontent.com', 'mgid.com', 'scorecardresearch.com', 'quantserve.com', 'hotjar.com',
  'connect.facebook.net', 'btloader.com', 'confiant.com', 'snigelweb.com', 'freestar.com',
  'pubmatic.com', 'rubiconproject.com', 'poki.com', 'poki-sdk', 'game-cdn.poki.com',
  'crazygames.com', 'sdk.crazygames.com', 'gdsdk.com', 'html5.gamedistribution.com'
];
var AD_PATH = /\/(pagead|adsbygoogle|adserver|ads?\.js|adframe|prebid|popunder|banner-ads?)\b/i;

function isAd(url) {
  var u;
  try { u = new URL(url); } catch (e) { return false; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
  var host = u.hostname.toLowerCase();
  for (var i = 0; i < AD_HOSTS.length; i++) {
    var d = AD_HOSTS[i];
    if (host === d || host.slice(-(d.length + 1)) === '.' + d) return true;
  }
  return u.hostname === self.location.hostname && AD_PATH.test(u.pathname);
}

self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (event) { event.waitUntil(self.clients.claim()); });


/* ---- Games hosted in the R2 bucket ---------------------------------------
 * The bucket keeps the old Games/<folder>/... keys. Public /g/<folder>/ paths map
 * to those keys, so a game's relative asset links keep working without any R2 changes.
 * /g/_sync/ is site code used by the dashboard and settings pages, not a
 * game, so it stays on GitHub Pages.
 *
 * Game HTML is cached for 5 minutes and everything else for an hour. A longer
 * time would be faster, but a game fixed under the same file names would then
 * keep showing the old copy for days.
 */
var GAMES_BUCKET = 'https://pub-73e000427ec547d69dd99e78cd74442e.r2.dev';
var GAMES_FROM_BUCKET = true;

function isGameUrl(url) {
  try {
    var u = new URL(url);
    if (u.origin !== self.location.origin) return false;
    if (u.pathname.indexOf('/g/') !== 0) return false;
    if (u.pathname.indexOf('/g/_sync/') === 0) return false;
    return true;
  } catch (e) {
    return false;
  }
}

function isLegacyGameUrl(url) {
  try {
    var u = new URL(url);
    if (u.origin !== self.location.origin) return false;
    return u.pathname.indexOf('/Games/') === 0;
  } catch (e) {
    return false;
  }
}

/* ---- Account wall for game pages -----------------------------------------
 * The site's sign-in gate writes a timestamp into this Cache API marker only
 * after Supabase confirms a real session. A worker cannot read localStorage,
 * and browsers hide cookies from its requests, so Cache API is the shared
 * signal. Cache missing means this browser has no gate data (or storage is
 * blocked), and games keep working; an existing cache with no fresh marker
 * means the visitor has not signed in, so the game page is sent to the gate.
 */
var AUTH_CACHE = 'nx-auth-gate-v1';
var AUTH_MARKER = '/__nx_auth_marker__';
var AUTH_MAX_AGE = 2 * 60 * 60 * 1000;

function hasFreshAccountMarker() {
  if (typeof caches === 'undefined') return Promise.resolve(true);
  var key = new URL(AUTH_MARKER, self.location.origin).href;
  return caches.has(AUTH_CACHE).then(function (exists) {
    if (!exists) return true;
    return caches.open(AUTH_CACHE).then(function (cache) {
      return cache.match(key);
    }).then(function (hit) {
      if (!hit) return false;
      return hit.text().then(function (value) {
        var written = Number(value);
        if (!isFinite(written) || written <= 0) return false;
        var age = Date.now() - written;
        return age >= 0 && age < AUTH_MAX_AGE;
      });
    });
  }).catch(function () { return true; });
}

function guardGameAccount(request) {
  return hasFreshAccountMarker().then(function (allowed) {
    if (allowed) return guardGamePage(request);
    var url = new URL(request.url);
    var next = url.pathname + url.search;
    var target = new URL(
      '/?nxauth=required&next=' + encodeURIComponent(next),
      self.location.origin
    ).href;
    return Response.redirect(target, 302);
  });
}

/* R2 stores objects by exact key and does not turn a directory into index.html,
 * so a game opened as /g/<folder>/ is asked for as Games/<folder>/index.html here.
 */
var GAME_SLUGS = {"000582de1e82":"bonkers","00ef2dae087d":"vex3","01ba490dbe21":"snowball-io","01bd53c3f943":"escalating-duel","01dadf63e48e":"haroldsbadday","01ff2d351294":"castlevania-harmony-of-dissonance","02202f62eb85":"summer-rider-3d","02462a3431f7":"btd3","029463ea4555":"silk-melody","031d206f54ab":"zuma","031e44735c3b":"silver","03365b09be76":"achievement-unlocked-3","03447381861c":"banditgunslingers","038d6a6e5604":"sonic1scorerush","03c2775d7a27":"stick-with-it","0464eef0eac7":"icy-purple-head","04f6e90b2676":"super-kid-adventure","050317c04c5d":"streetfighter2cearcade","0517fede96f3":"serving-up-madness","05304d93501d":"fuchsiax","05512ec46157":"sushi-unroll","056d328dfb8d":"super-mario-crossover","05dcb269f260":"basketball-frvr","06173da49859":"beach-boxing-simulator","063c944417dc":"electric-man-2","0684e82b66a4":"temple-run-2","068c8f1be626":"bulletforce","070c38cbffc1":"ben-10-protector-of-earth","073d9d2a5516":"space-wars-battleground","0774808d9d5a":"glover","078a1a186049":"speed-stars","0792a57c85c7":"cover-orange-players-pack","07a4dba9748f":"gobble","07ab103d1cb5":"skinwalker","082f537303b4":"offline-paradise","08531532d787":"hero3flyingrobot","08fa0ed167c8":"skibshooter","0a2df365e397":"amigo-pancho-2","0a4daa6761fb":"skibidi-in-the-backrooms","0a80603c55ab":"BSV","0b8c62c12816":"super-mario-bros-3","0b943d8fc3fe":"swordfight","0c11573f4a5d":"duck-life-2","0c12b7a5e56b":"gunnight","0c419784cef3":"into-space-2","0c6ec3b8546c":"cheese-is-the-reason","0c8254ae493d":"subway-surfers-havana","0c9fb56750e2":"goal-south-africa","0ca9f3b3a293":"bad-ice-cream","0cba9edca0de":"backyardsoccer","0cc4d5cf9997":"george-and-the-printer","0d01e29d2a08":"super-mario-63-redux","0d54b25f4126":"raftwars2","0d8870d4cbe9":"Bitcoin","0e2ae65a9466":"skywire","0e44c10aea5b":"another-world","0e4d10b68b0f":"1-on-1-soccer","0e5300a61ce9":"raftwars","0e5526d84551":"bloons-player-pack-2","0e653fcdb257":"innkeeper","0eabe7c2b405":"handshakes","0ed815a20cae":"blocky-snakes","0f270550f0d6":"sonny-2","0f28873920e8":"battle-simulator","0f876d7dae2e":"solitaire","0f89dc640d13":"ragdoll-playground","106e0d11a218":"whack-your-boss","10b8264e716b":"skate-it","114ae6eb8a94":"into-space","115e4d8b4b8b":"santy","118ab7bc4f86":"sega2gg","11a17e6c0344":"slide-in-the-woods","11e185355b30":"time-shooter-2","120266e4bccb":"subway-surfers-monaco","1232979b98ae":"castlevania-bloodlines","126cc74d1113":"impossible-quiz-2","1288a87e8237":"balls-and-bricks-good","129f6845a428":"Vex","12bdcc1b131e":"angry-birds-slingshot-frenzy","135a4da19420":"bridge-race","13690ca1a5c4":"dr-does-chemistry-quiz","136f75543705":"waterworks","141aa8baeab1":"cloverpit","1466ed634a9d":"sonic-spinball","14947ef7fc83":"ADOFAI","14b1c663b1b5":"gran-turismo-2","15a98c948296":"chickencs","15ddf43b0785":"penalty-kick","164336c11f34":"solar-smash","164d67183706":"sugar-sugar","166d4e37156d":"subway-surfers-buenosaires","1673e0887316":"star-fox","1688d1dd0e48":"batter-up","168e2e4af2e1":"dokidoki","16e795bfc074":"table-tennis-world-tour","17117ea77abc":"sonicinsm64","1735f50f6d05":"yoshisstrangequest","174892a14626":"side-effects","17590bd71f47":"dinodudes","1761d9d15615":"steal-a-brainrot","178c01f8fd0a":"loz1","17d52a1dfc81":"icefishing","17d8ad4e89de":"hardware-tycoon","17f41faafdb4":"badbodyguard","1849b33e01b6":"battlezone","186648ed7a41":"subway-surfers-berlin","186cd0c82674":"spewer","18772079027a":"decision","1920e4559d93":"gangster-bros","19923fa4623a":"into-space-3","19b9807765b5":"jetrush","1a167cbf5e22":"smash-karts","1a2ab179b19a":"cover-orange-players-pack-2","1a782d810293":"binding-of-isaac-demo","1acd456e3f16":"sniper-shot","1b72d7105001":"indian-truck-simulator","1be93aac226e":"balantro","1c1d3a7221a8":"dbzsuperwarriorssonic","1c6435957775":"bounce-back","1c83ce3ff6fe":"sift-heads-cartels-act-2","1c989e325d3c":"edelweiss","1cfbb508825e":"takeover","1d5fd095392f":"inkgame","1d9666298efc":"subway-surfers-barcelona","1e323cefd302":"slope-plus","1e550dddf906":"checkers","1e5dfaf0c35a":"volley-random","1e786daf572b":"big-shot-boxing","1e8920ead9bb":"agario-lite","1eb213613c23":"animalcrossingwildworld","1ee23153caff":"bubble-tanks","1ef736c1136e":"sift-heads-cartels-act-3","1f39628a7b92":"carcrash3","1fa064b0c9dd":"ahoysurvival","1fe0ecd8860b":"blackjack","20520ef7c9df":"amigo-pancho-4","20b1a30a1494":"chicken-scream","20bc92ed928c":"baseballbros","20cd5dc549fd":"akumanor-gaiden","20faa2b91e51":"super-mario-world","21b2c27dc503":"big-time-butter-baron","21bfd3164bb1":"sonic-advance-3","21bfe9b77017":"bmx2","21ed58a4e74d":"uno","22a9ef25200c":"hill-climb-racing-lite","22d971a1772a":"vex6","235643814345":"space-is-key","236f2adf696f":"game-and-watch-collection","23733e4fe448":"adarkroom","245be929a0c4":"abandoned-3","24a6bca29366":"mutilateadoll","24d9ba6cc957":"endless-war-4","25746006d31a":"bearbarians","257ba10c7ea4":"sprinter","2580e26e714a":"red-tie-runner","259934810e6d":"Dogeminer1","25a505bd6e6f":"jumping-shell","25d1ae8bd1e5":"amidst-the-sky","25d733d3673a":"bloodmoney","260412154434":"baseball","2613d0279b5b":"stickman-kingdom-clash","2622fe9b6c6a":"boxhead-2play-rooms","26448478e9b7":"blood","26abae981642":"cyberbung-racing","26e901e60ce6":"gunsmoke","26fe705be2a2":"subway-surfers-mexico","273e3e307098":"rolly-vortex","27f9434baa58":"supercold","285187df55c2":"defendyournuts2","28a9b7679bd4":"geometryvibes","2945e29a5c08":"upgrade-complete-2","298489d4d896":"the-re-up","29a37d6c5051":"mr-mine","2ab301d4cbc3":"class-of-09","2ad9b83097ed":"arenaking","2b13ef5caaec":"super-smash-flash-2","2bbfcd0e6086":"bloons-player-pack-1","2c1838c682cf":"sniper-v2","2c3e44bc2368":"snowbrosgenesis","2cc1a108170d":"alien-sky-invasion","2d40163b47bf":"castlevania","2dcd24b90b83":"bloons-player-pack-4","2dddd39c9883":"secret-of-mana","2e432ea8db60":"ancientsins","2ef9d7a2e3c9":"earthbound","2f214b890d30":"boba-simulator","2f72d7e11a2b":"castlevania-2","2fde22e83a3c":"2048","2ff5c993d031":"Dogeminer2","3014889ab757":"yumenikki","305cda9d4452":"seven-days","307e3db6d195":"hellron","3092e295ce35":"snail-bob-3","3099dd29afc9":"storm-the-house-2","30bb0a8a1a73":"leader-strike","3107d3017f5b":"eaglercraft-odd-future","310f553ead39":"akoopas-revenge","3140e4843fc8":"schoolboy-runaway","3196ad386964":"celeste-mario-dx","31c0538a74f2":"sereni-trove","31f44e3b254d":"crunchball-3000","322bc7b3cd32":"ultimate-mortal-kombat-3","3240c4a2648c":"sierra-7","3324df7d65c2":"snail-bob-2","339a2117b183":"daddish","33b720c9729f":"bubble-tanks-2","34147e14ca56":"sonic-advance-2","3421afdd4545":"push-your-luck","3459182822b8":"stick-rpg","34c5050251be":"kirby-soft-and-wet","34fee4ad71b2":"cut-the-rope","35022502d80c":"running-fred","354a272f12fa":"backyard-baseball-10","3559f7151059":"awesome-tanks-2","359f53880303":"gangsta-bean-2","364cfc6d385c":"glory-hunters","368e646f1ea0":"earn-to-die","3690c0580199":"bloons","3696c5e65c36":"bcadventure","3704ff7256b5":"sandboxcity","37102e85d8c7":"ricochetkills2","374888b16045":"bloxorz","377fa614d50e":"bad-bodyguards","37c9f27db361":"bitplanes","38070b42bb02":"centipede","38250ef2e120":"enchain","3854d4f9e750":"fnaf4","385d30b1017a":"boxhead-nightmare","38bbc501378d":"contra","38c3ea93e2bd":"digdug","38fe37a18c6f":"tecmo-bowl","3905f4972aa3":"bubble-shooter","391ea7f9eb37":"hauntedschool","392a9b6ccf0f":"civiballs","394fd3005f29":"slime-laboratory","39ac3e41e0d6":"blazedrifter","3a39877252bc":"10-minutes-till-dawn","3a41e452cf02":"galaga","3b8a754f6b98":"GunMayhem","3c2136e6e479":"raze3","3c7568bd8e49":"going-balls","3cb5b82cc1c0":"1v1-lol","3cd8b157e53d":"drift-boss","3ce040aaa54f":"ace-combat-3","3cedf2275374":"youvs100skibidi","3d9d841be039":"apesvshelium","3dc6a9fe98da":"core-ball","3e201d88e675":"bad-piggies","3e35819c7fb9":"angry-birds","3e4c8ce39dba":"ASRP","3e4dc5887bfe":"stealth-master","3e9c78bd04be":"armor-mayhem-2","3ef52b4fb508":"car-eats-car-2-deluxe","3eff6a8d5a22":"boxing-random","3f11edd349c8":"sausage-flip","3f633e2c3cbf":"btd6-scratch","3f71cf0bf8ae":"subway-surfers-houston","414f043a8fdb":"simcity-64","42398a0d85c9":"ballblast","424726189c5e":"luckyblockobby","424db51dc294":"learn-to-fly-3","42b1b98f6fdf":"subway-surfers-zurich","43036a6cb329":"baby-kaizo-world","4379050c429f":"hanger2","439c8cad5c98":"earth-taken-3","445319b09b1f":"codercraft","44e58e9d864b":"fancy-pants-adventures","451df97f544d":"stick-slasher","4530e243138d":"subway-surfers-london","453a0f407ecb":"backyard-football","458751cd9fe3":"rocket-league","45899aa75939":"zombotron","45ac36af274b":"bearsus","45bcd7d622a2":"cannon-balls-3d","45ca3f80c5f7":"cats-love-cake-2","45d41cb1027a":"lozminishcap","45dfd019f943":"papas-wingeria","46757e2a5459":"tag","4683297db40c":"upgradecomplete","46b0df66a22e":"snow-bros","46fae34c1236":"sportsheads-icehockey","46faff135e52":"getting-over-it","475603948932":"scarlet-shift","47c95adef69a":"rise-higher","47edad70fd9a":"wordle","47f848614bf7":"killover","4810cdd5b532":"yarsrevenge","487cb679aa08":"getaway-shootout","488096345760":"sandtris","48c8ad7c90e4":"shadow-courier","49e8584b280f":"sovereignoftheskys","4aee90d8ab65":"youarelucky","4b534b298944":"bubble-tanks-arenas","4b5932fa6edf":"drivemad","4b6c1197b13c":"saihatestation","4b85aeb4108c":"subway-surfers-st-petersburg","4ba7c70c910c":"slicemaster","4bfcdc2e81cb":"lonewolf","4c0c75cda70d":"archery-world-tour","4c25c4878227":"super-mario-63","4c769661803a":"bob-the-robber-2","4c76986ab38e":"bleach-vs-naruto","4cac39b17eac":"vampiresurvivors","4cc81ac6a17b":"grey-box-testing","4d3c381de1da":"good-boy-galaxy","4d4aea0bcd07":"babeltower","4d84e4bb95b4":"retrobowl","4dfb6cc12a33":"geometry-dash-lite","4e3ca88eb633":"shantae","4e4d0c10b623":"tasty-planet","4f2d06ff5f80":"binding-of-isaac-wrath-of-the-lamb","4faafb74e09c":"burrito-bison-launcha-libre","507a775595ef":"btd2","5092d754e8a7":"fragen","50c2c2f3f822":"buck-bumble","50ce4374ab49":"adventure capitalist","50e2a49ab4da":"webfishing","50f6ba4dd8fb":"gun-mayhem-2","5105743aa6c6":"alien-transporter","514ca1b89686":"effing-machines","514fd953b4ca":"deadzed","51a1e21fb0be":"raze2","5244049d4b29":"zombie-derby-2","529c8cb5a9e1":"angry-birds-space","52c66803c578":"slice-it-all","52e6653c5e11":"swords-and-souls","52eb244d41ff":"throw-a-potato-again","5304e8088fbe":"decision2","53281a88c765":"subway-surfers-iceland","53a33ac430ed":"strikeforce-kitty-last-stand","54aca3a9f040":"silk","54ad1908f1dc":"street-fighter-2","54c89cc0e9fa":"sonicclassics","550fcf56a4ce":"eagle-ride","5534dd273068":"crazy-chicken-3d","55591886e3f6":"bloons-player-pack-5","5611aeb816f4":"silhouette-showdown","5615bb079e04":"riddle-school-5","56474e136230":"just-one-boss","56c9a6609b7f":"super-drome-bugs","56f1865cf681":"sonic-and-knuckles","5740d376c8f5":"ben-10-galactic-racing","577171e34d3d":"timeshooter3","57bfe76b24ef":"backrooms-2d","582da5676006":"backrooms","585130141023":"factoryballs3","589ed44b6e11":"elasticface","58bc4a81ab50":"arsonate","590cdb6328e5":"celeste","5922ea521f72":"crazy-climber","59aee7f5a4fe":"tank-pixel","5a092ea7530b":"aceattorernefgsdg","5a18ed39147a":"eaglercraft-nebula","5ac2244610e6":"shopping-cart-hero","5ace7a7e2145":"riddle-school","5af5edcdb757":"bigneontowertinysquare","5b102ae6292a":"blobs-story-2","5b39402c32e7":"hipster-kickball","5b3bc17989a8":"fnaf","5bf775d7ee5b":"skywire-2","5c1a92241b0f":"agar","5c72e5a7bc0a":"endless-war-5","5cc47615909a":"basketbros","5dd592ce97a1":"cavestory","5f03fd484f03":"strike-force-heroes","5fcd60f24e26":"bloons-2","5fdd0d0b99c9":"chibi-knight","601f7ad860ab":"awesome-pirates","60594f31a14e":"snail-bob-4","606f9b7e90d2":"the-last-stand","607dea48ceb0":"earthbound-3","60f7a3a0dfb9":"pac-man","611b747e609b":"serious-sam-advance","613cec6d71bd":"sonic-1-mobile","616c28bbd9b7":"akoopas-revenge-2","619fba2e36ab":"castlevania-3","61c36976242d":"insomniary","61e3ef6ba7e1":"learn-to-fly-idle","627b1459aa8b":"achievement-unlocked","627fec097107":"ballistic","629fdaec9e68":"effing-zombies","633de1d1f8b7":"bubble-shooter-pirate","63c6d462539c":"super-house-of-dead-ninjas","63feb73626b3":"blackjack-battle","6468a5f252fc":"cs-1-6","64beebb94d4d":"intrusion","656b96a5880e":"sonichellfiresaga","65dc883b79d3":"9007199254740992","65ed43fb9fcd":"aquaparkio","66109ca14d78":"apple-worm","665c188f4a5d":"duck-life","668cf5e46d67":"backyard-baseball-09","668dc905d3d1":"elytraflight","66b95930d74c":"bitburner","676f457909c9":"dadnme","67f600110db6":"clear-vision-5","67fadc22b5b1":"rooftop-snipers","6810b6c7a21a":"burgertime","6866beeed67e":"crazy-crash-landing","6868b68a5c97":"tiny-fishing","68c33f9130f8":"adventneon","68e195578ce6":"angry-birds-showdown","68e6a7eb3632":"roadoffury","6910a4bed1e7":"deadzed2","692161d291ba":"steep-descent","694ffa1329b6":"brawl-simulator-3d","695907382a1d":"shift3","69bb2913b0e3":"car-crash-3","6a541460b882":"super-chibi-knight","6aad7a131270":"crossy-road","6ac31c2796cd":"orbit-kick","6afc15b433c4":"digtochina","6b5d0008dd37":"assessment-examination","6cf5094ad909":"zelda2thelegendoflink","6d53ec1dd9f8":"the-impossible-game","6d9b3f3c4d7f":"gorescript-classic","6d9dc3ade4ca":"gangsta-bean","6df97761beed":"sonic-the-hedgehog","6ef6d68ad5a0":"space-is-key-2","6f151912f01d":"shred-sauce","6f2fcfc12a14":"clash-n-slash","6f3f3073ec5f":"earthworm-jim-2","6f6dd6b69ff3":"awesome-planes","6f92b0b5c567":"bottle-cracks","6fb8f16ba374":"riddle-school-3","6fbaa25cc9e7":"cookie clicker","6ff485911ced":"santa-run","7078e8b19c00":"scary-teacher-3d","71513691de35":"little-alchemy-2","7169296cad83":"shift","7221c931603f":"shinobi","7274f883256d":"blastronaut","72d67bd42053":"shift-2","7338a1ef3bfe":"fnaf2","7341fe174410":"17-and-0","735951b28a1c":"the-pit","7390497f1217":"capybara-clicker","73d59ccf3a29":"banjo-tooie","7433d108d25d":"skibidi-shooter","7442d896a10e":"bomberman","746b3f1184e0":"btts2","74a6ccda501a":"MotoX3m","74c26eeffaea":"ballz","74d18e9a8354":"superhot","7520b4337920":"bloons-player-pack-3","7564c8d0a162":"super-mario-bros","76106db66f23":"reach-the-core","764e9aaca1e5":"deepest-sword","76506de7813c":"snail-bob","76f61b49415c":"castlevania-circle-of-the-moon","77a104990556":"factoryballs2","78ad5d75c5a3":"ragdoll-drop","78b9fdbf05e7":"sonic-3-and-knuckles","78f420c9a125":"castlevania-aria-of-sorrow","798417ad0cf2":"ghost-trick","79b5639a562f":"shell-survivor","7a03804cc5e3":"basketrandom","7ab9a9189f49":"link-to-the-past","7acd521eb8f6":"fallout","7ae89598db4e":"bubble-tanks-tower-defense","7b7ece7ce702":"hole-io","7ba4e9a0ce66":"stickman-fighter","7c6e02339f5f":"b3313-unabandoned-a2","7c8f69a59559":"sm64land","7d315be83e97":"amigopancho6","7e12e0567bc2":"fashion-battle","7e9f5d4b6584":"gunblood","7ea150844345":"undead-corridor","7ef461a8e9ba":"stacktris","7f3eaf65882e":"riddleschool","7f718f830d32":"bakonmaydie","7f7c17d6935b":"cover-orange-journey-space","7f8299253ef6":"sas-zombie-assault-2","7fc9fee10c7c":"waluigitacostand","7ffcae01c585":"excitebike64","801a56e6a430":"streets-of-rage","803541b9693b":"papas-freezeria","8044b74c6ee1":"soccerbros","80de7f98c729":"lasthorizon","8120927473cc":"asmallworldcup","81805f415e51":"retro-bowl","818ec0eeb2b0":"infinite-craft","81f5058c9144":"jumbo-mario","823bba9645c1":"effing-worms","82daf24e5470":"stealth-assassin","82edeeda25c8":"earthworm-jim","83e848cd38da":"hextris","8485cc4dfd8f":"ben-10-alien-force","84bd12653e9f":"super-liquid-soccer","84db9819cb4c":"learn-to-fly","8516dc313db6":"clu-clu-land","853fc890bcf8":"supreme-duelist-2019","85d576eb11d2":"super-metroid","85ea9c981aae":"shift-at-midnight","8651017510b6":"bomberman-2","86735b66b0c6":"edys-car-simulator","86bfe68f646d":"sea-mongrel","86d4d0d9ee57":"swords-and-sandals-2","8750ca224e75":"cartoon-network-table-tennis-ultimate-tournament","87da0403d295":"chess","87f3bf3f809f":"arceuslegend","881c384f245a":"shotout-4","88827b0f8bc5":"bottlejump3d","888cf5b612a9":"space-company","8891f84d1fbe":"state-io","88da16d895de":"idle-dice","88dd0e92e658":"cactus-mccoy-2","891d5693744e":"helix-jump","89a5e559b0d4":"saul-goodman-run","89c137a78314":"hei$t","89eb2ba06228":"apple-shooter","8a60e3b64cae":"konkr-io","8a82d733e170":"cactus-mccoy","8a831619bd45":"vex5","8aab134df459":"acecombat3","8ab161bd0230":"etrianoddyssey","8aedbd5e1826":"sonic-revert","8b221dbcf033":"gimme-the-airpod","8b9172ef31f3":"super-onion-boy-2","8ba29fe5a666":"blockpost","8bd49ddc9094":"age-of-war","8be418b94856":"pou","8beee0c8315e":"jailbreakobby","8bf729fe4705":"strike-force-heroes-2","8c2c2cd13c4f":"crazy-cars","8c45ffaf5757":"rooftop-snipers-2","8cef307429bb":"bananasimulator","8cf1887c1fd5":"fluidism","8d6f89d4d730":"halflife","8db882dba3c1":"stickman-battle","8e476ef8fd9f":"airline-tycoon-idle","8e533d80ae4b":"baldis-fun-new-school-ultimate","8ed88b61ba93":"ragdrop","908f3f621771":"haunt-the-house","90b3e402b27d":"ragdoll-archers","90bcbfb85873":"creeper-world-2","90bed2a10d12":"papas-pancakeria","90df6b15d96a":"ultrakill","91245b9e42a8":"chess-classic","916f8f303091":"just-hit-the-button","91b8e6c748e7":"diamondhollow","91cad848a3a8":"leafblower","91ced784ae47":"fancypantsadventure2","91eb4a74fb9d":"riddle-school-2","921b537ff596":"strike-force-heroes-3","9265774b358a":"subway-surfers-miami","926c778cf0d6":"theclassroom","938c9b3f927f":"volleyballchallenge","93c03a745771":"apotris","947f5d91d7c2":"slope-3","958c6f1640fd":"tombofthemask","9592d04547ad":"snowroad","95b11bd23cad":"evil-glitch","95dc0edf1186":"clear-vision-3","961bd9c9f8a7":"riddle-transfer","963d66a82a53":"skibidi-toilet-io","966666847bfd":"bob-the-robber","972169f8484d":"tetris-attack","972bf8c2099c":"dieinthedungeon","9743e18fceed":"loderunner","97dabc105b5e":"sort-the-court","97e956fc31cf":"hollow-knight","9809d8ab036a":"helpnobrakes","98511bd9df18":"acecombat2","98f7ed1eeb0c":"bergentruck-201x","993ec947cee3":"bushido-blade","996e2aae37ea":"shrek-2","99cc5ba2bfed":"amigopancho7","9a429e2f6662":"chickenwar","9b6bbff5dcf2":"we-become-what-we-behold","9bdb0d63ed35":"factory-balls","9c0e54f63e40":"granny","9de6bf73e456":"bloodvox","9e2a5d4d09c8":"goldeneye-007","9f15cbc8538f":"solar-sandbox","9f2c09574316":"chrono-trigger","9f37bbb19aef":"redball3","a080b0e1fb80":"papas-pizzeria","a0836f726224":"getyoked","a0b3d65352a6":"sandboxels","a0dfcb5aa23c":"station-meltdown","a100af7b2ce8":"super-mario-bros-2","a107cb7b68a0":"deepersleep","a13e037cbf23":"golddiggerfrvr","a18520c12361":"TAPA","a1e086fdc392":"lozoracleofseasons","a21d5207c551":"sonic-2-mobile","a27e235d2369":"vex4","a2f0fbc109e6":"banjo-kazooie","a35b313d11eb":"segasonicthehedgehog","a3d42f9588a3":"run-3","a4fe057008d8":"slope-2-player","a51a59fffe50":"bubsy","a57669b8230c":"fancypantsadventure","a5f721e83b18":"inclement-emerald","a67034488818":"space-is-key-xmas","a6ad00fec5f0":"bad-parenting","a6e75ae1bccb":"ultimateassassin2","a6fc07b34f5f":"run","a76735486a01":"zombieroad","a7d301881ef6":"storm-the-house","a7d807ab368c":"deltarune","a81fcac0c5d4":"duck-life-4","a823f5ee4ac9":"stick-war-2","a846b6e1c126":"survival-race-v2","a84e9e6adbfa":"glfighters","a8a374a613f2":"amigo-pancho","a8d936d835a8":"kim-jong-un-tile-puzzle","a8f126b70df5":"recoil","a91209671eb4":"slowroads","a9b05181cce3":"strikeforce-kitty","a9f100f16d80":"btd1","aa177c8ec879":"space-invaders","aac93589df61":"scale-the-depths","ab4aad1f9903":"super-fighters","aba1fa5b25b5":"cleanup-io","abd2a1362206":"interactive-buddy","ac84bab14441":"short-life","acbcefb6a345":"alien-hominid","acc98b15ccf2":"sky-race-3d","acccce17675e":"rebuild2","ad57422072e6":"burrito-bison","ad7c01b5dc3d":"baldis-basics","ad932125057a":"ahoy-survival","ad9541873677":"the-flip-side","adcc7ba50b92":"striker-dummies","ae1a7cd445f3":"feedingablackhole","ae21ffc44494":"eggy","ae620688644c":"snow-rider-3d","aeb2f54cb209":"clear-vision-2","aece6a986c3c":"sentry-fortress","aed9bfeafce2":"simpsons-arcade","af0517ee9166":"side-pocket","af833f7d2d52":"bouncybasketball","af8b8b751490":"happy-wheels","affc2fb240db":"chipschallenge","b1225cadf6ab":"stickman-gta-city","b128d465a679":"cookieclicker","b1c1c8b13ffd":"super-dark-deception","b204cffed87a":"ben10-ultimate-alien","b25c455ac9a6":"bank-robbery-2","b282a7ab4c57":"et-the-extra-terrestrial","b2c75b1b26ea":"clear-vision-4","b443a09207bd":"wariowareinc","b463edca4851":"crazy-cattle-3d","b4daaca5fe9c":"scribblenauts","b4e38029a48b":"crash-bandicoot","b563bd8f2d28":"hanger","b5f4cb5625a5":"slot-or-not","b6588a794854":"sands-of-the-coliseum","b6853fcf7698":"stone-grass-mowing-simulator","b6990ddadafc":"subway-surfers-new-orleans","b69dd51ca2dc":"black-knight","b72044ee4497":"earth-taken","b7614581f7dd":"redball","b82eed4e9fcf":"tetris","b86e8cad93c2":"wheely","b87713604dee":"Escaperoad","b8995370493d":"raze","b927342fabb8":"sonic-advance","b98bc102f272":"jetski-race","ba275d2b3760":"papas-taco-mia","ba8bf2a132e8":"space-waves","ba9ddb21162d":"slope","bac95046c690":"kill-the-ice-age-baby-adventure","bafb3f59c44e":"vex7","bb008f855145":"enduro","bc53c96cc8be":"dayintheoffice","bc89fa2f5269":"subway-surfers-winter-holiday","bcc7feb9cabb":"streetfighter1arcade","bccb25ca6a55":"chaos-faction-2","bd051349d7ef":"sonicinsmw","bdc52c199c85":"doodle-jump","be516ebbb537":"stackball","be6525f5a271":"hobo-4","be789ce784ac":"sonic-exe-original","beacc366e8c0":"slenderman-the-8-pages","bee358eeca95":"special-mission","bee8923c1615":"scary-shawarma","beed9e1c3b02":"station-141","c017220db30e":"captain-lang","c0275f433c3d":"cover-orange-journey-pirates","c05dd6054a0a":"evolution","c0a4a9d571d0":"cover-orange-players-pack-3","c0d3c5b1d3f0":"the-impossible-quiz","c293c7f55e50":"rebuild","c2ba8b716310":"bubble-tanks-3","c30a2bf2e5ee":"cod4","c34d7c7167fd":"cheese-chompers-3d","c36d990eb05e":"crazy-penguin-catapult","c3954e7d2037":"super-smash-bros","c3ea038d9e0a":"vex2","c3fe17f170e3":"fireblob","c480623f020b":"amigo-pancho-3","c488ba5f70bc":"IMT","c49052d57e90":"cellar-door","c5742783cb15":"learn-to-fly-2","c5827275fff5":"idlefootballmanager","c5947db90347":"super-star-car","c62114846478":"badmondaysimulator","c63778147371":"star-fox-64","c644b5956253":"space-bar-clicker","c67dbd84335d":"ace-gangster-taxi","c69027428097":"super-mario-kart","c69bf9d8e0ff":"baldis-basics-remastered","c7993f356afc":"DeadSignal","c7c8e20062a7":"lemmings","c8dbe048e89c":"subway-surfers-beijing","c92c22cd125f":"sonic2scorerush","c94a755c853f":"karlson","c99078b3ac9d":"circloo-2","c990add1c806":"egg","c9aff9363e01":"basketballstars","c9b2a65a4421":"streetfighter2arcade","ca0c6e8717b4":"clear-vision","caa65c43cc3b":"wheely-2","cad1e9a0b6b3":"sushi-cat","caf469f190b0":"vvvvvv","cbbcd59cfebd":"stick-merge","ccb37a924b8e":"gunspin","ccf0b4651eb7":"epic-battle-fantasy-5","cd6869205f2d":"temple-of-boom","cd927c2de499":"vex","cdaf1c33b52f":"bio-evil-4","ce02b72f4f06":"zombieexploder","cf0aab11f243":"clash-of-vikings","cf50b67b9e7d":"effing-hail","cf8f01b12f95":"bow-masters","cfaa3f0a9daf":"cover-orange-2","cfbba18f560b":"stickman-hook","cfcb62a9b89e":"adatewithdeath","cfead7de2430":"bad-ice-cream-2","d00eb8e84934":"DBS","d0b7c9d8617e":"bad-time-simulator","d0f6c43289cd":"spelunky-classic-hd","d124f82d1f85":"basket-battle","d15156df8bf5":"stickmerge","d17a0428edd6":"avalanche","d1b97a38466d":"polytrack","d287fe35e448":"btd5","d2df981c58c9":"unicycle-hero","d36a4e16c600":"defendyournuts","d3830b692634":"alienhominidgba","d3ccc28fd782":"shape-transform","d41e7311e575":"deadestate","d45f76be6708":"papas-burgeria","d4c6fb92bef8":"storm-the-house-3","d4d4d1dc8253":"advance-wars-2","d4f0d68931e6":"curve-ball","d51045f96c62":"crazy-plane-landing","d56c76aede7f":"beamrider","d5872727fb0c":"vaportrails","d60804578233":"sonic-and-the-falling-star","d6a0105bb0cd":"balatro","d6d68519115d":"ninjaobby","d7b5034a78aa":"house-of-hazards","d7ec7f3b8d43":"abandoned","d886ca687b72":"scuba-bear","d8b2fe9e8061":"burrito-bison-revenge","d8d131b21309":"trafficjam3d","d8e32a843a53":"table-tanks","d8fc45bb9c9e":"zrist","d9087a846c84":"shc1","d993f2089940":"bomberman-hero","da752f4fc972":"amigo-pancho-5","dae7a4775515":"cover-orange-journey-knights","daea254cc967":"a-dance-of-fire-and-ice","daff2bc7fee0":"six-ways-to-die","db060b0e13ad":"final-earth-2","db14e2399708":"vanguard","db69d2ce9816":"cover-orange","dbd72e68acb0":"kitten-cannon","dc117809bb3b":"TAPA2","dd272efeb179":"strikeforce-kitty-2","de714759cee9":"awesome-tanks","de7b9ef3c39d":"car-destruction-king","de94687c36cd":"telephone-trouble","de9d8424ff67":"car-drawing","debc1156b4d9":"get-on-top","dfbd61f38b18":"run2","dfd4495e4ddc":"warioland4","dff495c6683a":"boxing-live-2","dff57921e703":"earth-taken-2","e0dc046b8a16":"slither-io","e0e6b77c9f57":"cell-machine","e0f71d5c0f4b":"barry-has-a-secret","e0ffeb91b3bb":"strikeforce-kitty-league","e11efc7608f2":"airline","e152e37c7d24":"btd4","e1821f220698":"flappy-bird","e1b86e21c31a":"crystal-castles","e213690be346":"riddle-transfer-2","e2b09e8ca897":"rolling-sky","e2ecd5000243":"commander-keen-4","e33024ccc634":"zombopaclypse2","e34ee23ddc2b":"golden-sun","e3ac90518b43":"eaglercraft-wasm","e3cdf9496d2f":"strikeforcekitty","e42510b2dcd2":"advance-wars","e535fe88b6f9":"amongus","e57b7c2c475a":"soccer-random","e59f1b7d953b":"ages-of-conflict","e5c9b2b66fae":"big-flappy-tower-tiny-square","e6848088cbe7":"golfbattle","e6ac1cc926f4":"redball2","e6b78461e9d2":"stackball-io","e73ef78cdbaa":"sydney-shark","e8249a3cfd16":"iron-snout","e8d28f85d134":"gunknight","e90929dffcf8":"soda-simulator","e94add9bd9ee":"obbyforbrainrot","e988899651e4":"sonic-cd","ea43ba022aba":"wariowarediy","ea48345c724c":"leverwarriors","eaf3b65418a7":"arewethereyet","eb27c176b673":"fisquarium","eb60a41ca4be":"IME","eb909d64c7e2":"swords-and-sandals","ec1202b11b38":"bigicetowertinysquare","ed72977546f7":"clubby-the-seal","ee294856408e":"defendyourcastle","ee5a6e3500df":"blacksmith-lab","eebf1294a148":"bitlife","eee8815cc3dd":"AOC","ef34b561c9b5":"satryn","ef505ccd36f2":"dukenukem3d","efa437c9831f":"blightborne","effa8a8cd30f":"block-the-pig","f04bb15d1049":"alien-hominid-gba","f06924c9ab5e":"subway-surfers-san-francisco","f07e45fc75f8":"n-gon","f0b7724ee9fb":"skate-or-die","f0c1b0e81e16":"skong","f0da973868e5":"basketball-legends-2020","f17efa59494c":"self","f1cdf6cdfd33":"kanyezone","f1f9967762af":"car-king-arena","f273cc2bd351":"qwop","f2fce57e38e5":"lego-batman","f31eac84d531":"age-of-war-2","f3356f41b477":"trucksim","f34639a21d10":"streets-of-rage-2","f38b95ed8d23":"castle-wars-modern","f3a0a07918f6":"skyriders","f4cd46ca0561":"happyroom","f4de35da3204":"asteroids","f4edc809a75b":"switchblade","f4f590cd6a2c":"general-chaos","f50c0a799ce6":"streetfighter2hfarcade","f51766b9db52":"T^3sahurobby","f527b427f862":"dontescape","f537276ec89e":"earn-to-die-2","f6600a7ecf8b":"kirbys-dream-land-3","f78a889af215":"tungbaldibasics","f80d996c66c6":"iq-ball","f8208d03d034":"snow-rider","f884a3e7ba4e":"stick-war","f8b2e47a8bff":"basketball-legends","f8d5c7ebbd91":"underneath","fab5d617a481":"codename-gordon","fb032c7c453b":"super-smash-flash","fb53ba3e79bc":"factoryballs4","fbafd4eaaa70":"fnaf3","fbebadc5a497":"bouncemasters","fbfabcfb6edf":"level-devil","fc22d170b4b4":"a-date-with-death","fc48057ecc5c":"streets-of-rage-3","fc6d6f561bc7":"brotatoAPNG","fc78e49bd762":"super-hot","fcbc25189ebb":"achievement-unlocked-2","fce4350b1b6a":"ace-combat-2","fcf7aab2f73b":"bounty-of-one","fcfa26a24125":"steak-and-jake","fd099852a971":"cluster-rush","fd0b55286dce":"shred-mill","fd3fea04985c":"idle-breakout","fd4c94c40678":"clickerobby","fd524d14dd72":"cover-orange-journey-gangsters","fd57ea304ef3":"yohoho","fdca59365147":"bad-ice-cream-3","fde6ec8169cd":"castaway","fdfbc5912537":"harvest-io","fdff91f40227":"chuzzle","fe1138fefc6b":"sonic-battle","fe194feb90f2":"line-rider","fe9f1fe7b230":"sonic-the-hedgehog-2","fec19398f217":"1","ff083ca051a2":"warfare1944","ff13e5e6f28d":"achilles-2","ff858d30f7ed":"block-blast","ffe06a81d2bd":"scrapyard-dog"};
function bucketSourcePath(pathname) {
  if (pathname === '/g') return '/Games';
  if (pathname.indexOf('/g/') === 0) {
    var rest = pathname.slice(3);
    var cut = rest.indexOf('/');
    var code = cut === -1 ? rest : rest.slice(0, cut);
    var tail = cut === -1 ? '' : rest.slice(cut);
    if (Object.prototype.hasOwnProperty.call(GAME_SLUGS, code)) {
      return '/Games/' + GAME_SLUGS[code] + tail;
    }
    return '/Games/' + rest;
  }
  return pathname;
}

function bucketPath(pathname) {
  var key = bucketSourcePath(pathname);
  if (key.charAt(key.length - 1) === '/') return key + 'index.html';
  return key;
}

function looksLikeFile(pathname) {
  return /\.[a-z0-9]{1,8}$/i.test(pathname);
}

function withSiteCache(response) {
  if (!response.ok || response.status === 206 || response.status === 304) return response;
  var headers = new Headers(response.headers);
  var type = headers.get('content-type') || '';
  headers.set('Cache-Control', /text\/html/i.test(type) ? 'public, max-age=300' : 'public, max-age=3600');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: headers
  });
}

function bucketFetch(request, overridePathname) {
  var u = new URL(request.url);
  var sitePath = overridePathname || u.pathname;
  var headers = new Headers();
  var range = request.headers.get('range');
  if (range) headers.set('Range', range);
  var ifRange = request.headers.get('if-range');
  if (ifRange) headers.set('If-Range', ifRange);
  var etag = request.headers.get('if-none-match');
  if (etag) headers.set('If-None-Match', etag);

  /* r2.dev answers a burst of requests with 403 instead of the file. A game
   * opens dozens of assets at once, so a single try loses some of them; try
   * again a couple of times before telling the page the file is gone. */
  function ask(path) {
    var tries = 0;
    function once() {
      return fetch(GAMES_BUCKET + path + u.search, {
        method: request.method,
        headers: headers,
        mode: 'cors',
        credentials: 'omit',
        redirect: 'follow'
      }).then(function (response) {
        if (response.ok || response.status === 304 || response.status === 404 || tries >= 2) return response;
        tries += 1;
        return new Promise(function (resolve) { setTimeout(resolve, 150 * tries); }).then(once);
      });
    }
    return once();
  }

  var wanted = bucketPath(sitePath);
  return ask(wanted).then(function (response) {
    /* A folder link without the trailing slash: redirect the way GitHub
     * Pages does, so the game's relative asset links resolve correctly. */
    if (response.status === 404 && wanted === bucketSourcePath(sitePath) && !looksLikeFile(sitePath)) {
      return Response.redirect(u.origin + sitePath + '/' + u.search, 301);
    }
    return response;
  }).then(function (response) {
    /* A redirect must reach the browser untouched, not be treated as a miss. */
    if (response.status >= 300 && response.status < 400) return response;
    /* A missing or broken bucket object falls back to the GitHub Pages copy. */
    if (!response.ok && response.status !== 304) return localOrCdn(request);
    return withSiteCache(response);
  }).catch(function () {
    return localOrCdn(request);
  });
}

/* Some mirrored files were never copied into R2 or this repository (Ruffle and
 * several Unity builds are examples). Their /g/_dl/ (or old /Games/_dl/) path
 * still starts with the original CDN host, so that host is the last place to try
 * before giving up. This also keeps working files off R2, which is cheaper.
 */
function mirrorCdnFallback(request) {
  var u = new URL(request.url);
  var m = /^\/(?:g|Games)\/_dl\/(.+)$/.exec(u.pathname);
  if (!m) return null;
  var rest = m[1];
  if (!/^[a-z0-9.-]+\.[a-z]{2,}\//i.test(rest)) return null;
  var headers = new Headers();
  var range = request.headers.get('range');
  if (range) headers.set('Range', range);
  var ifRange = request.headers.get('if-range');
  if (ifRange) headers.set('If-Range', ifRange);
  var method = request.method === 'HEAD' ? 'HEAD' : 'GET';
  return fetch('https://' + rest + u.search, {
    method: method,
    headers: headers,
    mode: 'cors',
    credentials: 'omit',
    redirect: 'follow'
  }).then(function (response) {
    return response.ok ? response : null;
  }).catch(function () {
    return null;
  });
}

function localOrCdn(request) {
  return fetch(request).then(function (local) {
    if (local.ok || local.status === 304) return local;
    var cdn = mirrorCdnFallback(request);
    return cdn ? cdn.then(function (response) { return response || local; }) : local;
  });
}

/* Every game page now lives in this repository, so a page is answered by
 * GitHub Pages and the bucket is only the backup copy. The shared asset
 * mirror under /g/_dl/ (and old /Games/_dl/) is far too big for the site, so
 * those files still come from the bucket first and fall back to the repository copy.
 */
function isBucketAsset(pathname) {
  return pathname === '/g/_dl' || pathname.indexOf('/g/_dl/') === 0 ||
    pathname === '/Games/_dl' || pathname.indexOf('/Games/_dl/') === 0;
}

function localFirst(request) {
  /* Game pages are 32 KB and change with every deploy. A navigation asks the
   * network for the current page instead of replaying a ten-minute-old copy,
   * so a fix shows up on the first reload; other files keep their cache. */
  var options;
  if (request.mode === 'navigate') options = { cache: 'no-store' };
  return fetch(request, options).then(function (response) {
    if (response.ok || response.status === 304) return response;
    if (response.status >= 300 && response.status < 400) return response;
    /* A missing file or a temporary GitHub Pages error still comes from the bucket. */
    return bucketFetch(request);
  });
}

/* Large Class of '09 media comes from raw GitHub; small runtime files stay in R2.
 * raw GitHub hides Content-Range on cross-origin reads, which breaks video, so
 * never send Range and return one full 200 response with the right file type. */
var RAW_SLUGS = {"2ab301d4cbc3": "class-of-09", "298489d4d896": "the-re-up", "ad9541873677": "the-flip-side"};
var RAW_BASE = "https://raw.githubusercontent.com/GLAXYIAS/class-of-09s/main/";
var RAW_TYPES = {webm: "video/webm", mp4: "video/mp4", ogv: "video/ogg", mkv: "video/x-matroska",
  mp3: "audio/mpeg", ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg", wav: "audio/wav", m4a: "audio/mp4",
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", svg: "image/svg+xml"};
function rawMediaUrl(url) {
  try {
    var u = new URL(url);
    if (u.origin !== self.location.origin) return null;
    var m = /^\/(?:g|Games)\/([a-z0-9-]+)\/(game\/.+)$/.exec(decodeURIComponent(u.pathname));
    if (!m || !Object.prototype.hasOwnProperty.call(RAW_SLUGS, m[1])) return null;
    return RAW_BASE + RAW_SLUGS[m[1]] + "/" + m[2].split("/").map(encodeURIComponent).join("/") + u.search;
  } catch (e) { return null; }
}
function rawMediaFetch(request, raw) {
  return fetch(raw, {method: request.method === "HEAD" ? "HEAD" : "GET", mode: "cors", credentials: "omit"}).then(function (r) {
    if (!r.ok) return localFirst(request);
    var ext = "";
    try { ext = (new URL(raw).pathname.split(".").pop() || "").toLowerCase(); } catch (e) {}
    var type = RAW_TYPES[ext];
    if (!type) return withSiteCache(r);
    var h = new Headers(r.headers);
    h.set("content-type", type);
    return withSiteCache(new Response(r.body, {status: r.status, statusText: r.statusText, headers: h}));
  }).catch(function () { return localFirst(request); });
}
function gameResponse(request) {
  if (!GAMES_FROM_BUCKET || !isGameUrl(request.url)) return fetch(request);
  var raw = rawMediaUrl(request.url);
  if (raw) return rawMediaFetch(request, raw);
  if (isBucketAsset(new URL(request.url).pathname)) return bucketFetch(request);
  return localFirst(request);
}


/* ---- Game close guard -----------------------------------------------------
 * Pages under /g/ (and old /Games/) are game pages, so add the small guard script to their
 * HTML. It asks the browser to confirm before a game tab is closed. Games that
 * open in the site's about:blank game tab are handled on the home page itself;
 * this covers games opened directly. Any failure returns the page untouched.
 *
 * The tag uses the full site address, not a root path. Some game pages carry a
 * <base href> pointing at a CDN, which would send a root-path script to the
 * CDN and leave the game without the warning.
 */
var CLOSE_GUARD_TAG = '<script src="' + self.location.origin + '/JS/leave-confirmation.js?v=20261208all2"></script>';
var TOS_GATE_TAG = '<script src="' + self.location.origin + '/JS/terms-of-service-gate.js?v=20261202gate1" defer></script>';

function injectCloseGuard(html) {
  var add = '';
  if (html.indexOf('leave-confirmation.js') === -1) add += CLOSE_GUARD_TAG;
  if (html.indexOf('terms-of-service-gate.js') === -1) add += TOS_GATE_TAG;
  if (!add) return html;
  var at = html.search(/<\/head\s*>/i);
  if (at !== -1) return html.slice(0, at) + add + html.slice(at);
  at = html.search(/<body[^>]*>/i);
  if (at !== -1) {
    var end = html.indexOf('>', at);
    if (end !== -1) return html.slice(0, end + 1) + add + html.slice(end + 1);
  }
  /* A page with neither tag: add after the doctype, never before it, or the
   * browser drops into quirks mode and lays the game out differently. */
  var doctype = html.match(/^\s*<!doctype[^>]*>/i);
  if (doctype) return html.slice(0, doctype[0].length) + add + html.slice(doctype[0].length);
  return add + html;
}

function guardGamePage(request) {
  return gameResponse(request).then(function (response) {
    var copy = response.clone();
    try {
      var type = response.headers.get('content-type') || '';
      if (!response.ok || !/text\/html/i.test(type)) return response;
      return response.text().then(function (html) {
        var next = injectCloseGuard(html);
        // The body changed, so the bucket's validators must not travel with it.
        // content-length/content-encoding already describe the old body too.
        var headers = new Headers(response.headers);
        headers.delete('content-length');
        headers.delete('content-encoding');
        headers.delete('etag');
        headers.delete('last-modified');
        headers.delete('content-md5');
        return new Response(next, {
          status: response.status,
          statusText: response.statusText,
          headers: headers
        });
      }).catch(function () {
        return copy;
      });
    } catch (e) {
      return copy;
    }
  });
}

/* ---- Game sites outside /g/ ----------------------------------------------
 * Eaglercraft, Veck and Bitcoin Clicker are published as separate GitHub
 * Pages projects under this address, so their HTML never passes through the
 * /g/ branch. Add only the close guard to those pages.
 *
 * Two of those pages are tens of megabytes of inlined game data, so the page
 * is not copied into a string. The stream is passed through until the first
 * </head> and the small tag is inserted there.
 */
var EXTRA_GAME_PATH = /^\/(?:eagler-forge|eaglercraft[a-z0-9-]*|veck\.io|Bitcoin-clicker)(?:\/|$)/i;

function isExtraGameUrl(url) {
  try {
    var u = new URL(url);
    return u.origin === self.location.origin && EXTRA_GAME_PATH.test(u.pathname);
  } catch (e) {
    return false;
  }
}

function injectGuardStream(body) {
  var reader = body.getReader();
  var encoder = new TextEncoder();
  var tag = encoder.encode(CLOSE_GUARD_TAG);
  var head = encoder.encode('<head');
  var close = encoder.encode('>');
  var pending = new Uint8Array(0);
  var seen = 0;
  var inserted = false;
  var lastResort = false;
  var headAt = -1;

  function find(buf, needle, from) {
    var last = buf.length - needle.length;
    outer:
    for (var i = from || 0; i <= last; i++) {
      for (var j = 0; j < needle.length; j++) {
        if (buf[i + j] !== needle[j]) continue outer;
      }
      return i;
    }
    return -1;
  }

  /* Read only when the page is ready for more. The old version read as fast
     as the network could send, which held a whole 70 MB game in memory. */
  return new ReadableStream({
    pull: function (controller) {
      return reader.read().then(function (step) {
        if (step.done) {
          if (!inserted) {
            if (pending.length) controller.enqueue(pending);
            controller.enqueue(tag);
            inserted = true;
          } else if (lastResort) {
            controller.enqueue(tag);
            lastResort = false;
          }
          controller.close();
          return;
        }
        if (inserted) {
          controller.enqueue(step.value);
          return;
        }
        var chunk = step.value;
        seen += chunk.length;
        var merged = new Uint8Array(pending.length + chunk.length);
        merged.set(pending, 0);
        merged.set(chunk, pending.length);
        pending = new Uint8Array(0);

        if (headAt === -1) headAt = find(merged, head);
        if (headAt !== -1) {
          var at = find(merged, close, headAt + head.length);
          if (at !== -1) {
            /* Put the guard just after <head>, before a page's huge inline
               game script, so it starts even on the 70 MB clients. */
            controller.enqueue(merged.subarray(0, at + 1));
            controller.enqueue(tag);
            controller.enqueue(merged.subarray(at + 1));
            inserted = true;
            return;
          }
          /* Keep the opening tag until its closing '>' arrives. */
          if (headAt > 0) controller.enqueue(merged.subarray(0, headAt));
          pending = merged.slice(headAt);
          headAt = 0;
          if (pending.length > 64 * 1024) {
            controller.enqueue(pending);
            pending = new Uint8Array(0);
            inserted = true;
          }
          return;
        }
        /* Keep the possible start of a split <head, release the rest. */
        var keep = Math.min(merged.length, head.length - 1);
        if (merged.length > keep) controller.enqueue(merged.subarray(0, merged.length - keep));
        pending = merged.slice(merged.length - keep);
        if (seen > 2 * 1024 * 1024) {
          /* No head in the first 2 MB: give the page back as it came. */
          if (pending.length) controller.enqueue(pending);
          pending = new Uint8Array(0);
          inserted = true;
          lastResort = true;
        }
      }).catch(function (error) {
        controller.error(error);
      });
    },
    cancel: function (reason) {
      try { reader.cancel(reason); } catch (e) {}
    }
  });
}

function guardExtraGamePage(request) {
  return fetch(request).then(function (response) {
    var type = response.headers.get('content-type') || '';
    if (!response.ok || !/text\/html/i.test(type) || !response.body) return response;
    var headers = new Headers(response.headers);
    headers.delete('content-length');
    headers.delete('content-encoding');
    headers.delete('etag');
    headers.delete('last-modified');
    headers.delete('content-md5');
    return new Response(injectGuardStream(response.body), {
      status: response.status,
      statusText: response.statusText,
      headers: headers
    });
  }).catch(function () {
    return new Response('The game could not load. Check your connection and try again.', {
      status: 502,
      headers: { 'content-type': 'text/plain; charset=utf-8' }
    });
  });
}

function legacyGameCode(slug) {
  if (!slug) return Promise.resolve('');
  if (slug === 'GameSaveData') return Promise.resolve('_sync');
  if (slug.charAt(0) === '_') return Promise.resolve(slug);
  try {
    var data = new TextEncoder().encode('nx-g-' + slug);
    return crypto.subtle.digest('SHA-1', data).then(function (buf) {
      var b = new Uint8Array(buf), h = '';
      for (var i = 0; i < 6; i++) h += (b[i] < 16 ? '0' : '') + b[i].toString(16);
      return h;
    });
  } catch (e) { return Promise.resolve(''); }
}
function legacyGameRedirect(request) {
  var old = new URL(request.url);
  var rest = old.pathname.slice(7);
  var cut = rest.indexOf('/');
  var slug = cut === -1 ? rest : rest.slice(0, cut);
  var tail = cut === -1 ? '' : rest.slice(cut);
  return legacyGameCode(slug).then(function (code) {
    var target = code ? old.origin + '/g/' + code + (tail || '/') + old.search : old.origin + '/' + old.search;
    return Response.redirect(target, 301);
  });
}
function legacySyncRedirect(request) {
  var u = new URL(request.url);
  var m = /^\/(?:g|Games)\/GameSaveData(?:\/(.*))?$/.exec(u.pathname);
  if (!m) return null;
  var rest = m[1] || '';
  if (rest === 'auto-save.js') rest = 'sync.js';
  else if (rest === 'cloud-save-hotfix.js') rest = 'cloud-sync.js';
  return u.origin + '/g/_sync/' + rest + u.search;
}
self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method === 'GET' || request.method === 'HEAD') {
    var legacySync = legacySyncRedirect(request);
    if (legacySync) {
      event.respondWith(Response.redirect(legacySync, 301));
      return;
    }
  }
  if (request.method === 'GET' && request.mode === 'navigate' && isLegacyGameUrl(request.url)) {
    var legacy = new URL(request.url);
    if (legacy.pathname === '/Games' || legacy.pathname === '/Games/') {
      event.respondWith(Response.redirect(legacy.origin + '/' + legacy.search, 301));
      return;
    }
    event.respondWith(legacyGameRedirect(request));
    return;
  }
  if (request.method === 'GET' && request.mode === 'navigate' && isGameUrl(request.url)) {
    event.respondWith(guardGameAccount(request));
    return;
  }
  if ((request.method === 'GET' || request.method === 'HEAD') && isGameUrl(request.url)) {
    event.respondWith(gameResponse(request));
    return;
  }
  if ((request.method === 'GET' || request.method === 'HEAD') && isLegacyGameUrl(request.url)) {
    var old = new URL(request.url);
    if (isBucketAsset(old.pathname)) {
      event.respondWith(bucketFetch(request, '/g' + old.pathname.slice(6)));
      return;
    }
    event.respondWith(legacyGameRedirect(request));
    return;
  }
  if (request.method === 'GET' && request.mode === 'navigate' && isExtraGameUrl(request.url)) {
    event.respondWith(guardExtraGamePage(request));
    return;
  }
  if (request.method !== 'GET' || !isAd(request.url)) return;
  var type = request.destination || '';
  var body = type === 'script' ? '/* blocked ad script */' : '';
  event.respondWith(new Response(body, {
    status: 200,
    headers: { 'content-type': type === 'script' ? 'text/javascript' : 'text/plain' }
  }));
});
