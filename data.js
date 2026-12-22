(function () {
  'use strict';

  window.Matlistan = window.Matlistan || {};

  const STORAGE_KEYS = {
    ITEMS: 'matlista_items_v1',
    LISTS: 'matlista_lists_v1',
    ACTIVE_LIST: 'matlista_active_list_v1',
    STORES: 'matlista_stores_v1',
    ACTIVE_STORE: 'matlista_active_store_v1',
    API_KEY: 'matlista_gemini_api_key_v1',
    SOUND: 'matlista_sound_enabled_v1',
    THEME: 'matlista_theme_v1',
    WAKE_LOCK_UNLOCKED: 'matlista_wakelock_unlocked_v1'
  };

  const DEFAULT_CATEGORIES = [
    'Frukt & grönt',
    'Blommor',
    'Bröd & bageri',
    'Chark, kött & fisk',
    'Mejeri & ost',
    'Torrvaror & skafferi',
    'Kryddor, såser & oljor',
    'Frysvaror',
    'Dryck',
    'Snacks & godis',
    'Hygien, städ & övrigt'
  ];

  /* Ikoner för respektive avdelning */
  const CATEGORY_ICONS = {
    'Frukt & grönt':
      '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M12 6c1.5-2.5 4.5-3 6-2-0.5 2.5-2.5 4-5 4"/>' +
        '<path d="M12 8c-3.5 0-6.5 2.5-6.5 6.5 0 4 2.8 7 5.5 7 1 0 1.5-.4 2-.4s1 .4 2 .4c2.7 0 5.5-3 5.5-7 0-4-3-6.5-6.5-6.5z"/>' +
      '</svg>',
    'Blommor':
      '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<circle cx="12" cy="10" r="2.2"/>' +
        '<path d="M12 7.8C12 5 9.8 3.5 8.5 5c-1.3 1.5.5 4 3.5 5"/>' +
        '<path d="M12 7.8C12 5 14.2 3.5 15.5 5c1.3 1.5-.5 4-3.5 5"/>' +
        '<path d="M9.8 10C7 10 5.5 12.2 7 13.5c1.5 1.3 4-.5 5-3.5"/>' +
        '<path d="M14.2 10c2.8 0 4.3 2.2 2.8 3.5-1.5 1.3-4-.5-5-3.5"/>' +
        '<path d="M12 12.2V21"/>' +
        '<path d="M12 17c-2 0-3.5-1-4-2.5"/>' +
      '</svg>',
    'Bröd & bageri':
      '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M4 11a4 4 0 0 1 2-7.5h12a4 4 0 0 1 2 7.5V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7z"/>' +
        '<path d="M9 8l1.5 2.5"/>' +
        '<path d="M14 8l1.5 2.5"/>' +
      '</svg>',
    'Chark, kött & fisk':
      '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M6.5 12c3.5-5 9.5-5 13.5 0-4 5-10 5-13.5 0z"/>' +
        '<path d="M6.5 12L3 9v6l3.5-3z"/>' +
        '<circle cx="16" cy="11.5" r="0.8" fill="currentColor"/>' +
      '</svg>',
    'Mejeri & ost':
      '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M3 11l9-6 9 6v7a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18v-7z"/>' +
        '<path d="M3 11h18"/>' +
        '<circle cx="9" cy="15.5" r="1.2"/>' +
        '<circle cx="15" cy="14.5" r="1"/>' +
      '</svg>',
    'Torrvaror & skafferi':
      '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<rect x="7" y="3" width="10" height="3" rx="1"/>' +
        '<path d="M6 6h12v13a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V6z"/>' +
        '<line x1="9" y1="11" x2="15" y2="11"/>' +
        '<line x1="9" y1="15" x2="13" y2="15"/>' +
      '</svg>',
    'Kryddor, såser & oljor':
      '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M10 3h4v3l2.5 3.5V19a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2V9.5L10 6V3z"/>' +
        '<line x1="9.5" y1="3" x2="14.5" y2="3"/>' +
        '<line x1="7.5" y1="13" x2="16.5" y2="13"/>' +
      '</svg>',
    'Frysvaror':
      '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<line x1="12" y1="2" x2="12" y2="22"/>' +
        '<line x1="2" y1="12" x2="22" y2="12"/>' +
        '<line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/>' +
        '<line x1="19.07" y1="4.93" x2="4.93" y2="19.07"/>' +
      '</svg>',
    'Dryck':
      '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M6 8h12l-1.2 12a1.5 1.5 0 0 1-1.5 1.3H8.7A1.5 1.5 0 0 1 7.2 20L6 8z"/>' +
        '<path d="M5 8h14"/>' +
        '<path d="M12 8l2.5-5H17"/>' +
      '</svg>',
    'Snacks & godis':
      '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M9.5 7.5a4.5 4.5 0 0 1 7 7l-2 2a4.5 4.5 0 0 1-7-7l2-2z"/>' +
        '<path d="M16.5 7.5L20 4v4h3l-3.5 3.5"/>' +
        '<path d="M7.5 16.5L4 20v-4H1l3.5-3.5"/>' +
      '</svg>',
    'Hygien, städ & övrigt':
      '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8L12 3z"/>' +
        '<path d="M18.5 15l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9.9-2.1z"/>' +
      '</svg>'
  };

  function getCategoryIconSvg(category) {
    return CATEGORY_ICONS[category] || CATEGORY_ICONS['Hygien, städ & övrigt'];
  }

  /* Unika färger på avdelningsbrickorna */
  const CATEGORY_BADGE_COLORS = {
    'Frukt & grönt': { bg: '#E6F5EC', border: '#B5DFC5', color: '#1A7A43' },
    'Blommor': { bg: '#F3E8FF', border: '#D8B4FE', color: '#7E22CE' },
    'Bröd & bageri': { bg: '#FEF3E2', border: '#F7D7A8', color: '#B86B11' },
    'Chark, kött & fisk': { bg: '#FDECEC', border: '#F7C4C4', color: '#C23838' },
    'Mejeri & ost': { bg: '#E8F3FE', border: '#B8D8FA', color: '#1E6BB8' },
    'Torrvaror & skafferi': { bg: '#F7EFE6', border: '#E5CEB5', color: '#8C5624' },
    'Kryddor, såser & oljor': { bg: '#F6F4E2', border: '#E0DAA6', color: '#7D7418' },
    'Frysvaror': { bg: '#E5F7FA', border: '#B2E4EE', color: '#0F7A8C' },
    'Dryck': { bg: '#EEF2FF', border: '#C7D2FE', color: '#4338CA' },
    'Snacks & godis': { bg: '#FDF2F8', border: '#FBCFE8', color: '#BE185D' },
    'Hygien, städ & övrigt': { bg: '#E6F5F3', border: '#B3DFD9', color: '#16756A' }
  };

  /* Mörkanpassade färger på avdelningsbrickorna (nedtonad Chrome-stil) */
  const CATEGORY_BADGE_COLORS_DARK = {
    'Frukt & grönt': { bg: '#35363A', border: '#44474A', color: '#81C995' },
    'Blommor': { bg: '#35363A', border: '#44474A', color: '#C5A3E8' },
    'Bröd & bageri': { bg: '#35363A', border: '#44474A', color: '#E6BE8A' },
    'Chark, kött & fisk': { bg: '#35363A', border: '#44474A', color: '#E5989B' },
    'Mejeri & ost': { bg: '#35363A', border: '#44474A', color: '#8AB4F8' },
    'Torrvaror & skafferi': { bg: '#35363A', border: '#44474A', color: '#D7AE87' },
    'Kryddor, såser & oljor': { bg: '#35363A', border: '#44474A', color: '#DDD28A' },
    'Frysvaror': { bg: '#35363A', border: '#44474A', color: '#80CBC4' },
    'Dryck': { bg: '#35363A', border: '#44474A', color: '#A4B8E8' },
    'Snacks & godis': { bg: '#35363A', border: '#44474A', color: '#E2A4C0' },
    'Hygien, städ & övrigt': { bg: '#35363A', border: '#44474A', color: '#9AA0A6' }
  };

  function getCategoryBadgeTheme(category) {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const palette = isDark ? CATEGORY_BADGE_COLORS_DARK : CATEGORY_BADGE_COLORS;
    return palette[category] || palette['Hygien, städ & övrigt'];
  }

  function getCategoryBadgeStyle(category) {
    const theme = getCategoryBadgeTheme(category);
    return 'style="background:' + theme.bg + ';border-color:' + theme.border + ';color:' + theme.color + ';"';
  }

  /* Förinställda butiker */
  const STANDARD_STORE_ID = 'standard_butik';

  const DEFAULT_STORES = [
    {
      id: STANDARD_STORE_ID,
      name: 'Standardbutik',
      subtitle: 'Vanligaste butikslayouten',
      defaultOrder: DEFAULT_CATEGORIES.slice(),
      order: DEFAULT_CATEGORIES.slice()
    },
    {
      id: 'ica_maxi_ingelsta',
      name: 'ICA Maxi Ingelsta',
      defaultOrder: [
        'Frukt & grönt',
        'Blommor',
        'Kryddor, såser & oljor',
        'Torrvaror & skafferi',
        'Hygien, städ & övrigt',
        'Mejeri & ost',
        'Bröd & bageri',
        'Chark, kött & fisk',
        'Frysvaror',
        'Dryck',
        'Snacks & godis'
      ],
      order: [
        'Frukt & grönt',
        'Blommor',
        'Kryddor, såser & oljor',
        'Torrvaror & skafferi',
        'Hygien, städ & övrigt',
        'Mejeri & ost',
        'Bröd & bageri',
        'Chark, kött & fisk',
        'Frysvaror',
        'Dryck',
        'Snacks & godis'
      ]
    },
    {
      id: 'stora_coop_risangen',
      name: 'Stora Coop Risängen',
      defaultOrder: DEFAULT_CATEGORIES.slice(),
      order: DEFAULT_CATEGORIES.slice()
    },
    {
      id: 'willys_ingelsta',
      name: 'Willys Ingelsta',
      defaultOrder: [
        'Frukt & grönt',
        'Blommor',
        'Bröd & bageri',
        'Torrvaror & skafferi',
        'Kryddor, såser & oljor',
        'Chark, kött & fisk',
        'Mejeri & ost',
        'Frysvaror',
        'Dryck',
        'Snacks & godis',
        'Hygien, städ & övrigt'
      ],
      order: [
        'Frukt & grönt',
        'Blommor',
        'Bröd & bageri',
        'Torrvaror & skafferi',
        'Kryddor, såser & oljor',
        'Chark, kött & fisk',
        'Mejeri & ost',
        'Frysvaror',
        'Dryck',
        'Snacks & godis',
        'Hygien, städ & övrigt'
      ]
    },
    {
      id: 'ica_kvantum_mirum',
      name: 'ICA Kvantum Mirum',
      defaultOrder: DEFAULT_CATEGORIES.slice(),
      order: DEFAULT_CATEGORIES.slice()
    }
  ];

  /* Svensk stavningshjälp */
  const SPELLING_FIXES = {
    'mjök': 'Mjölk',
    'mjolk': 'Mjölk',
    'mölk': 'Mjölk',
    'falukrov': 'Falukorv',
    'falu korv': 'Falukorv',
    'kötfärs': 'Köttfärs',
    'köttfars': 'Köttfärs',
    'kottfars': 'Köttfärs',
    'potats': 'Potatis',
    'pottatis': 'Potatis',
    'tomter': 'Tomater',
    'tomatrer': 'Tomater',
    'gurak': 'Gurka',
    'bannan': 'Banan',
    'bannaner': 'Bananer',
    'kycking': 'Kyckling',
    'kyckilng': 'Kyckling',
    'youghurt': 'Yoghurt',
    'yogurt': 'Yoghurt',
    'joghurt': 'Yoghurt',
    'creme fraiche': 'Crème fraiche',
    'creme fraishe': 'Crème fraiche',
    'smor': 'Smör',
    'brod': 'Bröd',
    'agg': 'Ägg',
    'kafe': 'Kaffe',
    'spagetti': 'Spaghetti',
    'makroner': 'Makaroner',
    'toapapper': 'Toalettpapper',
    'hushallspapper': 'Hushållspapper',
    'jucie': 'Juice',
    'juis': 'Juice',
    'apelsinjucie': 'Apelsinjuice',
    'appeljuice': 'Äppeljuice'
  };

  /* Nyckelord för automatisk avdelningsplacering */
  const CATEGORY_KEYWORDS = {
    'Frukt & grönt': [
      'äpple', 'äpplen', 'banan', 'bananer', 'päron', 'apelsin', 'apelsiner', 'clementin',
      'satsumas', 'vindruvor', 'jordgubbar', 'blåbär', 'hallon', 'citron', 'lime', 'avokado',
      'tomat', 'tomater', 'körsbärstomat', 'gurka', 'paprika', 'sallad', 'isbergssallad',
      'ruccola', 'spenat', 'potatis', 'sötpotatis', 'morot', 'morötter', 'lök', 'rödlök',
      'gul lök', 'vitlök', 'purjolök', 'broccoli', 'blomkål', 'vitkål', 'rödkål', 'zucchini',
      'aubergine', 'champinjoner', 'svamp', 'ingefära', 'chili', 'basilika', 'koriander',
      'persilja', 'dill', 'gräslök', 'melon', 'vattenmelon', 'kiwi', 'mango', 'ananas'
    ],
    'Blommor': [
      'blomma', 'blommor', 'bukett', 'blombukett', 'snittblommor', 'tulpan', 'tulpaner', 'ros',
      'rosor', 'lilja', 'liljor', 'orkidé', 'orkide', 'krukväxt', 'krukväxter', 'växt', 'växter',
      'pelargon', 'hyacint', 'amaryllis', 'julstjärna', 'påsklilja', 'påskliljor', 'solros',
      'solrosor', 'nejlika', 'nejlikor', 'pion', 'pioner', 'hortensia', 'krysantemum', 'blomjord',
      'planteringsjord', 'växtnäring', 'blomsternäring'
    ],
    'Bröd & bageri': [
      'bröd', 'limpa', 'formfranska', 'rostbröd', 'fralla', 'frallor', 'baguette', 'ciabatta',
      'korvbröd', 'hamburgerbröd', 'tortilla', 'tortillabröd', 'pitabröd', 'tunnbröd', 'knäckebröd',
      'skorpor', 'kanelbulle', 'bullar', 'kaka', 'fikabröd', 'croissant'
    ],
    'Chark, kött & fisk': [
      'kött', 'nötkött', 'fläskkött', 'fläsk', 'fläskkarré', 'karré', 'lamm', 'lammkött',
      'kalv', 'vilt', 'älg', 'biff', 'stek', 'rostbiff', 'fläskytterfilé', 'julskinka', 'revbensspjäll',
      'schnitzel', 'kassler', 'chorizo', 'salsiccia', 'köttfärs', 'blandfärs', 'nötfärs',
      'fläskfärs', 'kyckling', 'kycklingfilé', 'kycklinglår', 'fläskfilé', 'fläskkotlett',
      'entrecote', 'ryggbiff', 'oxfilé', 'högrev', 'grytbitar', 'bacon', 'korv', 'falukorv',
      'grillkorv', 'prinskorv', 'skinka', 'pålägg', 'kalkonpålägg', 'leverpastej', 'salami',
      'medvurst', 'kalkon', 'köttbullar', 'kebabkött', 'kebab', 'lax', 'laxfilé', 'gravad lax',
      'rökt lax', 'kallrökt lax', 'varmrökt lax', 'laxsås', 'laxsås på påse', 'torsk', 'torskfilé',
      'räkor', 'kräftstjärtar', 'kräftor', 'musslor', 'skaldjur', 'stenbitsrom', 'kaviar',
      'sill', 'makrill', 'tonfisk', 'fisk', 'skagenröra', 'skagen', 'romsås', 'hovmästarsås',
      'remouladsås', 'dillsås', 'gubbröra', 'räkröra', 'kräftröra', 'tonfiskröra', 'skaldjursröra',
      'räksallad', 'västkustsallad', 'rödbetssallad', 'potatissallad', 'kycklingbröst', 'kycklingben',
      'crabsticks', 'surimi', 'sillröra', 'sillsallad', 'mimosasallad',
      'färdigrätt', 'färdigrätter', 'färdiga rätter', 'matlåda', 'matlådor',
      'lunchlåda', 'lunchlådor', 'kyld färdigrätt', 'mikromat', 'pannkakor', 'pannkaka'
    ],
    'Mejeri & ost': [
      'mjölk', 'mellanmjölk', 'standardmjölk', 'lättmjölk', 'havredryck', 'havremjölk', 'mandeldryck',
      'sojadryck', 'fil', 'filmjölk', 'yoghurt', 'drickyoghurt', 'kvarg', 'keso', 'grädde',
      'vispgrädde', 'matlagningsgrädde', 'crème fraiche', 'gräddfil', 'smör', 'bregott', 'margarin',
      'ost', 'hårdost', 'prästost', 'herrgård', 'grevé', 'riven ost', 'mozzarella', 'fetaost',
      'halloumi', 'parmesan', 'färskost', 'philadelphia', 'ägg', 'jäst', 'torrjäst', 'färsk jäst',
      'gnocchi', 'färsk pasta', 'tortellini', 'ravioli', 'juice', 'apelsinjuice', 'äppeljuice',
      'tropisk juice', 'smoothie', 'iskaffe'
    ],
    'Torrvaror & skafferi': [
      'pasta', 'spaghetti', 'makaroner', 'penne', 'fusilli', 'tagliatelle', 'lasagneplattor',
      'ris', 'basmatiris', 'jasminris', 'risotto', 'bulgur', 'couscous', 'quinoa', 'nudlar',
      'mjöl', 'vetemjöl', 'grahamsmjöl', 'havregryn', 'müsli', 'granola', 'flingor', 'socker',
      'strösocker', 'florsocker', 'farinsocker', 'honung', 'sirap', 'bakpulver', 'vaniljsocker',
      'kakao', 'kaffe', 'bryggkaffe', 'te', 'oboy', 'krossade tomater', 'passerade tomater',
      'tomatpuré', 'kokosmjölk', 'bönor', 'kidneybönor', 'svarta bönor', 'kikärtor', 'linser',
      'majs', 'ströbröd', 'valnötter', 'hasselnötter', 'mandlar', 'sylt', 'jordgubbssylt',
      'hallonsylt', 'lingonsylt', 'blåbärssylt', 'marmelad', 'jordgubbskräm', 'hallonkräm',
      'blåbärskräm', 'aprikoskräm', 'äppelkräm', 'rabarberkräm', 'bärkräm', 'fruktkräm', 'nyponsoppa',
      'blåbärssoppa', 'fruktsoppa', 'soppa', 'smörgåsgurka', 'bostongurka', 'inlagd gurka',
      'saltgurka', 'cornichons', 'tacoskal', 'nachos'
    ],
    'Kryddor, såser & oljor': [
      'salt', 'peppar', 'svartpeppar', 'vitpeppar', 'paprikapulver', 'curry', 'spiskummin',
      'oregano', 'timjan', 'kanel', 'kardemumma', 'tacokrydda', 'buljong', 'hönsbuljong',
      'oxbuljong', 'grönsaksbuljong', 'fond', 'olja', 'olivolja', 'rapsolja', 'vinäger', 'balsamvinäger',
      'soja', 'japansk soja', 'ketchup', 'senap', 'majonnäs', 'dressing', 'bearnaisesås',
      'salsa', 'tacosås', 'pesto', 'sweet chili', 'sriracha', 'tabasco'
    ],
    'Frysvaror': [
      'fryst', 'frysta', 'frysta grönsaker', 'vit fisk', 'glass', 'pinnglass', 'pommes', 'pommes frites',
      'pyttipanna', 'fiskpinnar', 'fish and chips', 'fish & chips', 'fish and chips-fisk',
      'frysta ärtor', 'ärtor', 'fryst broccoli', 'fryst spenat', 'frysta bär', 'frysta hallon',
      'frysta blåbär', 'fryst pizza', 'pizza', 'färdigrätt'
    ],
    'Dryck': [
      'läsk', 'citronläsk', 'apelsinläsk', 'hallonläsk', 'päronläsk', 'coca-cola', 'cola',
      'pepsi', 'fanta', 'sprite', 'trocadero', 'pommac', 'champis', 'julmust', 'påskmust',
      'mineralvatten', 'bubbelvatten', 'ramlösa', 'loka', 'vatten', 'kolsyrat vatten', 'saft',
      'iste', 'glögg', 'öl', 'folköl', 'alkoholfri öl', 'cider', 'energidryck', 'red bull',
      'nocco', 'celsius', 'must'
    ],
    'Snacks & godis': [
      'chips', 'ostbågar', 'popcorn', 'jordnötter', 'cashewnötter', 'salta pinnar', 'dipp',
      'godis', 'lösgodis', 'smågodis', 'choklad', 'chokladkaka', 'marabou', 'kex', 'ballerina',
      'mariekex', 'kexchoklad', 'lakrits', 'vingummi', 'tuggummi', 'tranbär', 'russin', 'torkad frukt',
      'torkade bär', 'torkad mango', 'torkade tranbär', 'torkade aprikoser', 'torkad ananas',
      'torkade fikon', 'torkade plommon', 'katrinplommon', 'dadlar', 'fikon'
    ],
    'Hygien, städ & övrigt': [
      'toalettpapper', 'hushållspapper', 'tvål', 'flytande tvål', 'schampo', 'balsam', 'duschkräm',
      'tandkräm', 'tandborste', 'deodorant', 'deoderant', 'rakhyvel', 'bindor', 'tamponger',
      'blöjor', 'våtservetter', 'diskmedel', 'maskindiskmedel', 'disktabletter', 'tvättmedel',
      'sköljmedel', 'rengöring', 'såpa', 'klorin', 'soppåsar', 'avfallspåsar', 'fryspåsar',
      'plastfolie', 'bakplåtspapper', 'aluminiumfolie', 'värmeljus', 'ljus', 'batterier',
      'hundmat', 'kattmat', 'kattsand', 'snus'
    ]
  };

  const WHEEL_QTY_VALUES = Array.from({ length: 30 }, function (_, i) { return i + 1; });

  window.Matlistan.Data = {
    STORAGE_KEYS: STORAGE_KEYS,
    DEFAULT_CATEGORIES: DEFAULT_CATEGORIES,
    CATEGORY_ICONS: CATEGORY_ICONS,
    getCategoryIconSvg: getCategoryIconSvg,
    CATEGORY_BADGE_COLORS: CATEGORY_BADGE_COLORS,
    CATEGORY_BADGE_COLORS_DARK: CATEGORY_BADGE_COLORS_DARK,
    getCategoryBadgeTheme: getCategoryBadgeTheme,
    getCategoryBadgeStyle: getCategoryBadgeStyle,
    STANDARD_STORE_ID: STANDARD_STORE_ID,
    DEFAULT_STORES: DEFAULT_STORES,
    SPELLING_FIXES: SPELLING_FIXES,
    CATEGORY_KEYWORDS: CATEGORY_KEYWORDS,
    WHEEL_QTY_VALUES: WHEEL_QTY_VALUES
  };
})();
