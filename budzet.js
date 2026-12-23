/* Семья — котёл: общий бюджет родителей. Каждый кладёт свою долю в процентах, котёл платит квартиру, еду, страховку и всё общее.
 * Карточка на «Сегодня» (кто уже перевёл), настройки в Ещё → Котёл. Видят только родители. Нужен сервер 0.12.0. */
(function () {
  const dd = s => s.slice(8, 10) + '.' + s.slice(5, 7);
  const dat = s => { const o = (D && D.ludzie || []).find(x => x.id === s); const i = o ? o.imie : s; return /а$/.test(i) ? i.slice(0, -1) + 'е' : /я$/.test(i) ? i.slice(0, -1) + 'и' : i; };
  let BF = null;   // formularz ustawień

  // ---- karta na „Сегодня”
  window.budzetKarta = function () {
    const b = D.budzet;
    if (!b || D.ja.rola !== 'rodzic') return '';
    if (!b.ustawione) return '<div class="card"><h3>' + I('wallet', 1) + 'Котёл</h3><div class="mute">Общий бюджет ещё не настроен.</div>' +
      '<button class="btn2 szer" style="margin-top:10px" onclick="budzetOtworz()">Настроить</button></div>';
    const ja = b.osoby.find(o => o.id === D.ja.id), wszyscy = b.osoby.every(o => o.wplacil);
    // свёрнуто в строчку, пока не пора платить (до срока больше 10 дней или уже переведено) и не пора пересматривать проценты
    const dni = Math.round((new Date(String(b.doDnia).slice(0, 10)) - new Date(D.dzis)) / 86400000);
    if (ja && (ja.wplacil || dni > 10) && !(b.przegladDni !== null && b.przegladDni >= 90))
      return '<div class="card" onclick="budzetOtworz()" style="cursor:pointer"><h3 style="margin:0">' + I('wallet', 1) + 'Котёл на ' + esc(b.celNazwa) + ' <span class="mute" style="margin-left:auto;font-weight:500">' + (ja.wplacil ? '✓ переведено' : zl(ja.kwota) + ' · до ' + dd(b.doDnia)) + '</span></h3></div>';
    let h = '<div class="card"><h3>' + I('wallet', 1) + 'Котёл на ' + esc(b.celNazwa) + ' <span class="mute" style="margin-left:auto;font-weight:500">' + zl(b.suma) + ' · до ' + dd(b.doDnia) + '</span></h3>';
    h += b.osoby.map(o => '<div class="row"><div class="g"><div class="t">' + esc(o.id === D.ja.id ? o.imie + ' (я)' : o.imie) + ' <span class="mute">· ' + o.proc + '%</span></div>' +
      '<div class="mute">' + (o.wplacil ? 'перевёл(а) ' + esc(dd(o.czas)) : o.dzien ? 'зарплата ~' + o.dzien + '-го' : 'ждём') + '</div></div>' +
      '<b' + (o.wplacil ? ' style="color:var(--grn)"' : '') + '>' + (o.wplacil ? I('check', 1) + ' ' : '') + zl(o.kwota) + '</b></div>').join('');
    if (wszyscy) h += '<div class="mute" style="margin-top:8px">' + I('check', 1) + ' Всё собрано. Делить больше нечего.</div>';
    else if (ja && !ja.wplacil) h += '<div class="mute" style="margin:8px 0 10px">' + (ja.id === b.konto ? 'Отложи свою долю на счёт котла.' : 'Переведи ' + esc(dat(b.konto)) + ' свою долю.') + '</div>' +
      '<button class="btn szer" onclick="budzetWplata(0)">' + I('check', 1) + ' Я перевёл(а) ' + zl(ja.kwota) + '</button>';
    if (ja && ja.wplacil) h += '<button class="btn2 mal" style="margin-top:8px" onclick="budzetWplata(1)">' + I('undo', 1) + 'Отменить мою отметку</button>';
    if (b.przegladDni !== null && b.przegladDni >= 90) h += '<div class="szst" style="margin:12px 0 0"><span class="tx">Прошло 3 месяца. Проценты ещё честные?</span>' +
      '<button class="btn2" onclick="budzetPrzeglad()">В силе</button><button class="btn2" onclick="budzetOtworz()">Изменить</button></div>';
    return h + '</div>';
  };

  window.budzetWplata = function (cofnij) {
    zmiana('wplata', { cofnij: cofnij ? 1 : 0 }, d => {
      const o = d.budzet && d.budzet.osoby.find(x => x.id === d.ja.id);
      if (o) { o.wplacil = !cofnij; o.czas = cofnij ? '' : isoD(new Date()) + 'T' + new Date().toTimeString().slice(0, 5); }
    }, cofnij ? 'Отметка снята' : 'Записал. Остальные узнают');
  };
  window.budzetPrzeglad = function () {
    zmiana('budzetPrzeglad', {}, d => { if (d.budzet) d.budzet.przegladDni = 0; }, 'Хорошо, напомню через 3 месяца');
  };

  // ---- ustawienia: Ещё → Котёл
  window.budzetOtworz = function () { BF = null; TAB = 'wiecej'; PODSTR = 'budzet'; ANIM = true; render(); window.scrollTo(0, 0); };
  function formaZ(b) {
    const rodz = b.rodzice || [];
    return { pozycje: (b.pozycje.length ? b.pozycje : [['Квартира', ''], ['Еда', '']]).map(x => [x[0], String(x[1]).replace('.', ',')]),
      udz: Object.fromEntries(rodz.map(r => [r.id, r.proc || (rodz.length === 2 ? 50 : '')])), dni: Object.fromEntries(rodz.map(r => [r.id, r.dzien || ''])),
      konto: b.konto || (rodz[0] || {}).id || '', termin: b.termin || 5 };
  }
  function czytaj() {
    if (!BF) return;
    BF.pozycje = BF.pozycje.map((x, i) => [(document.getElementById('bpN' + i) || { value: x[0] }).value, (document.getElementById('bpK' + i) || { value: x[1] }).value]);
    Object.keys(BF.udz).forEach(id => { const u = document.getElementById('bU_' + id), d = document.getElementById('bD_' + id); if (u) BF.udz[id] = u.value; if (d) BF.dni[id] = d.value; });
    const t = document.getElementById('bT'); if (t) BF.termin = t.value;
    const k = document.querySelector('#bK .chip.on'); if (k) BF.konto = k.dataset.v;
  }
  window.budzetCzytaj = czytaj;
  const liczba = v => { const n = parseFloat(String(v || '').replace(/\s/g, '').replace(',', '.')); return isNaN(n) ? 0 : n; };

  window.wBudzet = function () {
    const b = D.budzet;
    let h = naglowek('Деньги', 'общий бюджет: кто сколько кладёт') + (window.kasaSeg ? kasaSeg('budzet') : '');
    if (!b) return h + '<div class="card"><div class="mute">Сервер ещё не обновлён: Ещё → Настройки → Система → Обновление системы.</div></div>';
    if (!BF) BF = formaZ(b);
    const suma = BF.pozycje.reduce((t, x) => t + liczba(x[1]), 0), rodz = b.rodzice || [];
    const proc = rodz.reduce((t, r) => t + liczba(BF.udz[r.id]), 0);
    h += '<div class="card"><h3>' + I('note', 1) + 'Что платим из котла каждый месяц</h3>' +
      BF.pozycje.map((x, i) => '<div style="display:flex;gap:8px;margin:8px 0;align-items:center"><input id="bpN' + i + '" class="as-in" style="flex:1 1 auto;min-width:0" placeholder="Например: квартира" oninput="budzetCzytaj()" value="' + esc(x[0]) + '">' +
        '<input id="bpK' + i + '" class="as-in" style="flex:0 0 96px;width:96px" inputmode="decimal" placeholder="zł" value="' + esc(x[1]) + '" oninput="budzetPrzelicz()">' +
        '<button class="ib mal" onclick="budzetUsunPoz(' + i + ')" aria-label="Убрать">' + I('x', 1) + '</button></div>').join('') +
      '<button class="btn2" onclick="budzetDodajPoz()">' + I('plus', 1) + 'Добавить трату</button>' +
      '<div class="row" style="margin-top:10px"><div class="g"><b>В месяц</b></div><b id="bSuma">' + zl(suma) + '</b></div></div>';
    h += '<div class="card"><h3>' + I('user', 1) + 'Кто сколько кладёт</h3>' + rodz.map(r =>
      '<div style="margin:10px 0"><div class="t" style="margin-bottom:6px">' + esc(r.imie) + '</div><div class="dwa">' +
      '<div><label>Процент</label><input id="bU_' + r.id + '" class="as-in" style="width:100%" inputmode="numeric" value="' + esc(BF.udz[r.id]) + '" oninput="budzetProc(\'' + jsq(r.id) + '\')"></div>' +
      '<div><label>Зарплата, число</label><input id="bD_' + r.id + '" class="as-in" style="width:100%" inputmode="numeric" placeholder="напр. 10" oninput="budzetCzytaj()" value="' + esc(BF.dni[r.id]) + '"></div></div>' +
      '<div class="mute" id="bKw_' + r.id + '" style="margin-top:4px">' + zl(suma * liczba(BF.udz[r.id]) / 100) + ' в месяц</div></div>').join('') +
      '<div class="mute" id="bProc"' + (proc === 100 ? '' : ' style="color:var(--red)"') + '>Вместе: ' + proc + '%' + (proc === 100 ? '' : ' — должно быть 100') + '</div>' +
      '<div class="mute" style="margin-top:6px">В день зарплаты приложение напомнит перевести долю, потом раз в 3 дня, пока не нажмёшь «Перевёл».</div></div>';
    h += '<div class="card"><h3>' + I('wallet', 1) + 'Счёт котла</h3><label>У кого счёт</label>' + chipsy('bK', rodz.map(r => [r.id, r.imie]), [BF.konto], true) +
      '<label>До какого числа деньги должны быть на счёте</label><input id="bT" class="as-in" style="width:100%" inputmode="numeric" oninput="budzetCzytaj()" value="' + esc(BF.termin) + '">' +
      '<div class="mute" style="margin-top:6px">Например, квартира до 5-го. Деньги, собранные в декабре, платят за январь. Что осталось в котле, переходит дальше.</div></div>';
    h += '<button class="btn szer" id="bZap" onclick="budzetZapisz()">' + I('check', 1) + ' Сохранить</button>';
    return h;
  };
  window.budzetPrzelicz = function () {
    czytaj(); const suma = BF.pozycje.reduce((t, x) => t + liczba(x[1]), 0);
    const e = document.getElementById('bSuma'); if (e) e.textContent = zl(suma);
    Object.keys(BF.udz).forEach(id => { const k = document.getElementById('bKw_' + id); if (k) k.textContent = zl(suma * liczba(BF.udz[id]) / 100) + ' в месяц'; });
  };
  // przy dwóch rodzicach drugi procent dopełnia się sam do 100
  window.budzetProc = function (id) {
    czytaj(); const ids = Object.keys(BF.udz);
    if (ids.length === 2) { const inny = ids.find(x => x !== id), v = Math.min(100, Math.max(0, Math.round(liczba(BF.udz[id])))); BF.udz[inny] = String(100 - v); const e = document.getElementById('bU_' + inny); if (e) e.value = BF.udz[inny]; }
    const proc = ids.reduce((t, x) => t + liczba(BF.udz[x]), 0), p = document.getElementById('bProc');
    if (p) { p.textContent = 'Вместе: ' + proc + '%' + (proc === 100 ? '' : ' — должно быть 100'); p.style.color = proc === 100 ? '' : 'var(--red)'; }
    budzetPrzelicz();
  };
  window.budzetDodajPoz = function () { czytaj(); BF.pozycje.push(['', '']); render(); setTimeout(() => { const e = document.getElementById('bpN' + (BF.pozycje.length - 1)); if (e) e.focus(); }, 50); };
  window.budzetUsunPoz = function (i) { czytaj(); BF.pozycje.splice(i, 1); render(); };
  window.budzetZapisz = function () {
    czytaj();
    const poz = BF.pozycje.map(x => [String(x[0]).trim(), liczba(x[1])]).filter(x => x[0] && x[1] > 0);
    if (!poz.length) return toast('Нужна хотя бы одна трата с суммой');
    const udz = {}, dni = {}; Object.keys(BF.udz).forEach(id => { if (liczba(BF.udz[id]) > 0) udz[id] = Math.round(liczba(BF.udz[id])); if (liczba(BF.dni[id]) > 0) dni[id] = Math.round(liczba(BF.dni[id])); });
    const proc = Object.keys(udz).reduce((t, k) => t + udz[k], 0); if (proc !== 100) return toast('Проценты должны давать 100');
    const btn = document.getElementById('bZap'); if (btn) { btn.disabled = true; btn.textContent = 'Сохраняю…'; }
    api('budzetZapisz', { pozycje: JSON.stringify(poz), udzialy: JSON.stringify(udz), dni: JSON.stringify(dni), konto: BF.konto, termin: BF.termin })
      .then(w => { BF = null; przyjmij(w); PODSTR = ''; TAB = 'dzis'; LS.set('tab', 'dzis'); render(); window.scrollTo(0, 0); toast('Котёл сохранён'); })
      .catch(e => { if (btn) { btn.disabled = false; btn.innerHTML = I('check', 1) + ' Сохранить'; } toast(/Неизвестное действие/.test(e.message) ? 'Сервер ещё не обновлён: Ещё → Настройки → Система → Обновление системы' : e.message); });
  };
})();
