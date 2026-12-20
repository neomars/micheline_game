#!/usr/bin/env python3
"""Prépare la musique du jeu à partir de tools/music-sources.json.

Pour chaque piste : télécharge l'original s'il manque (dossier tools/.cache/), le découpe, ajoute un fondu d'entrée et de sortie,
règle le volume (norme EBU R128, deux passes, gain linéaire) et l'encode en MP3 dans music/.
Chaque MP3 est ensuite recopié en Ogg Opus (music/<piste>.ogg) : c'est le format de secours des navigateurs sans décodeur MP3
(certains Firefox et Chromium sous Linux) ; le jeu ne le lit que si le MP3 est illisible.
Puis réécrit music/CREDITS.md et js/core/tracks.js (la liste que lit le jeu).

Une piste dont l'original est introuvable est laissée de côté : le jeu l'ignore, et si une liste entière manque il joue
la cornemuse synthétisée. Il faut ffmpeg (sudo apt install ffmpeg) et Python 3, sans autre bibliothèque.

  python3 tools/make-music.py              télécharge ce qui manque puis encode tout
  python3 tools/make-music.py --offline    n'utilise que les originaux déjà présents dans tools/.cache/
  python3 tools/make-music.py --only scotland-the-brave amazing-grace
  python3 tools/make-music.py --ogg-only   ne refait que les Ogg Opus, d'après les MP3 déjà présents (rien à télécharger)
Variable d'environnement MUSIC_FETCH_UA : identifiant envoyé aux sites (Wikimedia demande un identifiant précis avec un contact).
"""
import argparse, json, os, re, subprocess, sys, time, urllib.error, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CACHE = os.path.join(HERE, '.cache')
OUT = os.path.join(ROOT, 'music')
UA = os.environ.get('MUSIC_FETCH_UA', 'open-audio-fetch/1.0 (script personnel de préparation de musique libre de droits)')


def run(cmd, **kw):
    return subprocess.run(cmd, capture_output=True, text=True, **kw)


def download(url, dest):
    """un seul essai poli ; un 429 est signalé avec le délai demandé par le site, sans insister"""
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            data = r.read()
    except urllib.error.HTTPError as e:
        wait = e.headers.get('Retry-After') if e.headers else None
        raise RuntimeError('HTTP %s%s' % (e.code, (' — le site demande d’attendre %s s' % wait) if wait else ''))
    except Exception as e:  # réseau coupé, DNS…
        raise RuntimeError(str(e))
    if len(data) < 20000 or data[:15].lower().startswith((b'<!doctype', b'<html')):
        raise RuntimeError('réponse inattendue (%d octets, pas de l’audio)' % len(data))
    tmp = dest + '.part'
    with open(tmp, 'wb') as f:
        f.write(data)
    os.replace(tmp, dest)


def duration(path):
    p = run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', path])
    return float(p.stdout.strip())


def encode(src, dst, t, lufs):
    start = float(t.get('start', 0))
    total = duration(src) - start
    dur = min(float(t['dur']), total) if t.get('dur') else total
    fi, fo = float(t.get('fade_in', 0.5)), float(t.get('fade_out', 2.5))
    pre = 'afade=t=in:st=0:d=%.2f,afade=t=out:st=%.2f:d=%.2f' % (fi, max(0, dur - fo), fo)
    base = ['ffmpeg', '-hide_banner', '-nostats', '-v', 'info', '-ss', '%.3f' % start, '-t', '%.3f' % dur, '-i', src]
    target = 'I=%s:TP=-1.5:LRA=20' % lufs
    # passe 1 : mesure
    p = run(base + ['-af', pre + ',loudnorm=%s:print_format=json' % target, '-f', 'null', '-'])
    blocks = re.findall(r'\{[^{}]*\}', p.stderr)
    if not blocks:
        raise RuntimeError('mesure du volume impossible : ' + p.stderr[-300:])
    m = json.loads(blocks[-1])
    if m.get('input_i') in ('-inf', None):
        raise RuntimeError('piste silencieuse')
    ln = '%s:measured_I=%s:measured_LRA=%s:measured_TP=%s:measured_thresh=%s:offset=%s:linear=true' % (
        target, m['input_i'], m['input_lra'], m['input_tp'], m['input_thresh'], m['target_offset'])
    tmp = dst + '.part.mp3'
    meta = ['-map_metadata', '-1', '-metadata', 'title=' + t['title'], '-metadata', 'artist=' + t['author'],
            '-metadata', 'copyright=' + t['licence'], '-metadata', 'comment=Source : ' + t['page']]
    # passe 2 : fondus + gain linéaire + MP3 (VBR ≈ 130 kb/s)
    p = run(base + ['-y', '-af', pre + ',loudnorm=' + ln, '-ar', '44100', '-c:a', 'libmp3lame', '-q:a', '5', '-id3v2_version', '3'] + meta + [tmp])
    if p.returncode != 0:
        raise RuntimeError('encodage : ' + p.stderr[-300:])
    os.replace(tmp, dst)
    return dur


def make_ogg(src_mp3, dst, t):
    """recopie un MP3 fini (déjà découpé, fondu et normalisé) en Ogg Opus ≈ 80 kb/s : le format de secours des navigateurs sans décodeur MP3"""
    tmp = dst + '.part'
    meta = ['-map_metadata', '-1', '-metadata', 'title=' + t['title'], '-metadata', 'artist=' + t['author'],
            '-metadata', 'copyright=' + t['licence'], '-metadata', 'comment=Source : ' + t['page']]
    p = run(['ffmpeg', '-hide_banner', '-nostats', '-v', 'error', '-y', '-i', src_mp3, '-vn', '-c:a', 'libopus', '-b:a', '80k',
             '-vbr', 'on', '-application', 'audio', '-f', 'ogg'] + meta + [tmp])
    if p.returncode != 0:
        raise RuntimeError('encodage Ogg : ' + p.stderr[-300:])
    os.replace(tmp, dst)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--offline', action='store_true', help='ne rien télécharger')
    ap.add_argument('--only', nargs='*', help='ne traiter que ces pistes')
    ap.add_argument('--ogg-only', action='store_true', help='ne refaire que les Ogg Opus, d’après les MP3 déjà présents dans music/')
    ap.add_argument('--no-encode', action='store_true', help='ne pas réencoder : seulement réécrire CREDITS.md et tracks.js d’après music/')
    a = ap.parse_args()
    if not a.no_encode and not run(['ffmpeg', '-version']).stdout:
        sys.exit('ffmpeg est introuvable (sous Ubuntu : sudo apt install ffmpeg)')
    cfg = json.load(open(os.path.join(HERE, 'music-sources.json'), encoding='utf-8'))
    os.makedirs(CACHE, exist_ok=True); os.makedirs(OUT, exist_ok=True)
    report = {}
    for tid, t in cfg['tracks'].items():
        if a.only and tid not in a.only:
            continue
        dst = os.path.join(OUT, tid + '.mp3')
        if a.no_encode:
            continue
        if a.ogg_only:
            if os.path.exists(dst):
                try:
                    make_ogg(dst, os.path.join(OUT, tid + '.ogg'), t)
                    report[tid] = 'Ogg ok, %.1f Mo' % (os.path.getsize(os.path.join(OUT, tid + '.ogg')) / 1e6)
                except RuntimeError as e:
                    report[tid] = str(e)
            else:
                report[tid] = 'MP3 absent'
            continue
        src = os.path.join(CACHE, t['cache'])
        if not os.path.exists(src):
            if a.offline:
                report[tid] = 'original absent (mode --offline)'; continue
            try:
                print('téléchargement de', tid, '…', flush=True)
                download(t['source'], src)
                time.sleep(3)
            except RuntimeError as e:
                report[tid] = 'téléchargement impossible : %s' % e; continue
        try:
            d = encode(src, dst, t, cfg.get('loudness_lufs', -18))
            make_ogg(dst, os.path.join(OUT, tid + '.ogg'), t)
            report[tid] = 'ok, %d s, %.1f Mo (+ Ogg %.1f Mo)' % (d, os.path.getsize(dst) / 1e6, os.path.getsize(os.path.join(OUT, tid + '.ogg')) / 1e6)
        except RuntimeError as e:
            report[tid] = 'encodage impossible : %s' % e
    # ce qui existe dans music/ : base du manifeste et des crédits
    have = {tid: t for tid, t in cfg['tracks'].items() if os.path.exists(os.path.join(OUT, tid + '.mp3'))}
    lists = {k: [i for i in ids if i in have] for k, ids in cfg['lists'].items()}
    write_tracks_js(have, lists)
    write_credits(have, lists, cfg)
    write_readme_table(have, lists)
    print('\nRésultat :')
    for tid in cfg['tracks']:
        print('  %-26s %s' % (tid, report.get(tid, ('présent' if tid in have else 'absent'))))
    print('\nListes de lecture :')
    for k, ids in lists.items():
        print('  %-7s %s' % (k, ', '.join(ids) if ids else '(vide : cornemuse synthétisée)'))


def js(s):
    return json.dumps(s, ensure_ascii=False)


def rev_of(tid, ext='mp3'):
    import hashlib
    return hashlib.sha1(open(os.path.join(OUT, tid + '.' + ext), 'rb').read()).hexdigest()[:10]


def has_ogg(tid):
    return os.path.exists(os.path.join(OUT, tid + '.ogg'))


def write_tracks_js(have, lists):
    # « sub » (l'instrument) et « by » (les auteurs et leur rôle) sont des textes affichés : ils vivent dans js/lang/<langue>/music.js (clés track.<id>.sub et track.<id>.by),
    # pas dans ce fichier (tools/check-lang.js vérifie que chaque piste en a un)
    # « rev » : l'empreinte du fichier (MP3, et de même pour l'Ogg) ; le préchargement silencieux (js/core/musiccache.js) s'en sert pour ne jamais rejouer l'ancienne copie d'une piste régénérée
    # « ogg » : le même morceau en Ogg Opus, lu seulement si le navigateur ne sait pas lire le MP3 (recorded.js)
    files = ',\n'.join('    %s: { src: %s, rev: %s,%s title: %s, lic: %s, page: %s, gain: %s }' % (
        js(tid), js('music/' + tid + '.mp3'), js(rev_of(tid)),
        (' ogg: { src: %s, rev: %s },' % (js('music/' + tid + '.ogg'), js(rev_of(tid, 'ogg')))) if has_ogg(tid) else '',
        js(t['title']), js(t.get('lic', t['licence'])), js(t['page']), js(t.get('gain', 1))) for tid, t in have.items())
    ls = ',\n'.join('    %s: %s' % (k, js(v)) for k, v in lists.items())
    with open(os.path.join(ROOT, 'js', 'core', 'tracks.js'), 'w', encoding='utf-8') as f:
        f.write('/* Micheline — pistes de musique enregistrée (fichiers de music/). GÉNÉRÉ par tools/make-music.py d’après tools/music-sources.json :\n'
                '   ne pas modifier à la main. Une liste vide fait jouer la cornemuse synthétisée (tunes.js). */\n'
                '(function () {\n  \'use strict\';\n  window.MG.tracks = {\n  files: {\n%s\n  },\n  lists: {\n%s\n  },\n  };\n})();\n' % (files, ls))


SCREENS = {'menu': 'Accueil et choix du niveau', 'bronze': 'Bronze · Cancale', 'silver': 'Argent · Saint-Malo', 'gold': 'Or · Mont-Saint-Michel'}


def write_readme_table(have, lists):
    """réécrit le tableau des pistes du README, entre les repères <!-- MUSIQUE:DEBUT --> et <!-- MUSIQUE:FIN -->"""
    path = os.path.join(ROOT, 'README.md')
    if not os.path.exists(path):
        return
    txt = open(path, encoding='utf-8').read()
    a, b = '<!-- MUSIQUE:DEBUT -->', '<!-- MUSIQUE:FIN -->'
    if a not in txt or b not in txt:
        return
    rows = ['| Écran | Pistes, dans l’ordre (interprète · licence) |', '|---|---|']
    for k, name in SCREENS.items():
        cell = '<br>'.join('*%s* (%s · %s)' % (have[i]['title'], have[i].get('by', have[i]['author']), have[i].get('lic', have[i]['licence'])) for i in lists.get(k, [])) or '*(aucune : cornemuse synthétisée)*'
        rows.append('| %s | %s |' % (name, cell))
    head, rest = txt.split(a, 1)
    _, tail = rest.split(b, 1)
    open(path, 'w', encoding='utf-8').write(head + a + '\n' + '\n'.join(rows) + '\n' + b + tail)


def write_credits(have, lists, cfg):
    used = [tid for tid in have if any(tid in v for v in lists.values())] or list(have)
    rows = []
    for tid in used:
        t = have[tid]
        where = ', '.join(k for k, v in lists.items() if tid in v) or '—'
        rows.append('### %s\n\n- Fichiers : `music/%s.mp3` et `.ogg` (écrans : %s)\n- Interprétation / auteur : %s\n- Licence : %s\n- Source : %s\n- Original téléchargé : %s\n' % (
            t['title'], tid, where, t['author'], t['licence'], t['page'], t['source']))
    with open(os.path.join(OUT, 'CREDITS.md'), 'w', encoding='utf-8') as f:
        f.write('# Crédits de la musique\n\nLes pistes de ce dossier sont de vrais enregistrements, utilisés avec les licences indiquées par leurs sources.\n'
                'Chacune a été **découpée, dotée d’un fondu d’entrée et de sortie, ajustée en volume et ré-encodée en MP3, puis recopiée en Ogg Opus** (le format de secours des navigateurs sans décodeur MP3 ; script `tools/make-music.py`) ; '
                'rien d’autre n’a été modifié.\n\n'
                'Les airs eux-mêmes sont traditionnels (domaine public) ; ce sont les enregistrements qui ont leur propre régime, précisé ci-dessous.\n'
                'Pour les pistes en Creative Commons BY-SA, il faut conserver cette mention d’auteur, et toute version modifiée de la piste doit rester en BY-SA.\n\n'
                + '\n'.join(rows))


if __name__ == '__main__':
    main()
