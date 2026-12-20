#!/usr/bin/env python3
"""
Move the Null X site from https://glaxyias.github.io/UBG/ to
https://glaeesas.github.io/.

Run from the repository root:
    python3 glaeesas_patch.py           rewrite the files in place
    python3 glaeesas_patch.py --check   report what would change, write nothing
    python3 glaeesas_patch.py DIR       work on another checkout

Running it a second time finds nothing left to change.

What it does
------------
1. Undo the earlier /UBG/ link changes that were made for the GitHub Pages
   project address, so paths work at the root of the new site.
2. Change main-site addresses from glaxyias.github.io to
   glaeesas.github.io. Links to the separate game projects that stay on the
   GLAXYIAS account (eagler-forge, eaglercraft-*, veck.io, Bitcoin-clicker,
   melon-sandbox) keep their old address.
3. Change the few hard-coded site host checks and labels to the new host.
"""
import os
import re
import sys
from pathlib import Path

OLD_HOST = 'glaxyias.github.io'
NEW_HOST = 'glaeesas.github.io'

SKIP_TOP_DIRS = {'.git', '.github', 'node_modules', 'scripts', 'xray-src', 'fullbright-src'}
SKIP_ROOT_FILES = {
    'README.md', 'vercel.json', 'scan_repos.py',
    '.gitignore', '.nojekyll', 'Licence', 'ubg_patch.py', 'glaeesas_patch.py',
}
TEXT_EXT = {'.html', '.htm', '.js', '.cjs', '.mjs', '.css', '.json', '.xml', '.txt',
            '.svg', '.webmanifest'}

# Separate GitHub Pages projects that stay at https://glaxyias.github.io/<name>/.
KEEP_AT_ROOT = ('eagler-forge', 'eaglercraft', 'veck.io', 'bitcoin-clicker', 'melon-sandbox')

# Top-level names of the site that are served from this repository.
TOP = (
    r'(?:404\.html|404other|About|BAN|CSS|Canvas|Cloaks|Games|JS|Licence|Lockscreen|'
    r'Login|Newhomepage|Settings|TOS|ad-sw\.js|api|autorevert[^/"\'`\s]*\.html|'
    r'calculator|chat|customcrosshair|debug\.js|downloads|emulator|favorites|'
    r'fullbright-src|imgs|index\.html|js|polls|premium|profile|sdk\.js|sitemap\.xml|'
    r'themes|tools|unblockers|version\.json)'
)

REV_ROOT_RE = re.compile(r'(?<=["\'`(=,\s])/UBG/(?=' + TOP + r'(?=[/"\'`?#\s)\]};,]|$))')
REV_HREF_RE = re.compile(r'''\bhref\s*=\s*(["'])/UBG/\1''')
HOST_UBG_RE = re.compile(r'(https?://)glaxyias\.github\.io/UBG(?=/|["\'`\s?#)]|$)', re.I)
HOST_RE = re.compile(r'(https?://)glaxyias\.github\.io(?=/|["\'`\s?#)]|$)', re.I)
REL_GAMES_RE = re.compile(r'(?<![/.\w])Games/')

CATALOGUE_FILES = ('JS/main.js', 'JS/fragen-17-games-v2.js')

# (text that the /UBG/ patch added, original text, expected count).
REVERSE_MANUAL = {
    'ad-sw.js': [
        (
            "var GAMES_BUCKET = 'https://pub-73e000427ec547d69dd99e78cd74442e.r2.dev';\n"
            "var GAMES_FROM_BUCKET = true;\n"
            "\n"
            "/* The site lives under /UBG/ on GitHub Pages. This worker's scope is that\n"
            " * folder, so requests carry the /UBG prefix while the R2 bucket keeps the\n"
            " * original paths (Games/<folder>/...). The prefix is removed before a\n"
            " * bucket key is built and put back by the folder redirect below. */\n"
            "var SITE_BASE = '/UBG';\n"
            "\n"
            "function sitePath(pathname) {\n"
            "  if (pathname === SITE_BASE) return '/';\n"
            "  if (pathname.indexOf(SITE_BASE + '/') === 0) return pathname.slice(SITE_BASE.length);\n"
            "  return pathname;\n"
            "}\n"
            "\n"
            "function isGameUrl(url) {",
            "var GAMES_BUCKET = 'https://pub-73e000427ec547d69dd99e78cd74442e.r2.dev';\n"
            "var GAMES_FROM_BUCKET = true;\n"
            "\n"
            "function isGameUrl(url) {",
            1,
        ),
        (
            "    var target = new URL(\n"
            "      '/UBG/?nxauth=required&next=' + encodeURIComponent(next),\n"
            "      self.location.origin\n"
            "    ).href;",
            "    var target = new URL(\n"
            "      '/?nxauth=required&next=' + encodeURIComponent(next),\n"
            "      self.location.origin\n"
            "    ).href;",
            1,
        ),
        (
            "  var site = sitePath(u.pathname);\n"
            "  var wanted = bucketPath(site);\n"
            "  return ask(wanted).then(function (response) {\n"
            "    /* An old folder link without the trailing slash: redirect the way GitHub\n"
            "     * Pages does, so the game's relative asset links resolve correctly. */\n"
            "    if (response.status === 404 && wanted === site && !looksLikeFile(site)) {\n"
            "      return Response.redirect(u.origin + u.pathname + '/' + u.search, 301);\n"
            "    }",
            "  var wanted = bucketPath(u.pathname);\n"
            "  return ask(wanted).then(function (response) {\n"
            "    /* An old folder link without the trailing slash: redirect the way GitHub\n"
            "     * Pages does, so the game's relative asset links resolve correctly. */\n"
            "    if (response.status === 404 && wanted === u.pathname && !looksLikeFile(u.pathname)) {\n"
            "      return Response.redirect(u.origin + u.pathname + '/' + u.search, 301);\n"
            "    }",
            1,
        ),
        (
            "var m = /^\\/UBG\\/Games\\/([a-z0-9-]+)\\/(game\\/.+)$/.exec(decodeURIComponent(u.pathname));",
            "var m = /^\\/Games\\/([a-z0-9-]+)\\/(game\\/.+)$/.exec(decodeURIComponent(u.pathname));",
            1,
        ),
    ],
    'JS/adblock.js': [
        (
            'navigator.serviceWorker.register("/UBG/ad-sw.js?v=20261208all2", { scope: "/UBG/", updateViaCache: "none" })',
            'navigator.serviceWorker.register("/ad-sw.js?v=20261208all2", { scope: "/", updateViaCache: "none" })',
            1,
        ),
        (
            "location.replace((location.origin || '') + '/UBG/?nxauth=required&next=' + encodeURIComponent(next));",
            "location.replace((location.origin || '') + '/?nxauth=required&next=' + encodeURIComponent(next));",
            1,
        ),
        (
            "if (/^\\/UBG\\/Games\\//i.test(location.pathname) && !document.querySelector('script[src*=\"nx-flash-fix\"]')) {",
            "if (/^\\/Games\\//i.test(location.pathname) && !document.querySelector('script[src*=\"nx-flash-fix\"]')) {",
            1,
        ),
    ],
    'JS/nx-auth.js': [
        (
            "if (/^\\/(?:UBG\\/)?Login\\/login\\.html$/i.test(path) || /^\\/(?:UBG\\/)?Login\\/$/i.test(path)) {",
            "if (/^\\/Login\\/login\\.html$/i.test(path) || /^\\/Login\\/$/i.test(path)) {",
            1,
        ),
        (
            "next.indexOf('\\\\') === -1 && next !== '/' && !/^\\/(?:UBG\\/)?Login\\//i.test(next)) {",
            "next.indexOf('\\\\') === -1 && next !== '/' && !/^\\/Login\\//i.test(next)) {",
            1,
        ),
    ],
    'JS/main.js': [
        (
            '    ? (location.origin.replace(/\\/$/, "") + "/UBG/")\n',
            '    ? (location.origin.replace(/\\/$/, "") + "/")\n',
            1,
        ),
        (
            "(window.location.pathname === '/UBG/' || window.location.pathname === '/UBG/index.html') &&",
            "(window.location.pathname === '/' || window.location.pathname === '/UBG/index.html') &&",
            1,
        ),
        (
            "const fetchPath = `/UBG/${targetFolder}/${viewLower}.html`;",
            "const fetchPath = `../${targetFolder}/${viewLower}.html`;",
            1,
        ),
        (
            "script.src = `/UBG/profile/profile.js?v=${Date.now()}`;",
            "script.src = `../profile/profile.js?v=${Date.now()}`;",
            1,
        ),
        (
            'window.location.href = "/UBG/Login/login.html";',
            'window.location.href = "../Login/login.html";',
            2,
        ),
        (
            'window.location.href = "/UBG/chat/chat.html";',
            'window.location.href = "../chat/chat.html";',
            1,
        ),
    ],
    'JS/fragen-17-games-v2.js': [
        (
            '  var directGames = {\n'
            '    "ragdoll-playground": "/UBG/Games/ragdoll-playground/index.html",\n'
            '    "orbit-kick": "/UBG/Games/orbit-kick/index.html"\n'
            '  };',
            '  var directGames = {\n'
            '    "ragdoll-playground": "Games/ragdoll-playground/index.html",\n'
            '    "orbit-kick": "Games/orbit-kick/index.html"\n'
            '  };',
            1,
        ),
        (
            "else window.location.assign((location.origin || '') + '/UBG/?nxauth=required&next=' + encodeURIComponent(url));",
            "else window.location.assign((location.origin || '') + '/?nxauth=required&next=' + encodeURIComponent(url));",
            1,
        ),
    ],
    'JS/game-about-blank.js': [
        (
            "var root = (location.origin || 'https://glaxyias.github.io').replace(/\\/$/, '') + '/UBG/';",
            "var root = (location.origin || 'https://glaxyias.github.io').replace(/\\/$/, '') + '/';",
            1,
        ),
    ],
    'JS/unity-fix.js': [
        (
            "var root = (location.origin || 'https://glaxyias.github.io').replace(/\\/$/, '') + '/UBG/';",
            "var root = (location.origin || 'https://glaxyias.github.io').replace(/\\/$/, '') + '/';",
            1,
        ),
        (
            "location.origin + '/UBG/Games/' + gameId + '/index.html'",
            "location.origin + '/UBG/Games/' + gameId + '/UBG/index.html'",
            1,
        ),
    ],
    'JS/nx-emoji-icons.js': [
        (
            "var ROOT = window.location.origin + '/UBG/';",
            "var ROOT = window.location.origin + '/';",
            1,
        ),
    ],
    'JS/nx-flash-fix.js': [
        (
            "if (!/^\\/UBG\\/Games\\//i.test(window.location.pathname || '')) return;",
            "if (!/^\\/Games\\//i.test(window.location.pathname || '')) return;",
            1,
        ),
    ],
    'JS/nx-call.js': [
        (
            "return /^\\/(?:UBG\\/)?chat\\//.test(pathOf());",
            "return /^\\/chat\\//.test(pathOf());",
            1,
        ),
    ],
    '404.html': [
        (
            "if (!/^\\/UBG\\/Games\\//.test(location.pathname)) return;",
            "if (!/^\\/Games\\//.test(location.pathname)) return;",
            1,
        ),
    ],
    'chat/nx-chat-auth.js': [
        (
            "if (/^\\/(?:UBG\\/)?Login\\//i.test(location.pathname)) {",
            "if (/^\\/Login\\//i.test(location.pathname)) {",
            1,
        ),
    ],
    'Settings/standalone-settings.js': [
        (
            "try { return new URL(value, window.location.origin + '/UBG/').href; } catch (e) { return ''; }",
            "try { return new URL(value, window.location.href).href; } catch (e) { return ''; }",
            1,
        ),
    ],
    'Games/the-re-up/index.html': [
        ("{ scope: '/UBG/', updateViaCache: 'none' }", "{ scope: '/', updateViaCache: 'none' }", 1),
    ],
    'Games/class-of-09/index.html': [
        ("{ scope: '/UBG/', updateViaCache: 'none' }", "{ scope: '/', updateViaCache: 'none' }", 1),
    ],
    'Games/the-flip-side/index.html': [
        ("{ scope: '/UBG/', updateViaCache: 'none' }", "{ scope: '/', updateViaCache: 'none' }", 1),
    ],
}

# Host checks and labels that do not have a scheme before the domain.
BARE_MANUAL = {
    'index.html': [
        ('var ALLOWED = ["glaxyias.github.io", "localhost", "127.0.0.1", ""];',
         'var ALLOWED = ["glaeesas.github.io", "localhost", "127.0.0.1", ""];', 1),
    ],
    'JS/main.js': [
        ("window.location.hostname === 'glaxyias.github.io'",
         "window.location.hostname === 'glaeesas.github.io'", 1),
    ],
    'Settings/settings.html': [
        ("Also cloak this site's own tab (glaxyias.github.io)",
         "Also cloak this site's own tab (glaeesas.github.io)", 1),
    ],
    'JS/nx-site-prefs.js': [
        ("the tab cloak on the site's own tab (glaxyias.github.io)",
         "the tab cloak on the site's own tab (glaeesas.github.io)", 1),
    ],
    'Games/undead-corridor/index.html': [
        ("companyName: 'glaxyias.github.io'", "companyName: 'glaeesas.github.io'", 1),
    ],
    'About/about.html': [
        ('>glaxyias.github.io</a>', '>glaeesas.github.io</a>', 1),
    ],
    'package.json': [
        ('"name": "glaxyias.github.io"', '"name": "glaeesas.github.io"', 1),
    ],
    'package-lock.json': [
        ('"name": "glaxyias.github.io"', '"name": "glaeesas.github.io"', 2),
    ],
}


def is_text_path(rel):
    parts = rel.parts
    if not parts:
        return False
    if parts[0] in SKIP_TOP_DIRS:
        return False
    if len(parts) == 1 and parts[0] in SKIP_ROOT_FILES:
        return False
    if parts[0].startswith('.'):
        return False
    return rel.suffix.lower() in TEXT_EXT


def read_text(path):
    raw = path.read_bytes()
    if b'\x00' in raw[:8192]:
        return None, None
    try:
        return raw.decode('utf-8'), 'utf-8'
    except UnicodeDecodeError:
        return raw.decode('latin-1'), 'latin-1'


def host_sub_new(match):
    proto = match.group(1)
    rest = match.string[match.end():]
    if rest.startswith('/'):
        seg = rest[1:].split('/', 1)[0].split('?', 1)[0].split('#', 1)[0].split('"', 1)[0]
        seg = seg.split("'", 1)[0].split(')', 1)[0].lower()
        for name in KEEP_AT_ROOT:
            if seg.startswith(name):
                return match.group(0)
    return proto + NEW_HOST


def rewrite(rel, text, report):
    key = rel.as_posix()

    def count(rule, n):
        if n:
            report.setdefault(rule, [0, []])
            report[rule][0] += n
            if len(report[rule][1]) < 6:
                report[rule][1].append(key)

    # 1. Undo the hand-written /UBG/ changes.
    for new, old, expected in REVERSE_MANUAL.get(key, []):
        have = text.count(new)
        if have:
            if expected != '*' and have != expected:
                raise SystemExit('reverse patch mismatch in %s: expected %s of %r, found %d'
                                 % (key, expected, new[:80], have))
            text = text.replace(new, old)
            count('manual /UBG/ undo', have)
        elif old not in text:
            # On a second pass the restored text has already gone through the
            # generic root, catalogue and host rules. Build that expected form.
            done_form = old
            if key in CATALOGUE_FILES:
                done_form = REL_GAMES_RE.sub('../Games/', done_form)
            done_form = REV_ROOT_RE.sub('/', done_form)
            done_form = REV_HREF_RE.sub(lambda m: 'href=' + m.group(1) + '/' + m.group(1), done_form)
            done_form = done_form.replace('glaxyias.github.io', 'glaeesas.github.io')
            if done_form not in text:
                raise SystemExit('reverse patch target missing in %s: %r' % (key, new[:100]))

    # 2. Catalogue entries were changed from ../Games/ to Games/ for /UBG/.
    if key in CATALOGUE_FILES:
        text, n = REL_GAMES_RE.subn('../Games/', text)
        count('catalogue Games/ -> ../Games/', n)

    # 3. Undo generic /UBG/ root paths.
    text, n = REV_ROOT_RE.subn('/', text)
    count('root paths /UBG/ -> /', n)

    text, n = REV_HREF_RE.subn(lambda m: 'href=' + m.group(1) + '/' + m.group(1), text)
    count('href="/UBG/" -> href="/"', n)

    # 4. The one background URL that was glued to &quot; and needed a hand fix.
    if key == 'Games/zombieroad/index.html' and '/UBG/Games/_dl/' in text:
        n = text.count('/UBG/Games/_dl/')
        text = text.replace('/UBG/Games/_dl/', '/Games/_dl/')
        count('zombieroad /UBG/Games/_dl/ undo', n)

    # 5. Move main-site addresses to the new host. Separate projects stay put.
    text, n = HOST_UBG_RE.subn(lambda m: m.group(1) + NEW_HOST, text)
    count('host /UBG/ -> glaeesas', n)

    text, n = HOST_RE.subn(host_sub_new, text)
    count('host glaxyias -> glaeesas', n)

    # 6. Host checks and labels without a scheme.
    for old, new, expected in BARE_MANUAL.get(key, []):
        have = text.count(old)
        if have:
            if expected != '*' and have != expected:
                raise SystemExit('bare host mismatch in %s: expected %s of %r, found %d'
                                 % (key, expected, old[:80], have))
            text = text.replace(old, new)
            count('bare host label', have)
        elif new not in text:
            raise SystemExit('bare host target missing in %s: %r' % (key, old[:100]))

    return text


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    check_only = '--check' in sys.argv[1:]
    list_changed = '--list' in sys.argv[1:]
    root = Path(args[0]).resolve() if args else Path.cwd()

    report = {}
    changed = []
    scanned = 0
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(d for d in dirnames if d not in ('.git', 'node_modules'))
        for name in sorted(filenames):
            path = Path(dirpath) / name
            rel = path.relative_to(root)
            if not is_text_path(rel):
                continue
            text, enc = read_text(path)
            if text is None:
                continue
            scanned += 1
            new = rewrite(rel, text, report)
            if new != text:
                changed.append(rel.as_posix())
                if not check_only:
                    path.write_bytes(new.encode(enc))

    mode = 'would change' if check_only else 'changed'
    print('== glaeesas link patch: scanned %d text files, %s %d files ==' % (scanned, mode, len(changed)))
    for rule in sorted(report):
        total, sample = report[rule]
        print('  %-34s %6d  (e.g. %s)' % (rule, total, ', '.join(sample)))
    if not check_only:
        for rel in changed:
            print('  *', rel)
    if list_changed:
        for rel in changed:
            print(rel)
    return 0


if __name__ == '__main__':
    sys.exit(main())
