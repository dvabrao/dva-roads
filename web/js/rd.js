// RD — Registro DER: número permanente de cada ativo (RD-08.000.000.000 = regional + 9 dígitos),
// data de instalação, situação (ativa/projetada/inativa com motivo) e substituição vinculada à anterior.
// Também lê QR code (etiqueta RD ou RA da concessionária) pela câmera.
const RD = (() => {
  const MOTIVOS = ['Danificada', 'Abalroada', 'Pichada / vandalizada', 'Furtada', 'Desgaste / película vencida', 'Mudança de projeto', 'Removida sem reposição'];
  const SITUACOES = ['Ativa', 'Projetada', 'Inativa'];
  const e = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const dr = () => (localStorage.getItem('rd_dr') || '08').padStart(2, '0');
  /** aceita só os dígitos (9 = assume a regional configurada; 11 = regional + número) e devolve RD-08.000.000.000 */
  function fmt(v) {
    v = String(v || '').trim(); if (!v) return '';
    const d = v.replace(/\D/g, ''); if (!d) return v;
    const n = d.length <= 9 ? dr() + d.padStart(9, '0') : d.slice(-11);
    return 'RD-' + n.slice(0, 2) + '.' + n.slice(2, 5) + '.' + n.slice(5, 8) + '.' + n.slice(8, 11);
  }
  const valido = (s) => /^RD-\d{2}\.\d{3}\.\d{3}\.\d{3}$/.test(s);
  let st = {};
  const chips = (grp, ops, v) => `<div class="chips" id="rd-${grp}">${ops.map(o => `<button type="button" class="chip ${o === v ? 'sel' : ''}" data-v="${e(o)}" onclick="RD._ch('${grp}',this)">${e(o)}</button>`).join('')}</div>`;
  const campoQR = (id, val, ph) => `<div style="display:flex;gap:6px"><input class="inp" id="${id}" inputmode="numeric" value="${e(val)}" placeholder="${e(ph)}" onblur="RD._fmt('${id}')" oninput="RD._sum()"><button type="button" class="btn-sm n" style="white-space:nowrap" onclick="RD.lerQR('${id}')">📷 QR</button></div>`;

  /** bloco do formulário (placas, defensas, lombadas, radares...) */
  function bloco(d, rotulo) {
    d = d || {}; rotulo = rotulo || 'placa';
    st = { sit: d.situacao || 'Ativa', mot: d.motivo || 'Danificada', motS: d.motivoSubst || 'Danificada' };
    return `<details class="sv-det" id="rd-det"><summary id="rd-sum">Registro RD</summary>
      <div class="field" style="margin-top:8px"><label>RD (número da etiqueta)</label>${campoQR('rd-n', d.rd || '', 'RD-' + dr() + '.000.000.000')}</div>
      <div class="field"><label>Código externo (RA da concessionária)</label><input class="inp" id="rd-ra" value="${e(d.ra || '')}" placeholder="ex.: RA 28 0150 00283 2"></div>
      <div class="fgrid"><div class="field"><label>Data de instalação</label><input class="inp" type="date" id="rd-inst" value="${e(d.instal || '')}" onchange="RD._sum()"></div>
        <div class="field"><label>&nbsp;</label><label style="display:flex;gap:6px;align-items:center;font-size:13px;min-height:42px"><input type="checkbox" id="rd-desc" ${d.instalDesc ? 'checked' : ''} style="width:auto"> Data desconhecida</label></div></div>
      <div class="field"><label>Situação</label>${chips('sit', SITUACOES, st.sit)}</div>
      <div class="field" id="rd-mot-w" style="${st.sit === 'Inativa' ? '' : 'display:none'}"><label>Motivo da inativação</label>${chips('mot', MOTIVOS, st.mot)}</div>
      <div class="field"><label>Substitui o RD (${e(rotulo)} anterior neste local)</label>${campoQR('rd-sub', d.substitui || '', 'vazio = sem anterior')}</div>
      <div class="field" id="rd-motS-w" style="${d.substitui ? '' : 'display:none'}"><label>Motivo da troca da anterior (ela fica inativa)</label>${chips('motS', MOTIVOS, st.motS)}</div>
    </details>`;
  }
  /** valores do bloco; null se o número estiver errado */
  function ler() {
    if (!document.getElementById('rd-n')) return {};
    const rd = fmt(document.getElementById('rd-n').value), sub = fmt(document.getElementById('rd-sub').value);
    if (rd && !valido(rd)) { toast('⚠️ RD inválido: use RD-' + dr() + '.000.000.000'); abre(); return null; }
    if (sub && !valido(sub)) { toast('⚠️ RD da anterior inválido'); abre(); return null; }
    if (rd && sub && rd === sub) { toast('⚠️ O RD novo não pode ser igual ao anterior'); abre(); return null; }
    const o = { rd, ra: document.getElementById('rd-ra').value.trim(), instal: document.getElementById('rd-inst').value || '',
      instalDesc: document.getElementById('rd-desc').checked, situacao: st.sit, substitui: sub };
    if (st.sit === 'Inativa') o.motivo = st.mot;
    if (sub) o.motivoSubst = st.motS;
    return o;
  }
  function abre() { const d = document.getElementById('rd-det'); if (d) d.open = true; }
  /** texto curto para listas e relatórios */
  function resumo(d) {
    d = d || {}; if (!d.rd && !d.situacao) return '';
    return [d.rd, d.situacao && d.situacao !== 'Ativa' ? d.situacao + (d.motivo ? ' (' + d.motivo.toLowerCase() + ')' : '') : '',
      d.instal ? 'instalada ' + d.instal.split('-').reverse().join('/') : '', d.substitui ? 'substitui ' + d.substitui : ''].filter(Boolean).join(' · ');
  }

  // ── leitura de QR (foto da câmera) ──
  let jsqr = null;
  function carregaJsQR() {
    if (window.jsQR) return Promise.resolve();
    if (jsqr) return jsqr;
    return (jsqr = new Promise((ok, erro) => { const s = document.createElement('script'); s.src = 'js/jsqr.js'; s.onload = ok; s.onerror = erro; document.head.appendChild(s); }));
  }
  async function decodifica(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = url; });
      if ('BarcodeDetector' in window) {
        try { const r = await new BarcodeDetector({ formats: ['qr_code'] }).detect(img); if (r && r[0]) return r[0].rawValue; } catch (x) {}
      }
      await carregaJsQR();
      for (const lado of [1400, 900, 2000]) {
        const k = Math.min(1, lado / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
        const dat = g.getImageData(0, 0, c.width, c.height);
        const r = window.jsQR(dat.data, c.width, c.height, { inversionAttempts: 'attemptBoth' });
        if (r && r.data) return r.data;
      }
      return null;
    } finally { URL.revokeObjectURL(url); }
  }
  /** abre a câmera, lê o QR e preenche o campo (RD) ou o RA */
  function lerQR(campo, cb) {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.setAttribute('capture', 'environment');
    inp.onchange = async () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      toast('Lendo QR…');
      let txt = null; try { txt = await decodifica(f); } catch (x) {}
      if (!txt) { toast('⚠️ QR não encontrado. Chegue mais perto e tente de novo.'); return; }
      txt = String(txt).trim();
      if (cb) { cb(txt); return; }
      const ehRD = /^RD[-\s]?\d/i.test(txt) || /^\d{9,11}$/.test(txt.replace(/\D/g, '')) && !/^RA/i.test(txt);
      if (/^R\.?A\.?\s*[:\-]?\s*\d/i.test(txt) && document.getElementById('rd-ra')) { document.getElementById('rd-ra').value = txt.replace(/^R\.?A\.?\s*[:\-]?\s*/i, 'RA '); toast('RA lido: ' + txt); }
      else if (ehRD && document.getElementById(campo)) { document.getElementById(campo).value = fmt(txt); toast('RD lido: ' + fmt(txt)); }
      else { toast('QR lido: ' + txt.slice(0, 40)); if (document.getElementById(campo)) document.getElementById(campo).value = txt; }
      RD._sum(); if (campo === 'rd-sub') RD._subMostra();
    };
    inp.click();
  }

  return {
    MOTIVOS, SITUACOES, fmt, valido, bloco, ler, resumo, lerQR, decodifica, dr,
    _fmt(id) { const el = document.getElementById(id); if (el && el.value.trim()) el.value = fmt(el.value); RD._sum(); if (id === 'rd-sub') RD._subMostra(); },
    _subMostra() { const w = document.getElementById('rd-motS-w'), s = document.getElementById('rd-sub'); if (w && s) w.style.display = s.value.trim() ? '' : 'none'; },
    _ch(grp, b) {
      st[grp] = b.dataset.v;
      document.querySelectorAll('#rd-' + grp + ' .chip').forEach(x => x.classList.toggle('sel', x === b));
      if (grp === 'sit') document.getElementById('rd-mot-w').style.display = st.sit === 'Inativa' ? '' : 'none';
      RD._sum();
    },
    _sum() {
      const s = document.getElementById('rd-sum'); if (!s) return;
      const n = document.getElementById('rd-n').value.trim();
      s.innerHTML = 'Registro RD · <b>' + e(n ? fmt(n) : 'sem etiqueta') + '</b> · ' + e(st.sit);
    },
  };
})();
