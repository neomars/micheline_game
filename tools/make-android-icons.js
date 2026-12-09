#!/usr/bin/env node
/* Micheline — fabrique l'icône et la bannière de l'application Android (Fire TV) à partir du vrai accueil du jeu.
   Usage :  node tools/make-android-icons.js        (demande Playwright : « npm i playwright » ou NODE_PATH vers l'installation globale)
   Écrit :  android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png   (192 × 192)
            android/app/src/main/res/drawable-nodpi/banner.png          (640 × 360, bannière du lanceur de la télé : le nom y figure en toutes lettres)
   Les deux images sont versionnées : on ne relance ce script que pour changer d'allure. */
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const RES = path.join(ROOT, 'android', 'app', 'src', 'main', 'res');

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })).newPage();
    await page.goto('file://' + ROOT + '/index.html?tv');
    await page.waitForFunction(() => window.MG && MG.ui && document.body.dataset.screen === 'hub', null, { timeout: 15000 });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(900);

    // 1) bannière : le haut de l'accueil (guirlandes, titre, bandeau rouge), sans les cartes, le bouton de son ni les rappels de touches
    await page.addStyleTag({ content: '.game-cards, #btn-sound, #keys, .mascot-wrap { visibility: hidden !important; }' });
    fs.mkdirSync(path.join(RES, 'drawable-nodpi'), { recursive: true });
    await page.screenshot({ path: path.join(RES, 'drawable-nodpi', 'banner.png'), clip: { x: 320, y: 0, width: 640, height: 360 } });

    // 2) icône : un « M » jaune cerné de bleu marine (même rendu que le titre) sur le ciel de l'accueil
    await page.evaluate(() => {
      const d = document.createElement('div');
      d.id = 'icon-sheet';
      d.style.cssText = 'position:fixed;left:0;top:0;width:192px;height:192px;z-index:99999;overflow:hidden;display:flex;align-items:center;justify-content:center;' +
        'background:radial-gradient(circle at 50% 118%,#ffd36b 0,#ffb86b 24%,transparent 58%),linear-gradient(180deg,#4f86d9 0%,#8fb4ee 42%,#f6a6b0 78%,#ffc58a 100%);';
      const t = document.createElement('span');
      t.className = 'logo-title';
      t.textContent = 'M';
      t.style.cssText = 'font-size:158px;line-height:1;margin:0;transform:translateY(-6px);--o:.045em;';
      d.appendChild(t);
      document.body.appendChild(d);
    });
    await page.waitForTimeout(150);
    fs.mkdirSync(path.join(RES, 'mipmap-xxxhdpi'), { recursive: true });
    await page.screenshot({ path: path.join(RES, 'mipmap-xxxhdpi', 'ic_launcher.png'), clip: { x: 0, y: 0, width: 192, height: 192 } });
    console.log('Icône et bannière écrites dans ' + path.relative(ROOT, RES));
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
