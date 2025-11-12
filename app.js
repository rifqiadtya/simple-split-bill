(function(){
  const el = (id) => document.getElementById(id);
  const fmt = (n, sym) => `${sym || ''}${Number(n || 0).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
  const clampNum = (v) => isNaN(parseFloat(v)) ? 0 : parseFloat(v);

  const LS_KEY = 'split-bill-current';

  let doc = null;

  function uuid(){
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
      const r = Math.random()*16|0, v = c == 'x' ? r : (r&0x3|0x8);
      return v.toString(16);
    });
  }

  function newDoc(){
    doc = {
      id: uuid(),
      name: '',
      responsible: '',
      currency: 'Rp',
      totalDiscount: 0,
      additionalCosts: 0,
      note: '',
      state: 'draft',
      lines: [
        { id: uuid(), name: '', purchasePrice: 0, totalCost: 0, nett: 0, percentDiscount: 0, amountDiscount: 0, subtotal: 0 }
      ],
      updatedAt: new Date().toISOString(),
      version: 1
    };
    save();
  }

  function load(){
    try {
      const raw = localStorage.getItem(LS_KEY);
      if(raw){
        doc = JSON.parse(raw);
      } else {
        newDoc();
      }
    } catch(e){
      console.error(e);
      newDoc();
    }
  }

  function save(){
    doc.updatedAt = new Date().toISOString();
    localStorage.setItem(LS_KEY, JSON.stringify(doc));
  }

  function compute(){
    const n = doc.lines.length || 0;
    const addCost = clampNum(doc.additionalCosts);
    const disc = clampNum(doc.totalDiscount);

    let sumNett = 0;
    doc.lines.forEach(line => {
      const costShare = n > 0 ? addCost / n : 0;
      line.totalCost = costShare;
      line.nett = clampNum(line.purchasePrice) + costShare;
      sumNett += line.nett;
    });

    doc.lines.forEach(line => {
      if (line.purchasePrice > 0) {
        const pct = sumNett > 0 ? (line.nett / sumNett) : 0;
        line.percentDiscount = pct;
        line.amountDiscount = pct * disc;
        line.subtotal = line.nett - line.amountDiscount;
      } else {
        line.subtotal = 0;
      }
    });

    save();
  }

  function setState(state){
    doc.state = state;
    save();
    render();
  }

  function addLine(){
    doc.lines.push({ id: uuid(), name: '', purchasePrice: 0, totalCost: 0, nett: 0, percentDiscount: 0, amountDiscount: 0, subtotal: 0 });
    compute();
    renderLines();
    updateTotals();
    renderLock();
  }

  function removeLine(id){
    doc.lines = doc.lines.filter(l => l.id !== id);
    compute();
    renderLines();
    updateTotals();
    renderLock();
  }

  function onInputChange(e){
    const targetId = e && e.target ? e.target.id : null;
    if (targetId === 'docName') {
      doc.name = e.target.value;
      save();
      return;
    }
    if (targetId === 'responsible') {
      doc.responsible = e.target.value;
      save();
      return;
    }
    if (targetId === 'note') {
      doc.note = e.target.value;
      save();
      return;
    }
    if (targetId === 'currency') {
      doc.currency = e.target.value || '';
      compute();
      updateAllRowsComputedDOM();
      updateTotals();
      return;
    }
    if (targetId === 'additionalCosts') {
      doc.additionalCosts = clampNum(e.target.value);
      compute();
      updateAllRowsComputedDOM();
      updateTotals();
      return;
    }
    if (targetId === 'totalDiscount') {
      doc.totalDiscount = clampNum(e.target.value);
      compute();
      updateAllRowsComputedDOM();
      updateTotals();
      return;
    }
    // Fallback to ensure data stays consistent
    doc.name = el('docName').value;
    doc.responsible = el('responsible').value;
    doc.currency = el('currency').value || '';
    doc.additionalCosts = clampNum(el('additionalCosts').value);
    doc.totalDiscount = clampNum(el('totalDiscount').value);
    doc.note = el('note').value;
    compute();
    updateAllRowsComputedDOM();
    updateTotals();
  }

  function render(){
    el('docName').value = doc.name;
    el('responsible').value = doc.responsible;
    el('currency').value = doc.currency || '';
    el('additionalCosts').value = doc.additionalCosts;
    el('totalDiscount').value = doc.totalDiscount;
    el('note').value = doc.note || '';

    renderLines();
    updateTotals();
    renderLock();
  }

  function renderLines(){
    const tbody = el('linesBody');
    tbody.innerHTML = '';
    const curr = doc.currency || '';

    doc.lines.forEach(line => {
      const tr = document.createElement('tr');
      tr.setAttribute('data-id', line.id);
      tr.innerHTML = `
        <td>
          <input type="text" class="cell-input" value="${line.name || ''}" data-id="${line.id}" data-field="name" />
        </td>
        <td class="right">
          <div class="input-with-suffix">
            <span class="suffix">${curr}</span>
            <input type="number" step="0.01" min="0" class="cell-input number" value="${line.purchasePrice}" data-id="${line.id}" data-field="purchasePrice" />
          </div>
        </td>
        <td class="right mono" data-col="totalCost">${fmt(line.totalCost, curr)}</td>
        <td class="right mono" data-col="nett">${fmt(line.nett, curr)}</td>
        <td class="right mono" data-col="percent">${(line.percentDiscount*100).toFixed(2)}%</td>
        <td class="right mono" data-col="amountDiscount">${fmt(line.amountDiscount, curr)}</td>
        <td class="right mono" data-col="subtotal">${fmt(line.subtotal, curr)}</td>
        <td class="center">
          <button class="icon danger" data-action="remove" data-id="${line.id}" title="Remove">×</button>
        </td>
      `;
      tbody.appendChild(tr);
    });

    tbody.querySelectorAll('input.cell-input').forEach(inp => {
      inp.addEventListener('input', (e) => {
        const id = e.target.getAttribute('data-id');
        const field = e.target.getAttribute('data-field');
        const line = doc.lines.find(l => l.id === id);
        if(!line) return;
        if(field === 'name'){
          line.name = e.target.value;
        } else if(field === 'purchasePrice'){
          line.purchasePrice = clampNum(e.target.value);
        }
        compute();
        updateAllRowsComputedDOM();
        updateTotals();
      });
    });

    tbody.querySelectorAll('button[data-action="remove"]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = e.target.getAttribute('data-id');
        removeLine(id);
      });
    });
  }

  function updateTotals(){
    const curr = doc.currency || '';
    const sumPurchase = doc.lines.reduce((a, l) => a + clampNum(l.purchasePrice), 0);
    const sumCost = doc.lines.reduce((a, l) => a + clampNum(l.totalCost), 0);
    const sumNett = doc.lines.reduce((a, l) => a + clampNum(l.nett), 0);
    const sumDisc = doc.lines.reduce((a, l) => a + clampNum(l.amountDiscount), 0);
    const grand = doc.lines.reduce((a, l) => a + clampNum(l.subtotal), 0);

    el('sumPurchase').textContent = fmt(sumPurchase, curr);
    el('sumCost').textContent = fmt(sumCost, curr);
    el('sumNett').textContent = fmt(sumNett, curr);
    el('sumDiscount').textContent = fmt(sumDisc, curr);
    el('grandTotal').textContent = fmt(grand, curr);
    el('grandTotalBig').textContent = fmt(grand, curr);
  }

  function updateAllRowsComputedDOM(){
    const curr = doc.currency || '';
    doc.lines.forEach(line => {
      const tr = document.querySelector(`#linesBody tr[data-id="${line.id}"]`);
      if(!tr) return;
      const set = (sel, val) => { const n = tr.querySelector(sel); if(n) n.textContent = val; };
      // update currency suffix for this row's input
      const suf = tr.querySelector('.input-with-suffix .suffix');
      if (suf) suf.textContent = curr;
      // update computed cells
      set('td[data-col="totalCost"]', fmt(line.totalCost, curr));
      set('td[data-col="nett"]', fmt(line.nett, curr));
      set('td[data-col="percent"]', `${(line.percentDiscount*100).toFixed(2)}%`);
      set('td[data-col="amountDiscount"]', fmt(line.amountDiscount, curr));
      set('td[data-col="subtotal"]', fmt(line.subtotal, curr));
    });
  }

  function renderLock(){
    // No state locking; keep all inputs enabled
    const locked = false;
    const inputs = [
      'docName','responsible','currency','additionalCosts','totalDiscount','note'
    ];
    inputs.forEach(id => { const n = el(id); if(n) n.disabled = locked; });

    const addBtn = el('btnAddLine');
    if (addBtn) addBtn.disabled = locked;
    document.querySelectorAll('#linesBody input, #linesBody button.icon').forEach(elm => {
      elm.disabled = locked;
    });
  }

  function exportJSON(){
    const dataStr = JSON.stringify(doc, null, 2);
    const blob = new Blob([dataStr], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.name || 'split-bill'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportPayablesImage(){
    try {
      const curr = doc.currency || '';
      const grand = doc.lines.reduce((a, l) => a + clampNum(l.subtotal), 0);
      const container = document.createElement('div');
      container.style.padding = '20px';
      container.style.background = '#ffffff';
      container.style.color = '#111827';
      container.style.fontFamily = 'Inter, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif';
      container.style.width = '720px';
      container.innerHTML = `
        <div style="font-size:20px;font-weight:700;margin-bottom:8px;">Split  Bill</div>
        <div style="font-size:14px;margin-bottom:16px;">${doc.name ? 'For:  ' + (doc.name || '') : ''}</div>
        <table style="width:100%;border-collapse:collapse;">
          <thead>
            <tr>
              <th style="text-align:left;border-bottom:1px solid #e5e7eb;padding:8px;">Participant</th>
              <th style="text-align:right;border-bottom:1px solid #e5e7eb;padding:8px;">To  Payment</th>
            </tr>
          </thead>
          <tbody>
            ${doc.lines.map(l => `
              <tr>
                <td style="padding:8px;border-bottom:1px solid #f3f4f6;">${(l.name || 'Unnamed')}</td>
                <td style="padding:8px;border-bottom:1px solid #f3f4f6;text-align:right;">${fmt(l.subtotal, curr)}</td>
              </tr>
            `).join('')}
          </tbody>
          <tfoot>
            <tr>
              <td style="padding:8px;text-align:right;font-weight:600;">Grand Total</td>
              <td style="padding:8px;text-align:right;font-weight:700;">${fmt(grand, curr)}</td>
            </tr>
          </tfoot>
        </table>
      `;
      document.body.appendChild(container);
      if (typeof html2canvas !== 'function') {
        throw new Error('html2canvas not loaded');
      }
      html2canvas(container, {backgroundColor: '#ffffff', scale: 2}).then(canvas => {
        const link = document.createElement('a');
        link.download = `${doc.name || 'split-bill'}-payables.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
        document.body.removeChild(container);
      }).catch(err => {
        console.error(err);
        document.body.removeChild(container);
        alert('Failed to export image.');
      });
    } catch (e) {
      console.error(e);
      alert('Failed to export image.');
    }
  }

  function importJSON(file){
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target.result);
        if(!data || !data.lines || !Array.isArray(data.lines)) throw new Error('Invalid format');
        doc = data;
        if(!doc.id) doc.id = uuid();
        compute();
        save();
        render();
      } catch(err){
        alert('Invalid JSON file');
        console.error(err);
      }
    };
    reader.readAsText(file);
  }

  function bind(){
    ['docName','responsible','currency','additionalCosts','totalDiscount','note'].forEach(id => {
      el(id).addEventListener('input', onInputChange);
    });

    el('btnAddLine').addEventListener('click', addLine);
    el('btnExport').addEventListener('click', exportJSON);
    el('btnExportImage').addEventListener('click', exportPayablesImage);
    el('fileImport').addEventListener('change', (e) => {
      if(e.target.files && e.target.files[0]){
        importJSON(e.target.files[0]);
        e.target.value = '';
      }
    });
    el('btnNew').addEventListener('click', () => {
      if(confirm('Start a new split bill? Unsaved changes will be lost.')){
        newDoc();
        render();
      }
    });
  }

  // Init
  load();
  compute();
  bind();
  render();
})();
