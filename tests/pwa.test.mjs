// App instalável: manifesto, service worker, funcionamento sem internet e aviso de versão nova
export default {
  name: 'App instalável (PWA)',
  async run(t, page){
    const ev = e => page.ev(e);
    const sw = () => ev(`(async()=>{ const reg = await navigator.serviceWorker.getRegistration(), keys = await caches.keys();
      return { controla: !!navigator.serviceWorker.controller, ativo: reg && reg.active && reg.active.state, esperando: !!(reg && reg.waiting), caches: keys.filter(k => k !== 'ensaio-fontes'), aviso: !T.$('#updateBar').hidden }; })()`);
    await new Promise(r => setTimeout(r, 2500));
    const man = await page.cdp('Page.getAppManifest');
    await t.check('manifesto lido sem erros', { erros:man.result.errors, nome:JSON.parse(man.result.data || '{}').name }, { erros:[], nome:'Ensaio' });
    const inst = await page.cdp('Page.getInstallabilityErrors');
    await t.check('nada impede a instalação', inst.result.installabilityErrors, []);
    let s = await sw();
    await t.check('1ª visita: service worker ativo e arquivos guardados', { ativo:s.ativo, caches:s.caches.length }, { ativo:'activated', caches:1 });
    const shell = await ev(`(async()=> (await (await caches.open((await caches.keys()).find(k => k !== 'ensaio-fontes'))).keys()).map(r => new URL(r.url).pathname).sort())()`);
    await t.check('guardou index, css, js, manifesto, tutorial e ícones', shell, x => ['/', '/index.html', '/css/styles.css', '/js/app.js', '/manifest.webmanifest', '/tutorial.html', '/css/tutorial.css', '/img/icon-192.png'].every(p => x.includes(p)));
    await page.go(t.origin + '/');
    await t.check('2ª visita: o service worker controla a página', (await sw()).controla, true);
    await ev(`T.addFiles(['Asa_Branca.wav'])`);

    await page.offline(true);
    await page.go(t.origin + '/', 1800);
    await t.check('sem internet: o app abre com músicas, logo, estilo e fonte', await ev(`({ titulo: document.title, musicas: [...document.querySelectorAll('#libList .t')].map(x => x.textContent),
      logo: (() => { const i = T.$('h1.brand img'); return !!(i && i.complete && i.naturalWidth); })(), css: getComputedStyle(document.body).backgroundColor !== 'rgba(0, 0, 0, 0)', fonte: document.fonts.check('800 20px "Bricolage Grotesque"') })`),
      { titulo:'Ensaio', musicas:['Asa Branca'], logo:true, css:true, fonte:true });
    await ev(`(async()=>{ T.click('#libList .row-main'); await T.sleep(1200); })()`);
    await t.check('sem internet: a música toca', await ev(`T.playing()`), true);
    await ev(`(async()=>{ __a.pause(); })()`);
    await page.offline(false);

    t.server.setSwVersion('ensaio-teste-nova');
    await ev(`(async()=>{ const r = await navigator.serviceWorker.getRegistration(); await r.update(); await T.sleep(2500); })()`);
    s = await sw();
    await t.check('versão nova publicada: aviso aparece e nada recarrega sozinho', { esperando:s.esperando, aviso:s.aviso }, { esperando:true, aviso:true });
    await ev(`window.__marca = 'pagina-antiga'`);
    await ev(`T.click('#updateBtn')`); await new Promise(r => setTimeout(r, 2500));
    s = await sw();
    await t.check('Atualizar: recarrega na versão nova e apaga o cache antigo', { recarregou: await ev(`window.__marca === undefined`), caches:s.caches, aviso:s.aviso }, { recarregou:true, caches:['ensaio-teste-nova'], aviso:false });
    await t.check('as músicas continuam depois da atualização', await ev(`[...document.querySelectorAll('#libList .t')].map(x => x.textContent)`), ['Asa Branca']);
  }
};
