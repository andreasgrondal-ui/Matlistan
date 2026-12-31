(function () {
  'use strict';

  const Data = window.Matlistan.Data;
  const Mascot = window.Matlistan.Mascot;
  const Share = window.Matlistan.Share;

  const STORAGE_KEYS = Data.STORAGE_KEYS;
  const DEFAULT_CATEGORIES = Data.DEFAULT_CATEGORIES;
  const getCategoryIconSvg = Data.getCategoryIconSvg;
  const getCategoryBadgeTheme = Data.getCategoryBadgeTheme;
  const getCategoryBadgeStyle = Data.getCategoryBadgeStyle;
  const STANDARD_STORE_ID = Data.STANDARD_STORE_ID;
  const DEFAULT_STORES = Data.DEFAULT_STORES;
  const SPELLING_FIXES = Data.SPELLING_FIXES;
  const CATEGORY_KEYWORDS = Data.CATEGORY_KEYWORDS;
  const WHEEL_QTY_VALUES = Data.WHEEL_QTY_VALUES;

  /* Appens tillstånd */
  let lists = [];
  let activeListId = '';
  let itemsByList = {};
  let stores = [];
  let activeStoreId = '';
  let editingStoreOrderId = '';
  let geminiApiKey = '';
  let soundEnabled = true;
  let currentTheme = 'light';
  let checkedExpanded = false;
  let editingItemId = null;
  let pendingDeleteListId = null;
  let renamingListId = null;

  /* Tillstånd för modalen "Antal & mängd" */
  let qtyModalItemId = null;
  let qtyModalValue = 1;
  let qtyModalAmount = '';

  /* Tillstånd för skanningsmodalen */
  let scanMode = 'list';
  let previewItems = [];

  /* Tillstånd för dra-och-släpp av varor mellan avdelningar */
  let activeDragState = null;

  /* Delad AudioContext så ljudet aldrig slutar fungera efter ~10 avbockningar */
  let sharedAudioCtx = null;

  /* Håll skärmen vaken (dold tills enheten låsts upp; aldrig aktivt vid start; max 3 min inaktivitet) */
  const WAKE_LOCK_TIMEOUT_MS = 3 * 60 * 1000;
  const WAKE_LOCK_PIN_SALT = 'matlistan_wl_pin_v1:';
  const WAKE_LOCK_PIN_SHA256 = 'd8547b1025984a9583d07bdfb63670a61ea372cce4fb6eceefea93307a892d59';
  const WAKE_LOCK_PIN_FNV_A = '395d958e';
  const WAKE_LOCK_PIN_FNV_B = 'f32ab6e6';
  let wakeLockUnlocked = false;
  let wakeLockSentinel = null;
  let wakeLockActive = false;
  let wakeLockPending = false;
  let wakeLockExpiresAt = 0;
  let wakeLockTickInterval = null;
  let lastWakeActivityReset = 0;
  let versionTapCount = 0;
  let lastVersionTapAt = 0;

  /* Röstinmatning (Web Speech API – startar enbart på knapptryck och stängs av direkt vid paus/bakgrund/timeout) */
  const VOICE_MAX_LISTEN_MS = 12000;
  let voiceRecognition = null;
  let voiceListening = false;
  let voiceHasStarted = false;
  let voiceSafetyTimer = null;
  let voiceBaseText = '';

  function generateId() {
    return 'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(function () {
      toast.classList.remove('show');
    }, 2600);
  }

  function applySpellingFix(name) {
    const trimmed = String(name || '').trim();
    if (!trimmed) return '';
    const lower = trimmed.toLowerCase();
    if (SPELLING_FIXES[lower]) {
      return SPELLING_FIXES[lower];
    }
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  }

  /* Tolka antal, vikt/volym och varunamn ur fritext och diktering */
  const SWEDISH_NUM_ONES = {
    noll: 0, en: 1, ett: 1, två: 2, tre: 3, fyra: 4, fem: 5,
    sex: 6, sju: 7, åtta: 8, nio: 9
  };

  const SWEDISH_NUM_TEENS = {
    tio: 10, elva: 11, tolv: 12, tretton: 13, fjorton: 14,
    femton: 15, sexton: 16, sjutton: 17, arton: 18, nitton: 19
  };

  const SWEDISH_NUM_TENS = {
    tjugo: 20, trettio: 30, fyrtio: 40, femtio: 50,
    sextio: 60, sjuttio: 70, åttio: 80, nittio: 90
  };

  const AMOUNT_UNIT_PATTERN = '(?:kg|kilos?|kilograms?|hg|hektos?|hektograms?|g|gr|grams?|l|liters?|dl|deciliters?|cl|centiliters?|ml|milliliters?)';
  const COUNT_UNIT_PATTERN = '(?:st|stycken|styck|pkt|paket|förp|förpackningar|förpackning|påsar|påse|burkar|burk|flaskor|flaska|kartonger|kartong|tuber|tub|askar|ask|rullar|rulle|knippen|knippe|krukor|kruka|nät)';

  /* Sammansatta svenska varu-/smaknamn med "och" som inte får delas i två varor */
  const PROTECTED_OCH_PHRASES = [
    'salt och vinäger',
    'dill och gräslök',
    'gräddfil och lök',
    'sourcream och onion',
    'sour cream och onion',
    'vitlök och örter',
    'örter och vitlök',
    'tomat och basilika',
    'basilika och tomat',
    'hallon och lakrits',
    'äpple och kanel',
    'kanel och äpple',
    'chili och lime',
    'citron och lime',
    'ingefära och citron',
    'citron och ingefära',
    'honung och senap',
    'sweet och sour',
    'söt och sur',
    'havssalt och svartpeppar',
    'ost och lök',
    'svart och vitpeppar'
  ];

  function normalizeAmountUnit(rawUnit) {
    const u = String(rawUnit || '').toLowerCase();
    if (u === 'kilo' || u === 'kilos' || u === 'kilogram' || u === 'kilograms') return 'kg';
    if (u === 'hekto' || u === 'hektos' || u === 'hektogram' || u === 'hektograms') return 'hg';
    if (u === 'gr' || u === 'gram' || u === 'grams') return 'g';
    if (u === 'liter' || u === 'liters') return 'l';
    if (u === 'deciliter' || u === 'deciliters') return 'dl';
    if (u === 'centiliter' || u === 'centiliters') return 'cl';
    if (u === 'milliliter' || u === 'milliliters') return 'ml';
    return u;
  }

  function parseSwedishNumberToken(word) {
    const w = String(word || '').toLowerCase();
    if (!w) return null;
    if (Object.prototype.hasOwnProperty.call(SWEDISH_NUM_ONES, w)) return SWEDISH_NUM_ONES[w];
    if (Object.prototype.hasOwnProperty.call(SWEDISH_NUM_TEENS, w)) return SWEDISH_NUM_TEENS[w];
    if (Object.prototype.hasOwnProperty.call(SWEDISH_NUM_TENS, w)) return SWEDISH_NUM_TENS[w];
    if (w === 'hundra') return 100;
    if (w === 'tusen' || w === 'etttusen' || w === 'ettusen') return 1000;

    /* Sammansatta tiotal, t.ex. "tjugofem", "trettiotvå" */
    const tensKeys = Object.keys(SWEDISH_NUM_TENS);
    for (let i = 0; i < tensKeys.length; i++) {
      const tk = tensKeys[i];
      if (w.indexOf(tk) === 0 && w.length > tk.length) {
        const tail = w.slice(tk.length);
        if (Object.prototype.hasOwnProperty.call(SWEDISH_NUM_ONES, tail) && SWEDISH_NUM_ONES[tail] > 0) {
          return SWEDISH_NUM_TENS[tk] + SWEDISH_NUM_ONES[tail];
        }
      }
    }

    /* Sammansatta hundratal, t.ex. "femhundra", "tvåhundrafemtio", "etthundra" */
    const hIdx = w.indexOf('hundra');
    if (hIdx !== -1) {
      const prefix = w.slice(0, hIdx);
      const suffix = w.slice(hIdx + 6);
      let hundreds = 1;
      if (prefix) {
        if (!Object.prototype.hasOwnProperty.call(SWEDISH_NUM_ONES, prefix) || SWEDISH_NUM_ONES[prefix] === 0) {
          return null;
        }
        hundreds = SWEDISH_NUM_ONES[prefix];
      }
      if (!suffix) return hundreds * 100;
      const tailVal = parseSwedishNumberToken(suffix);
      if (tailVal !== null && tailVal > 0 && tailVal < 100) {
        return hundreds * 100 + tailVal;
      }
    }

    return null;
  }

  /* Slår ihop upp till tre efterföljande talord, t.ex. "två hundra femtio" -> 250 */
  function parseSwedishNumberSequence(words, startIdx) {
    if (startIdx >= words.length) return null;
    const first = parseSwedishNumberToken(words[startIdx]);
    if (first === null) return null;

    let value = first;
    let consumed = 1;

    /* T.ex. "fem hundra" -> 500 eller "ett tusen" -> 1000 */
    if (startIdx + consumed < words.length) {
      const nextWord = words[startIdx + consumed].toLowerCase();
      if (value >= 1 && value <= 9 && nextWord === 'hundra') {
        value = value * 100;
        consumed += 1;
      } else if (value === 1 && nextWord === 'tusen') {
        value = 1000;
        consumed += 1;
      }
    }

    /* T.ex. "två hundra femtio" -> 250 eller "tvåhundra femtio" -> 250 */
    if (value >= 100 && value <= 900 && value % 100 === 0 && startIdx + consumed < words.length) {
      const nextVal = parseSwedishNumberToken(words[startIdx + consumed]);
      if (nextVal !== null && nextVal > 0 && nextVal < 100) {
        value += nextVal;
        consumed += 1;
      }
    }

    /* T.ex. "tjugo fem" -> 25 (eller "två hundra tjugo fem" -> 225) */
    if (value % 100 >= 20 && value % 10 === 0 && startIdx + consumed < words.length) {
      const nextVal = parseSwedishNumberToken(words[startIdx + consumed]);
      if (nextVal !== null && nextVal >= 1 && nextVal <= 9) {
        value += nextVal;
        consumed += 1;
      }
    }

    return { value: value, consumed: consumed };
  }

  /* Konvertera talade bråkdelar och decimaltal ("en och en halv", "ett komma fem") före uppdelning på "och" */
  function normalizeSpokenDecimals(text) {
    let working = String(text || '');

    /* "en och en halv", "två och en halv", "ett och ett halvt", "1 och en halv" -> "1,5", "2,5" */
    working = working.replace(
      /(^|[\s,;(])(en|ett|två|tre|fyra|fem|sex|sju|åtta|nio|tio|\d{1,2})\s+och\s+(?:en\s+halv|ett\s+halvt)(?=[\s,;.)!?]|$)/gi,
      function (match, lead, numWord) {
        const lower = numWord.toLowerCase();
        const base = /^\d+$/.test(lower) ? parseInt(lower, 10) : SWEDISH_NUM_ONES[lower] || SWEDISH_NUM_TEENS[lower];
        if (typeof base !== 'number' || Number.isNaN(base)) return match;
        return lead + base + ',5';
      }
    );

    /* "ett komma fem", "1 komma 5", "noll komma fem" -> "1,5", "0,5" */
    working = working.replace(
      /(^|[\s,;(])(noll|en|ett|två|tre|fyra|fem|sex|sju|åtta|nio|tio|\d{1,2})\s+komma\s+(noll|en|ett|två|tre|fyra|fem|sex|sju|åtta|nio|\d)(?=[\s,;.)!?]|$)/gi,
      function (match, lead, intWord, decWord) {
        const iLow = intWord.toLowerCase();
        const dLow = decWord.toLowerCase();
        const intVal = /^\d+$/.test(iLow) ? parseInt(iLow, 10) : (Object.prototype.hasOwnProperty.call(SWEDISH_NUM_ONES, iLow) ? SWEDISH_NUM_ONES[iLow] : SWEDISH_NUM_TEENS[iLow]);
        const decVal = /^\d+$/.test(dLow) ? parseInt(dLow, 10) : SWEDISH_NUM_ONES[dLow];
        if (typeof intVal !== 'number' || typeof decVal !== 'number') return match;
        return lead + intVal + ',' + decVal;
      }
    );

    return working;
  }

  /* Ta bort vanliga inledande dikteringsfraser ("lägg till ...", "köp ...", "vi behöver ...") */
  function stripDictationCommandPrefix(text) {
    let working = String(text || '').trim();
    const cmdRe = /^(?:lägg\s+till|skriv\s+upp|sätt\s+upp|vi\s+behöver|jag\s+behöver|behöver|köp(?:\s+hem)?|handla|ta\s+med|glöm\s+inte(?:\s+att\s+köpa)?)\s+/i;
    const match = working.match(cmdRe);
    if (match && working.slice(match[0].length).trim()) {
      working = working.slice(match[0].length).trim();
    }
    return working;
  }

  /* Dela inmatning på kommatecken, semikolon, radbrytningar, punkt samt dikterade "och"/"samt"
     utan att bryta decimaltal (1,5 dl), parenteser, förkortningar eller sammansatta produktnamn */
  function splitMultiItemInput(rawInput) {
    let src = String(rawInput || '').trim();
    if (!src) return [];

    src = stripDictationCommandPrefix(src);
    src = normalizeSpokenDecimals(src);

    const protectedTokens = [];
    function stash(match) {
      const idx = protectedTokens.length;
      protectedTokens.push(match);
      return '@@P' + idx + '@@';
    }

    /* 1. Skydda parentesgrupper (t.ex. "chips (salt, dill)") */
    let working = src.replace(/\([^()]*\)/g, stash);
    /* 2. Skydda decimaltal med komma eller punkt (t.ex. "1,5 dl", "1.5 l", "0,5") */
    working = working.replace(/\b\d+[.,]\d+\b/g, stash);
    /* 3. Skydda vanliga förkortningar med punkt (t.ex. "ca. 5 äpplen", "Dr. Oetker", "2 st.") */
    working = working.replace(/(^|[\s,;(])(?:ca|t\.ex|m\.m|dr|mr|mrs|st|pkt|förp|kg|hg|g|gr|dl|cl|ml|l)\.(?=[\s,;)|]|$)/gi, stash);
    /* 4. Skydda bindestreckskopplade uttryck (t.ex. "tvätt- och sköljmedel", "svart- och vitpeppar") */
    working = working.replace(/[a-zåäöA-ZÅÄÖ]+[-–]\s*och\s+[a-zåäöA-ZÅÄÖ]+/g, stash);
    /* 5. Skydda kända sammansatta varunamn/smaker med "och" */
    working = working.replace(/(^|[\s,;])chips\s+salt\s+och\s+peppar(?=[\s,;.)!?]|$)/gi, stash);
    working = working.replace(/(^|[\s,;])(?:röd|grön|gul|mörk|ljus)\s+och\s+(?:röd|grön|gul|mörk|ljus)\s+[a-zåäöA-ZÅÄÖ]+/gi, stash);
    for (let i = 0; i < PROTECTED_OCH_PHRASES.length; i++) {
      const phrase = PROTECTED_OCH_PHRASES[i];
      const phraseRe = new RegExp('(^|[\\s,;])' + phrase.replace(/\s+/g, '\\s+') + '(?=[\\s,;.)!?]|$)', 'gi');
      working = working.replace(phraseRe, stash);
    }

    const fillerPrefixRe = /^(?:och|samt|plus|sen|sedan|också|även|lite)\s+/i;

    return working
      .split(/(?:[,;\n]+|[.!?]+(?:\s+|$)|\s+(?:och|samt)\s+)/i)
      .map(function (part) {
        let restored = part;
        for (let i = 0; i < protectedTokens.length; i++) {
          restored = restored.split('@@P' + i + '@@').join(protectedTokens[i]);
        }
        restored = restored.replace(/\s+/g, ' ').trim();
        restored = restored.replace(/[.!?,;:]+$/, '').trim();

        /* Ta bort överblivna dikteringsord i början (t.ex. "och sen lite mjölk" -> "mjölk") */
        let guard = 0;
        while (guard < 4) {
          const m = restored.match(fillerPrefixRe);
          if (!m || !restored.slice(m[0].length).trim()) break;
          restored = restored.slice(m[0].length).trim();
          guard += 1;
        }

        return restored;
      })
      .filter(Boolean);
  }

  /* Konvertera talade svenska talord och halvor till siffror i början av varan eller intill måttenheter */
  function normalizeSpokenNumbersInItem(text) {
    let working = normalizeSpokenDecimals(text);

    /* Halvliter / halvkilo / "en halv liter" / "ett halvt kilo" / "en halv dl" */
    working = working.replace(/(^|\s)(?:en\s+)?halv\s*liters?(?=\s|$)/gi, '$10,5 l');
    working = working.replace(/(^|\s)(?:ett\s+)?halv(?:t\s+|\s*)kilos?(?=\s|$)/gi, '$10,5 kg');
    working = working.replace(
      new RegExp('(^|\\s)(?:en\\s+halv|ett\\s+halvt)\\s+(' + AMOUNT_UNIT_PATTERN + ')(?=\\s|$)', 'gi'),
      '$10,5 $2'
    );

    /* "ett halvt dussin", "ett dussin", "ett par" (endast om något följer) */
    working = working.replace(/(^|\s)ett\s+halvt\s+dussin(?=\s+\S)/gi, '$16');
    working = working.replace(/(^|\s)ett\s+dussin(?=\s+\S)/gi, '$112');
    working = working.replace(/(^|\s)ett\s+par(?=\s+\S)/gi, '$12');

    const words = working.split(/\s+/).filter(Boolean);
    if (words.length === 0) return working;

    const unitTokenRe = new RegExp('^(?:' + AMOUNT_UNIT_PATTERN + '|' + COUNT_UNIT_PATTERN + ')$', 'i');
    const approxWordRe = /^(?:ca\.?|cirka|ungefär|typ)$/i;
    const out = [];
    let i = 0;

    while (i < words.length) {
      const seq = parseSwedishNumberSequence(words, i);
      if (seq && seq.value > 0) {
        const isStart = (i === 0);
        const afterApprox = (i > 0 && approxWordRe.test(words[i - 1]));
        const nextWord = (i + seq.consumed < words.length) ? words[i + seq.consumed] : '';
        const followedByUnit = Boolean(nextWord && unitTokenRe.test(nextWord));
        const hasMoreAfter = (i + seq.consumed < words.length);

        if ((isStart && hasMoreAfter) || afterApprox || followedByUnit) {
          out.push(String(seq.value));
          i += seq.consumed;
          continue;
        }
      }

      out.push(words[i]);
      i += 1;
    }

    return out.join(' ');
  }

  function parseSmartItemInput(rawInput) {
    let rest = String(rawInput || '').trim();
    rest = stripDictationCommandPrefix(rest);
    rest = rest.replace(/[.!?,;:]+$/, '').trim();
    rest = normalizeSpokenNumbersInItem(rest);

    let quantity = 1;
    let amount = '';
    let approxNote = '';

    const weightOrVolStartRe = new RegExp('^' + AMOUNT_UNIT_PATTERN + '(?=\\s|$)', 'i');

    /* 1. "ca" / "cirka" / "ungefär" / "typ" före antal i början, t.ex. "ca 20 st korvbröd" eller "ungefär 5 äpplen" */
    const approxPrefixRe = new RegExp('^(?:ca\\.?|cirka|ungefär|typ)\\s*(\\d{1,2})\\s*(' + COUNT_UNIT_PATTERN + ')?(?=\\s+|$)', 'i');
    const approxPrefixMatch = rest.match(approxPrefixRe);
    if (approxPrefixMatch) {
      const afterApprox = rest.slice(approxPrefixMatch[0].length).trim();
      const startsWithWeightOrVol = weightOrVolStartRe.test(afterApprox);
      if (afterApprox && !startsWithWeightOrVol) {
        quantity = Math.max(1, Math.min(99, parseInt(approxPrefixMatch[1], 10) || 1));
        const unitLabel = approxPrefixMatch[2] ? approxPrefixMatch[2].toLowerCase() : 'st';
        approxNote = '(ca ' + quantity + ' ' + unitLabel + ')';
        rest = afterApprox;
      }
    }

    /* 2. "ca" / "cirka" / "ungefär" / "typ" före antal i slutet (med eller utan parentes) */
    if (!approxNote) {
      const approxEndRe = new RegExp('\\s*\\(?\\s*(?:ca\\.?|cirka|ungefär|typ)\\s*(\\d{1,2})(?:\\s*(' + COUNT_UNIT_PATTERN + '))?\\s*\\)?$', 'i');
      const approxEndMatch = rest.match(approxEndRe);
      if (approxEndMatch && rest.slice(0, approxEndMatch.index).trim()) {
        quantity = Math.max(1, Math.min(99, parseInt(approxEndMatch[1], 10) || 1));
        const unitLabel = approxEndMatch[2] ? approxEndMatch[2].toLowerCase() : 'st';
        approxNote = '(ca ' + quantity + ' ' + unitLabel + ')';
        rest = rest.slice(0, approxEndMatch.index).trim();
        /* Ta även bort eventuellt dubblerat antal i början, t.ex. "20 st Korvbröd (ca 20 st)" */
        const dupPrefixRe = new RegExp('^(\\d{1,2})\\s*(?:[x×]|' + COUNT_UNIT_PATTERN + ')\\s+', 'i');
        const dupPrefixMatch = rest.match(dupPrefixRe);
        if (dupPrefixMatch && rest.slice(dupPrefixMatch[0].length).trim()) {
          rest = rest.slice(dupPrefixMatch[0].length).trim();
        }
      }
    }

    /* 3. Antal i början, t.ex. "2x mjölk", "2xMjölk", "2 st mjölk", "2 pkt gnocchi" eller "2 mjölk" */
    if (quantity === 1 && !approxNote) {
      const xPrefixMatch = rest.match(/^(\d{1,2})\s*[x×]\s*(.+)$/i);
      if (xPrefixMatch && xPrefixMatch[2].trim()) {
        quantity = Math.max(1, Math.min(99, parseInt(xPrefixMatch[1], 10) || 1));
        rest = xPrefixMatch[2].trim();
      } else {
        const unitPrefixRe = new RegExp('^(\\d{1,2})\\s*(' + COUNT_UNIT_PATTERN + ')\\s+(.+)$', 'i');
        const unitPrefixMatch = rest.match(unitPrefixRe);
        if (unitPrefixMatch && unitPrefixMatch[3].trim()) {
          quantity = Math.max(1, Math.min(99, parseInt(unitPrefixMatch[1], 10) || 1));
          rest = unitPrefixMatch[3].trim();
        } else {
          const bareNumMatch = rest.match(/^(\d{1,2})\s+(.+)$/);
          if (bareNumMatch && bareNumMatch[2].trim()) {
            const afterNum = bareNumMatch[2].trim();
            const startsWithWeightOrVol = weightOrVolStartRe.test(afterNum);
            if (!startsWithWeightOrVol) {
              quantity = Math.max(1, Math.min(99, parseInt(bareNumMatch[1], 10) || 1));
              rest = afterNum;
            }
          }
        }
      }
    }

    /* 4. Antal i slutet med "×2", "x2", "2x", "2×" eller "2 st" (före vikt/volym så t.ex. "Gräddfil 5 dl ×2" funkar) */
    if (quantity === 1 && !approxNote) {
      const qtyEndRe = new RegExp('\\s+(?:[x×]\\s*(\\d{1,2})|(\\d{1,2})\\s*(?:[x×]|' + COUNT_UNIT_PATTERN + '))$', 'i');
      const qtyEndMatch = rest.match(qtyEndRe);
      if (qtyEndMatch && rest.slice(0, qtyEndMatch.index).trim()) {
        const matchedNum = qtyEndMatch[1] || qtyEndMatch[2];
        quantity = Math.max(1, Math.min(99, parseInt(matchedNum, 10) || 1));
        rest = rest.slice(0, qtyEndMatch.index).trim();
      }
    }

    /* 5. Vikt eller volym i början eller slutet */
    const amountStartRe = new RegExp('^(\\d+(?:[.,]\\d+)?)\\s*(' + AMOUNT_UNIT_PATTERN + ')(?=\\s|$)\\s*', 'i');
    const amountStartMatch = rest.match(amountStartRe);
    if (amountStartMatch && rest.slice(amountStartMatch[0].length).trim()) {
      const unitNorm = normalizeAmountUnit(amountStartMatch[2]);
      amount = amountStartMatch[1].replace('.', ',') + ' ' + unitNorm;
      rest = rest.slice(amountStartMatch[0].length).trim();
    } else {
      const amountEndRe = new RegExp('(?:\\s+(?:på|om))?\\s+(\\d+(?:[.,]\\d+)?)\\s*(' + AMOUNT_UNIT_PATTERN + ')$', 'i');
      const amountEndMatch = rest.match(amountEndRe);
      if (amountEndMatch && rest.slice(0, amountEndMatch.index).trim()) {
        const unitNorm = normalizeAmountUnit(amountEndMatch[2]);
        amount = amountEndMatch[1].replace('.', ',') + ' ' + unitNorm;
        rest = rest.slice(0, amountEndMatch.index).trim();
      }
    }

    const baseName = rest ? applySpellingFix(rest) : String(rawInput || '').trim();
    const finalName = approxNote ? (baseName + ' ' + approxNote) : baseName;

    return {
      name: finalName,
      quantity: quantity,
      amount: amount
    };
  }

  /* Rensa bort dubblerat styckeantal ("2 st", "1 st", "2 klyftor") från viktbrickan */
  function sanitizeScannedAmount(amountStr, quantity) {
    const rawAmt = String(amountStr || '').trim();
    if (!rawAmt) return '';

    const countOnlyMatch = rawAmt.match(/^(\d+(?:[.,]\d+)?)\s*(?:st|stycken|klyftor|klyfta|lökar|lök|bitar|bit|skivor|skiva|knippen|knippe)$/i);
    if (countOnlyMatch) {
      const numVal = parseFloat(countOnlyMatch[1].replace(',', '.'));
      if (!Number.isNaN(numVal) && (Math.round(numVal) === quantity || quantity === 1)) {
        return '';
      }
    }

    if (/^\d+(?:[.,]\d+)?$/.test(rawAmt)) {
      return '';
    }

    return rawAmt;
  }

  function classifyCategory(itemName) {
    const lower = String(itemName || '').trim().toLowerCase();
    if (!lower) return 'Hygien, städ & övrigt';

    /* Varor som uttryckligen är frysta (t.ex. "fryst kycklingfilé", "frysta jordgubbar", "lax (fryst)") hamnar alltid under Frysvaror */
    if (/(?:^|[\s,\-–—/()])(?:djup)?frysta?(?:$|[\s,\-–—/()])/.test(lower)) {
      return 'Frysvaror';
    }

    if (/(?:^|[\s,\-–—/()])(?:färdigrätt|färdigrätter|färdiga\s+rätter|matlåda|matlådor|lunchlåda|lunchlådor|mikromat)(?:$|[\s,\-–—/()])/.test(lower)) {
      return 'Chark, kött & fisk';
    }
    if (lower.includes('jäst') || lower.includes('gnocchi')) {
      return 'Mejeri & ost';
    }
    /* Läsk (t.ex. citronläsk, apelsinläsk, hallonläsk) hamnar alltid under Dryck – men inte fläsk */
    if (/(?:^|[^f])läsk/.test(lower)) {
      return 'Dryck';
    }
    /* Nyponsoppa, blåbärssoppa och andra soppor hamnar under Torrvaror & skafferi */
    if (lower.includes('soppa') || lower.includes('soppor')) {
      return 'Torrvaror & skafferi';
    }
    /* Frukt- och bärkrämer (t.ex. jordgubbskräm, hallonkräm) hamnar under Torrvaror & skafferi – men inte hygienkrämer */
    if (/(?:^|[\s,\-–—/()])(?:[a-zåäö]+)?kräm(?:er)?(?:$|[\s,\-–—/()])/.test(lower) &&
        !/(?:dusch|tand|hand|hud|ansikts|sol|rak|fot|kropps|sko|mjukgörande|rengörings|dag|natt|ögon|läpp|hår|body|barriär|zink|kortison|salva)kräm/.test(lower)) {
      return 'Torrvaror & skafferi';
    }
    /* Kylda drycker och juice ska alltid till Mejeri & ost (före Frukt & grönt / Dryck) */
    if (
      lower.includes('juice') ||
      lower.includes('jucie') ||
      lower.includes('jos') ||
      lower.includes('smoothie') ||
      lower.includes('drickyoghurt') ||
      lower.includes('iskaffe') ||
      lower.includes('havredryck') ||
      lower.includes('havremjölk') ||
      lower.includes('mandeldryck') ||
      lower.includes('sojadryck')
    ) {
      return 'Mejeri & ost';
    }

    /* 1. Exakt matchning mot nyckelord går alltid först */
    for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
      if (keywords.includes(lower)) {
        return category;
      }
    }

    /* 2. Annars väljs det längsta matchande nyckelordet (så t.ex. "torkad mango" slår "mango" och "fish and chips" slår "fisk") */
    const words = lower.split(/[\s,\-–—/()]+/).filter(Boolean);
    const normalizedText = ' ' + words.join(' ') + ' ';
    let bestCategory = '';
    let bestScore = 0;

    for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
      for (const kw of keywords) {
        const isWholePhrase = normalizedText.includes(' ' + kw + ' ');
        let matched = false;
        if (kw.length <= 3) {
          /* Korta ord som "te", "öl", "fil", "ost" kräver egen ordträff så de inte matchar inuti andra ord */
          matched = isWholePhrase;
        } else {
          matched = isWholePhrase || lower.includes(kw);
        }

        if (matched) {
          const score = kw.length + (isWholePhrase ? 100 : 0);
          if (score > bestScore) {
            bestScore = score;
            bestCategory = category;
          }
        }
      }
    }

    /* All torkad frukt (t.ex. torkad mango, torkade äpplen) hamnar under Snacks & godis */
    if (bestCategory === 'Frukt & grönt' && (words.includes('torkad') || words.includes('torkade'))) {
      return 'Snacks & godis';
    }

    return bestCategory || 'Hygien, städ & övrigt';
  }

  function formatQtyBadge(qty) {
    const q = Math.max(1, parseInt(qty, 10) || 1);
    return q + ' st';
  }

  function formatQtySummary(qty, amount) {
    const q = Math.max(1, parseInt(qty, 10) || 1);
    const amt = String(amount || '').trim();
    return amt ? (q + ' st • ' + amt) : (q + ' st');
  }

  function normalizeItem(raw) {
    const qty = Math.max(1, Math.min(99, parseInt(raw.quantity, 10) || 1));
    const rawName = String(raw.name || '').trim() || 'Vara';
    const cat = DEFAULT_CATEGORIES.includes(raw.category)
      ? raw.category
      : classifyCategory(rawName);
    return {
      id: raw.id || generateId(),
      name: rawName,
      quantity: qty,
      amount: String(raw.amount || '').trim(),
      category: cat,
      checked: Boolean(raw.checked)
    };
  }

  function migrateStoreCategoryArray(arr) {
    const source = Array.isArray(arr) ? arr : DEFAULT_CATEGORIES;
    const expanded = [];
    source.forEach(function (c) {
      if (c === 'Dryck, snacks & godis') {
        if (!expanded.includes('Dryck')) expanded.push('Dryck');
        if (!expanded.includes('Snacks & godis')) expanded.push('Snacks & godis');
      } else if (DEFAULT_CATEGORIES.includes(c) && !expanded.includes(c)) {
        expanded.push(c);
      }
    });
    DEFAULT_CATEGORIES.forEach(function (c) {
      if (!expanded.includes(c)) expanded.push(c);
    });
    return expanded;
  }

  function loadState() {
    try {
      const rawStores = localStorage.getItem(STORAGE_KEYS.STORES);
      if (rawStores) {
        const parsedStores = JSON.parse(rawStores);
        if (Array.isArray(parsedStores) && parsedStores.length > 0) {
          stores = parsedStores
            .filter(function (s) { return s && s.id !== 'lidl_ingelsta'; })
            .map(function (s) {
              const cleanOrder = migrateStoreCategoryArray(s.order);
              const cleanDefault = Array.isArray(s.defaultOrder)
                ? migrateStoreCategoryArray(s.defaultOrder)
                : cleanOrder.slice();
              return {
                id: s.id || generateId(),
                name: String(s.name || 'Butik'),
                defaultOrder: cleanDefault,
                order: cleanOrder
              };
            });
        }
      }
      if (stores.length === 0) {
        stores = JSON.parse(JSON.stringify(DEFAULT_STORES));
      } else if (!stores.some(function (s) { return s.id === STANDARD_STORE_ID; })) {
        stores.unshift({
          id: STANDARD_STORE_ID,
          name: 'Standardbutik',
          subtitle: 'Vanligaste butikslayouten',
          defaultOrder: DEFAULT_CATEGORIES.slice(),
          order: DEFAULT_CATEGORIES.slice()
        });
      }

      activeStoreId = localStorage.getItem(STORAGE_KEYS.ACTIVE_STORE) || stores[0].id;
      if (!stores.some(function (s) { return s.id === activeStoreId; })) {
        activeStoreId = stores[0].id;
      }

      const rawLists = localStorage.getItem(STORAGE_KEYS.LISTS);
      if (rawLists) {
        const parsedLists = JSON.parse(rawLists);
        if (Array.isArray(parsedLists) && parsedLists.length > 0) {
          lists = parsedLists;
        }
      }
      if (lists.length === 0) {
        lists = [{ id: 'list_default', name: 'Veckohandling' }];
      }

      activeListId = localStorage.getItem(STORAGE_KEYS.ACTIVE_LIST) || lists[0].id;
      if (!lists.some(function (l) { return l.id === activeListId; })) {
        activeListId = lists[0].id;
      }

      const rawItems = localStorage.getItem(STORAGE_KEYS.ITEMS);
      if (rawItems) {
        const parsedItems = JSON.parse(rawItems);
        if (Array.isArray(parsedItems)) {
          itemsByList[lists[0].id] = parsedItems.map(normalizeItem);
        } else if (parsedItems && typeof parsedItems === 'object') {
          Object.keys(parsedItems).forEach(function (lid) {
            itemsByList[lid] = Array.isArray(parsedItems[lid])
              ? parsedItems[lid].map(normalizeItem)
              : [];
          });
        }
      }

      lists.forEach(function (l) {
        if (!Array.isArray(itemsByList[l.id])) {
          itemsByList[l.id] = [];
        }
      });

      if (!rawItems && itemsByList[lists[0].id].length === 0) {
        itemsByList[lists[0].id] = [
          normalizeItem({ name: 'Bananer', quantity: 1, amount: '', category: 'Frukt & grönt', checked: false }),
          normalizeItem({ name: 'Mellanmjölk', quantity: 2, amount: '1,5 l', category: 'Mejeri & ost', checked: false }),
          normalizeItem({ name: 'Jäst', quantity: 1, amount: '', category: 'Mejeri & ost', checked: false }),
          normalizeItem({ name: 'Köttbullar', quantity: 1, amount: '', category: 'Chark, kött & fisk', checked: false })
        ];
      }

      geminiApiKey = String(localStorage.getItem(STORAGE_KEYS.API_KEY) || '').trim();
      const rawSound = localStorage.getItem(STORAGE_KEYS.SOUND);
      soundEnabled = rawSound === null ? true : rawSound === 'true';
      wakeLockUnlocked = localStorage.getItem(STORAGE_KEYS.WAKE_LOCK_UNLOCKED) === 'true';
      const savedTheme = localStorage.getItem(STORAGE_KEYS.THEME);
      if (savedTheme === 'dark' || savedTheme === 'light') {
        currentTheme = savedTheme;
      } else {
        currentTheme = (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
      }
    } catch (err) {
      console.error('Kunde inte läsa sparat tillstånd:', err);
      stores = JSON.parse(JSON.stringify(DEFAULT_STORES));
      activeStoreId = stores[0].id;
      lists = [{ id: 'list_default', name: 'Veckohandling' }];
      activeListId = lists[0].id;
      itemsByList = { list_default: [] };
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEYS.STORES, JSON.stringify(stores));
      localStorage.setItem(STORAGE_KEYS.ACTIVE_STORE, activeStoreId);
      localStorage.setItem(STORAGE_KEYS.LISTS, JSON.stringify(lists));
      localStorage.setItem(STORAGE_KEYS.ACTIVE_LIST, activeListId);
      localStorage.setItem(STORAGE_KEYS.ITEMS, JSON.stringify(itemsByList));
    } catch (err) {
      console.error('Kunde inte spara:', err);
    }
  }

  function getActiveStore() {
    return stores.find(function (s) { return s.id === activeStoreId; }) || stores[0];
  }

  function getActiveItems() {
    if (!Array.isArray(itemsByList[activeListId])) {
      itemsByList[activeListId] = [];
    }
    return itemsByList[activeListId];
  }


  function updateThemeButtonUI() {
    const themeBtn = document.getElementById('toggleThemeBtn');
    const themeIconWrap = document.getElementById('themeIconWrap');
    if (!themeBtn || !themeIconWrap) return;
    const isDark = currentTheme === 'dark';
    themeBtn.setAttribute('aria-pressed', String(isDark));
    themeBtn.setAttribute('title', isDark ? 'Mörkt läge: På (byt till ljust)' : 'Mörkt läge: Av (byt till mörkt)');
    themeBtn.setAttribute('aria-label', isDark ? 'Byt till ljust läge' : 'Byt till mörkt läge');
    themeIconWrap.innerHTML = isDark
      ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>'
      : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
  }

  function applyTheme(theme, persist, animate) {
    currentTheme = theme === 'dark' ? 'dark' : 'light';
    if (animate) {
      document.documentElement.classList.add('theme-transition');
      clearTimeout(applyTheme._animTimer);
      applyTheme._animTimer = setTimeout(function () {
        document.documentElement.classList.remove('theme-transition');
      }, 260);
    }
    document.documentElement.setAttribute('data-theme', currentTheme);
    const metaTheme = document.getElementById('themeColorMeta') || document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', currentTheme === 'dark' ? '#202124' : '#1B5E3A');
    }
    if (persist) {
      try {
        localStorage.setItem(STORAGE_KEYS.THEME, currentTheme);
      } catch (err) {}
    }
    updateThemeButtonUI();
    updateWakeLockUI();
  }


  function computeFnv1aHex(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return ('00000000' + h.toString(16)).slice(-8);
  }

  async function verifyWakeLockPin(inputCode) {
    const clean = String(inputCode || '').trim();
    if (!clean) return false;
    if (window.crypto && window.crypto.subtle && typeof TextEncoder !== 'undefined') {
      try {
        const bytes = new TextEncoder().encode(WAKE_LOCK_PIN_SALT + clean);
        const digest = await window.crypto.subtle.digest('SHA-256', bytes);
        const arr = new Uint8Array(digest);
        let hex = '';
        for (let i = 0; i < arr.length; i++) {
          hex += ('0' + arr[i].toString(16)).slice(-2);
        }
        return hex === WAKE_LOCK_PIN_SHA256;
      } catch (err) {}
    }
    return (
      computeFnv1aHex(WAKE_LOCK_PIN_SALT + clean) === WAKE_LOCK_PIN_FNV_A &&
      computeFnv1aHex(clean + ':' + WAKE_LOCK_PIN_SALT) === WAKE_LOCK_PIN_FNV_B
    );
  }

  function formatCountdownMs(ms) {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return mins + ':' + (secs < 10 ? '0' : '') + secs;
  }

  function updateWakeLockUI() {
    const banner = document.getElementById('wakeLockBanner');
    const countdownEl = document.getElementById('wakeLockCountdown');
    const btn = document.getElementById('toggleWakeLockBtn');
    const iconWrap = document.getElementById('wakeLockIconWrap');
    const settingsSection = document.getElementById('wakeLockSettingsSection');

    if (settingsSection) {
      settingsSection.style.display = wakeLockUnlocked ? 'block' : 'none';
    }

    if (banner) {
      banner.style.display = (wakeLockUnlocked && wakeLockActive) ? 'flex' : 'none';
    }

    if (countdownEl && wakeLockActive) {
      const remainingMs = Math.max(0, wakeLockExpiresAt - Date.now());
      countdownEl.textContent = 'Skärmen hålls öppen • stängs av om ' + formatCountdownMs(remainingMs);
    }

    if (btn && iconWrap) {
      btn.style.display = wakeLockUnlocked ? 'inline-flex' : 'none';
      btn.setAttribute('aria-pressed', String(wakeLockActive));
      btn.classList.toggle('is-wakelock-active', wakeLockActive);
      btn.setAttribute(
        'title',
        wakeLockActive
          ? 'Håll skärmen vaken (3 min): PÅ – tryck för att stänga av'
          : 'Håll skärmen vaken (3 min): Av'
      );
      btn.setAttribute(
        'aria-label',
        wakeLockActive
          ? 'Stäng av håll skärmen vaken'
          : 'Håll skärmen vaken i 3 minuter'
      );
      /* Tydlig varningstriangel när läget är på, diskret mobillås-ikon när av */
      iconWrap.innerHTML = wakeLockActive
        ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>'
        : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2"/><path d="M10 11a2 2 0 1 0 4 0v-1a2 2 0 1 0-4 0v1z"/><line x1="10" y1="18" x2="14" y2="18"/></svg>';
    }
  }

  function resetWakeLockInactivityTimer() {
    if (!wakeLockActive) return;
    const now = Date.now();
    if (now - lastWakeActivityReset < 800) return;
    lastWakeActivityReset = now;
    wakeLockExpiresAt = now + WAKE_LOCK_TIMEOUT_MS;
    updateWakeLockUI();
  }

  function disableWakeLock(reason) {
    const wasActive = wakeLockActive;
    wakeLockActive = false;
    wakeLockExpiresAt = 0;

    if (wakeLockTickInterval) {
      clearInterval(wakeLockTickInterval);
      wakeLockTickInterval = null;
    }

    if (wakeLockSentinel) {
      const sentinelToRelease = wakeLockSentinel;
      wakeLockSentinel = null;
      try {
        sentinelToRelease.release().catch(function () {});
      } catch (err) {}
    }

    updateWakeLockUI();

    if (!wasActive) return;
    if (reason === 'manual') {
      showToast('Skärmlåset återaktiverat');
    } else if (reason === 'timeout') {
      showToast('Skärmlåset återaktiverades efter 3 min inaktivitet');
    } else if (reason === 'completed') {
      /* Tyst avstängning vid firande – Kassen visas redan */
    } else if (reason === 'released') {
      showToast('Skärmlåset återaktiverades av enheten');
    }
  }

  async function enableWakeLock() {
    if (!wakeLockUnlocked || wakeLockActive || wakeLockPending) return;

    if (!navigator.wakeLock || typeof navigator.wakeLock.request !== 'function') {
      showToast('Din webbläsare stöder inte att hålla skärmen vaken');
      return;
    }

    wakeLockPending = true;
    try {
      const sentinel = await navigator.wakeLock.request('screen');
      wakeLockPending = false;

      /* Om användaren hann lämna appen medan begäran pågick, släpp direkt */
      if (document.hidden) {
        try { sentinel.release().catch(function () {}); } catch (e) {}
        return;
      }

      wakeLockSentinel = sentinel;
      wakeLockActive = true;
      lastWakeActivityReset = Date.now();
      wakeLockExpiresAt = lastWakeActivityReset + WAKE_LOCK_TIMEOUT_MS;

      sentinel.addEventListener('release', function () {
        if (wakeLockSentinel === sentinel) {
          wakeLockSentinel = null;
          if (wakeLockActive) {
            disableWakeLock('released');
          }
        }
      });

      if (wakeLockTickInterval) {
        clearInterval(wakeLockTickInterval);
      }
      wakeLockTickInterval = setInterval(function () {
        if (!wakeLockActive) {
          clearInterval(wakeLockTickInterval);
          wakeLockTickInterval = null;
          return;
        }
        if (Date.now() >= wakeLockExpiresAt) {
          disableWakeLock('timeout');
        } else {
          updateWakeLockUI();
        }
      }, 1000);

      updateWakeLockUI();
      showToast('Varning: Skärmen hålls vaken (3 min) – lämna inte mobilen obevakad');
    } catch (err) {
      wakeLockPending = false;
      wakeLockActive = false;
      updateWakeLockUI();
      showToast('Kunde inte hålla skärmen vaken (kräver HTTPS och ej batterisparläge)');
    }
  }

  function getSharedAudioContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(function () {});
    }
    return sharedAudioCtx;
  }

  function playPopSound() {
    if (!soundEnabled) return;
    try {
      const ctx = getSharedAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(780, now + 0.08);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.095);
    } catch (e) {
      /* Ignorera om ljud blockeras */
    }
  }

  function playCelebrationSound() {
    if (!soundEnabled) return;
    try {
      const ctx = getSharedAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach(function (freq, idx) {
        const start = now + idx * 0.085;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.11, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.34);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.36);
      });
    } catch (e) {
      /* Ignorera om ljud blockeras */
    }
  }

  /* Rendering */
  function populateCategoryDropdown() {
    const select = document.getElementById('itemCategorySelect');
    if (!select) return;
    let html = '<option value="auto">Avdelning: Automatisk</option>';
    DEFAULT_CATEGORIES.forEach(function (cat) {
      html += '<option value="' + escapeHtml(cat) + '">' + escapeHtml(cat) + '</option>';
    });
    select.innerHTML = html;
  }

  function renderListTabs() {
    const bar = document.getElementById('listBar');
    if (!bar) return;
    let html = '';
    lists.forEach(function (list) {
      const isActive = list.id === activeListId;
      const removeBtnHtml = (isActive && lists.length > 1)
        ? '<span role="button" tabindex="0" class="list-tab-remove" data-delete-list-id="' + escapeHtml(list.id) + '" title="Ta bort listan ' + escapeHtml(list.name) + '" aria-label="Ta bort listan ' + escapeHtml(list.name) + '">✕</span>'
        : '';
      html +=
        '<button type="button" class="list-tab' + (isActive ? ' active' : '') + '" data-list-id="' + escapeHtml(list.id) + '">' +
          '<span>' + escapeHtml(list.name) + '</span>' +
          removeBtnHtml +
        '</button>';
    });
    html += '<button type="button" id="openNewListBtn" class="list-tab-add">+ Ny lista</button>';
    bar.innerHTML = html;
  }

  function deleteListById(listId) {
    if (lists.length <= 1) return;
    const target = lists.find(function (l) { return l.id === listId; });
    if (!target) return;
    lists = lists.filter(function (l) { return l.id !== listId; });
    delete itemsByList[listId];
    if (activeListId === listId) {
      activeListId = lists[0].id;
    }
    checkedExpanded = false;
    saveState();
    renderListTabs();
    renderShoppingList();
    showToast('Listan "' + target.name + '" togs bort');
  }

  function renderShoppingList() {
    const store = getActiveStore();
    const storeLabel = document.getElementById('activeStoreLabel');
    if (storeLabel && store) {
      storeLabel.textContent = store.name;
    }

    const items = getActiveItems();
    const activeItems = items.filter(function (item) { return !item.checked; });
    const checkedItems = items.filter(function (item) { return item.checked; });

    const remainingBadge = document.getElementById('remainingBadge');
    if (remainingBadge) {
      remainingBadge.textContent = activeItems.length + ' kvar';
    }

    const container = document.getElementById('activeListContainer');
    if (container) {
      if (activeItems.length === 0) {
        container.innerHTML =
          '<div class="empty-state">' +
            '<h3>Allt är avbockat!</h3>' +
            '<p>Lägg till en vara ovan eller skanna in en lista eller ett recept.</p>' +
          '</div>';
      } else {
        const grouped = {};
        activeItems.forEach(function (item) {
          const cat = DEFAULT_CATEGORIES.includes(item.category) ? item.category : 'Hygien, städ & övrigt';
          if (!grouped[cat]) grouped[cat] = [];
          grouped[cat].push(item);
        });

        const order = store ? store.order : DEFAULT_CATEGORIES;
        let sectionsHtml = '';

        order.forEach(function (category) {
          const group = grouped[category];
          if (!group || group.length === 0) return;

          let rowsHtml = '';
          group.forEach(function (item) {
            const amountBadgeHtml = item.amount
              ? '<span class="item-amount-pill">' + escapeHtml(item.amount) + '</span>'
              : '';

            rowsHtml +=
              '<li class="item-row" data-item-id="' + escapeHtml(item.id) + '">' +
                '<button type="button" class="check-circle" data-action="toggle" aria-label="Bocka av ' + escapeHtml(item.name) + '"></button>' +
                '<button type="button" class="qty-badge-btn" data-action="qty-modal" aria-label="Ändra antal och mängd för ' + escapeHtml(item.name) + '">' +
                  escapeHtml(formatQtyBadge(item.quantity)) +
                '</button>' +
                '<div class="item-name-wrap" data-action="qty-modal">' +
                  '<div class="item-name">' + escapeHtml(item.name) + '</div>' +
                  amountBadgeHtml +
                '</div>' +
                '<button type="button" class="edit-pencil-btn" data-action="edit" aria-label="Redigera ' + escapeHtml(item.name) + '">' +
                  '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
                    '<path d="M12 20h9"/>' +
                    '<path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>' +
                  '</svg>' +
                '</button>' +
                '<button type="button" class="drag-handle-btn" data-action="drag-handle" title="Dra för att byta avdelning" aria-label="Dra ' + escapeHtml(item.name) + ' till en annan avdelning">' +
                  '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
                    '<circle cx="9" cy="6" r="1.7"/>' +
                    '<circle cx="15" cy="6" r="1.7"/>' +
                    '<circle cx="9" cy="12" r="1.7"/>' +
                    '<circle cx="15" cy="12" r="1.7"/>' +
                    '<circle cx="9" cy="18" r="1.7"/>' +
                    '<circle cx="15" cy="18" r="1.7"/>' +
                  '</svg>' +
                '</button>' +
              '</li>';
          });

          sectionsHtml +=
            '<section class="section-card" data-drop-category="' + escapeHtml(category) + '">' +
              '<div class="category-header">' +
                '<div class="category-title-wrap">' +
                  '<span class="category-icon-badge" ' + getCategoryBadgeStyle(category) + '>' +
                    getCategoryIconSvg(category) +
                  '</span>' +
                  '<span class="category-title">' + escapeHtml(category) + '</span>' +
                '</div>' +
                '<span class="category-count-pill">' + group.length + ' st</span>' +
              '</div>' +
              '<ul class="item-list">' + rowsHtml + '</ul>' +
            '</section>';
        });

        container.innerHTML = sectionsHtml;
      }
    }

    const checkedSection = document.getElementById('checkedSection');
    const checkedCountBadge = document.getElementById('checkedCountBadge');
    const toggleCheckedBtn = document.getElementById('toggleCheckedBtn');
    const checkedBody = document.getElementById('checkedBody');
    const checkedList = document.getElementById('checkedList');

    if (checkedSection && checkedList) {
      if (checkedItems.length === 0) {
        checkedSection.style.display = 'none';
        checkedExpanded = false;
      } else {
        checkedSection.style.display = 'block';
        if (checkedCountBadge) {
          checkedCountBadge.textContent = String(checkedItems.length);
        }
        if (toggleCheckedBtn) {
          toggleCheckedBtn.setAttribute('aria-expanded', String(checkedExpanded));
          toggleCheckedBtn.classList.toggle('is-expanded', checkedExpanded);
        }
        checkedBody.style.display = checkedExpanded ? 'block' : 'none';

        let checkedHtml = '';
        checkedItems.forEach(function (item) {
          checkedHtml +=
            '<li class="item-row is-checked" data-item-id="' + escapeHtml(item.id) + '">' +
              '<button type="button" class="check-circle checked" data-action="toggle" aria-label="Återställ ' + escapeHtml(item.name) + '">✓</button>' +
              '<div class="item-name-wrap" data-action="toggle">' +
                '<div class="item-name">' + escapeHtml(item.name) + '</div>' +
              '</div>' +
              '<button type="button" class="edit-pencil-btn" data-action="delete" aria-label="Ta bort vara">✕</button>' +
            '</li>';
        });
        checkedList.innerHTML = checkedHtml;
      }
    }

    const dot = document.getElementById('keyStatusDot');
    const keyStatusText = document.getElementById('keyStatusText');
    if (dot) {
      if (geminiApiKey) {
        dot.classList.add('configured');
      } else {
        dot.classList.remove('configured');
      }
    }
    if (keyStatusText) {
      keyStatusText.textContent = geminiApiKey ? 'Sparad' : 'Ej angiven';
    }

    const soundBtn = document.getElementById('toggleSoundBtn');
    const soundIconWrap = document.getElementById('soundIconWrap');
    if (soundBtn && soundIconWrap) {
      soundBtn.setAttribute('aria-pressed', String(soundEnabled));
      soundBtn.setAttribute('title', soundEnabled ? 'Avbockningsljud: På' : 'Avbockningsljud: Av');
      soundBtn.setAttribute('aria-label', soundEnabled ? 'Stäng av avbockningsljud' : 'Slå på avbockningsljud');
      soundIconWrap.innerHTML = soundEnabled
        ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>'
        : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';
    }

    updateThemeButtonUI();
  }

  function normalizeAmountKey(amount) {
    return String(amount || '').trim().toLowerCase().replace(/\s+/g, '');
  }

  function addOrReactivateItem(rawName, quantity, amount, chosenCategory) {
    const cleanName = applySpellingFix(rawName);
    if (!cleanName) return;

    const cleanAmount = String(amount || '').trim();
    const amountKey = normalizeAmountKey(cleanAmount);

    let category = (chosenCategory && chosenCategory !== 'auto' && DEFAULT_CATEGORIES.includes(chosenCategory))
      ? chosenCategory
      : classifyCategory(cleanName);

    if (cleanName.toLowerCase().includes('jäst')) {
      category = 'Mejeri & ost';
    }

    const list = getActiveItems();
    /* Slå endast ihop varor som har både samma namn och samma angivna mängd/vikt */
    const existingIndex = list.findIndex(function (it) {
      return it.name.toLowerCase() === cleanName.toLowerCase() &&
        normalizeAmountKey(it.amount) === amountKey;
    });

    if (existingIndex !== -1) {
      const existing = list[existingIndex];
      if (existing.checked) {
        existing.checked = false;
        existing.quantity = Math.max(1, quantity || 1);
        existing.amount = cleanAmount;
        existing.category = category;
      } else {
        existing.quantity = Math.min(99, existing.quantity + (quantity || 1));
      }
      list.splice(existingIndex, 1);
      list.unshift(existing);
    } else {
      list.unshift({
        id: generateId(),
        name: cleanName,
        quantity: Math.max(1, Math.min(99, quantity || 1)),
        amount: cleanAmount,
        category: category,
        checked: false
      });
    }
  }

  /* Snurrvredets modal: Antal & mängd */
  function initSingleQtyWheel() {
    const scrollEl = document.getElementById('singleQtyWheelScroll');
    if (!scrollEl) return;

    scrollEl.innerHTML = WHEEL_QTY_VALUES.map(function (num, idx) {
      return '<div class="single-wheel-item" data-wheel-idx="' + idx + '">' + num + ' st</div>';
    }).join('');

    scrollEl.addEventListener('scroll', function () {
      const idx = Math.max(0, Math.min(WHEEL_QTY_VALUES.length - 1, Math.round(scrollEl.scrollTop / 48)));
      const val = WHEEL_QTY_VALUES[idx];
      if (qtyModalValue !== val) {
        qtyModalValue = val;
        updateQtyModalVisuals(false);
      }
    }, { passive: true });

    scrollEl.addEventListener('click', function (e) {
      if (scrollEl._wasDragged) {
        scrollEl._wasDragged = false;
        return;
      }
      const itemEl = e.target.closest('[data-wheel-idx]');
      if (!itemEl) return;
      const idx = parseInt(itemEl.getAttribute('data-wheel-idx'), 10);
      qtyModalValue = WHEEL_QTY_VALUES[idx];
      updateQtyModalVisuals(true);
    });

    let isDragging = false;
    let startY = 0;
    let startScrollTop = 0;

    scrollEl.addEventListener('mousedown', function (e) {
      isDragging = true;
      scrollEl._wasDragged = false;
      startY = e.clientY;
      startScrollTop = scrollEl.scrollTop;
      scrollEl.style.scrollSnapType = 'none';
    });

    window.addEventListener('mousemove', function (e) {
      if (!isDragging) return;
      const dy = e.clientY - startY;
      if (Math.abs(dy) > 4) scrollEl._wasDragged = true;
      scrollEl.scrollTop = startScrollTop - dy;
    });

    window.addEventListener('mouseup', function () {
      if (!isDragging) return;
      isDragging = false;
      scrollEl.style.scrollSnapType = 'y mandatory';
      const idx = Math.max(0, Math.min(WHEEL_QTY_VALUES.length - 1, Math.round(scrollEl.scrollTop / 48)));
      qtyModalValue = WHEEL_QTY_VALUES[idx];
      updateQtyModalVisuals(true);
    });
  }

  function updateQtyModalVisuals(shouldScrollWheel) {
    const scrollEl = document.getElementById('singleQtyWheelScroll');
    const idx = Math.max(0, Math.min(WHEEL_QTY_VALUES.length - 1, qtyModalValue - 1));

    if (scrollEl) {
      if (shouldScrollWheel) {
        scrollEl.scrollTo({ top: idx * 48, behavior: 'smooth' });
      }
      scrollEl.querySelectorAll('.single-wheel-item').forEach(function (el, i) {
        el.classList.toggle('is-selected', i === idx);
      });
    }

    const previewPill = document.getElementById('qtyPreviewPill');
    if (previewPill) {
      previewPill.textContent = formatQtySummary(qtyModalValue, qtyModalAmount);
    }

    document.querySelectorAll('#quickAmountPills .quick-amount-pill').forEach(function (btn) {
      const val = btn.getAttribute('data-quick-amt');
      btn.classList.toggle('active', val === qtyModalAmount);
    });
  }

  function openQtyWheelModal(item) {
    qtyModalItemId = item.id;
    qtyModalValue = Math.max(1, Math.min(30, parseInt(item.quantity, 10) || 1));
    qtyModalAmount = String(item.amount || '').trim();

    document.getElementById('qtyModalItemTitle').textContent = item.name;
    document.getElementById('qtyModalAmountInput').value = qtyModalAmount;

    openModal('qtyWheelModal');

    const scrollEl = document.getElementById('singleQtyWheelScroll');
    if (scrollEl) {
      scrollEl.scrollTop = (qtyModalValue - 1) * 48;
    }
    updateQtyModalVisuals(false);
  }

  /* Butiksmodal */
  function showStoreListStep() {
    document.getElementById('storeModalTitle').textContent = 'Välj butik';
    document.getElementById('storeStepList').style.display = 'block';
    document.getElementById('storeStepOrder').style.display = 'none';
    renderStoreListStep();
  }

  function showStoreOrderStep(storeId) {
    const target = stores.find(function (s) { return s.id === storeId; }) || getActiveStore();
    if (!target) return;
    editingStoreOrderId = target.id;
    document.getElementById('storeModalTitle').textContent = 'Justera butikslayout';
    document.getElementById('storeStepList').style.display = 'none';
    document.getElementById('storeStepOrder').style.display = 'block';
    renderStoreOrderStep();
  }

  function renderStoreListStep() {
    const listEl = document.getElementById('storeCardList');
    if (!listEl) return;

    listEl.innerHTML = stores.map(function (s) {
      const isActive = s.id === activeStoreId;
      const canDelete = stores.length > 1 && s.id !== STANDARD_STORE_ID;
      const subtitle = s.id === STANDARD_STORE_ID
        ? 'Vanligaste butikslayouten'
        : (isActive ? 'Vald butik' : '');
      const deleteBtnHtml = canDelete
        ? '<button type="button" class="store-card-delete-btn" data-delete-store="' + escapeHtml(s.id) + '" title="Ta bort ' + escapeHtml(s.name) + '" aria-label="Ta bort ' + escapeHtml(s.name) + '">' +
            '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
              '<polyline points="3 6 5 6 21 6"/>' +
              '<path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>' +
              '<path d="M10 11v6"/>' +
              '<path d="M14 11v6"/>' +
              '<path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>' +
            '</svg>' +
          '</button>'
        : '';
      return (
        '<li class="store-card-row' + (isActive ? ' is-active' : '') + '">' +
          '<button type="button" class="store-card-main" data-select-store="' + escapeHtml(s.id) + '">' +
            '<span class="store-radio-dot" aria-hidden="true">' + (isActive ? '✓' : '') + '</span>' +
            '<span class="store-card-info">' +
              '<span class="store-card-name">' + escapeHtml(s.name) + '</span>' +
              (subtitle ? '<span class="store-card-sub">' + escapeHtml(subtitle) + '</span>' : '') +
            '</span>' +
          '</button>' +
          '<button type="button" class="store-card-order-btn" data-edit-store-order="' + escapeHtml(s.id) + '" aria-label="Justera layout för ' + escapeHtml(s.name) + '">' +
            '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
              '<line x1="4" y1="6" x2="20" y2="6"/>' +
              '<line x1="4" y1="12" x2="20" y2="12"/>' +
              '<line x1="4" y1="18" x2="20" y2="18"/>' +
              '<circle cx="9" cy="6" r="2" fill="currentColor"/>' +
              '<circle cx="15" cy="12" r="2" fill="currentColor"/>' +
              '<circle cx="11" cy="18" r="2" fill="currentColor"/>' +
            '</svg>' +
            '<span>Layout</span>' +
          '</button>' +
          deleteBtnHtml +
        '</li>'
      );
    }).join('');
  }

  function renderStoreOrderStep() {
    const orderList = document.getElementById('storeOrderList');
    const nameLabel = document.getElementById('editingStoreNameLabel');
    const deleteWrap = document.getElementById('deleteStoreWrap');
    if (!orderList) return;

    const store = stores.find(function (s) { return s.id === editingStoreOrderId; }) || getActiveStore();
    if (!store) return;

    if (nameLabel) {
      nameLabel.textContent = store.name;
    }

    if (deleteWrap) {
      const canDelete = stores.length > 1 && store.id !== STANDARD_STORE_ID;
      deleteWrap.style.display = canDelete ? 'block' : 'none';
    }

    orderList.innerHTML = store.order.map(function (cat, idx) {
      return (
        '<li class="store-order-item">' +
          '<div class="store-order-left">' +
            '<span class="category-icon-badge" ' + getCategoryBadgeStyle(cat) + '>' +
              getCategoryIconSvg(cat) +
            '</span>' +
            '<span style="font-size:0.9rem;font-weight:600;">' + escapeHtml(cat) + '</span>' +
          '</div>' +
          '<div class="store-order-arrows">' +
            '<button type="button" class="icon-mini-btn" data-move-cat="' + idx + '" data-dir="-1" ' + (idx === 0 ? 'disabled' : '') + ' aria-label="Flytta upp">↑</button>' +
            '<button type="button" class="icon-mini-btn" data-move-cat="' + idx + '" data-dir="1" ' + (idx === store.order.length - 1 ? 'disabled' : '') + ' aria-label="Flytta ner">↓</button>' +
          '</div>' +
        '</li>'
      );
    }).join('');
  }

  function getSpeechRecognitionCtor() {
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
  }

  function setVoiceUiState(isListening, statusText) {
    const btn = document.getElementById('voiceInputBtn');
    const bar = document.getElementById('voiceStatusBar');
    const textEl = document.getElementById('voiceStatusText');

    if (btn) {
      btn.classList.toggle('is-listening', Boolean(isListening));
      btn.setAttribute('aria-pressed', isListening ? 'true' : 'false');
      btn.setAttribute('aria-label', isListening ? 'Stoppa röstinmatning' : 'Tala in varor med mikrofon');
      btn.title = isListening ? 'Stoppa röstinmatning' : 'Tala in varor';
    }
    if (bar) {
      bar.style.display = isListening ? 'flex' : 'none';
    }
    if (textEl && statusText) {
      textEl.textContent = statusText;
    }
  }

  function stopVoiceRecognition(forceAbort) {
    if (voiceSafetyTimer) {
      clearTimeout(voiceSafetyTimer);
      voiceSafetyTimer = null;
    }

    const rec = voiceRecognition;
    voiceRecognition = null;
    voiceListening = false;
    voiceHasStarted = false;
    setVoiceUiState(false);

    if (rec) {
      rec.onstart = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        if (forceAbort) {
          rec.abort();
        } else {
          rec.stop();
        }
      } catch (e) {
        try { rec.abort(); } catch (e2) {}
      }
    }
  }

  function startVoiceRecognition(onTranscriptChange) {
    if (document.hidden) return;

    if (voiceListening) {
      stopVoiceRecognition(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      showToast('Din webbläsare saknar stöd för röstinmatning');
      return;
    }

    if (window.isSecureContext === false) {
      showToast('Röstinmatning kräver säker anslutning (HTTPS)');
      return;
    }

    const nameInput = document.getElementById('itemNameInput');
    if (!nameInput) return;

    const rec = new Ctor();
    rec.lang = 'sv-SE';
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    voiceRecognition = rec;
    voiceListening = true;
    voiceHasStarted = false;
    voiceBaseText = nameInput.value.trim();

    setVoiceUiState(true, 'Startar mikrofon...');

    /* Säkerhetstimeout: mikrofonen stängs alltid av efter max 12 sekunder */
    voiceSafetyTimer = setTimeout(function () {
      if (voiceListening) {
        stopVoiceRecognition(true);
        showToast('Mikrofonen stängdes av automatiskt');
      }
    }, VOICE_MAX_LISTEN_MS);

    rec.onstart = function () {
      if (voiceRecognition !== rec) return;
      voiceHasStarted = true;
      setVoiceUiState(true, 'Lyssnar... prata nu');
    };

    rec.onresult = function (event) {
      if (voiceRecognition !== rec || document.hidden) return;
      const pieces = [];
      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        if (res && res[0] && res[0].transcript) {
          pieces.push(res[0].transcript);
        }
      }
      const spoken = pieces.join(' ').replace(/\s+/g, ' ').trim();
      if (!spoken) return;

      nameInput.value = voiceBaseText ? (voiceBaseText + ', ' + spoken) : spoken;
      if (typeof onTranscriptChange === 'function') {
        onTranscriptChange();
      }
    };

    rec.onerror = function (event) {
      if (voiceRecognition !== rec) return;
      const code = event && event.error ? event.error : '';
      stopVoiceRecognition(true);

      if (code === 'not-allowed' || code === 'service-not-allowed') {
        showToast('Mikrofonbehörighet nekad i webbläsaren');
      } else if (code === 'no-speech') {
        showToast('Hörde inget tal – försök igen');
      } else if (code === 'audio-capture') {
        showToast('Ingen mikrofon hittades på enheten');
      } else if (code === 'network') {
        showToast('Kunde inte nå taligenkänningen');
      } else if (code && code !== 'aborted') {
        showToast('Kunde inte starta röstinmatningen');
      }
    };

    rec.onend = function () {
      if (voiceRecognition !== rec) return;
      stopVoiceRecognition(false);
      if (typeof onTranscriptChange === 'function') {
        onTranscriptChange();
      }
    };

    try {
      rec.start();
    } catch (err) {
      stopVoiceRecognition(true);
      showToast('Kunde inte starta mikrofonen');
    }
  }

  function openModal(id) {
    if (voiceListening) {
      stopVoiceRecognition(true);
    }
    const el = document.getElementById(id);
    if (el) el.classList.add('open');
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('open');
  }

  /* Skanningsfunktioner */
  function updateScanModeUI() {
    const tabList = document.getElementById('tabModeList');
    const tabRecipe = document.getElementById('tabModeRecipe');
    const recipeTextBox = document.getElementById('recipeTextBox');

    if (scanMode === 'recipe') {
      tabList.classList.remove('active');
      tabRecipe.classList.add('active');
      recipeTextBox.style.display = 'block';
    } else {
      tabRecipe.classList.remove('active');
      tabList.classList.add('active');
      recipeTextBox.style.display = 'none';
    }
  }

  function resetScanModalState() {
    document.getElementById('scanStepInput').style.display = 'flex';
    document.getElementById('scanStepLoading').style.display = 'none';
    document.getElementById('scanStepPreview').style.display = 'none';
    const errBox = document.getElementById('scanErrorBox');
    errBox.style.display = 'none';
    errBox.textContent = '';
    previewItems = [];
    updateScanModeUI();
  }

  function showScanError(msg) {
    document.getElementById('scanStepInput').style.display = 'flex';
    document.getElementById('scanStepLoading').style.display = 'none';
    document.getElementById('scanStepPreview').style.display = 'none';
    const errBox = document.getElementById('scanErrorBox');
    errBox.textContent = msg;
    errBox.style.display = 'block';
  }

  function compressImageToBase64(file) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onerror = function () { reject(new Error('Kunde inte läsa filen från enheten.')); };
      reader.onload = function (ev) {
        const img = new Image();
        img.onerror = function () { reject(new Error('Ogiltigt bildformat. Välj en vanlig bildfil (JPG/PNG).')); };
        img.onload = function () {
          const maxDim = 1024;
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
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
          resolve(dataUrl.split(',')[1]);
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function parseScannedJsonItems(rawText) {
    const cleaned = String(rawText || '')
      .replace(new RegExp('\x60{3}json', 'gi'), '')
      .replace(new RegExp('\x60{3}', 'g'), '')
      .trim();

    const startIdx = cleaned.indexOf('[');
    const endIdx = cleaned.lastIndexOf(']');
    if (startIdx === -1 || endIdx === -1) {
      throw new Error('AI-svaret innehöll ingen giltig lista.');
    }

    const parsed = JSON.parse(cleaned.slice(startIdx, endIdx + 1));
    if (!Array.isArray(parsed)) {
      throw new Error('Kunde inte tolka varorna i svaret.');
    }

    return parsed
      .map(function (raw) {
        if (!raw || !raw.name) return null;
        const cleanName = applySpellingFix(raw.name);
        if (!cleanName) return null;

        const qty = Math.max(1, Math.min(99, parseInt(raw.quantity, 10) || 1));
        const cleanAmount = sanitizeScannedAmount(raw.amount, qty);
        let category = DEFAULT_CATEGORIES.includes(raw.category)
          ? raw.category
          : classifyCategory(cleanName);

        if (cleanName.toLowerCase().includes('jäst') || cleanName.toLowerCase().includes('juice')) {
          category = 'Mejeri & ost';
        }

        return {
          name: cleanName,
          quantity: qty,
          amount: cleanAmount,
          category: category,
          selected: true
        };
      })
      .filter(Boolean);
  }

  async function callGeminiScan(payload) {
    if (!geminiApiKey) {
      showScanError('Lägg först in din egen Gemini API-nyckel under inställningar (kugghjulet längst ned på sidan).');
      return;
    }

    document.getElementById('scanStepInput').style.display = 'none';
    document.getElementById('scanStepPreview').style.display = 'none';
    document.getElementById('scanStepLoading').style.display = 'block';

    const categoriesList = DEFAULT_CATEGORIES.join(', ');
    const promptText = scanMode === 'recipe'
      ? 'Extrahera alla ingredienser ur receptet. ' +
        'Svara ENDAST med en JSON-array av objekt med fälten "name" (svenska), "quantity" (heltal, oftast 1), ' +
        '"amount" (ENDAST vikt eller volym som "500 g", "2 dl", "1,5 l" – skriv ALDRIG stycketal som "2 st" eller "1 lök" i amount), ' +
        'och "category" (välj exakt en av: ' + categoriesList + '). Lägg alltid jäst och juice under "Mejeri & ost".'
      : 'Extrahera alla varor ur inköpslistan. ' +
        'Svara ENDAST med en JSON-array av objekt med fälten "name" (svenska), "quantity" (heltal, standard 1), ' +
        '"amount" (ENDAST vikt eller volym som "500 g", "1,5 l" – skriv ALDRIG stycketal som "2 st" i amount), ' +
        'och "category" (välj exakt en av: ' + categoriesList + '). Lägg alltid jäst och juice under "Mejeri & ost".';

    const parts = [{ text: promptText }];
    if (payload.base64Image) {
      parts.push({
        inlineData: {
          mimeType: 'image/jpeg',
          data: payload.base64Image
        }
      });
    } else if (payload.recipeText) {
      parts.push({ text: 'Recepttext:\n' + payload.recipeText });
    }

    const models = [
      'gemini-3-flash-preview',
      'gemini-3.5-flash-lite'
    ];

    let lastError = 'Kunde inte kontakta Gemini AI.';

    for (let i = 0; i < models.length; i++) {
      const model = models[i];
      const controller = new AbortController();
      const timeoutId = setTimeout(function () {
        controller.abort();
      }, 25000);

      try {
        const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + encodeURIComponent(geminiApiKey);
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ parts: parts }],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: 'application/json'
            }
          })
        });

        clearTimeout(timeoutId);

        const data = await response.json();
        if (!response.ok) {
          lastError = (data && data.error && data.error.message) ? data.error.message : ('HTTP ' + response.status);
          continue;
        }

        const text = data &&
          data.candidates &&
          data.candidates[0] &&
          data.candidates[0].content &&
          data.candidates[0].content.parts &&
          data.candidates[0].content.parts[0] &&
          data.candidates[0].content.parts[0].text;

        if (!text) {
          lastError = 'Tomt svar från modellen ' + model;
          continue;
        }

        const items = parseScannedJsonItems(text);
        if (items.length === 0) {
          showScanError('Hittade inga tydliga varor i bilden. Prova en skarpare bild eller en annan vinkel.');
          return;
        }

        previewItems = items;
        renderPreviewList();
        return;
      } catch (err) {
        clearTimeout(timeoutId);
        if (err && err.name === 'AbortError') {
          lastError = 'Svaret tog för lång tid (timeout) från ' + model;
        } else {
          lastError = err && err.message ? err.message : String(err);
        }
      }
    }

    showScanError('Kunde inte läsa av med Gemini AI: ' + lastError);
  }

  function renderPreviewList() {
    document.getElementById('scanStepInput').style.display = 'none';
    document.getElementById('scanStepLoading').style.display = 'none';
    document.getElementById('scanStepPreview').style.display = 'block';

    const listEl = document.getElementById('scanPreviewList');
    const countEl = document.getElementById('previewCountLabel');
    const selectedCount = previewItems.filter(function (it) { return it.selected; }).length;
    countEl.textContent = selectedCount + ' av ' + previewItems.length;

    listEl.innerHTML = previewItems.map(function (item, idx) {
      const detail = [
        item.quantity > 1 ? item.quantity + ' st' : '',
        item.amount,
        item.category
      ].filter(Boolean).join(' • ');

      return (
        '<li class="preview-item">' +
          '<input type="checkbox" data-preview-idx="' + idx + '" ' + (item.selected ? 'checked' : '') + ' style="width:20px;height:20px;accent-color:var(--primary);" />' +
          '<div style="flex:1;min-width:0;">' +
            '<div style="font-weight:600;font-size:0.94rem;">' + escapeHtml(item.name) + '</div>' +
            '<div style="font-size:0.8rem;color:var(--text-muted);">' + escapeHtml(detail) + '</div>' +
          '</div>' +
        '</li>'
      );
    }).join('');
  }

  /* Händelselyssnare */
  function bindEvents() {
    const nameInput = document.getElementById('itemNameInput');
    const clearInputBtn = document.getElementById('clearItemInputBtn');
    const subRow = document.getElementById('addSubRow');
    const catSelect = document.getElementById('itemCategorySelect');
    const hint = document.getElementById('autoCategoryHint');
    const multiPreview = document.getElementById('addMultiPreview');

    function updateAddInputPreview() {
      const rawVal = nameInput.value;
      const val = rawVal.trim();

      if (clearInputBtn) {
        clearInputBtn.style.display = rawVal.length > 0 ? 'inline-flex' : 'none';
      }

      if (!val) {
        subRow.style.display = 'none';
        if (multiPreview) {
          multiPreview.style.display = 'none';
          multiPreview.innerHTML = '';
        }
        return;
      }

      subRow.style.display = 'flex';
      const segments = splitMultiItemInput(val);
      const parsedItems = segments
        .map(function (seg) { return parseSmartItemInput(seg); })
        .filter(function (p) { return Boolean(p && p.name); });

      if (catSelect.value === 'auto') {
        if (parsedItems.length > 1) {
          hint.textContent = '→ ' + parsedItems.length + ' varor';
          hint.style.display = 'inline-block';
        } else if (parsedItems.length === 1) {
          const single = parsedItems[0];
          const fixed = applySpellingFix(single.name);
          const parts = [];
          if (single.quantity > 1) parts.push(single.quantity + ' st');
          if (single.amount) parts.push(single.amount);
          parts.push(classifyCategory(fixed));
          hint.textContent = '→ ' + parts.join(' • ');
          hint.style.display = 'inline-block';
        } else {
          hint.style.display = 'none';
        }
      } else {
        hint.style.display = 'none';
      }

      if (multiPreview) {
        if (parsedItems.length > 1) {
          const chipsHtml = parsedItems.map(function (it) {
            const metaParts = [];
            if (it.quantity > 1) metaParts.push(it.quantity + ' st');
            if (it.amount) metaParts.push(it.amount);
            const metaHtml = metaParts.length > 0
              ? '<span class="add-preview-chip-meta">' + escapeHtml(metaParts.join(' · ')) + '</span>'
              : '';
            return '<span class="add-preview-chip">' + metaHtml + '<span>' + escapeHtml(applySpellingFix(it.name)) + '</span></span>';
          }).join('');
          multiPreview.innerHTML = chipsHtml;
          multiPreview.style.display = 'flex';
        } else {
          multiPreview.style.display = 'none';
          multiPreview.innerHTML = '';
        }
      }
    }

    nameInput.addEventListener('input', updateAddInputPreview);
    catSelect.addEventListener('change', updateAddInputPreview);

    const voiceInputBtn = document.getElementById('voiceInputBtn');
    const stopVoiceBtn = document.getElementById('stopVoiceBtn');

    if (voiceInputBtn && getSpeechRecognitionCtor()) {
      voiceInputBtn.style.display = 'inline-flex';
      voiceInputBtn.addEventListener('click', function () {
        startVoiceRecognition(updateAddInputPreview);
      });
    }

    if (stopVoiceBtn) {
      stopVoiceBtn.addEventListener('click', function () {
        stopVoiceRecognition(false);
      });
    }

    if (clearInputBtn) {
      clearInputBtn.addEventListener('click', function () {
        if (voiceListening) {
          stopVoiceRecognition(true);
        }
        nameInput.value = '';
        catSelect.value = 'auto';
        updateAddInputPreview();
        nameInput.focus();
      });
    }

    document.getElementById('addItemForm').addEventListener('submit', function (e) {
      e.preventDefault();
      if (voiceListening) {
        stopVoiceRecognition(true);
      }
      const rawInput = nameInput.value.trim();
      if (!rawInput) return;

      const segments = splitMultiItemInput(rawInput);
      let addedCount = 0;
      segments.forEach(function (seg) {
        const parsed = parseSmartItemInput(seg);
        if (!parsed.name) return;
        addOrReactivateItem(parsed.name, parsed.quantity, parsed.amount, catSelect.value);
        addedCount += 1;
      });
      if (addedCount === 0) return;

      saveState();
      renderShoppingList();
      if (addedCount > 1) {
        showToast('La till ' + addedCount + ' varor');
      }

      nameInput.value = '';
      catSelect.value = 'auto';
      updateAddInputPreview();
      nameInput.focus();
    });

    document.getElementById('activeListContainer').addEventListener('click', function (e) {
      const actionEl = e.target.closest('[data-action]');
      if (!actionEl) return;
      const row = actionEl.closest('[data-item-id]');
      if (!row) return;

      const itemId = row.getAttribute('data-item-id');
      const action = actionEl.getAttribute('data-action');
      const list = getActiveItems();
      const idx = list.findIndex(function (it) { return it.id === itemId; });
      if (idx === -1) return;

      if (action === 'toggle') {
        list[idx].checked = true;
        const remainingAfter = list.filter(function (it) { return !it.checked; }).length;
        saveState();
        renderShoppingList();
        if (remainingAfter === 0) {
          disableWakeLock('completed');
          Mascot.triggerCelebration();
        } else {
          playPopSound();
        }
      } else if (action === 'qty-modal') {
        openQtyWheelModal(list[idx]);
      } else if (action === 'edit') {
        const item = list[idx];
        editingItemId = item.id;
        document.getElementById('editItemNameInput').value = item.name;
        const editCatSelect = document.getElementById('editItemCategorySelect');
        editCatSelect.innerHTML = DEFAULT_CATEGORIES.map(function (c) {
          return '<option value="' + escapeHtml(c) + '"' + (c === item.category ? ' selected' : '') + '>' + escapeHtml(c) + '</option>';
        }).join('');
        openModal('editItemModal');
      }
    });

    /* Dra-och-släpp för att flytta en vara direkt till en annan avdelning (mobil + dator) */
    function clearDropHighlights() {
      document.querySelectorAll('.is-drop-target').forEach(function (el) {
        el.classList.remove('is-drop-target');
      });
    }

    function appendEmptyCategoryDropTray() {
      const container = document.getElementById('activeListContainer');
      if (!container) return null;

      const renderedCats = new Set();
      container.querySelectorAll('.section-card[data-drop-category]').forEach(function (sec) {
        renderedCats.add(sec.getAttribute('data-drop-category'));
      });

      const store = getActiveStore();
      const order = store ? store.order : DEFAULT_CATEGORIES;
      const emptyCats = order
        .filter(function (cat) { return !renderedCats.has(cat); })
        .sort(function (a, b) { return a.localeCompare(b, 'sv'); });
      if (emptyCats.length === 0) return null;

      const tray = document.createElement('div');
      tray.id = 'emptyCategoryDropTray';
      tray.className = 'empty-drop-tray';
      tray.innerHTML =
        '<div class="empty-drop-tray-title">Övriga avdelningar (släpp här)</div>' +
        '<div class="empty-drop-grid">' +
          emptyCats.map(function (cat) {
            return (
              '<div class="empty-drop-chip" data-drop-category="' + escapeHtml(cat) + '">' +
                '<span class="category-icon-badge" style="width:24px;height:24px;border-radius:7px;" ' + getCategoryBadgeStyle(cat).replace('style="', 'data-keep="') + '>' +
                  getCategoryIconSvg(cat) +
                '</span>' +
                '<span>' + escapeHtml(cat) + '</span>' +
              '</div>'
            );
          }).join('') +
        '</div>';

      /* Applicera avdelningsfärgerna på de små ikonbrickorna i släppfältet */
      tray.querySelectorAll('.empty-drop-chip').forEach(function (chip) {
        const cat = chip.getAttribute('data-drop-category');
        const theme = getCategoryBadgeTheme(cat);
        const badge = chip.querySelector('.category-icon-badge');
        if (badge) {
          badge.style.background = theme.bg;
          badge.style.borderColor = theme.border;
          badge.style.color = theme.color;
        }
      });

      container.appendChild(tray);
      return tray;
    }

    function updateDragTargetAtPoint(clientX, clientY) {
      if (!activeDragState) return;
      clearDropHighlights();
      activeDragState.targetCategory = null;

      const hitEl = document.elementFromPoint(clientX, clientY);
      const dropZone = hitEl ? hitEl.closest('[data-drop-category]') : null;
      if (!dropZone) return;

      const targetCat = dropZone.getAttribute('data-drop-category');
      if (targetCat && targetCat !== activeDragState.sourceCategory) {
        dropZone.classList.add('is-drop-target');
        activeDragState.targetCategory = targetCat;
      }
    }

    function runDragAutoScroll() {
      if (!activeDragState) return;
      const y = activeDragState.lastY;
      const edge = 76;
      let delta = 0;

      if (y < edge) {
        delta = -Math.ceil(((edge - y) / edge) * 14);
      } else if (y > window.innerHeight - edge) {
        delta = Math.ceil(((y - (window.innerHeight - edge)) / edge) * 14);
      }

      if (delta !== 0) {
        window.scrollBy(0, delta);
        updateDragTargetAtPoint(activeDragState.lastX, activeDragState.lastY);
      }

      activeDragState.autoScrollRaf = requestAnimationFrame(runDragAutoScroll);
    }

    function finishItemDrag(shouldCommit) {
      if (!activeDragState) return;
      const state = activeDragState;
      activeDragState = null;

      if (state.autoScrollRaf) {
        cancelAnimationFrame(state.autoScrollRaf);
      }

      window.removeEventListener('pointermove', onItemDragMove);
      window.removeEventListener('pointerup', onItemDragEnd);
      window.removeEventListener('pointercancel', onItemDragCancel);

      document.body.classList.remove('is-drag-active');
      clearDropHighlights();

      if (state.rowEl) state.rowEl.classList.remove('is-dragging');
      if (state.ghostEl && state.ghostEl.parentNode) {
        state.ghostEl.parentNode.removeChild(state.ghostEl);
      }
      if (state.trayEl && state.trayEl.parentNode) {
        state.trayEl.parentNode.removeChild(state.trayEl);
      }

      if (shouldCommit && state.targetCategory && state.targetCategory !== state.sourceCategory) {
        const list = getActiveItems();
        const item = list.find(function (it) { return it.id === state.itemId; });
        if (item && DEFAULT_CATEGORIES.includes(state.targetCategory)) {
          item.category = state.targetCategory;
          saveState();
          renderShoppingList();
          playPopSound();
          showToast('Flyttade "' + item.name + '" till ' + state.targetCategory);
        }
      }
    }

    function onItemDragMove(e) {
      if (!activeDragState || e.pointerId !== activeDragState.pointerId) return;
      e.preventDefault();
      activeDragState.lastX = e.clientX;
      activeDragState.lastY = e.clientY;

      const gx = Math.max(12, Math.min(window.innerWidth - 180, e.clientX - activeDragState.offsetX));
      const gy = e.clientY - 26;
      activeDragState.ghostEl.style.transform = 'translate3d(' + gx + 'px, ' + gy + 'px, 0)';

      updateDragTargetAtPoint(e.clientX, e.clientY);
    }

    function onItemDragEnd(e) {
      if (!activeDragState || e.pointerId !== activeDragState.pointerId) return;
      finishItemDrag(true);
    }

    function onItemDragCancel(e) {
      if (!activeDragState || e.pointerId !== activeDragState.pointerId) return;
      finishItemDrag(false);
    }

    document.getElementById('activeListContainer').addEventListener('pointerdown', function (e) {
      if (e.button && e.button !== 0) return;
      const handle = e.target.closest('[data-action="drag-handle"]');
      if (!handle) return;

      const rowEl = handle.closest('.item-row[data-item-id]');
      const sectionEl = handle.closest('.section-card[data-drop-category]');
      if (!rowEl || !sectionEl) return;

      const itemId = rowEl.getAttribute('data-item-id');
      const sourceCategory = sectionEl.getAttribute('data-drop-category');
      const item = getActiveItems().find(function (it) { return it.id === itemId; });
      if (!item) return;

      e.preventDefault();

      const ghostEl = document.createElement('div');
      ghostEl.className = 'drag-ghost';
      ghostEl.innerHTML =
        '<span style="padding:2px 8px;border-radius:7px;background:var(--primary-soft);color:var(--primary);font-size:0.8rem;">' +
          escapeHtml(formatQtyBadge(item.quantity)) +
        '</span>' +
        '<span>' + escapeHtml(item.name) + '</span>' +
        (item.amount ? '<span class="item-amount-pill">' + escapeHtml(item.amount) + '</span>' : '');
      document.body.appendChild(ghostEl);

      const offsetX = Math.min(ghostEl.offsetWidth / 2, 120);
      const gx = Math.max(12, Math.min(window.innerWidth - 180, e.clientX - offsetX));
      const gy = e.clientY - 26;
      ghostEl.style.transform = 'translate3d(' + gx + 'px, ' + gy + 'px, 0)';

      rowEl.classList.add('is-dragging');
      document.body.classList.add('is-drag-active');
      const trayEl = appendEmptyCategoryDropTray();

      if (navigator.vibrate) {
        try { navigator.vibrate(15); } catch (err) {}
      }

      activeDragState = {
        itemId: itemId,
        sourceCategory: sourceCategory,
        targetCategory: null,
        pointerId: e.pointerId,
        rowEl: rowEl,
        ghostEl: ghostEl,
        trayEl: trayEl,
        offsetX: offsetX,
        lastX: e.clientX,
        lastY: e.clientY,
        autoScrollRaf: null
      };

      window.addEventListener('pointermove', onItemDragMove, { passive: false });
      window.addEventListener('pointerup', onItemDragEnd);
      window.addEventListener('pointercancel', onItemDragCancel);
      activeDragState.autoScrollRaf = requestAnimationFrame(runDragAutoScroll);
    });

    document.getElementById('qtyDecBtn').addEventListener('click', function () {
      qtyModalValue = Math.max(1, qtyModalValue - 1);
      updateQtyModalVisuals(true);
    });

    document.getElementById('qtyIncBtn').addEventListener('click', function () {
      qtyModalValue = Math.min(30, qtyModalValue + 1);
      updateQtyModalVisuals(true);
    });

    document.getElementById('qtyModalAmountInput').addEventListener('input', function () {
      qtyModalAmount = this.value.trim();
      updateQtyModalVisuals(false);
    });

    document.getElementById('quickAmountPills').addEventListener('click', function (e) {
      const pill = e.target.closest('[data-quick-amt]');
      if (!pill) return;
      qtyModalAmount = pill.getAttribute('data-quick-amt');
      document.getElementById('qtyModalAmountInput').value = qtyModalAmount;
      updateQtyModalVisuals(false);
    });

    document.getElementById('saveQtyWheelBtn').addEventListener('click', function () {
      if (!qtyModalItemId) return;
      const list = getActiveItems();
      const item = list.find(function (it) { return it.id === qtyModalItemId; });
      if (item) {
        item.quantity = qtyModalValue;
        item.amount = document.getElementById('qtyModalAmountInput').value.trim();
      }
      qtyModalItemId = null;
      saveState();
      renderShoppingList();
      closeModal('qtyWheelModal');
    });

    document.getElementById('saveEditingItemBtn').addEventListener('click', function () {
      if (!editingItemId) return;
      const list = getActiveItems();
      const item = list.find(function (it) { return it.id === editingItemId; });
      if (item) {
        const newName = applySpellingFix(document.getElementById('editItemNameInput').value);
        if (newName) item.name = newName;
        const chosenCat = document.getElementById('editItemCategorySelect').value;
        item.category = chosenCat;
      }
      editingItemId = null;
      saveState();
      renderShoppingList();
      closeModal('editItemModal');
      showToast('Varan uppdaterades');
    });

    document.getElementById('editItemNameInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        document.getElementById('saveEditingItemBtn').click();
      }
    });

    document.getElementById('deleteEditingItemBtn').addEventListener('click', function () {
      if (!editingItemId) return;
      itemsByList[activeListId] = getActiveItems().filter(function (it) { return it.id !== editingItemId; });
      editingItemId = null;
      saveState();
      renderShoppingList();
      closeModal('editItemModal');
      showToast('Varan togs bort');
    });

    document.getElementById('toggleCheckedBtn').addEventListener('click', function () {
      checkedExpanded = !checkedExpanded;
      renderShoppingList();
    });

    document.getElementById('clearCheckedBtn').addEventListener('click', function () {
      itemsByList[activeListId] = getActiveItems().filter(function (it) { return !it.checked; });
      saveState();
      renderShoppingList();
      showToast('Avbockade varor rensades');
    });

    document.getElementById('checkedList').addEventListener('click', function (e) {
      const actionEl = e.target.closest('[data-action]');
      if (!actionEl) return;
      const row = actionEl.closest('[data-item-id]');
      if (!row) return;

      const itemId = row.getAttribute('data-item-id');
      const action = actionEl.getAttribute('data-action');
      const list = getActiveItems();
      const idx = list.findIndex(function (it) { return it.id === itemId; });
      if (idx === -1) return;

      if (action === 'toggle') {
        list[idx].checked = false;
      } else if (action === 'delete') {
        list.splice(idx, 1);
      }

      saveState();
      renderShoppingList();
    });

    document.getElementById('listBar').addEventListener('click', function (e) {
      if (suppressNextListTabClick) {
        suppressNextListTabClick = false;
        return;
      }

      const removeTrigger = e.target.closest('[data-delete-list-id]');
      if (removeTrigger && lists.length > 1) {
        e.stopPropagation();
        const targetId = removeTrigger.getAttribute('data-delete-list-id');
        const targetList = lists.find(function (l) { return l.id === targetId; });
        if (!targetList) return;
        const itemCount = (itemsByList[targetId] || []).length;
        if (itemCount === 0) {
          deleteListById(targetId);
        } else {
          pendingDeleteListId = targetId;
          const msgEl = document.getElementById('deleteListModalMessage');
          if (msgEl) {
            msgEl.textContent = 'Vill du ta bort "' + targetList.name + '" (' + itemCount + ' ' + (itemCount === 1 ? 'vara' : 'varor') + ')?';
          }
          openModal('deleteListModal');
        }
        return;
      }

      const tab = e.target.closest('[data-list-id]');
      if (tab) {
        activeListId = tab.getAttribute('data-list-id');
        checkedExpanded = false;
        saveState();
        renderListTabs();
        renderShoppingList();
        return;
      }

      if (e.target.closest('#openNewListBtn')) {
        document.getElementById('newListNameInput').value = '';
        openModal('newListModal');
        setTimeout(function () { document.getElementById('newListNameInput').focus(); }, 60);
        return;
      }
    });

    /* Långtryck (hålla in) på en listflik för att byta namn på matlistan */
    let listLongPressTimer = null;
    let listLongPressStartX = 0;
    let listLongPressStartY = 0;
    let suppressNextListTabClick = false;
    const listBarEl = document.getElementById('listBar');

    function cancelListLongPress() {
      if (listLongPressTimer) {
        clearTimeout(listLongPressTimer);
        listLongPressTimer = null;
      }
    }

    function openRenameListModal(listId) {
      const targetList = lists.find(function (l) { return l.id === listId; });
      if (!targetList) return;
      renamingListId = targetList.id;
      const input = document.getElementById('renameListNameInput');
      input.value = targetList.name;
      openModal('renameListModal');
      setTimeout(function () {
        input.focus();
        input.select();
      }, 60);
    }

    function saveRenamedList() {
      if (!renamingListId) return;
      const input = document.getElementById('renameListNameInput');
      const newName = input.value.trim();
      if (!newName) return;
      const targetList = lists.find(function (l) { return l.id === renamingListId; });
      if (targetList) {
        targetList.name = newName;
        saveState();
        renderListTabs();
        showToast('Listan bytte namn till "' + newName + '"');
      }
      renamingListId = null;
      closeModal('renameListModal');
    }

    listBarEl.addEventListener('pointerdown', function (e) {
      if (e.button && e.button !== 0) return;
      if (e.target.closest('[data-delete-list-id]')) return;
      const tab = e.target.closest('[data-list-id]');
      if (!tab) return;

      const targetId = tab.getAttribute('data-list-id');
      listLongPressStartX = e.clientX;
      listLongPressStartY = e.clientY;
      cancelListLongPress();

      listLongPressTimer = setTimeout(function () {
        listLongPressTimer = null;
        suppressNextListTabClick = true;
        if (navigator.vibrate) {
          try { navigator.vibrate(25); } catch (err) {}
        }
        openRenameListModal(targetId);
      }, 500);
    });

    listBarEl.addEventListener('pointermove', function (e) {
      if (!listLongPressTimer) return;
      const dx = Math.abs(e.clientX - listLongPressStartX);
      const dy = Math.abs(e.clientY - listLongPressStartY);
      if (dx > 10 || dy > 10) {
        cancelListLongPress();
      }
    });

    listBarEl.addEventListener('pointerup', cancelListLongPress);
    listBarEl.addEventListener('pointercancel', cancelListLongPress);
    listBarEl.addEventListener('pointerleave', cancelListLongPress);

    listBarEl.addEventListener('contextmenu', function (e) {
      if (e.target.closest('[data-list-id]')) {
        e.preventDefault();
      }
    });

    document.getElementById('saveRenameListBtn').addEventListener('click', saveRenamedList);
    document.getElementById('renameListNameInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        saveRenamedList();
      }
    });

    document.getElementById('confirmDeleteListBtn').addEventListener('click', function () {
      if (!pendingDeleteListId) return;
      const idToRemove = pendingDeleteListId;
      pendingDeleteListId = null;
      closeModal('deleteListModal');
      deleteListById(idToRemove);
    });

    document.getElementById('createListConfirmBtn').addEventListener('click', function () {
      const input = document.getElementById('newListNameInput');
      const name = input.value.trim();
      if (!name) return;
      const newId = generateId();
      lists.push({ id: newId, name: name });
      itemsByList[newId] = [];
      activeListId = newId;
      closeModal('newListModal');
      saveState();
      renderListTabs();
      renderShoppingList();
    });

    document.getElementById('newListNameInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        document.getElementById('createListConfirmBtn').click();
      }
    });

    document.getElementById('openStoreBtn').addEventListener('click', function () {
      showStoreListStep();
      openModal('storeModal');
    });

    Share.bindEvents({
      getActiveList: function () {
        return lists.find(function (l) { return l.id === activeListId; }) || null;
      },
      getActiveStore: getActiveStore,
      getActiveItems: getActiveItems,
      createListWithItems: function (newName, selectedItems) {
        const newId = generateId();
        lists.push({ id: newId, name: newName });
        itemsByList[newId] = selectedItems.map(function (it) {
          return normalizeItem({
            name: it.name,
            quantity: it.quantity,
            amount: it.amount,
            category: it.category,
            checked: false
          });
        });
        activeListId = newId;
        checkedExpanded = false;
        saveState();
        renderListTabs();
        renderShoppingList();
      },
      addItemsToActiveList: function (selectedItems) {
        selectedItems.forEach(function (it) {
          addOrReactivateItem(it.name, it.quantity, it.amount, it.category);
        });
        saveState();
        renderShoppingList();
      },
      openModal: openModal,
      closeModal: closeModal,
      showToast: showToast,
      playPopSound: playPopSound,
      applySpellingFix: applySpellingFix,
      parseSmartItemInput: parseSmartItemInput,
      classifyCategory: classifyCategory,
      escapeHtml: escapeHtml
    });

    /* Modal: Butik & gångordning */
    document.getElementById('storeCardList').addEventListener('click', function (e) {
      const deleteBtn = e.target.closest('[data-delete-store]');
      if (deleteBtn) {
        const storeId = deleteBtn.getAttribute('data-delete-store');
        if (stores.length <= 1 || storeId === STANDARD_STORE_ID) return;
        const target = stores.find(function (s) { return s.id === storeId; });
        stores = stores.filter(function (s) { return s.id !== storeId; });
        if (activeStoreId === storeId) {
          activeStoreId = stores[0].id;
        }
        saveState();
        renderStoreListStep();
        renderShoppingList();
        if (target) showToast('Butiken ”' + target.name + '” togs bort');
        return;
      }

      const orderBtn = e.target.closest('[data-edit-store-order]');
      if (orderBtn) {
        showStoreOrderStep(orderBtn.getAttribute('data-edit-store-order'));
        return;
      }

      const selectBtn = e.target.closest('[data-select-store]');
      if (selectBtn) {
        const storeId = selectBtn.getAttribute('data-select-store');
        const target = stores.find(function (s) { return s.id === storeId; });
        if (!target) return;
        activeStoreId = target.id;
        saveState();
        renderShoppingList();
        closeModal('storeModal');
        showToast('Valde butik: ' + target.name);
      }
    });

    document.getElementById('addStoreBtn').addEventListener('click', function () {
      const input = document.getElementById('newStoreNameInput');
      const name = input.value.trim();
      if (!name) return;
      const newStore = {
        id: generateId(),
        name: name,
        defaultOrder: DEFAULT_CATEGORIES.slice(),
        order: DEFAULT_CATEGORIES.slice()
      };
      stores.push(newStore);
      activeStoreId = newStore.id;
      input.value = '';
      saveState();
      renderStoreListStep();
      renderShoppingList();
      showToast('La till butiken ”' + name + '”');
    });

    document.getElementById('newStoreNameInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        document.getElementById('addStoreBtn').click();
      }
    });

    document.getElementById('storeOrderBackBtn').addEventListener('click', function () {
      showStoreListStep();
    });

    document.getElementById('saveStoreOrderBtn').addEventListener('click', function () {
      saveState();
      renderShoppingList();
      showToast('Butikslayout sparad');
      showStoreListStep();
    });

    document.getElementById('storeOrderList').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-move-cat]');
      if (!btn) return;
      const idx = parseInt(btn.getAttribute('data-move-cat'), 10);
      const dir = parseInt(btn.getAttribute('data-dir'), 10);
      const store = stores.find(function (s) { return s.id === editingStoreOrderId; });
      if (!store) return;
      const nextIdx = idx + dir;
      if (nextIdx < 0 || nextIdx >= store.order.length) return;
      const tmp = store.order[idx];
      store.order[idx] = store.order[nextIdx];
      store.order[nextIdx] = tmp;
      saveState();
      renderStoreOrderStep();
      renderShoppingList();
    });

    document.getElementById('deleteStoreBtn').addEventListener('click', function () {
      if (stores.length <= 1 || editingStoreOrderId === STANDARD_STORE_ID) return;
      const target = stores.find(function (s) { return s.id === editingStoreOrderId; });
      stores = stores.filter(function (s) { return s.id !== editingStoreOrderId; });
      if (activeStoreId === editingStoreOrderId) {
        activeStoreId = stores[0].id;
      }
      saveState();
      renderShoppingList();
      showStoreListStep();
      if (target) showToast('Butiken ”' + target.name + '” togs bort');
    });

    /* Modal: Skanna lista eller recept */
    document.getElementById('openScanBtn').addEventListener('click', function () {
      resetScanModalState();
      openModal('scanModal');
    });

    document.getElementById('tabModeList').addEventListener('click', function () {
      scanMode = 'list';
      updateScanModeUI();
    });

    document.getElementById('tabModeRecipe').addEventListener('click', function () {
      scanMode = 'recipe';
      updateScanModeUI();
    });

    document.getElementById('triggerCameraBtn').addEventListener('click', function () {
      const inp = document.getElementById('scanCameraInput');
      if (!inp) return;
      inp.value = '';
      inp.click();
    });

    document.getElementById('triggerGalleryBtn').addEventListener('click', function () {
      const inp = document.getElementById('scanGalleryInput');
      if (!inp) return;
      inp.value = '';
      inp.click();
    });

    function handleScanImageInputChange(e) {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      compressImageToBase64(file)
        .then(function (base64) {
          return callGeminiScan({ base64Image: base64 });
        })
        .catch(function (err) {
          showScanError(err && err.message ? err.message : 'Kunde inte läsa bilden.');
        });
    }

    document.getElementById('scanCameraInput').addEventListener('change', handleScanImageInputChange);
    document.getElementById('scanGalleryInput').addEventListener('change', handleScanImageInputChange);

    document.getElementById('analyzeRecipeTextBtn').addEventListener('click', function () {
      const text = document.getElementById('recipePasteTextarea').value.trim();
      if (!text) {
        showScanError('Klistra in recepttext först.');
        return;
      }
      callGeminiScan({ recipeText: text });
    });

    document.getElementById('scanPreviewList').addEventListener('change', function (e) {
      const idxStr = e.target.getAttribute('data-preview-idx');
      if (idxStr === null) return;
      const idx = parseInt(idxStr, 10);
      if (previewItems[idx]) {
        previewItems[idx].selected = e.target.checked;
        renderPreviewList();
      }
    });

    document.getElementById('scanBackBtn').addEventListener('click', function () {
      resetScanModalState();
    });

    document.getElementById('confirmScannedBtn').addEventListener('click', function () {
      const selected = previewItems.filter(function (it) { return it.selected; });
      if (selected.length === 0) {
        showToast('Välj minst en vara att lägga till');
        return;
      }
      selected.forEach(function (it) {
        addOrReactivateItem(it.name, it.quantity, it.amount, it.category);
      });
      saveState();
      renderShoppingList();
      closeModal('scanModal');
      showToast('La till ' + selected.length + ' ' + (selected.length === 1 ? 'vara' : 'varor') + ' i listan');
    });

    /* Sidfot & Inställningar */
    document.getElementById('toggleSoundBtn').addEventListener('click', function () {
      soundEnabled = !soundEnabled;
      try {
        localStorage.setItem(STORAGE_KEYS.SOUND, String(soundEnabled));
      } catch (err) {}
      renderShoppingList();
      if (soundEnabled) {
        playPopSound();
        showToast('Avbockningsljud: På');
      } else {
        showToast('Avbockningsljud: Av');
      }
    });



    const toggleWakeLockBtnEl = document.getElementById('toggleWakeLockBtn');
    if (toggleWakeLockBtnEl) {
      toggleWakeLockBtnEl.addEventListener('click', function () {
        if (wakeLockActive) {
          disableWakeLock('manual');
        } else {
          enableWakeLock();
        }
      });
    }

    const disableWakeLockBannerBtnEl = document.getElementById('disableWakeLockBannerBtn');
    if (disableWakeLockBannerBtnEl) {
      disableWakeLockBannerBtnEl.addEventListener('click', function () {
        disableWakeLock('manual');
      });
    }

    /* Återställ 3-minuterstimern vid aktivitet medan läget är på */
    ['pointerdown', 'keydown', 'scroll'].forEach(function (evtName) {
      window.addEventListener(evtName, resetWakeLockInactivityTimer, { passive: true });
    });

    /* Stäng av direkt om användaren lämnar appen/fliken eller låser skärmen */
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        if (wakeLockActive) {
          disableWakeLock('hidden');
        }
        if (voiceListening) {
          stopVoiceRecognition(true);
        }
      }
    });

    window.addEventListener('pagehide', function () {
      if (voiceListening) {
        stopVoiceRecognition(true);
      }
    });

    window.addEventListener('beforeunload', function () {
      if (voiceListening) {
        stopVoiceRecognition(true);
      }
    });

    window.addEventListener('blur', function () {
      /* Avbryt direkt vid fönsterbyte om mikrofonen redan är aktiv (utan att avbryta webbläsarens behörighetsruta) */
      if (voiceListening && voiceHasStarted) {
        stopVoiceRecognition(true);
      }
    });

    const toggleThemeBtnEl = document.getElementById('toggleThemeBtn');
    if (toggleThemeBtnEl) {
      toggleThemeBtnEl.addEventListener('click', function () {
        const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
        applyTheme(nextTheme, true, true);
        renderShoppingList();
        const storeStepOrder = document.getElementById('storeStepOrder');
        if (storeStepOrder && storeStepOrder.style.display !== 'none') {
          renderStoreOrderStep();
        }
        showToast(nextTheme === 'dark' ? 'Mörkt läge aktiverat' : 'Ljust läge aktiverat');
      });
    }

    if (window.matchMedia) {
      const darkMediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const handleSystemThemeChange = function (e) {
        try {
          if (localStorage.getItem(STORAGE_KEYS.THEME)) return;
        } catch (err) {}
        applyTheme(e.matches ? 'dark' : 'light', false, true);
        renderShoppingList();
      };
      if (darkMediaQuery.addEventListener) {
        darkMediaQuery.addEventListener('change', handleSystemThemeChange);
      } else if (darkMediaQuery.addListener) {
        darkMediaQuery.addListener(handleSystemThemeChange);
      }
    }

    function resetWakeLockUnlockUI() {
      versionTapCount = 0;
      lastVersionTapAt = 0;
      const unlockBox = document.getElementById('wakeLockUnlockBox');
      const pinInput = document.getElementById('wakeLockPinInput');
      const pinErr = document.getElementById('wakeLockPinError');
      if (unlockBox) unlockBox.style.display = 'none';
      if (pinInput) pinInput.value = '';
      if (pinErr) {
        pinErr.style.display = 'none';
        pinErr.textContent = '';
      }
    }

    document.getElementById('openSettingsBtn').addEventListener('click', function () {
      document.getElementById('apiKeyInput').value = geminiApiKey;
      resetWakeLockUnlockUI();
      updateWakeLockUI();
      openModal('keyModal');
    });

    const appVersionTapEl = document.getElementById('appVersionTapTarget');
    if (appVersionTapEl) {
      appVersionTapEl.addEventListener('click', function () {
        const now = Date.now();
        if (now - lastVersionTapAt > 2500) {
          versionTapCount = 0;
        }
        lastVersionTapAt = now;
        versionTapCount += 1;

        if (versionTapCount >= 5) {
          versionTapCount = 0;
          if (wakeLockUnlocked) {
            showToast('Skärmlåsfunktionen är redan upplåst på den här enheten');
            return;
          }
          const unlockBox = document.getElementById('wakeLockUnlockBox');
          const pinInput = document.getElementById('wakeLockPinInput');
          const pinErr = document.getElementById('wakeLockPinError');
          if (pinErr) {
            pinErr.style.display = 'none';
            pinErr.textContent = '';
          }
          if (unlockBox) unlockBox.style.display = 'block';
          if (pinInput) {
            pinInput.value = '';
            setTimeout(function () { pinInput.focus(); }, 40);
          }
        }
      });
    }

    async function handleWakeLockPinSubmit() {
      const pinInput = document.getElementById('wakeLockPinInput');
      const pinErr = document.getElementById('wakeLockPinError');
      if (!pinInput) return;

      const isValid = await verifyWakeLockPin(pinInput.value);
      if (!isValid) {
        pinInput.value = '';
        if (pinErr) {
          pinErr.textContent = 'Fel kod';
          pinErr.style.display = 'block';
        }
        pinInput.focus();
        return;
      }

      wakeLockUnlocked = true;
      try {
        localStorage.setItem(STORAGE_KEYS.WAKE_LOCK_UNLOCKED, 'true');
      } catch (err) {}
      resetWakeLockUnlockUI();
      updateWakeLockUI();
      playPopSound();
      showToast('Skärmlåsfunktionen upplåst på den här enheten');
    }

    const pinSubmitBtnEl = document.getElementById('wakeLockPinSubmitBtn');
    if (pinSubmitBtnEl) {
      pinSubmitBtnEl.addEventListener('click', handleWakeLockPinSubmit);
    }

    const pinInputEl = document.getElementById('wakeLockPinInput');
    if (pinInputEl) {
      pinInputEl.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleWakeLockPinSubmit();
        }
      });
    }

    const lockFeatureBtnEl = document.getElementById('lockWakeLockFeatureBtn');
    if (lockFeatureBtnEl) {
      lockFeatureBtnEl.addEventListener('click', function () {
        disableWakeLock('hidden');
        wakeLockUnlocked = false;
        try {
          localStorage.removeItem(STORAGE_KEYS.WAKE_LOCK_UNLOCKED);
        } catch (err) {}
        resetWakeLockUnlockUI();
        updateWakeLockUI();
        showToast('Skärmlåsfunktionen doldes på den här enheten');
      });
    }

    document.getElementById('saveApiKeyBtn').addEventListener('click', function () {
      geminiApiKey = document.getElementById('apiKeyInput').value.trim();
      try {
        if (geminiApiKey) {
          localStorage.setItem(STORAGE_KEYS.API_KEY, geminiApiKey);
        } else {
          localStorage.removeItem(STORAGE_KEYS.API_KEY);
        }
      } catch (err) {}
      renderShoppingList();
      closeModal('keyModal');
      showToast(geminiApiKey ? 'API-nyckel sparad lokalt' : 'API-nyckel rensad');
    });

    document.getElementById('removeApiKeyBtn').addEventListener('click', function () {
      geminiApiKey = '';
      document.getElementById('apiKeyInput').value = '';
      try {
        localStorage.removeItem(STORAGE_KEYS.API_KEY);
      } catch (err) {}
      renderShoppingList();
      showToast('API-nyckel borttagen');
    });

    document.getElementById('forceReloadAppBtn').addEventListener('click', function () {
      const base = window.location.href.split('?')[0].split('#')[0];
      window.location.href = base + '?v=' + Date.now();
    });

    /* Generell stängning av modaler (kryssknappar, bakgrundsklick och Escape) */
    document.querySelectorAll('[data-close-modal]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const modalId = btn.getAttribute('data-close-modal');
        if (modalId === 'shareModal') Share.stopQrCameraScan();
        closeModal(modalId);
      });
    });

    document.querySelectorAll('.modal-backdrop').forEach(function (backdrop) {
      backdrop.addEventListener('click', function (e) {
        if (e.target !== backdrop) return;
        if (backdrop.id === 'shareModal') Share.stopQrCameraScan();
        if (backdrop.id === 'importListModal') {
          Share.clearPendingImport();
        }
        backdrop.classList.remove('open');
      });
    });

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      Mascot.closeCelebration();
      document.querySelectorAll('.modal-backdrop.open').forEach(function (backdrop) {
        if (backdrop.id === 'shareModal') Share.stopQrCameraScan();
        if (backdrop.id === 'importListModal') {
          Share.clearPendingImport();
        }
        backdrop.classList.remove('open');
      });
    });

    const celebrationOverlayEl = document.getElementById('celebrationOverlay');
    if (celebrationOverlayEl) {
      celebrationOverlayEl.addEventListener('click', Mascot.closeCelebration);
    }

    window.addEventListener('hashchange', function () {
      Share.checkUrlForSharedList();
    });

    Share.checkUrlForSharedList();
  }

  /* Starta appen */
  loadState();
  applyTheme(currentTheme, false, false);
  Mascot.init({
    playCelebrationSound: playCelebrationSound
  });
  populateCategoryDropdown();
  initSingleQtyWheel();
  renderListTabs();
  renderShoppingList();
  bindEvents();
})();
