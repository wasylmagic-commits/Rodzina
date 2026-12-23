/* dokumenty.js — Rodzina 0.9.2 (1.12.2026)
 * 0.9.2: podgląd PDF w oknie dokumentu (pdf.js z vendor/, strony jako obrazy), kopia ostatnich otwartych plików w telefonie (IndexedDB, klucze pod_*, do 20 sztuk) — drugi raz otwiera się od razu i bez internetu.
 * 0.9.1: „Слить с другим событием…” (документы и заметка переезжают, лишнее событие удаляется), короткая кнопка „К событию” в карточке документа.
 * 0.9: «События» (serwer ≥ 0.10.0): jedno wydarzenie (operacja, kuracja, wizyta) = jedna data, status, adres, telefon, długa notatka (do 40 tys. znaków) i dowolnie wiele podpiętych dokumentów; dokument można zrobić wydarzeniem albo podpiąć do istniejącego; pliki można dodać prosto do wydarzenia (kilka naraz).
 * 0.8: wizyty — status (ждёт записи / записан / был), к кому и куда, adres, telefon, data i godzina wizyty → wydarzenie z przypomnieniem (serwer ≥ 0.9.0); karty „Ближайшие визиты” i „Ждут записи”.
 * 0.3:
 * Zakładka „Документы”: lista po kategoriach, termin ważności, podgląd, udostępnianie.
 * Dodawanie: „Сфотографировать” (aparat) albo „Загрузить” (galeria / PDF).
 *   Zdjęcie → skaner jak w Serwis myjni (prostowanie, przycięcie, czytelność) → kilka stron → „PDF или фото?” →
 *   „Куда положить?”: Claude patrzy na 1. stronę i proponuje kategorię, nazwę, czyje, auto, termin (gdy jest klucz) → człowiek potwierdza.
 * Dokumenty z „SOS” mają kopię w telefonie (IndexedDB) — otwierają się bez internetu (wypadek, brak zasięgu).
 */
(function () {
  const IKONY_KAT = { auto: 'car', ubezp: 'shield', med: 'med', rodzina: 'id', dom: 'home', szkola: 'book', inne: 'box' };
  const WID = [['ja', 'Только владелец'], ['rodzice', 'Родители'], ['wszyscy', 'Вся семья']];
  let KAT = 'wszystkie', SZUKAJ = '', NOWY = null, SYNC = false;
  const WIZ_ST = [['', 'Нет'], ['czeka', 'Ждёт записи'], ['umowione', 'Записан'], ['zrobione', 'Был(а)']];
  const wizTekst = w => w ? dataPl(w.slice(0, 10)) + ', ' + w.slice(11, 16) : '';
  const maWizyte = d => !!(d.status || d.wizyta || d.do_kogo || d.adres || d.telefon);
  const terazT = () => dzis() + 'T' + new Date().toTimeString().slice(0, 5);
  const wzgl = w => { const n = dniDo(w); return n === 0 ? 'сегодня' : n === 1 ? 'завтра' : dataPl(w.slice(0, 10)); };
  const kategorie = () => D.kategorie || [];
  const sprawy = () => D.sprawy || [];
  const sprawa = id => sprawy().find(x => x.id === id);
  const sprOk = () => Array.isArray(D.sprawy);   // serwer ≥ 0.10.0
  const nazwaKat = k => (kategorie().find(x => x[0] === k) || [k, k])[1];
  const czyje = w => w === 'rodzina' ? 'семья' : imie(w);
  const nazwaAuta = id => ((D.auta || []).find(a => a.id === id) || {}).nazwa || '';
  const dniDo = s => s ? Math.round((dt(s) - dt(dzis())) / 864e5) : null;
  window.ikonaKat = k => IKONY_KAT[k] || 'box';
  window.dokTermin = d => {
    const n = dniDo(d.wazny_do); if (n === null) return '';
    const kl = n < 0 ? 'r' : n <= 30 ? 'o' : '';
    return '<span class="pill ' + kl + '">' + (n < 0 ? 'истёк ' : 'до ') + esc(dataPl(d.wazny_do)) + '</span>';
  };

  window.dokDodaj = () => ark('<h4>Что добавить?</h4>' +
    '<label class="btn szer" style="display:flex;align-items:center;justify-content:center;gap:6px;min-height:48px;margin:0 0 8px;color:#fff;font-size:16px;font-weight:600"><input type="file" accept="image/*" capture="environment" hidden onchange="dokZdjecia(this,1)">' + I('camera', 1) + ' Сфотографировать</label>' +
    '<label class="btn2 szer" style="display:flex;align-items:center;justify-content:center;gap:6px;min-height:48px;margin:0 0 8px;color:var(--acc);font-size:16px;font-weight:600"><input type="file" accept="image/*,application/pdf" multiple hidden onchange="dokZdjecia(this,0)">' + I('upload', 1) + ' Загрузить файл</label>' +
    '<a class="btn2 szer" style="min-height:48px;margin-bottom:8px" href="' + csLink() + '">' + I('note', 1) + ' CamScanner</a>' +
    (sprOk() ? '<button class="btn2 szer" style="min-height:48px" onclick="sprNowa()">' + I('cal', 1) + ' Событие (операция, лечение…)</button>' : ''));
  window.wDok = function () {
    if (!D.kategorie) return '<div class="card"><h3>' + I('update', 1) + 'Нужно обновление сервера</h3>Документы заработают после установки обновления: Ещё → Настройки → Система → Обновление системы.</div>';
    const wszAll = D.dokumenty || [], wsz = SZUKAJ ? wszAll : wszAll.filter(d => !d.sprawa);   // документы события лежат внутри события (в поиске видны все)
    let h = '<button class="btn szer" style="min-height:54px" onclick="dokDodaj()">' + I('plus', 1) + ' Добавить</button>';
    h += dokKarta();
    if (wszAll.length > 6) h += '<input type="search" placeholder="Поиск по документам" value="' + esc(SZUKAJ) + '" oninput="dokSzukaj(this.value)">';
    const licz = k => wsz.filter(d => d.kategoria === k).length;
    h += '<div class="seg">' + [['wszystkie', 'Все']].concat(kategorie().filter(k => licz(k[0])).map(k => [k[0], k[1]])).map(([k, n]) =>
      '<button class="' + (KAT === k ? 'on' : '') + '" onclick="dokKat(\'' + k + '\')">' + (k === 'wszystkie' ? '' : I(ikonaKat(k), 1)) + esc(n) + (k === 'wszystkie' ? ' <em class="licz">' + wsz.length + '</em>' : '') + '</button>').join('') + '</div>';
    if (sprOk() && sprawy().length) {
      const q0 = SZUKAJ.toLowerCase(), sl = sprawy().filter(x => (KAT === 'wszystkie' || x.kategoria === KAT) && (!q0 || (x.tytul + ' ' + x.notatka + ' ' + czyje(x.wlasciciel) + ' ' + x.do_kogo + ' ' + x.adres).toLowerCase().indexOf(q0) >= 0));
      if (sl.length) h += '<div class="card"><h3>' + I('cal', 1) + 'События <span class="mute">' + sl.length + '</span></h3>' + sl.map(x => wierszWiz(x, 'sprawa', 1)).join('') + '</div>';
    }
    if (!wsz.length && sprOk() && sprawy().length) return h;
    if (!wsz.length) return h + '<div class="card"><div class="empty">Документов пока нет.<br>Сфотографируй полис, техпаспорт или справку — я выровняю, сделаю PDF и подскажу, куда положить.</div></div>';
    const q = SZUKAJ.toLowerCase();
    const lista = wsz.filter(d => (KAT === 'wszystkie' || d.kategoria === KAT) && (!q || (d.tytul + ' ' + d.notatka + ' ' + czyje(d.wlasciciel) + ' ' + nazwaAuta(d.auto) + ' ' + (d.do_kogo || '') + ' ' + (d.adres || '')).toLowerCase().indexOf(q) >= 0));
    const konczy = lista.filter(d => { const n = dniDo(d.wazny_do); return n !== null && n <= 30; });
    if (konczy.length && !q && KAT === 'wszystkie') h += '<div class="card"><h3 class="r">' + I('alert', 1) + 'Скоро истекают</h3>' + konczy.map(wiersz).join('') + '</div>';
    if (KAT === 'wszystkie' && !q) kategorie().forEach(k => { const w = lista.filter(d => d.kategoria === k[0]); if (w.length) h += '<div class="card"><h3>' + I(ikonaKat(k[0]), 1) + esc(k[1]) + ' <span class="mute">' + w.length + '</span></h3>' + w.map(wiersz).join('') + '</div>'; });
    else h += '<div class="card">' + (lista.length ? lista.map(wiersz).join('') : '<div class="empty mala">Ничего не нашёл</div>') + '</div>';
    return h;
  };
  function wiersz(d) {
    const meta = [czyje(d.wlasciciel)];
    if (d.auto && nazwaAuta(d.auto)) meta.push(nazwaAuta(d.auto));
    if (d.sprawa) { const sp = sprawa(d.sprawa); if (sp) meta.push(I('cal', 1) + 'в событии «' + esc(sp.tytul) + '»'); }
    if (d.status === 'czeka') meta.push(I('clock', 1) + 'ждёт записи');
    if (d.status === 'umowione' && d.wizyta) meta.push(I('cal', 1) + 'визит ' + esc(wizTekst(d.wizyta)));
    if (d.do_kogo) meta.push(esc(d.do_kogo));
    if (d.widocznosc === 'ja') meta.push(I('eye', 1) + 'личное');
    if (d.sos) meta.push(I('shield', 1) + 'SOS');
    return '<div class="row w" onclick="dokPokaz(\'' + jsq(d.id) + '\')"><div class="av dk">' + I(/pdf/.test(d.mime) ? 'note' : 'image', 1) + '</div><div class="g"><div class="t">' + esc(d.tytul) + '</div>' +
      '<div class="mute meta">' + meta.join('<i class="kropka"></i>') + '</div></div>' + dokTermin(d) + '</div>';
  }
  function wierszWiz(d, tryb, jestSprawa) {
    const meta = [czyje(d.wlasciciel)]; if (d.do_kogo) meta.unshift(esc(d.do_kogo));
    const pill = tryb === 'wizyta' || (tryb === 'sprawa' && d.status === 'umowione' && d.wizyta) ? '<span class="pill' + (dniDo(d.wizyta) <= 1 ? ' o' : '') + '">' + esc(wzgl(d.wizyta)) + ', ' + esc(d.wizyta.slice(11, 16)) + '</span>' : (jestSprawa ? '' : dokTermin(d));
    const ile = jestSprawa ? (D.dokumenty || []).filter(x => x.sprawa === d.id).length : 0;
    if (tryb === 'sprawa' && d.status === 'czeka') meta.push(I('clock', 1) + 'ждёт записи');
    if (ile) meta.push(ile + ' ' + (ile === 1 ? 'документ' : ile < 5 ? 'документа' : 'документов'));
    return '<div class="row w" onclick="' + (jestSprawa ? 'sprPokaz' : 'dokPokaz') + '(\'' + jsq(d.id) + '\')"><div class="av dk">' + I(ikonaKat(d.kategoria), 1) + '</div><div class="g"><div class="t">' + esc(d.tytul) + '</div>' +
      '<div class="mute meta">' + meta.join('<i class="kropka"></i>') + '</div></div>' + pill + '</div>';
  }
  // karty „Ближайшие визиты” i „Ждут записи” (на «Сегодня» i w «Документы»): события и документы без события
  window.dokKarta = function () {
    const wsz = (D.dokumenty || []).filter(d => !d.sprawa), spr = sprawy(); if (!D.kategorie || !(wsz.length || spr.length)) return '';
    const t = terazT();
    const el = (x, jest) => ({ x: x, jest: jest });
    const wiz = wsz.filter(d => d.status === 'umowione' && d.wizyta && d.wizyta >= t).map(d => el(d, 0)).concat(spr.filter(d => d.status === 'umowione' && d.wizyta && d.wizyta >= t).map(d => el(d, 1)))
      .sort((a, b) => a.x.wizyta < b.x.wizyta ? -1 : 1).slice(0, 3);
    const czek = wsz.filter(d => d.status === 'czeka').map(d => el(d, 0)).concat(spr.filter(d => d.status === 'czeka').map(d => el(d, 1)))
      .sort((a, b) => (a.x.wazny_do || '9') < (b.x.wazny_do || '9') ? -1 : 1);
    let h = '';
    if (wiz.length) h += '<div class="card"><h3>' + I('cal', 1) + 'Ближайшие визиты</h3>' + wiz.map(e => wierszWiz(e.x, 'wizyta', e.jest)).join('') + '</div>';
    if (czek.length) h += '<div class="card"><h3>' + I('clock', 1) + 'Ждут записи <span class="mute">' + czek.length + '</span></h3>' + czek.map(e => wierszWiz(e.x, 'czeka', e.jest)).join('') + '</div>';
    return h;
  };
  window.dokKat = k => { KAT = k; render(); };
  let ST = 0;
  window.dokSzukaj = v => { SZUKAJ = v; clearTimeout(ST); ST = setTimeout(() => { render(); const e = document.querySelector('main input[type=search]'); if (e) { e.focus(); e.setSelectionRange(v.length, v.length); } }, 250); };

  /* ---------- plik dokumentu: kopia w telefonie albo z serwera ---------- */
  // kopia podręczna ostatnich otwartych plików (pod_<id>, do 20): drugi raz bez pobierania z serwera
  const POD_MAX = 20;
  async function podZapisz(id, p) {
    try {
      let idx = []; try { idx = JSON.parse(LS.get('podIdx') || '[]'); } catch (e) {}
      idx = idx.filter(x => x !== id); idx.push(id);
      await Schowek.put('pod_' + id, p);
      while (idx.length > POD_MAX) { const stary = idx.shift(); await Schowek.del('pod_' + stary); }
      LS.set('podIdx', JSON.stringify(idx));
    } catch (e) {}
  }
  window.dokPlik = async function (id, wymus) {
    const d = (D.dokumenty || []).find(x => x.id === id);
    let p = wymus ? null : (await Schowek.get('dok_' + id)) || (await Schowek.get('pod_' + id));
    if (p) return p;
    p = await api('dokPobierz', { id: id });
    if (d && d.sos) Schowek.put('dok_' + id, p); else podZapisz(id, p);
    return p;
  };
  // pdf.js ładowany dopiero przy pierwszym PDF (vendor/, ~1,4 MB, potem z cache przeglądarki)
  let PDFJS = null;
  function wczytajPdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (PDFJS) return PDFJS;
    PDFJS = new Promise((ok, no) => {
      const sc = document.createElement('script'); sc.src = new URL('vendor/pdf.min.js', document.baseURI).href;
      sc.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.js', document.baseURI).href; ok(window.pdfjsLib); };
      sc.onerror = () => { PDFJS = null; no(new Error('не загрузился просмотрщик PDF')); };
      document.head.appendChild(sc);
    });
    return PDFJS;
  }
  // PDF → kolejne strony jako obrazy w el (do 30 stron); zwraca liczbę stron
  window.dokPdfPodglad = async function (b64, el) {
    const lib = await wczytajPdfJs();
    const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    const pdf = await lib.getDocument({ data: u }).promise, n = Math.min(pdf.numPages, 30);
    el.innerHTML = '';
    for (let i = 1; i <= n; i++) {
      const pg = await pdf.getPage(i), v0 = pg.getViewport({ scale: 1 }), szer = Math.max(280, el.clientWidth || 340), sk = szer / v0.width * Math.min(2, window.devicePixelRatio || 1);
      const v = pg.getViewport({ scale: sk }), c = document.createElement('canvas'); c.width = Math.floor(v.width); c.height = Math.floor(v.height);
      c.style.cssText = 'width:100%;height:auto;display:block;margin:0 0 8px;border-radius:8px;background:#fff';
      el.appendChild(c); await pg.render({ canvasContext: c.getContext('2d'), viewport: v }).promise;
    }
    if (pdf.numPages > n) el.insertAdjacentHTML('beforeend', '<div class="mute" style="text-align:center">Показано ' + n + ' из ' + pdf.numPages + ' страниц — остальные в «Открыть»</div>');
    return pdf.numPages;
  };
  // kopie SOS: dociąga brakujące, usuwa zbędne (raz na otwarcie aplikacji)
  window.dokSosSync = async function () {
    if (SYNC || !D || !D.dokumenty || !navigator.onLine) return; SYNC = true;
    try {
      const sos = D.dokumenty.filter(d => d.sos).map(d => 'dok_' + d.id), jest = (await Schowek.klucze()).filter(k => /^dok_/.test(k));
      for (const k of jest) if (sos.indexOf(k) < 0) await Schowek.del(k);
      for (const k of sos.filter(k => jest.indexOf(k) < 0).slice(0, 8)) { try { await Schowek.put(k, await api('dokPobierz', { id: k.slice(4) })); } catch (e) {} }
    } finally { SYNC = false; }
  };

  window.dokPokaz = function (id) {
    const d = (D.dokumenty || []).find(x => x.id === id); if (!d) return;
    const meta = [nazwaKat(d.kategoria), czyje(d.wlasciciel), nazwaAuta(d.auto), d.wazny_do ? 'действует до ' + dataPl(d.wazny_do) : '', d.rozmiar ? Math.max(1, Math.round(d.rozmiar / 1024)) + ' КБ' : ''].filter(Boolean);
    ark('<h4>' + esc(d.tytul) + '</h4><div class="mute" style="margin-bottom:10px">' + esc(meta.join(' · ')) + '</div>' + (d.notatka ? '<div style="margin-bottom:10px;white-space:pre-line">' + esc(d.notatka) + '</div>' : '') + blokWizyty(d) +
      '<div id="dokPodg" class="podg" style="max-height:56vh;overflow:auto"><div class="empty mala">' + (/pdf/.test(d.mime) ? I('note') + '<br>Загружаю PDF…' : 'Загружаю…') + '</div></div>' +
      '<div class="dwa" style="margin-top:12px"><button class="btn" onclick="dokOtworz(\'' + jsq(id) + '\')">' + I('download', 1) + ' Открыть</button><button class="btn2" onclick="dokUdostepnij(\'' + jsq(id) + '\')">' + I('share', 1) + 'Поделиться</button></div>' +
      '<div class="dwa" style="margin-top:10px"><button class="btn2" onclick="dokEdytuj(\'' + jsq(id) + '\')">' + I('pen', 1) + 'Изменить</button><button class="btn2" onclick="dokUsunPytaj(\'' + jsq(id) + '\')">' + I('trash', 1) + 'Удалить</button></div>' + blokSprawyDok(d) +
      '<div class="ab"><button class="btn2" onclick="arkZamknij()">Закрыть</button></div>');
    if (/pdf/.test(d.mime)) dokPlik(id).then(p => { const e = document.getElementById('dokPodg'); if (e) return dokPdfPodglad(p.b64, e); })
      .catch(e => { const x = document.getElementById('dokPodg'); if (x) x.innerHTML = '<div class="empty mala">' + I('note') + '<br>Не получилось показать: ' + esc(e.message) + '<br>Нажми «Открыть»</div>'; });
    if (/^image/.test(d.mime)) dokPlik(id).then(p => { const e = document.getElementById('dokPodg'); if (e) e.innerHTML = '<img src="data:' + p.mime + ';base64,' + p.b64 + '" alt="">'; })
      .catch(e => { const x = document.getElementById('dokPodg'); if (x) x.innerHTML = '<div class="empty mala">' + esc(e.message) + '</div>'; });
  };
  // w karcie dokumentu: do jakiego wydarzenia należy albo „Сделать событием” / „В событие…”
  function blokSprawyDok(d) {
    if (!sprOk()) return '';
    const sp = d.sprawa ? sprawa(d.sprawa) : null;
    if (sp) return '<div class="dwa" style="margin-top:10px"><button class="btn2" onclick="sprPokaz(\'' + jsq(sp.id) + '\')">' + I('cal', 1) + 'К событию</button>' +
      '<button class="btn2" onclick="sprOdepnij(\'' + jsq(sp.id) + '\',\'' + jsq(d.id) + '\')">Открепить</button></div>';
    return '<div class="dwa" style="margin-top:10px"><button class="btn2' + (sprawy().length ? '' : ' szer') + '" onclick="sprZDok(\'' + jsq(d.id) + '\')">' + I('cal', 1) + 'Сделать событием</button>' +
      (sprawy().length ? '<button class="btn2" onclick="sprWybierz(\'' + jsq(d.id) + '\')">В событие…</button>' : '') + '</div>';
  }
  function blokWizyty(d, tryb) {
    if (!maWizyte(d)) return '';
    const spr = tryb === 'spr', ed = spr ? 'sprEdytuj' : 'dokEdytuj', stat = spr ? 'sprStatus' : 'dokStatus';
    const st = (WIZ_ST.find(x => x[0] === (d.status || '')) || ['', ''])[1];
    const lin = [];
    if (st && d.status) lin.push('<div><b>' + I(d.status === 'czeka' ? 'clock' : d.status === 'zrobione' ? 'check' : 'cal', 1) + ' ' + esc(st) + (d.status === 'umowione' && d.wizyta ? ': ' + esc(wizTekst(d.wizyta)) : '') + '</b></div>');
    if (d.do_kogo) lin.push('<div>' + esc(d.do_kogo) + '</div>');
    if (d.adres) lin.push('<div class="mute">' + I('pin', 1) + ' ' + esc(d.adres) + '</div>');
    if (d.telefon) lin.push('<div class="mute">' + I('phone', 1) + ' ' + esc(d.telefon) + '</div>');
    const tel = String(d.telefon || '').replace(/[^\d+]/g, '');
    const przyc = (tel ? '<a class="btn2" href="tel:' + esc(tel) + '">' + I('phone', 1) + 'Позвонить</a>' : '') +
      (d.adres ? '<a class="btn2" href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(d.adres) + '">' + I('pin', 1) + 'Маршрут</a>' : '') +
      (d.status === 'czeka' ? '<button class="btn2" onclick="' + ed + '(\'' + jsq(d.id) + '\',1)">' + I('cal', 1) + 'Записался</button>' : '') +
      (d.status === 'umowione' ? '<button class="btn2" onclick="' + stat + '(\'' + jsq(d.id) + '\',\'zrobione\')">' + I('check', 1) + 'Был(а)</button>' : '');
    return '<div class="wizblok" style="margin-bottom:10px;padding:10px 12px;border-radius:12px;background:var(--bg2,rgba(127,127,127,.12))">' + lin.join('') + (przyc ? '<div class="dwa" style="margin-top:8px;flex-wrap:wrap">' + przyc + '</div>' : '') + '</div>';
  }
  window.dokStatus = (id, st) => { arkZamknij(); zmiana('dokZmien', { id: id, status: st }, x => { const y = x.dokumenty.find(z => z.id === id); if (y) y.status = st; }, 'Отмечено'); };
  window.dokOtworz = async id => { toast('Открываю…'); try { const p = await dokPlik(id); pobierzPlik(p.b64, p.mime, p.nazwa); } catch (e) { toast(e.message); } };
  window.dokUdostepnij = async id => { const d = (D.dokumenty || []).find(x => x.id === id) || {}; try { const p = await dokPlik(id); await udostepnijPlik(p.b64, p.mime, p.nazwa, d.tytul); } catch (e) { toast(e.message); } };
  window.dokUsunPytaj = id => {
    const d = (D.dokumenty || []).find(x => x.id === id); if (!d) return;
    ark('<h4>Удалить «' + esc(d.tytul) + '»?</h4><div class="mute" style="margin-bottom:14px">Файл уйдёт в корзину Google Drive — 30 дней его ещё можно достать.</div>' +
      '<div class="ab"><button class="btn czerw" onclick="dokUsun(\'' + jsq(id) + '\')">' + I('trash', 1) + ' Удалить</button><button class="btn2" onclick="dokPokaz(\'' + jsq(id) + '\')">Назад</button></div>');
  };
  window.dokUsun = id => { arkZamknij(); Schowek.del('dok_' + id); Schowek.del('pod_' + id); zmiana('dokUsun', { id: id }, d => d.dokumenty = d.dokumenty.filter(x => x.id !== id), 'Удалено'); };

  /* ---------- formularz opisu (nowy i zmiana) ---------- */
  function formOpis(o, tytulArk, przycisk) {
    const kat = o.kategoria, auta = D.auta || [];
    return '<h4>' + tytulArk + '</h4>' + (o.opisAI ? '<div class="mute" style="margin-bottom:6px">' + I('spark', 1) + ' ' + esc(o.opisAI) + '</div>' : '') +
      '<label>Название</label><input id="doT" class="as-in" value="' + esc(o.tytul) + '" placeholder="Полис OC Fiesta, справка для школы…">' +
      '<label>Куда положить' + (o.propKat ? ' <b>· предлагаю «' + esc(nazwaKat(o.propKat)) + '»</b>' : '') + '</label><div class="chips">' + kategorie().map(k =>
        '<button type="button" class="chip' + (kat === k[0] ? ' on' : '') + '" onclick="dokUst(\'kategoria\',\'' + k[0] + '\')">' + I(ikonaKat(k[0]), 1) + ' ' + esc(k[1]) + '</button>').join('') + '</div>' +
      '<label>Чей документ</label><div class="chips">' + [['rodzina', 'Семья']].concat(D.ludzie.map(p => [p.id, p.imie])).map(([v, t]) =>
        '<button type="button" class="chip' + (o.wlasciciel === v ? ' on' : '') + '" onclick="dokUst(\'wlasciciel\',\'' + jsq(v) + '\')">' + esc(t) + '</button>').join('') + '</div>' +
      (auta.length && (kat === 'auto' || kat === 'ubezp' || o.auto) ? '<label>Машина</label><div class="chips">' + [['', 'Не про машину']].concat(auta.map(a => [a.id, a.nazwa])).map(([v, t]) =>
        '<button type="button" class="chip' + ((o.auto || '') === v ? ' on' : '') + '" onclick="dokUst(\'auto\',\'' + jsq(v) + '\')">' + esc(t) + '</button>').join('') + '</div>' : '') +
      '<label>Действует до <span class="mute">(напомню за месяц, неделю и накануне)</span></label><div class="chips"><label class="edd' + (o.wazny_do ? ' on' : '') + '">' + I('cal', 1) + '<span>' + (o.wazny_do ? esc(dataPl(o.wazny_do)) : 'выбрать дату') + '</span>' +
        '<input type="date" value="' + esc(o.wazny_do || '') + '" onchange="dokUst(\'wazny_do\',this.value)"></label>' + (o.wazny_do ? '<button type="button" class="chip" onclick="dokUst(\'wazny_do\',\'\')">без срока</button>' : '') + '</div>' +
      blokFormyWizyty(o, kat) +
      '<label>Кто видит</label><div class="seg">' + WID.map(([v, t]) => '<button type="button" class="' + (o.widocznosc === v ? 'on' : '') + '" onclick="dokUst(\'widocznosc\',\'' + v + '\')">' + t + '</button>').join('') + '</div>' +
      '<div class="row" style="border:0;padding-top:0"><div class="g"><b>Держать в телефоне для SOS</b><div class="mute">откроется без интернета — в аварии, где нет связи</div></div>' +
        '<button type="button" class="sw" role="switch" aria-checked="' + !!o.sos + '" onclick="dokUst(\'sos\',' + (o.sos ? 0 : 1) + ')"><i></i></button></div>' +
      '<label>Заметка <span class="mute">(можно вставить длинный текст)</span></label><textarea id="doN" class="as-in" rows="8" placeholder="необязательно">' + esc(o.notatka || '') + '</textarea>' +
      '<div class="ab"><button class="btn" onclick="' + przycisk + '">' + I('check', 1) + ' Сохранить</button><button class="btn2" onclick="dokAnuluj()">Отмена</button></div>';
  }
  function blokFormyWizyty(o, kat) {
    if (!(kat === 'med' || o.wizOtwarte || o.status || o.wizD || o.do_kogo || o.adres || o.telefon))
      return '<button type="button" class="btn2 szer" style="margin:12px 0 0" onclick="dokUst(\'wizOtwarte\',1)">' + I('cal', 1) + 'Визит или запись (врач, сервис)</button>';
    return '<label>Визит</label><div class="seg">' + WIZ_ST.map(([v, t]) => '<button type="button" class="' + ((o.status || '') === v ? 'on' : '') + '" onclick="dokUst(\'status\',\'' + v + '\')">' + t + '</button>').join('') + '</div>' +
      '<label>Куда / к кому</label><input id="doK" class="as-in" value="' + esc(o.do_kogo || '') + '" placeholder="Ортопед, Medicover / автосервис…">' +
      '<div class="dwa"><div><label>Дата визита</label><input id="doWD" class="as-in" type="date" value="' + esc(o.wizD || '') + '"></div>' +
      '<div><label>Время</label><input id="doWG" class="as-in" type="time" value="' + esc(o.wizG || '') + '"></div></div>' +
      '<div class="mute" style="margin-top:4px">С датой и временем создам событие и напомню за 2 часа; накануне вечером оно будет в сводке.</div>' +
      '<label>Адрес</label><input id="doA" class="as-in" value="' + esc(o.adres || '') + '" placeholder="улица, город">' +
      '<label>Телефон</label><input id="doTel" class="as-in" type="tel" value="' + esc(o.telefon || '') + '" placeholder="для кнопки «Позвонить»">';
  }
  let OPIS = null, OPIS_TRYB = '';
  function rysujOpis(bezAnim) {
    const a = document.getElementById('ark'), ar = a.querySelector('.ar'), sc = ar ? ar.scrollTop : 0;
    ark(formOpis(OPIS, OPIS_TRYB === 'nowy' ? 'Куда положить?' : 'Изменить документ', OPIS_TRYB === 'nowy' ? 'dokZapisz()' : 'dokZapiszZmiane()'), bezAnim);
    const n = a.querySelector('.ar'); if (n && bezAnim) n.scrollTop = sc;
  }
  function czytajPola() {
    const t = document.getElementById('doT'), n = document.getElementById('doN'); if (t) OPIS.tytul = t.value; if (n) OPIS.notatka = n.value;
    [['doK', 'do_kogo'], ['doA', 'adres'], ['doTel', 'telefon'], ['doWD', 'wizD'], ['doWG', 'wizG']].forEach(([id, k]) => { const e = document.getElementById(id); if (e) OPIS[k] = e.value; });
  }
  // data + godzina → wizyta; status zgodny z serwerem (jest termin → записан; terminu nie ma, a był „записан” → ждёт записи)
  function zlozWizyte(o) {
    o.wizyta = o.wizD ? o.wizD + 'T' + (o.wizG || '') : '';
    if (o.wizD && !o.wizG) return 'Укажи время визита';
    if (o.wizyta && (!o.status || o.status === 'czeka')) o.status = 'umowione';
    if (!o.wizyta && o.status === 'umowione') o.status = 'czeka';
    return '';
  }
  window.dokUst = (k, v) => {
    czytajPola(); OPIS[k] = v; OPIS.dotkniete = OPIS.dotkniete || {}; OPIS.dotkniete[k] = 1;
    if (k === 'kategoria') {   // domyślne dla kategorii, jeśli człowiek ich nie zmieniał
      const kat = kategorie().find(x => x[0] === v);
      if (kat && !OPIS.dotkniete.widocznosc) OPIS.widocznosc = kat[2];
      if (!OPIS.dotkniete.sos) OPIS.sos = v === 'auto' || v === 'ubezp' ? 1 : 0;
    }
    rysujOpis(true);
  };
  window.dokAnuluj = () => { OPIS = null; NOWY = null; arkZamknij(); };
  window.dokEdytuj = (id, zapisany) => {
    const d = (D.dokumenty || []).find(x => x.id === id); if (!d) return;
    OPIS = Object.assign({}, d); OPIS_TRYB = 'zmiana';
    OPIS.wizD = (d.wizyta || '').slice(0, 10); OPIS.wizG = (d.wizyta || '').slice(11, 16);
    if (zapisany) { OPIS.status = 'umowione'; OPIS.wizOtwarte = 1; }
    rysujOpis();
  };
  window.dokZapiszZmiane = () => {
    czytajPola(); const o = OPIS, d = (D.dokumenty || []).find(x => x.id === o.id); if (!d) return dokAnuluj();
    const blad = zlozWizyte(o); if (blad) return toast(blad);
    const zm = {}; ['tytul', 'kategoria', 'wlasciciel', 'auto', 'widocznosc', 'wazny_do', 'sos', 'notatka', 'status', 'do_kogo', 'adres', 'telefon', 'wizyta'].forEach(k => { if (String(o[k] == null ? '' : o[k]) !== String(d[k] == null ? '' : d[k])) zm[k] = o[k]; });
    OPIS = null; arkZamknij();
    if (!Object.keys(zm).length) return;
    if (zm.sos === 0) Schowek.del('dok_' + d.id);
    const lok = x => { const y = x.dokumenty.find(z => z.id === d.id); if (y) Object.assign(y, zm); };
    if (JSON.stringify(zm).length > 1200) wyslijDlugo('dokZmien', Object.assign({ id: d.id }, zm), lok);   // długa заметка не влезла бы в адрес запроса
    else zmiana('dokZmien', Object.assign({ id: d.id }, zm), lok, 'Сохранено');
    if (zm.sos) setTimeout(dokSosSync, 1500);
  };

  /* ---------- «События»: jedna operacja / kuracja = jedna data, jedna długa notatka, wiele dokumentów ---------- */
  // długie dane idą w treści POST (adres zapytania ma limit); ekran zmienia się od razu, błąd przywraca stan z serwera
  function wyslijDlugo(akcja, par, lokalnie, ok) {
    if (lokalnie) { try { lokalnie(D); } catch (e) { console.error(e); } zapiszCache(); renderL(); }
    toast('Сохраняю…');
    return apiPost(akcja, par).then(w => { if (w && w.ja) przyjmij(w); toast(ok || 'Сохранено'); return w; }).catch(e => { toast(e.message); load(); throw e; });
  }
  let SPR = null, PICK = null;
  const iloscDok = id => (D.dokumenty || []).filter(x => x.sprawa === id);
  window.sprPokaz = function (id) {
    const s = sprawa(id); if (!s) return arkZamknij();
    const dd = iloscDok(id);
    const meta = [nazwaKat(s.kategoria), czyje(s.wlasciciel)].filter(Boolean);
    ark('<h4>' + esc(s.tytul) + '</h4><div class="mute" style="margin-bottom:10px">' + esc(meta.join(' · ')) + '</div>' + blokWizyty(s, 'spr') +
      (s.notatka ? '<div class="sprnot" style="margin-bottom:12px;white-space:pre-wrap;overflow-wrap:anywhere;max-height:44vh;overflow:auto;padding:10px 12px;border-radius:12px;background:var(--bg2,rgba(127,127,127,.12))">' + esc(s.notatka) + '</div>' : '') +
      '<label>Документы <span class="mute">' + dd.length + '</span></label>' +
      (dd.length ? '<div>' + dd.map(d => '<div class="row w" onclick="dokPokaz(\'' + jsq(d.id) + '\')"><div class="av dk">' + I(/pdf/.test(d.mime) ? 'note' : 'image', 1) + '</div><div class="g"><div class="t">' + esc(d.tytul) + '</div>' +
        '<div class="mute meta">' + esc(d.rozmiar ? Math.max(1, Math.round(d.rozmiar / 1024)) + ' КБ' : '') + '</div></div></div>').join('') + '</div>' : '<div class="empty mala">Документов пока нет</div>') +
      '<input type="file" id="sprF" accept="image/*,application/pdf" multiple hidden onchange="sprPliki(this,\'' + jsq(id) + '\')">' +
      '<div class="dwa" style="margin-top:12px"><button class="btn" onclick="document.getElementById(\'sprF\').click()">' + I('upload', 1) + 'Добавить файлы</button>' +
      '<button class="btn2" onclick="sprDodajDok(\'' + jsq(id) + '\')">' + I('note', 1) + 'Из загруженных</button></div>' +
      '<div class="dwa" style="margin-top:10px"><button class="btn2" onclick="sprEdytuj(\'' + jsq(id) + '\')">' + I('pen', 1) + 'Изменить</button><button class="btn2" onclick="sprUsunPytaj(\'' + jsq(id) + '\')">' + I('trash', 1) + 'Удалить</button></div>' +
      (sprawy().length > 1 ? '<div style="margin-top:10px"><button class="btn2 szer" onclick="sprScal(\'' + jsq(id) + '\')">Слить с другим событием…</button></div>' : '') +
      '<div class="ab"><button class="btn2" onclick="arkZamknij()">Закрыть</button></div>');
  };
  // слить событие src в другое (tgt): документы переезжают, заметка дописывается, лишнее событие и его напоминание удаляются
  window.sprScal = src => {
    const s = sprawa(src); if (!s) return;
    ark('<h4>Слить «' + esc(s.tytul) + '» в какое событие?</h4><div class="mute" style="margin-bottom:8px">Документы и заметка переедут туда, это событие исчезнет.</div>' +
      sprawy().filter(x => x.id !== src).map(x => '<div class="row w" onclick="sprScalDo(\'' + jsq(src) + '\',\'' + jsq(x.id) + '\')"><div class="av dk">' + I(ikonaKat(x.kategoria), 1) + '</div><div class="g"><div class="t">' + esc(x.tytul) + '</div>' +
        '<div class="mute meta">' + esc(czyje(x.wlasciciel)) + (x.wizyta ? '<i class="kropka"></i>' + esc(wizTekst(x.wizyta)) : '') + '</div></div></div>').join('') +
      '<div class="ab"><button class="btn2" onclick="sprPokaz(\'' + jsq(src) + '\')">Назад</button></div>');
  };
  window.sprScalDo = async (src, tgt) => {
    const s = sprawa(src), t = sprawa(tgt); if (!s || !t) return arkZamknij();
    const ids = iloscDok(src).map(d => d.id);
    const nota = s.notatka && s.notatka.trim() && t.notatka.indexOf(s.notatka.trim()) < 0 ? (t.notatka ? t.notatka + '\n\n' : '') + s.notatka.trim() : null;
    arkZamknij();
    try {
      if (ids.length) await wyslijDlugo('sprawaDok', { sprawa: tgt, dok: ids }, x => { x.dokumenty.forEach(d => { if (ids.indexOf(d.id) >= 0) d.sprawa = tgt; }); }, 'Документы перенесены');
      if (nota !== null) await wyslijDlugo('sprawaZapisz', { id: tgt, notatka: nota.slice(0, 40000) }, x => { const y = (x.sprawy || []).find(z => z.id === tgt); if (y) y.notatka = nota.slice(0, 40000); });
      await wyslijDlugo('sprawaUsun', { id: src }, x => { x.sprawy = (x.sprawy || []).filter(z => z.id !== src); }, 'События слиты');
      sprPokaz(tgt);
    } catch (e) {}
  };
  window.sprStatus = (id, st) => { arkZamknij(); zmiana('sprawaZapisz', { id: id, status: st }, x => { const y = (x.sprawy || []).find(z => z.id === id); if (y) y.status = st; }, 'Отмечено'); };
  window.sprUsunPytaj = id => {
    const s = sprawa(id); if (!s) return;
    ark('<h4>Удалить событие «' + esc(s.tytul) + '»?</h4><div class="mute" style="margin-bottom:14px">Сами документы останутся — просто отвяжутся от события. Напоминание о визите уберу.</div>' +
      '<div class="ab"><button class="btn czerw" onclick="sprUsun(\'' + jsq(id) + '\')">' + I('trash', 1) + ' Удалить</button><button class="btn2" onclick="sprPokaz(\'' + jsq(id) + '\')">Назад</button></div>');
  };
  window.sprUsun = id => { arkZamknij(); zmiana('sprawaUsun', { id: id }, x => { x.sprawy = (x.sprawy || []).filter(z => z.id !== id); (x.dokumenty || []).forEach(d => { if (d.sprawa === id) d.sprawa = ''; }); }, 'Удалено'); };

  // dokument → nowe событие (dane wizyty i заметка przechodzą do wydarzenia)
  window.sprZDok = id => {
    const d = (D.dokumenty || []).find(x => x.id === id); if (!d) return;
    const sid = nowyId(); arkZamknij();
    zmiana('sprawaZDok', { id: id, sprawa: sid }, x => {
      const y = x.dokumenty.find(z => z.id === id); if (!y) return;
      x.sprawy = x.sprawy || [];
      x.sprawy.push({ id: sid, tytul: y.tytul, kategoria: y.kategoria, wlasciciel: y.wlasciciel, widocznosc: y.widocznosc, status: y.status, do_kogo: y.do_kogo, adres: y.adres, telefon: y.telefon, wizyta: y.wizyta, notatka: y.notatka, od: x.ja.id, czas: dzis() + 'T' + new Date().toTimeString().slice(0, 5) });
      Object.assign(y, { sprawa: sid, status: '', do_kogo: '', adres: '', telefon: '', wizyta: '' });
    }, 'Событие создано');
    setTimeout(() => { if (sprawa(sid)) sprPokaz(sid); }, 300);
  };
  window.sprOdepnij = (sid, did) => { arkZamknij(); zmiana('sprawaDok', { sprawa: sid, dok: did, odepnij: 1 }, x => { const y = x.dokumenty.find(z => z.id === did); if (y) y.sprawa = ''; }, 'Откреплено'); };

  // wybór dokumentów (kilka naraz) do события: „Из загруженных” z события, albo „В событие…” z dokumentu
  window.sprDodajDok = sid => { PICK = { sid: sid, dok: [] }; rysujPick(); };
  window.sprWybierz = did => {
    const l = sprawy(); if (!l.length) return;
    ark('<h4>В какое событие?</h4>' + l.map(x => '<div class="row w" onclick="sprDoDok(\'' + jsq(x.id) + '\',\'' + jsq(did) + '\')"><div class="av dk">' + I(ikonaKat(x.kategoria), 1) + '</div><div class="g"><div class="t">' + esc(x.tytul) + '</div><div class="mute meta">' + esc(czyje(x.wlasciciel)) + '</div></div></div>').join('') +
      '<div class="ab"><button class="btn2" onclick="dokPokaz(\'' + jsq(did) + '\')">Назад</button></div>');
  };
  window.sprDoDok = (sid, did) => { arkZamknij(); wyslijDlugo('sprawaDok', { sprawa: sid, dok: [did] }, null, 'Добавлено в событие').then(() => sprPokaz(sid)).catch(() => {}); };
  function rysujPick(bezAnim) {
    const a = document.getElementById('ark'), ar = a.querySelector('.ar'), sc = ar ? ar.scrollTop : 0;
    const wolne = (D.dokumenty || []).filter(d => !d.sprawa), n = PICK.dok.length;
    ark('<h4>Какие документы добавить?</h4><div class="mute" style="margin-bottom:8px">Отметь сразу все нужные.</div>' +
      (wolne.length ? wolne.map(d => '<div class="row w" onclick="sprPick(\'' + jsq(d.id) + '\')"><div class="av dk">' + I(PICK.dok.indexOf(d.id) >= 0 ? 'check' : (/pdf/.test(d.mime) ? 'note' : 'image'), 1) + '</div><div class="g"><div class="t">' + esc(d.tytul) + '</div>' +
        '<div class="mute meta">' + esc(nazwaKat(d.kategoria)) + '<i class="kropka"></i>' + esc(czyje(d.wlasciciel)) + '</div></div>' + (PICK.dok.indexOf(d.id) >= 0 ? '<span class="pill o">выбран</span>' : '') + '</div>').join('') : '<div class="empty mala">Свободных документов нет. Нажми «Добавить файлы» в событии.</div>') +
      '<div class="ab"><button class="btn" ' + (n ? '' : 'disabled ') + 'onclick="sprPickGotowe()">' + I('check', 1) + ' Добавить' + (n ? ' (' + n + ')' : '') + '</button><button class="btn2" onclick="sprPokaz(\'' + jsq(PICK.sid) + '\')">Назад</button></div>', bezAnim);
    const nw = a.querySelector('.ar'); if (nw && bezAnim) nw.scrollTop = sc;
  }
  window.sprPick = id => { const i = PICK.dok.indexOf(id); if (i >= 0) PICK.dok.splice(i, 1); else PICK.dok.push(id); rysujPick(true); };
  window.sprPickGotowe = () => {
    const p = PICK; PICK = null; if (!p || !p.dok.length) return;
    wyslijDlugo('sprawaDok', { sprawa: p.sid, dok: p.dok }, x => { x.dokumenty.forEach(d => { if (p.dok.indexOf(d.id) >= 0) d.sprawa = p.sid; }); }, 'Добавлено: ' + p.dok.length).then(() => sprPokaz(p.sid)).catch(() => {});
  };

  // файлы прямо в событие: можно выбрать несколько сразу; название из имени файла, категория, чей и «кто видит» — как у события
  window.sprPliki = async function (inp, sid) {
    const fs = Array.from(inp.files || []); inp.value = ''; const s = sprawa(sid); if (!fs.length || !s) return;
    ark('<h4>Добавляю файлы…</h4><div class="empty mala" id="sprPost">' + I('upload') + '<br>0 из ' + fs.length + '</div>');
    let ok = 0, w = null;
    try {
      for (const f of fs) {
        const pdf = /pdf/i.test(f.type) || /\.pdf$/i.test(f.name);
        let b64, mime;
        if (pdf) { b64 = await plikB64(f); mime = 'application/pdf'; } else { b64 = (await zdjecieB64(f, 1800)).b64; mime = 'image/jpeg'; }
        const tytul = (f.name || '').replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim() || s.tytul + ' (' + (iloscDok(sid).length + ok + 1) + ')';
        w = await apiPost('dokZapisz', { id: nowyId(), b64: b64, mime: mime, tytul: tytul, kategoria: s.kategoria, wlasciciel: s.wlasciciel, auto: '', widocznosc: s.widocznosc, wazny_do: '', sos: 0, notatka: '', sprawa: sid });
        ok++; const e = document.getElementById('sprPost'); if (e) e.innerHTML = I('upload') + '<br>' + ok + ' из ' + fs.length;
      }
      if (w && w.ja) przyjmij(w);
      toast('Добавлено файлов: ' + ok); sprPokaz(sid);
    } catch (e) {
      if (w && w.ja) przyjmij(w);
      ark('<h4>' + I('alert', 1) + ' Не всё отправилось</h4><div style="margin-bottom:12px">' + esc(e.message) + '</div><div class="mute" style="margin-bottom:12px">Добавлено: ' + ok + ' из ' + fs.length + '. Остальное можно выбрать ещё раз.</div>' +
        '<div class="ab"><button class="btn2" onclick="sprPokaz(\'' + jsq(sid) + '\')">К событию</button></div>');
    }
  };

  /* форма события (новое и правка) */
  window.sprNowa = () => {
    const kat = kategorie().find(x => x[0] === 'med') || kategorie()[0] || ['inne', 'Прочее', 'rodzice'];
    SPR = { nowa: 1, id: nowyId(), tytul: '', kategoria: kat[0], wlasciciel: D.ja.id, widocznosc: kat[2], status: '', do_kogo: '', wizD: '', wizG: '', adres: '', telefon: '', notatka: '', dotkniete: {} };
    rysujSpr();
  };
  window.sprEdytuj = (id, zapisany) => {
    const s = sprawa(id); if (!s) return;
    SPR = Object.assign({ dotkniete: { widocznosc: 1 } }, s); SPR.wizD = (s.wizyta || '').slice(0, 10); SPR.wizG = (s.wizyta || '').slice(11, 16);
    if (zapisany) SPR.status = 'umowione';
    rysujSpr();
  };
  function czytajSpr() {
    [['sT', 'tytul'], ['sN', 'notatka'], ['sK', 'do_kogo'], ['sA', 'adres'], ['sTel', 'telefon'], ['sWD', 'wizD'], ['sWG', 'wizG']].forEach(([id, k]) => { const e = document.getElementById(id); if (e) SPR[k] = e.value; });
  }
  function rysujSpr(bezAnim) {
    const a = document.getElementById('ark'), ar = a.querySelector('.ar'), sc = ar ? ar.scrollTop : 0, o = SPR;
    ark('<h4>' + (o.nowa ? 'Новое событие' : 'Изменить событие') + '</h4>' +
      '<label>Название</label><input id="sT" class="as-in" value="' + esc(o.tytul) + '" placeholder="Операция, ортопедия, 19 апреля…">' +
      '<label>Раздел</label><div class="chips">' + kategorie().map(k => '<button type="button" class="chip' + (o.kategoria === k[0] ? ' on' : '') + '" onclick="sprUst(\'kategoria\',\'' + k[0] + '\')">' + I(ikonaKat(k[0]), 1) + ' ' + esc(k[1]) + '</button>').join('') + '</div>' +
      '<label>Чьё</label><div class="chips">' + [['rodzina', 'Семья']].concat(D.ludzie.map(p => [p.id, p.imie])).map(([v, t]) => '<button type="button" class="chip' + (o.wlasciciel === v ? ' on' : '') + '" onclick="sprUst(\'wlasciciel\',\'' + jsq(v) + '\')">' + esc(t) + '</button>').join('') + '</div>' +
      '<label>Визит</label><div class="seg">' + WIZ_ST.map(([v, t]) => '<button type="button" class="' + ((o.status || '') === v ? 'on' : '') + '" onclick="sprUst(\'status\',\'' + v + '\')">' + t + '</button>').join('') + '</div>' +
      '<label>Куда / к кому</label><input id="sK" class="as-in" value="' + esc(o.do_kogo || '') + '" placeholder="Больница, отделение, врач…">' +
      '<div class="dwa"><div><label>Дата</label><input id="sWD" class="as-in" type="date" value="' + esc(o.wizD || '') + '"></div><div><label>Время</label><input id="sWG" class="as-in" type="time" value="' + esc(o.wizG || '') + '"></div></div>' +
      '<div class="mute" style="margin-top:4px">С датой и временем создам одно напоминание за 2 часа; накануне вечером оно будет в сводке.</div>' +
      '<label>Адрес</label><input id="sA" class="as-in" value="' + esc(o.adres || '') + '" placeholder="улица, город">' +
      '<label>Телефон</label><input id="sTel" class="as-in" type="tel" value="' + esc(o.telefon || '') + '" placeholder="для кнопки «Позвонить»">' +
      '<label>Кто видит</label><div class="seg">' + WID.map(([v, t]) => '<button type="button" class="' + (o.widocznosc === v ? 'on' : '') + '" onclick="sprUst(\'widocznosc\',\'' + v + '\')">' + t + '</button>').join('') + '</div>' +
      '<label>Заметка <span class="mute">(рекомендации врача, всё что нужно — вставляй целиком, до 40 000 знаков)</span></label>' +
      '<textarea id="sN" class="as-in" rows="14" oninput="document.getElementById(\'sNc\').textContent=this.value.length" placeholder="Сюда можно вклеить любую длинную «простыню»">' + esc(o.notatka || '') + '</textarea>' +
      '<div class="mute" style="text-align:right"><span id="sNc">' + String(o.notatka || '').length + '</span> / 40000</div>' +
      (o.nowa ? '<div class="mute" style="margin-top:6px">Документы добавишь на следующем шаге — сколько нужно, сразу несколько.</div>' : '') +
      '<div class="ab"><button class="btn" onclick="sprZapisz()">' + I('check', 1) + ' Сохранить</button><button class="btn2" onclick="sprAnuluj()">Отмена</button></div>', bezAnim);
    const n = a.querySelector('.ar'); if (n && bezAnim) n.scrollTop = sc;
  }
  window.sprUst = (k, v) => {
    czytajSpr(); SPR[k] = v; SPR.dotkniete = SPR.dotkniete || {}; SPR.dotkniete[k] = 1;
    if (k === 'kategoria') { const kat = kategorie().find(x => x[0] === v); if (kat && !SPR.dotkniete.widocznosc) SPR.widocznosc = kat[2]; }
    rysujSpr(true);
  };
  window.sprAnuluj = () => { const s = SPR; SPR = null; if (s && !s.nowa && sprawa(s.id)) sprPokaz(s.id); else arkZamknij(); };
  window.sprZapisz = async function () {
    czytajSpr(); const o = SPR; if (!o) return;
    if (!o.tytul.trim()) return toast('Дай событию название');
    const blad = zlozWizyte(o); if (blad) return toast(blad);
    const par = { id: o.id, tytul: o.tytul.trim(), kategoria: o.kategoria, wlasciciel: o.wlasciciel, widocznosc: o.widocznosc, status: o.status || '', do_kogo: (o.do_kogo || '').trim(),
      adres: (o.adres || '').trim(), telefon: (o.telefon || '').trim(), wizyta: o.wizyta || '', notatka: o.notatka || '' };
    ark('<h4>Сохраняю…</h4><div class="empty mala">' + I('upload') + '<br>Отправляю на сервер</div>');
    try {
      const w = await apiPost('sprawaZapisz', par);
      if (w && w.ja) przyjmij(w);
      SPR = null; toast('Сохранено');
      if (sprawa(o.id)) sprPokaz(o.id); else arkZamknij();
    } catch (e) {
      ark('<h4>' + I('alert', 1) + ' Не отправилось</h4><div style="margin-bottom:12px">' + esc(e.message) + '</div><div class="mute" style="margin-bottom:12px">Текст не потерян, можно повторить.</div>' +
        '<div class="dwa"><button class="btn" onclick="rysujSpr()">' + I('refresh', 1) + ' Назад к форме</button><button class="btn2" onclick="sprAnuluj()">Закрыть</button></div>');
    }
  };
  window.rysujSpr = () => rysujSpr();

  /* ---------- nowy dokument: zdjęcia/strony → format → opis → wysyłka ---------- */
  // CamScanner: Chrome dopuszcza tylko intent z kategorią BROWSABLE, więc ekranu startowego CamScanner otworzyć się nie da.
  // Próbujemy link https, który CamScanner może przejąć; jeśli się nie uda, wracamy do aplikacji (?cs=0) i mówimy, co robić
  window.csLink = () => 'intent://www.camscanner.com/#Intent;scheme=https;package=com.intsig.camscanner;S.browser_fallback_url=' +
    encodeURIComponent(location.origin + location.pathname + '?cs=0') + ';end';
  window.dokCsNie = () => {
    if (!/[?&]cs=0/.test(location.search)) return;
    try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {}
    toast('CamScanner отсюда не открывается. Открой его с экрана телефона, сделай скан и нажми «Поделиться» → «Семья»');
  };
  window.addEventListener('load', () => setTimeout(window.dokCsNie, 600));

  // „Поделиться → Семья” (share_target в manifest.json, sw.js кладёт файл в cache „udostepnione”) → тот же путь, что у «Загрузить»
  window.dokUdostWczytaj = async () => {
    if (!/[?&]udost=1/.test(location.search) || !('caches' in window)) return;
    try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {}
    const pliki = [];
    try {
      const c = await caches.open('udostepnione');
      for (const req of await c.keys()) {
        const res = await c.match(req); if (!res) continue;
        const blob = await res.blob(), nazwa = decodeURIComponent(res.headers.get('X-Nazwa') || '') || 'plik';
        pliki.push(new File([blob], nazwa, { type: blob.type || '' })); await c.delete(req);
      }
    } catch (e) {}
    if (!pliki.length) return;
    let proby = 0;
    const jakoDok = () => { go('dok'); dokZdjecia({ files: pliki, value: '' }, 0, true); };
    const start = () => {
      if (!(D && D.kategorie)) { if (++proby < 40) setTimeout(start, 400); return; }
      // один файл у родителя: спросить, чек это или документ
      if (pliki.length !== 1 || !D.wydatkiOk || !window.wydPlikMozna || !wydPlikMozna()) return jakoDok();
      ark('<h4>Что это?</h4><div class="mute" style="margin-bottom:12px">' + esc(pliki[0].name) + '</div><div class="ab"><button class="btn" id="udCzek">Чек → Траты</button><button class="btn2" id="udDok">Документ</button></div>');
      document.getElementById('udCzek').onclick = () => { arkZamknij(); go('wiecej'); wydOtworz(); setTimeout(() => wydCzytaj(pliki[0]), 350); };
      document.getElementById('udDok').onclick = () => { arkZamknij(); setTimeout(jakoDok, 350); };
    };
    start();
  };
  window.addEventListener('load', () => setTimeout(window.dokUdostWczytaj, 500));

  window.dokZdjecia = async function (inp, zAparatu, bezSkanu) {
    const fs = Array.from(inp.files || []); inp.value = ''; if (!fs.length) return;
    const pdf = fs.find(f => /pdf/i.test(f.type) || /\.pdf$/i.test(f.name));
    if (pdf) {
      try { NOWY = { pdf: await plikB64(pdf), nazwa: pdf.name, format: 'pdf' }; } catch (e) { return toast(e.message); }
      return dokOpisNowy();
    }
    NOWY = { strony: [], format: '' };
    await dodajStrony(fs, bezSkanu);
  };
  async function dodajStrony(fs, bezSkanu) {
    for (const f of fs) {
      try {
        const z = await zdjecieB64(f, 1800); const st = { b64: z.b64, orig: z.b64, w: z.w, h: z.h };
        if (window.skanDokument && !bezSkanu) {   // zdjęcia z zewnętrznego skanera są już równe – nie psujemy ich drugi raz
          toast('Выравниваю и чищу лист…');
          try { const sk = await window.skanDokument(z.b64); st.skan = sk.b64; st.b64 = sk.b64; st.popr = true; if (!sk.kadr) toast('Края листа не нашёл — улучшил только контраст'); }
          catch (e) { toast('Сканер не загрузился — оставляю фото как есть'); }
          const wh = await wymiaryJpeg(st.b64); st.w = wh[0]; st.h = wh[1];
        }
        NOWY.strony.push(st);
      } catch (e) { toast(e.message); }
    }
    if (NOWY.strony.length) rysujStrony(); else NOWY = null;
  }
  function rysujStrony() {
    const s = NOWY.strony;
    ark('<h4>' + I('note', 1) + ' Документ · ' + s.length + ' ' + (s.length === 1 ? 'страница' : s.length < 5 ? 'страницы' : 'страниц') + '</h4>' +
      '<div class="mute" style="margin:-2px 0 10px">Несколько страниц? Добавь — соберу в один PDF.</div>' +
      '<div class="wy-st">' + s.map((x, i) => '<div><img src="data:image/jpeg;base64,' + x.b64 + '" alt="страница ' + (i + 1) + '"><button class="ib" aria-label="Убрать страницу" onclick="dokStronaUsun(' + i + ')">' + I('trash', 1) + '</button><span>' + (i + 1) + '</span>' +
        (x.skan ? '<button class="wy-tg" onclick="dokPrzel(' + i + ')">' + (x.popr ? 'показать оригинал' : 'показать скан') + '</button>' : '') + '</div>').join('') +
      '<label class="wy-plus"><input type="file" accept="image/*" capture="environment" hidden onchange="dokStrona(this)">' + I('plus', 1) + '<span>Страница</span></label></div>' +
      '<label>Как сохранить?</label><div class="dwa"><button class="btn" onclick="dokFormat(\'pdf\')">' + I('note', 1) + ' PDF</button><button class="btn2" onclick="dokFormat(\'foto\')">' + I('image', 1) + 'Фото</button></div>' +
      '<div class="mute" style="margin-top:8px">PDF — ровный скан с обрезанными краями, как в системе мойки. Фото — картинка как есть' + (s.length > 1 ? ', каждая страница отдельно' : '') + '.</div>' +
      '<div class="ab"><button class="btn2" onclick="dokAnuluj()">Отмена</button></div>');
  }
  window.dokStrona = async inp => { const fs = Array.from(inp.files || []); inp.value = ''; if (fs.length) await dodajStrony(fs); };
  window.dokPrzel = async i => { const s = NOWY.strony[i]; if (!s || !s.skan) return; s.popr = !s.popr; s.b64 = s.popr ? s.skan : s.orig; const wh = await wymiaryJpeg(s.b64); s.w = wh[0]; s.h = wh[1]; rysujStrony(); };
  window.dokStronaUsun = i => { NOWY.strony.splice(i, 1); if (NOWY.strony.length) rysujStrony(); else dokAnuluj(); };
  window.dokFormat = f => { NOWY.format = f; dokOpisNowy(); };

  async function dokOpisNowy() {
    const kat0 = 'inne';
    OPIS = { tytul: '', kategoria: kat0, wlasciciel: D.ja.id, auto: '', wazny_do: '', widocznosc: 'rodzice', sos: 0, notatka: '', dotkniete: {} };
    OPIS_TRYB = 'nowy';
    const podgl = NOWY.strony && NOWY.strony[0] ? await zmniejszJpeg(NOWY.strony[0].b64, 1100) : '';
    if (podgl && D.szybko) { ark('<h4>Смотрю, что за документ…</h4><div class="empty mala">' + I('spark') + '<br>Claude читает первую страницу</div>'); }
    let p = null;
    try { p = await apiPost('dokAnaliza', { b64: D.szybko ? podgl : '', nazwa: NOWY.nazwa || '' }); } catch (e) { p = null; if (/POST|файл/.test(e.message)) toast(e.message); }
    if (!OPIS) return;   // anulowano w trakcie
    if (p) {
      OPIS.kategoria = p.kategoria || kat0; OPIS.propKat = p.kategoria;
      if (p.tytul) OPIS.tytul = p.tytul; if (p.wlasciciel) OPIS.wlasciciel = p.wlasciciel; if (p.auto) OPIS.auto = p.auto; if (p.wazny_do) OPIS.wazny_do = p.wazny_do;
      if (p.opis) OPIS.opisAI = p.opis;
      if (p.do_kogo) OPIS.do_kogo = p.do_kogo; if (p.adres) OPIS.adres = p.adres; if (p.telefon) OPIS.telefon = p.telefon; if (p.status) OPIS.status = p.status;
      if (p.wizyta) { OPIS.wizD = p.wizyta.slice(0, 10); OPIS.wizG = p.wizyta.slice(11, 16); }
    }
    if (!OPIS.tytul && NOWY.nazwa) OPIS.tytul = NOWY.nazwa.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ');
    const kat = kategorie().find(x => x[0] === OPIS.kategoria); if (kat) OPIS.widocznosc = kat[2];
    OPIS.sos = OPIS.kategoria === 'auto' || OPIS.kategoria === 'ubezp' ? 1 : 0;
    rysujOpis();
  }

  window.dokZapisz = async function () {
    czytajPola();
    const o = OPIS, n = NOWY; if (!o || !n) return;
    if (!o.tytul.trim()) return toast('Дай документу название');
    const blad = zlozWizyte(o); if (blad) return toast(blad);
    const pliki = n.pliki || (n.pliki = []);
    if (pliki.length) { /* ponowienie: wysyłam tylko to, co nie doszło */ }
    else if (n.pdf) pliki.push({ b64: n.pdf, mime: 'application/pdf', tytul: o.tytul });
    else if (n.format === 'foto') n.strony.forEach((s, i) => pliki.push({ b64: s.b64, mime: 'image/jpeg', tytul: o.tytul + (n.strony.length > 1 ? ' (стр. ' + (i + 1) + ')' : '') }));
    else pliki.push({ b64: pdfZJpeg(n.strony), mime: 'application/pdf', tytul: o.tytul });
    ark('<h4>Сохраняю…</h4><div class="empty mala" id="dokPost">' + I('upload') + '<br>Отправляю ' + (pliki.length > 1 ? pliki.length + ' файла' : 'файл') + ' на Google Drive</div>');
    try {
      let w = null;
      for (const [i, f] of pliki.entries()) {
        if (f.ok) continue;
        f.id = f.id || nowyId();
        w = await apiPost('dokZapisz', { id: f.id, b64: f.b64, mime: f.mime, tytul: f.tytul, kategoria: o.kategoria, wlasciciel: o.wlasciciel, auto: o.auto || '',
          widocznosc: o.widocznosc, wazny_do: o.wazny_do || '', sos: o.sos ? 1 : 0, notatka: (o.notatka || '').trim(),
          status: o.status || '', do_kogo: (o.do_kogo || '').trim(), adres: (o.adres || '').trim(), telefon: (o.telefon || '').trim(), wizyta: o.wizyta || '' });
        if (o.sos) Schowek.put('dok_' + f.id, { id: f.id, b64: f.b64, mime: f.mime, nazwa: f.tytul + (/pdf/.test(f.mime) ? '.pdf' : '.jpg') });
        const e = document.getElementById('dokPost'); if (e && pliki.length > 1) e.innerHTML = I('upload') + '<br>Отправлено ' + (i + 1) + ' из ' + pliki.length;
        pliki[i].ok = 1;
      }
      OPIS = null; NOWY = null; arkZamknij();
      if (w && w.ja) przyjmij(w);
      KAT = o.kategoria; if (TAB !== 'dok') go('dok'); else render();
      toast('Сохранено в «' + nazwaKat(o.kategoria) + '»');
    } catch (e) {
      const zostalo = pliki.filter(f => !f.ok);
      NOWY.doPobrania = zostalo;
      ark('<h4>' + I('alert', 1) + ' Не отправилось</h4><div style="margin-bottom:12px">' + esc(e.message) + '</div><div class="mute" style="margin-bottom:12px">Файл не потерян: можно повторить или сохранить его в телефон.</div>' +
        '<div class="dwa"><button class="btn" onclick="rysujOpisPonow()">' + I('refresh', 1) + ' Повторить</button><button class="btn2" onclick="dokPobierzLokalnie()">' + I('download', 1) + 'В телефон</button></div>' +
        '<div class="ab"><button class="btn2" onclick="dokAnuluj()">Закрыть</button></div>');
    }
  };
  window.rysujOpisPonow = () => rysujOpis();
  window.dokPobierzLokalnie = () => { ((NOWY && NOWY.doPobrania) || []).forEach(f => pobierzPlik(f.b64, f.mime, f.tytul + (/pdf/.test(f.mime) ? '.pdf' : '.jpg'))); };
})();
