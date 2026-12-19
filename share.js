(function () {
  'use strict';

  window.Matlistan = window.Matlistan || {};

  let pendingImportData = null;
  let currentQrDataUrl = '';
  let currentQrBlob = null;
  let currentQrFileName = 'matlistan-qr.png';
  let qrCameraStream = null;
  let qrScanRafId = null;

  let stopQrCameraScanFn = function () {};
  let clearImportHashFromUrlFn = function () {};
  let checkUrlForSharedListFn = function () {};

  function bindShareEvents(ctx) {
    const DEFAULT_CATEGORIES = window.Matlistan.Data.DEFAULT_CATEGORIES;
    const getActiveStore = ctx.getActiveStore;
    const getActiveItems = ctx.getActiveItems;
    const openModal = ctx.openModal;
    const closeModal = ctx.closeModal;
    const showToast = ctx.showToast;
    const playPopSound = ctx.playPopSound;
    const applySpellingFix = ctx.applySpellingFix;
    const parseSmartItemInput = ctx.parseSmartItemInput;
    const classifyCategory = ctx.classifyCategory;
    const escapeHtml = ctx.escapeHtml;

    /* Formatera och dela / kopiera inköpslistan för SMS */
    function buildShareableListText() {
      const activeList = ctx.getActiveList();
      const shareTitle = activeList ? activeList.name : 'Matlistan';
      const store = getActiveStore();
      const activeItems = getActiveItems().filter(function (item) { return !item.checked; });

      if (activeItems.length === 0) return '';

      const grouped = {};
      activeItems.forEach(function (item) {
        const cat = DEFAULT_CATEGORIES.includes(item.category) ? item.category : 'Hygien, städ & övrigt';
        if (!grouped[cat]) grouped[cat] = [];
        grouped[cat].push(item);
      });

      const order = store ? store.order : DEFAULT_CATEGORIES;
      const lines = [shareTitle + (store ? ' (' + store.name + ')' : '')];

      order.forEach(function (category) {
        const group = grouped[category];
        if (!group || group.length === 0) return;
        lines.push('');
        lines.push(category.toUpperCase());
        group.forEach(function (item) {
          const hasApproxInName = /\(\s*(?:ca\.?|cirka)\s*\d+/i.test(item.name);
          const qtyPart = (item.quantity > 1 && !hasApproxInName) ? item.quantity + ' st ' : '';
          const amtPart = item.amount ? ' (' + item.amount + ')' : '';
          lines.push('• ' + qtyPart + item.name + amtPart);
        });
      });

      return lines.join('\n');
    }

    function copyTextFallback(text) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch (err) {
        ok = false;
      }
      document.body.removeChild(ta);
      return ok;
    }

    document.getElementById('shareListBtn').addEventListener('click', function () {
      resetShareModalToMenu();
      openModal('shareModal');
    });

    document.getElementById('closeShareModalBtn').addEventListener('click', function () {
      stopQrCameraScan();
      closeModal('shareModal');
    });

    document.getElementById('shareAsPlainTextBtn').addEventListener('click', async function () {
      const text = buildShareableListText();
      if (!text) {
        showToast('Listan är tom – inget att dela ännu');
        return;
      }

      const activeList = ctx.getActiveList();
      const shareTitle = activeList ? activeList.name : 'Matlistan';

      if (navigator.share) {
        try {
          await navigator.share({
            title: shareTitle,
            text: text
          });
          closeModal('shareModal');
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }

      const copied = copyTextFallback(text);
      closeModal('shareModal');
      if (copied) {
        showToast('Listan kopierades – klistra in i SMS eller WhatsApp!');
      } else {
        showToast('Kunde inte kopiera listan automatiskt');
      }
    });

    function resetShareModalToMenu() {
      stopQrCameraScan();
      document.getElementById('shareModalTitle').textContent = 'Dela eller ta emot';
      document.getElementById('shareStepMenu').style.display = 'flex';
      document.getElementById('shareStepPasteList').style.display = 'none';
      document.getElementById('shareStepQrShow').style.display = 'none';
      document.getElementById('shareStepQrRead').style.display = 'none';
      const errBox = document.getElementById('qrReadErrorBox');
      if (errBox) {
        errBox.style.display = 'none';
        errBox.textContent = '';
      }
      const pasteErrBox = document.getElementById('pasteListErrorBox');
      if (pasteErrBox) {
        pasteErrBox.style.display = 'none';
        pasteErrBox.textContent = '';
      }
    }

    function showPasteListError(msg) {
      const errBox = document.getElementById('pasteListErrorBox');
      if (!errBox) return;
      errBox.textContent = msg;
      errBox.style.display = 'block';
    }

    /* Tolka inklistrad inköpslista (både Matlistans eget format och vanliga textlistor från SMS/WhatsApp) */
    function parsePastedShoppingListText(rawText) {
      const rawLines = String(rawText || '')
        .replace(/\uFEFF/g, '')
        .replace(/\r\n/g, '\n')
        .split('\n')
        .map(function (l) { return l.replace(/[\u200B-\u200D]/g, '').replace(/\u00A0/g, ' ').trim(); })
        .filter(Boolean);

      if (rawLines.length === 0) return null;

      function normalizeCatKey(str) {
        return String(str || '')
          .replace(/&amp;/gi, '&')
          .replace(/^[\s•●◦▪▫\-–—*_#☐☑✓✔\[\]xX]+/, '')
          .replace(/[\s\-–—*_#:]+$/, '')
          .replace(/\s*\(\s*\d+\s*(?:st|varor|vara)?\s*\)\s*$/i, '')
          .replace(/\s+och\s+/gi, ' & ')
          .replace(/\s*&\s*/g, ' & ')
          .replace(/\s*,\s*/g, ', ')
          .replace(/\s+/g, ' ')
          .trim()
          .toLowerCase();
      }

      const categoryLookup = {};
      DEFAULT_CATEGORIES.forEach(function (cat) {
        categoryLookup[normalizeCatKey(cat)] = cat;
      });
      categoryLookup[normalizeCatKey('Dryck, snacks & godis')] = 'Dryck';

      function matchCategoryHeader(lineStr) {
        const key = normalizeCatKey(lineStr);
        return key ? (categoryLookup[key] || '') : '';
      }

      let listName = 'Delad matlista';
      let startIdx = 0;

      /* Känn igen Matlistans rubrikrad, t.ex. "Veckohandling (ICA Maxi Ingelsta)" */
      const firstLine = rawLines[0];
      const secondLine = rawLines[1] || '';
      const firstIsCategory = Boolean(matchCategoryHeader(firstLine));
      const firstLooksLikeBullet = /^[•\-–—*☐☑✓✔\[\d]/.test(firstLine);
      const secondIsCategory = Boolean(matchCategoryHeader(secondLine));
      const firstHasStoreSuffix = /^.+\s*\([^)]+\)$/.test(firstLine) && !/\d+\s*(kg|hg|g|gr|gram|l|liter|dl|cl|ml)\)$/i.test(firstLine);

      if (!firstIsCategory && !firstLooksLikeBullet && (secondIsCategory || firstHasStoreSuffix)) {
        listName = firstLine.replace(/\s*\([^)]+\)\s*$/, '').trim() || 'Delad matlista';
        startIdx = 1;
      }

      let currentCategory = '';
      const items = [];

      for (let i = startIdx; i < rawLines.length; i++) {
        const line = rawLines[i];

        /* Kolla om raden är en avdelningsrubrik (t.ex. "FRUKT & GRÖNT" eller "*TORRVAROR & SKAFFERI*") */
        const matchedCat = matchCategoryHeader(line);
        if (matchedCat) {
          currentCategory = matchedCat;
          continue;
        }

        /* Ta bort punktlistetecken, kryssrutor eller numrering i början av raden */
        let cleaned = line
          .replace(/^(?:[•●◦▪▫\-–—*☐☑✓✔]+\s*|\[\s*[xX ]?\s*\]\s*|\d{1,2}[.)]\s+)/, '')
          .trim();

        if (!cleaned) continue;

        /* Extra säkerhet ifall avdelningsrubriken hade punkt eller numrering framför sig */
        const cleanedCat = matchCategoryHeader(cleaned);
        if (cleanedCat) {
          currentCategory = cleanedCat;
          continue;
        }

        /* Plocka ut eventuell vikt/volym inom parentes i slutet, t.ex. "2 st Mellanmjölk (1,5 l)" */
        let parenAmount = '';
        const parenMatch = cleaned.match(/\s*\(([^()]{1,24})\)\s*$/);
        if (parenMatch) {
          const parenInner = parenMatch[1].trim();
          const isApproxCount = /^(?:ca\.?|cirka)\s*\d{1,2}(?:\s*(?:st|stycken|pkt|paket|förp|påsar|påse|burkar|burk|flaskor|flaska))?$/i.test(parenInner);
          if (!isApproxCount) {
            parenAmount = parenInner;
            cleaned = cleaned.slice(0, parenMatch.index).trim();
          }
        }

        const parsed = parseSmartItemInput(cleaned);
        const cleanName = applySpellingFix(parsed.name);
        if (!cleanName) continue;

        const finalAmount = parenAmount || parsed.amount || '';
        const finalCategory = currentCategory || classifyCategory(cleanName);

        items.push({
          name: cleanName,
          quantity: parsed.quantity,
          amount: finalAmount,
          category: finalCategory,
          selected: true
        });
      }

      return items.length > 0 ? { name: listName, items: items } : null;
    }

    function showQrReadError(msg) {
      const errBox = document.getElementById('qrReadErrorBox');
      if (!errBox) return;
      errBox.textContent = msg;
      errBox.style.display = 'block';
    }

    function bytesToBase64Url(bytes) {
      let binary = '';
      for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      return btoa(binary)
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
    }

    function base64UrlToBytes(str) {
      let b64 = str.replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      const binary = atob(b64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return bytes;
    }

    async function decompressBytesDeflateRaw(bytes) {
      const ds = new DecompressionStream('deflate-raw');
      const writer = ds.writable.getWriter();
      writer.write(bytes);
      writer.close();
      const buf = await new Response(ds.readable).arrayBuffer();
      return new Uint8Array(buf);
    }

    /* Bygg kompakt textrepresentation av listan (utelämnar standardvärden) */
    function buildCompactListString() {
      const activeList = ctx.getActiveList();
      const listName = (activeList ? activeList.name : 'Matlistan').replace(/[\r\n\t]/g, ' ').trim();
      const activeItems = getActiveItems().filter(function (item) { return !item.checked; });
      if (activeItems.length === 0) return '';

      const lines = [listName];
      activeItems.forEach(function (it) {
        const cleanName = String(it.name || '').replace(/[\r\n\t]/g, ' ').trim();
        if (!cleanName) return;
        const qty = Math.max(1, parseInt(it.quantity, 10) || 1);
        const amt = String(it.amount || '').replace(/[\r\n\t]/g, ' ').trim();
        const catIdx = DEFAULT_CATEGORIES.indexOf(it.category);
        const autoCat = classifyCategory(cleanName);
        const customCat = (catIdx >= 0 && it.category !== autoCat) ? String(catIdx) : '';

        const fields = [cleanName, qty > 1 ? String(qty) : '', amt, customCat];
        while (fields.length > 1 && fields[fields.length - 1] === '') {
          fields.pop();
        }
        lines.push(fields.join('\t'));
      });

      return lines.join('\n');
    }

    /* Koda aktuell matlista synkront till QR-innehåll (fungerar både med mobilkamera och inbyggd QR-läsare) */
    function encodeSharedListLinkSync() {
      const compactText = buildCompactListString();
      if (!compactText) return '';

      const baseUrl = window.location.href.split('#')[0].split('?')[0];
      const utf8Bytes = new TextEncoder().encode(compactText);
      return baseUrl + '#i=t' + bytesToBase64Url(utf8Bytes);
    }

    function parseCompactListText(text) {
      const lines = String(text || '')
        .split('\n')
        .map(function (l) { return l.trimEnd(); })
        .filter(Boolean);
      if (lines.length < 2) return null;

      const name = lines[0].trim() || 'Delad matlista';
      const items = [];

      for (let i = 1; i < lines.length; i++) {
        const parts = lines[i].split('\t');
        const itemName = applySpellingFix(parts[0] || '');
        if (!itemName) continue;

        const qty = Math.max(1, Math.min(99, parseInt(parts[1], 10) || 1));
        const amt = String(parts[2] || '').trim();
        const catIdx = (parts[3] !== undefined && parts[3] !== '') ? parseInt(parts[3], 10) : -1;
        const cat = (catIdx >= 0 && catIdx < DEFAULT_CATEGORIES.length)
          ? DEFAULT_CATEGORIES[catIdx]
          : classifyCategory(itemName);

        items.push({
          name: itemName,
          quantity: qty,
          amount: amt,
          category: cat,
          selected: true
        });
      }

      return items.length > 0 ? { name: name, items: items } : null;
    }

    async function decodeSharedListFromHash(rawInput) {
      try {
        const str = String(rawInput || '').trim();
        if (!str) return null;
        const hashIdx = str.indexOf('#');
        const hash = hashIdx !== -1 ? str.slice(hashIdx + 1) : str;

        if (hash.startsWith('i=t')) {
          const bytes = base64UrlToBytes(hash.slice(3));
          const text = new TextDecoder().decode(bytes);
          return parseCompactListText(text);
        }

        if (hash.startsWith('i=z')) {
          if (typeof DecompressionStream === 'undefined') return null;
          const bytes = base64UrlToBytes(hash.slice(3));
          const inflated = await decompressBytesDeflateRaw(bytes);
          const text = new TextDecoder().decode(inflated);
          return parseCompactListText(text);
        }

        if (hash.startsWith('import=')) {
          const bytes = base64UrlToBytes(hash.slice(7));
          const jsonStr = new TextDecoder().decode(bytes);
          const parsed = JSON.parse(jsonStr);
          if (!parsed || !Array.isArray(parsed.items)) return null;
          const items = parsed.items
            .map(function (it) {
              const itemName = applySpellingFix(it.n || it.name || '');
              if (!itemName) return null;
              const qty = Math.max(1, Math.min(99, parseInt(it.q || it.quantity, 10) || 1));
              const amt = String(it.a || it.amount || '').trim();
              const cat = DEFAULT_CATEGORIES.includes(it.c || it.category)
                ? (it.c || it.category)
                : classifyCategory(itemName);
              return { name: itemName, quantity: qty, amount: amt, category: cat, selected: true };
            })
            .filter(Boolean);
          return items.length > 0 ? { name: String(parsed.name || 'Delad matlista'), items: items } : null;
        }

        return null;
      } catch (err) {
        console.error('Kunde inte avkoda delad lista:', err);
        return null;
      }
    }

    function clearImportHashFromUrl() {
      try {
        if (window.location.hash && (window.location.hash.startsWith('#i=') || window.location.hash.startsWith('#import='))) {
          history.replaceState(null, '', window.location.pathname + window.location.search);
        }
      } catch (err) {
        /* Ignorera i begränsade miljöer */
      }
    }

    function renderImportPreviewModal() {
      if (!pendingImportData) return;
      const summaryEl = document.getElementById('importListSummary');
      const listEl = document.getElementById('importPreviewList');
      const selectedCount = pendingImportData.items.filter(function (it) { return it.selected; }).length;

      if (summaryEl) {
        summaryEl.textContent = '”' + pendingImportData.name + '” (' + selectedCount + ' av ' + pendingImportData.items.length + ' varor valda)';
      }

      if (listEl) {
        listEl.innerHTML = pendingImportData.items.map(function (item, idx) {
          const detail = [
            item.quantity > 1 ? item.quantity + ' st' : '',
            item.amount,
            item.category
          ].filter(Boolean).join(' • ');

          return (
            '<li class="preview-item">' +
              '<input type="checkbox" data-import-idx="' + idx + '" ' + (item.selected ? 'checked' : '') + ' style="width:20px;height:20px;accent-color:var(--primary);" />' +
              '<div style="flex:1;min-width:0;">' +
                '<div style="font-weight:600;font-size:0.94rem;">' + escapeHtml(item.name) + '</div>' +
                '<div style="font-size:0.8rem;color:var(--text-muted);">' + escapeHtml(detail) + '</div>' +
              '</div>' +
            '</li>'
          );
        }).join('');
      }
    }

    async function checkUrlForSharedList() {
      if (!window.location.hash) return;
      const decoded = await decodeSharedListFromHash(window.location.hash);
      if (!decoded) return;
      pendingImportData = decoded;
      renderImportPreviewModal();
      openModal('importListModal');
    }

    /* Rita skarp QR-bild med vit ram och listnamn för SMS/WhatsApp */
    function buildQrCardImage(payloadUrl, listTitle, itemCount) {
      if (typeof window.qrcode !== 'function') {
        throw new Error('QR-biblioteket kunde inte laddas. Kontrollera internetanslutningen.');
      }

      const qr = window.qrcode(0, 'L');
      qr.addData(payloadUrl, 'Byte');
      qr.make();

      const moduleCount = qr.getModuleCount();
      const quietModules = 4;
      const totalModules = moduleCount + quietModules * 2;
      const targetQrPx = 560;
      const cellSize = Math.max(4, Math.floor(targetQrPx / totalModules));
      const qrDrawSize = cellSize * totalModules;

      const padX = 44;
      const headerH = 84;
      const footerH = 56;
      const canvasW = qrDrawSize + padX * 2;
      const canvasH = headerH + qrDrawSize + footerH;

      const canvas = document.createElement('canvas');
      canvas.width = canvasW;
      canvas.height = canvasH;
      const ctx = canvas.getContext('2d');

      /* Vit bakgrund */
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvasW, canvasH);

      /* Rubrik */
      ctx.fillStyle = '#1B5E3A';
      ctx.font = '700 28px Inter, -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Matlistan', canvasW / 2, 30);

      ctx.fillStyle = '#3A463E';
      ctx.font = '600 20px Inter, -apple-system, BlinkMacSystemFont, sans-serif';
      const subtitle = listTitle + ' (' + itemCount + ' ' + (itemCount === 1 ? 'vara' : 'varor') + ')';
      ctx.fillText(subtitle, canvasW / 2, 62, canvasW - 48);

      /* Själva QR-koden */
      const startX = padX + quietModules * cellSize;
      const startY = headerH + quietModules * cellSize;
      ctx.fillStyle = '#111814';
      for (let r = 0; r < moduleCount; r++) {
        for (let c = 0; c < moduleCount; c++) {
          if (qr.isDark(r, c)) {
            ctx.fillRect(startX + c * cellSize, startY + r * cellSize, cellSize, cellSize);
          }
        }
      }

      /* Sidfotstext */
      ctx.fillStyle = '#5A665E';
      ctx.font = '500 17px Inter, -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText('Läs in med Matlistan eller mobilkameran', canvasW / 2, headerH + qrDrawSize + 28);

      return canvas;
    }

    /* Läs av QR-kod ur en vald bildfil */
    function decodeQrFromImageFile(file) {
      return new Promise(function (resolve, reject) {
        if (typeof window.jsQR !== 'function') {
          reject(new Error('QR-läsaren kunde inte laddas. Kontrollera internetanslutningen.'));
          return;
        }
        const reader = new FileReader();
        reader.onerror = function () { reject(new Error('Kunde inte läsa bildfilen.')); };
        reader.onload = function (ev) {
          const img = new Image();
          img.onerror = function () { reject(new Error('Ogiltig bildfil.')); };
          img.onload = function () {
            const maxSizes = [1200, 800, 500];
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d', { willReadFrequently: true });

            for (let i = 0; i < maxSizes.length; i++) {
              const maxDim = maxSizes[i];
              let w = img.width;
              let h = img.height;
              if (w > maxDim || h > maxDim) {
                if (w > h) {
                  h = Math.round((h * maxDim) / w);
                  w = maxDim;
                } else {
                  w = Math.round((w * maxDim) / h);
                  h = maxDim;
                }
              }
              canvas.width = w;
              canvas.height = h;
              ctx.fillStyle = '#FFFFFF';
              ctx.fillRect(0, 0, w, h);
              ctx.drawImage(img, 0, 0, w, h);

              const imageData = ctx.getImageData(0, 0, w, h);
              const result = window.jsQR(imageData.data, w, h, { inversionAttempts: 'attemptBoth' });
              if (result && result.data) {
                resolve(result.data);
                return;
              }
            }
            reject(new Error('Hittade ingen läsbar QR-kod i bilden. Prova en skarpare bild eller beskär närmare QR-koden.'));
          };
          img.src = ev.target.result;
        };
        reader.readAsDataURL(file);
      });
    }

    function stopQrCameraScan() {
      if (qrScanRafId) {
        cancelAnimationFrame(qrScanRafId);
        qrScanRafId = null;
      }
      if (qrCameraStream) {
        qrCameraStream.getTracks().forEach(function (track) {
          try { track.stop(); } catch (e) {}
        });
        qrCameraStream = null;
      }
      const videoEl = document.getElementById('qrVideoEl');
      if (videoEl) {
        videoEl.srcObject = null;
      }
      const camBox = document.getElementById('qrCameraBox');
      const readActions = document.getElementById('qrReadActions');
      if (camBox) camBox.style.display = 'none';
      if (readActions) readActions.style.display = 'flex';
    }

    async function handleDecodedQrPayload(qrText) {
      const decoded = await decodeSharedListFromHash(qrText);
      if (!decoded) {
        showQrReadError('QR-koden kunde läsas av, men innehöll ingen giltig Matlistan-lista.');
        return false;
      }
      stopQrCameraScan();
      closeModal('shareModal');
      pendingImportData = decoded;
      renderImportPreviewModal();
      openModal('importListModal');
      playPopSound();
      return true;
    }

    async function startQrCameraScan() {
      const errBox = document.getElementById('qrReadErrorBox');
      if (errBox) {
        errBox.style.display = 'none';
        errBox.textContent = '';
      }

      if (typeof window.jsQR !== 'function') {
        showQrReadError('QR-läsaren kunde inte laddas. Kontrollera internetanslutningen.');
        return;
      }

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        showQrReadError('Kameran är inte tillgänglig i den här webbläsaren. Välj en QR-bild från mobilen i stället.');
        return;
      }

      try {
        qrCameraStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false
        });

        const videoEl = document.getElementById('qrVideoEl');
        videoEl.srcObject = qrCameraStream;
        await videoEl.play();

        document.getElementById('qrReadActions').style.display = 'none';
        document.getElementById('qrCameraBox').style.display = 'block';

        const scanCanvas = document.createElement('canvas');
        const scanCtx = scanCanvas.getContext('2d', { willReadFrequently: true });

        const tick = function () {
          if (!qrCameraStream) return;
          if (videoEl.readyState === videoEl.HAVE_ENOUGH_DATA && videoEl.videoWidth > 0) {
            const maxW = 640;
            const scale = Math.min(1, maxW / videoEl.videoWidth);
            const w = Math.round(videoEl.videoWidth * scale);
            const h = Math.round(videoEl.videoHeight * scale);
            scanCanvas.width = w;
            scanCanvas.height = h;
            scanCtx.drawImage(videoEl, 0, 0, w, h);
            const imgData = scanCtx.getImageData(0, 0, w, h);
            const found = window.jsQR(imgData.data, w, h, { inversionAttempts: 'dontInvert' });
            if (found && found.data) {
              stopQrCameraScan();
              handleDecodedQrPayload(found.data);
              return;
            }
          }
          qrScanRafId = requestAnimationFrame(tick);
        };

        qrScanRafId = requestAnimationFrame(tick);
      } catch (err) {
        stopQrCameraScan();
        showQrReadError('Kunde inte starta kameran. Kontrollera kamerabehörigheten eller välj en QR-bild från mobilen.');
      }
    }
    document.getElementById('openQrShareBtn').addEventListener('click', function () {
      const activeItems = getActiveItems().filter(function (item) { return !item.checked; });
      if (activeItems.length === 0) {
        showToast('Listan är tom – inget att dela ännu');
        return;
      }

      const payloadUrl = encodeSharedListLinkSync();
      if (!payloadUrl) {
        showToast('Listan är tom – inget att dela ännu');
        return;
      }

      const activeList = ctx.getActiveList();
      const listTitle = activeList ? activeList.name : 'Matlistan';

      try {
        const canvas = buildQrCardImage(payloadUrl, listTitle, activeItems.length);
        currentQrDataUrl = canvas.toDataURL('image/png');
        currentQrFileName = 'matlistan-' + listTitle.toLowerCase().replace(/[^a-z0-9åäö]+/gi, '-').replace(/^-|-$/g, '') + '.png';
        currentQrBlob = null;
        if (canvas.toBlob) {
          canvas.toBlob(function (blob) {
            currentQrBlob = blob;
          }, 'image/png');
        }

        document.getElementById('qrCodePreviewImg').src = currentQrDataUrl;
        document.getElementById('qrCodeCaption').textContent =
          '”' + listTitle + '” • ' + activeItems.length + ' ' + (activeItems.length === 1 ? 'vara' : 'varor');
        document.getElementById('shareModalTitle').textContent = 'Dela som QR-kod';
        document.getElementById('shareStepMenu').style.display = 'none';
        document.getElementById('shareStepQrShow').style.display = 'block';
      } catch (err) {
        console.error('QR-fel:', err);
        showToast('Listan blev för stor för en QR-kod – dela som vanlig text i stället');
      }
    });

    function triggerQrDownload() {
      if (!currentQrDataUrl) return;
      const a = document.createElement('a');
      a.href = currentQrDataUrl;
      a.download = currentQrFileName || 'matlistan-qr.png';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast('QR-bilden sparades – bifoga den i SMS eller chatt!');
    }

    document.getElementById('sendQrImageBtn').addEventListener('click', async function () {
      if (!currentQrDataUrl) return;

      const activeList = ctx.getActiveList();
      const shareTitle = activeList ? activeList.name : 'Matlistan';

      try {
        let blob = currentQrBlob;
        if (!blob) {
          const res = await fetch(currentQrDataUrl);
          blob = await res.blob();
        }
        const file = new File([blob], currentQrFileName || 'matlistan-qr.png', { type: 'image/png' });

        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: 'Matlistan: ' + shareTitle,
            text: 'Skanna eller läs in QR-koden i Matlistan för att få listan ”' + shareTitle + '”.',
            files: [file]
          });
          closeModal('shareModal');
          return;
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }

      triggerQrDownload();
    });

    document.getElementById('downloadQrImageBtn').addEventListener('click', function () {
      triggerQrDownload();
    });

    document.getElementById('qrShowBackBtn').addEventListener('click', function () {
      resetShareModalToMenu();
    });

    document.getElementById('openQrReadBtn').addEventListener('click', function () {
      document.getElementById('shareModalTitle').textContent = 'Läs in QR-kod';
      document.getElementById('shareStepMenu').style.display = 'none';
      document.getElementById('shareStepPasteList').style.display = 'none';
      document.getElementById('shareStepQrShow').style.display = 'none';
      document.getElementById('shareStepQrRead').style.display = 'block';
      const errBox = document.getElementById('qrReadErrorBox');
      if (errBox) {
        errBox.style.display = 'none';
        errBox.textContent = '';
      }
    });

    document.getElementById('pickQrImageBtn').addEventListener('click', function () {
      const inp = document.getElementById('qrImageFileInput');
      if (!inp) return;
      inp.value = '';
      inp.click();
    });

    document.getElementById('qrImageFileInput').addEventListener('change', function (e) {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const errBox = document.getElementById('qrReadErrorBox');
      if (errBox) {
        errBox.style.display = 'none';
        errBox.textContent = '';
      }
      decodeQrFromImageFile(file)
        .then(function (qrText) {
          return handleDecodedQrPayload(qrText);
        })
        .catch(function (err) {
          showQrReadError(err && err.message ? err.message : 'Kunde inte läsa av QR-koden.');
        });
    });

    document.getElementById('startQrCameraBtn').addEventListener('click', function () {
      startQrCameraScan();
    });

    document.getElementById('stopQrCameraBtn').addEventListener('click', function () {
      stopQrCameraScan();
    });

    document.getElementById('qrReadBackBtn').addEventListener('click', function () {
      resetShareModalToMenu();
    });

    document.getElementById('openPasteListBtn').addEventListener('click', function () {
      document.getElementById('shareModalTitle').textContent = 'Klistra in mottagen lista';
      document.getElementById('shareStepMenu').style.display = 'none';
      document.getElementById('shareStepQrShow').style.display = 'none';
      document.getElementById('shareStepQrRead').style.display = 'none';
      document.getElementById('shareStepPasteList').style.display = 'block';
      const errBox = document.getElementById('pasteListErrorBox');
      if (errBox) {
        errBox.style.display = 'none';
        errBox.textContent = '';
      }
      const textarea = document.getElementById('pasteListTextarea');
      if (textarea) {
        textarea.value = '';
        setTimeout(function () { textarea.focus(); }, 60);
      }
    });

    document.getElementById('pasteListBackBtn').addEventListener('click', function () {
      resetShareModalToMenu();
    });

    document.getElementById('pasteFromClipboardBtn').addEventListener('click', async function () {
      const textarea = document.getElementById('pasteListTextarea');
      const errBox = document.getElementById('pasteListErrorBox');
      if (errBox) {
        errBox.style.display = 'none';
        errBox.textContent = '';
      }
      if (navigator.clipboard && navigator.clipboard.readText) {
        try {
          const clipText = await navigator.clipboard.readText();
          if (clipText && clipText.trim()) {
            textarea.value = clipText;
            textarea.focus();
            showToast('Text inklistrad från urklipp');
            return;
          }
          showPasteListError('Urklipp verkar vara tomt. Kopiera listan i WhatsApp eller SMS först.');
          return;
        } catch (err) {
          /* Webbläsaren tillät inte automatisk läsning – be användaren klistra in manuellt */
        }
      }
      if (textarea) textarea.focus();
      showPasteListError('Håll fingret i textrutan nedan och välj ”Klistra in” manuellt.');
    });

    document.getElementById('parsePastedListBtn').addEventListener('click', function () {
      const errBox = document.getElementById('pasteListErrorBox');
      if (errBox) {
        errBox.style.display = 'none';
        errBox.textContent = '';
      }
      try {
        const raw = document.getElementById('pasteListTextarea').value.trim();
        if (!raw) {
          showPasteListError('Klistra in inköpslistan i rutan först.');
          return;
        }
        const parsed = parsePastedShoppingListText(raw);
        if (!parsed || !parsed.items || parsed.items.length === 0) {
          showPasteListError('Hittade inga varor i texten. Kontrollera att du kopierat själva inköpslistan.');
          return;
        }
        closeModal('shareModal');
        pendingImportData = parsed;
        renderImportPreviewModal();
        openModal('importListModal');
        playPopSound();
      } catch (err) {
        console.error('Kunde inte läsa in inklistrad lista:', err);
        showPasteListError('Något gick fel när listan skulle läsas in. Kontrollera texten och försök igen.');
      }
    });

    /* Modal: Ta emot delad matlista */
    document.getElementById('closeImportModalBtn').addEventListener('click', function () {
      pendingImportData = null;
      clearImportHashFromUrl();
      closeModal('importListModal');
    });

    document.getElementById('importPreviewList').addEventListener('change', function (e) {
      if (!pendingImportData) return;
      const idxStr = e.target.getAttribute('data-import-idx');
      if (idxStr === null) return;
      const idx = parseInt(idxStr, 10);
      if (pendingImportData.items[idx]) {
        pendingImportData.items[idx].selected = e.target.checked;
        renderImportPreviewModal();
      }
    });

    document.getElementById('importAsNewListBtn').addEventListener('click', function () {
      if (!pendingImportData) return;
      const selected = pendingImportData.items.filter(function (it) { return it.selected; });
      if (selected.length === 0) {
        showToast('Välj minst en vara att importera');
        return;
      }
      const newName = pendingImportData.name || 'Delad matlista';
      pendingImportData = null;
      clearImportHashFromUrl();
      ctx.createListWithItems(newName, selected);
      closeModal('importListModal');
      showToast('Skapade listan ”' + newName + '” med ' + selected.length + ' ' + (selected.length === 1 ? 'vara' : 'varor'));
    });

    document.getElementById('importIntoActiveBtn').addEventListener('click', function () {
      if (!pendingImportData) return;
      const selected = pendingImportData.items.filter(function (it) { return it.selected; });
      if (selected.length === 0) {
        showToast('Välj minst en vara att importera');
        return;
      }
      pendingImportData = null;
      clearImportHashFromUrl();
      ctx.addItemsToActiveList(selected);
      closeModal('importListModal');
      showToast('La till ' + selected.length + ' ' + (selected.length === 1 ? 'vara' : 'varor') + ' i listan');
    });

    stopQrCameraScanFn = stopQrCameraScan;
    clearImportHashFromUrlFn = clearImportHashFromUrl;
    checkUrlForSharedListFn = checkUrlForSharedList;
  }

  window.Matlistan.Share = {
    bindEvents: bindShareEvents,
    stopQrCameraScan: function () {
      stopQrCameraScanFn();
    },
    clearPendingImport: function () {
      pendingImportData = null;
      clearImportHashFromUrlFn();
    },
    checkUrlForSharedList: function () {
      return checkUrlForSharedListFn();
    }
  };
})();
