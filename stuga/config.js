/**
 * STUGAN – Konfiguration för tomtkarta, byggnader, standardchecklistor och To-Do-taggar.
 *
 * Redigera gärna husnamn, positioner (cx, cy, w, h, angle), planlösningsbilder
 * och checklistepunkter direkt i denna fil.
 *
 * Tips: Använd kalibreringsläget i appen för att finjustera husens koordinater
 * och kopiera färdig JSON hit.
 */

window.STUGA_CONFIG = {
  appVersion: '1.0',

  // Tomtkartans bildfil och fasta SVG-koordinatsystem (matchar bildens pixlar: 864 x 1152)
  map: {
    imageSrc: 'assets/tomtkarta.png',
    viewBoxWidth: 864,
    viewBoxHeight: 1152
  },

  // Faser för stugavstängningen
  phases: [
    {
      id: 'all',
      label: 'Alla',
      shortLabel: 'Alla'
    },
    {
      id: 'runda1',
      label: 'Runda 1: Tömning',
      shortLabel: 'Runda 1'
    },
    {
      id: 'runda2',
      label: 'Runda 2: Slutkontroll & frostskydd',
      shortLabel: 'Runda 2'
    }
  ],

  // De fem byggnaderna på fastigheten
  // Koordinaterna anges i SVG-viewBox (0..864, 0..1152)
  buildings: [
    {
      id: 'storstugan',
      name: 'Storstugan',
      shortName: 'Storstugan',
      subtitle: 'Kök, toalett & brunnshus (egen ingång bakom)',
      // Takets centrum, bredd, höjd och vinkel i grader
      mapRect: { cx: 472, cy: 738, w: 204, h: 126, angle: -5 },
      labelOffset: { dx: 0, dy: 0 },
      // Förberett för framtida planlösningsbild (t.ex. 'assets/plan-storstugan.png')
      floorplanImage: '',
      floorplanNote: 'Planlösning för Storstugan (kök, toalett & brunnshusets ingång bakom) kan läggas in via floorplanImage i config.js.',
      checklist: [
        // Runda 1: Tömning
        {
          id: 'st-r1-1',
          phase: 'runda1',
          zone: 'Brunnshuset',
          text: 'Bryt strömmen / stäng av vattenpumpen i brunnshuset (egen ingång bakom Storstugan)',
          optional: false
        },
        {
          id: 'st-r1-2',
          phase: 'runda1',
          zone: 'Brunnshuset',
          text: 'Töm hydrofor / trycktank och öppna bottenventilen i brunnshuset',
          optional: false
        },
        {
          id: 'st-r1-3',
          phase: 'runda1',
          zone: 'Kök',
          text: 'Töm kyl, frys och skafferi – torka ur och lämna kyl-/frysdörrar på glänt',
          optional: false
        },
        {
          id: 'st-r1-4',
          phase: 'runda1',
          zone: 'Kök',
          text: 'Öppna kökskranen (varmt & kallt) för att släppa ut tryck och tömma ledningarna',
          optional: false
        },
        {
          id: 'st-r1-5',
          phase: 'runda1',
          zone: 'Kök',
          text: 'Töm varmvattenberedaren (om den försörjer Storstugan)',
          optional: false
        },
        {
          id: 'st-r1-6',
          phase: 'runda1',
          zone: 'Toalett',
          text: 'Stäng av vattnet till WC, spola tomt och töm spolcisternen helt',
          optional: false
        },
        {
          id: 'st-r1-7',
          phase: 'runda1',
          zone: 'Toalett',
          text: 'Öppna handfatskranen (varmt & kallt) så rören dräneras',
          optional: false
        },
        {
          id: 'st-r1-8',
          phase: 'runda1',
          zone: 'Allmänt',
          text: 'Töm sopor, kompost och dra ur kontakter till kaffebryggare/småelektronik',
          optional: false
        },
        // Runda 2: Slutkontroll & frostskydd
        {
          id: 'st-r2-1',
          phase: 'runda2',
          zone: 'Toalett',
          text: 'Häll frostskyddsmedel (miljövänlig glykol/spolarvätska) i WC-skål och handfatets vattenlås',
          optional: false
        },
        {
          id: 'st-r2-2',
          phase: 'runda2',
          zone: 'Kök',
          text: 'Häll frostskyddsmedel i kökets diskho / vattenlås',
          optional: false
        },
        {
          id: 'st-r2-3',
          phase: 'runda2',
          zone: 'Brunnshuset',
          text: 'Slutkontroll i brunnshuset: helt avtappat, rätt ventilläge och lås dörren bakom huset',
          optional: false
        },
        {
          id: 'st-r2-4',
          phase: 'runda2',
          zone: 'Allmänt',
          text: 'Ställ element/elcentral i vinterläge (avstängt eller underhållsvärme)',
          optional: false
        },
        {
          id: 'st-r2-5',
          phase: 'runda2',
          zone: 'Allmänt',
          text: 'Stäng spjäll, regla alla fönster och lås ytterdörrar',
          optional: false
        },
        // Valfria / Under huset
        {
          id: 'st-opt-1',
          phase: 'runda1',
          zone: 'Under huset',
          text: 'Öppna lägsta tappkran/dräneringsventil i krypgrunden under Storstugan',
          optional: true
        },
        {
          id: 'st-opt-2',
          phase: 'runda2',
          zone: 'Under huset',
          text: 'Inspektera krypgrund, rörisolering och stäng grundluckor/musgaller',
          optional: true
        }
      ]
    },

    {
      id: 'bastu',
      name: 'Bastu',
      shortName: 'Bastu',
      subtitle: 'Bastu, kök, badrum & utedusch',
      mapRect: { cx: 252, cy: 530, w: 112, h: 114, angle: 5 },
      labelOffset: { dx: 0, dy: 0 },
      floorplanImage: '',
      floorplanNote: 'Planlösning för Bastuhuset (bastu, kök, badrum & utedusch) kan läggas in via floorplanImage i config.js.',
      checklist: [
        // Runda 1: Tömning
        {
          id: 'ba-r1-1',
          phase: 'runda1',
          zone: 'Utedusch',
          text: 'Stäng av vattnet till uteduschen, skruva loss duschslang och munstycke samt öppna blandaren',
          optional: false
        },
        {
          id: 'ba-r1-2',
          phase: 'runda1',
          zone: 'Badrum',
          text: 'Öppna dusch- och handfatsblandare (varmt & kallt) och lägg ner duschslangen för dränering',
          optional: false
        },
        {
          id: 'ba-r1-3',
          phase: 'runda1',
          zone: 'Badrum',
          text: 'Töm varmvattenberedaren i bastuhuset / badrummet',
          optional: false
        },
        {
          id: 'ba-r1-4',
          phase: 'runda1',
          zone: 'Kök',
          text: 'Töm skåp och kyl samt öppna kökskranen (varmt & kallt) så ledningarna rinner ur',
          optional: false
        },
        {
          id: 'ba-r1-5',
          phase: 'runda1',
          zone: 'Bastu',
          text: 'Töm vattentunnor / hinkar och töm asklådan i bastuaggregatet',
          optional: false
        },
        // Runda 2: Slutkontroll & frostskydd
        {
          id: 'ba-r2-1',
          phase: 'runda2',
          zone: 'Badrum',
          text: 'Häll frostskyddsmedel i golvbrunn samt dusch- och handfatsvattenlås',
          optional: false
        },
        {
          id: 'ba-r2-2',
          phase: 'runda2',
          zone: 'Kök',
          text: 'Häll frostskyddsmedel i kökets vattenlås',
          optional: false
        },
        {
          id: 'ba-r2-3',
          phase: 'runda2',
          zone: 'Utedusch',
          text: 'Slutkontroll utedusch: blandare öppen/dränerad och lösa delar inplockade',
          optional: false
        },
        {
          id: 'ba-r2-4',
          phase: 'runda2',
          zone: 'Bastu',
          text: 'Slå av el/värme, kontrollera ventiler, stäng fönster och lås bastuhuset',
          optional: false
        },
        // Valfria / Under huset
        {
          id: 'ba-opt-1',
          phase: 'runda1',
          zone: 'Under huset',
          text: 'Öppna avtappningsventil under bastuhuset och töm matarledning till utedusch/badrum',
          optional: true
        },
        {
          id: 'ba-opt-2',
          phase: 'runda2',
          zone: 'Under huset',
          text: 'Kontrollera krypgrund, vattenrör och stäng lucka under bastuhuset',
          optional: true
        }
      ]
    },

    {
      id: 'andreas_stuga',
      name: 'Andreas stuga',
      shortName: 'Andreas',
      subtitle: 'Sovstuga & toalett (bakom Storstugan)',
      mapRect: { cx: 622, cy: 862, w: 93, h: 97, angle: -5 },
      labelOffset: { dx: 0, dy: 0 },
      floorplanImage: '',
      floorplanNote: 'Planlösning för Andreas stuga (med toalett) kan läggas in via floorplanImage i config.js.',
      checklist: [
        // Runda 1: Tömning
        {
          id: 'an-r1-1',
          phase: 'runda1',
          zone: 'Toalett',
          text: 'Stäng av vattnet till WC, spola ur och töm spolcisternen helt',
          optional: false
        },
        {
          id: 'an-r1-2',
          phase: 'runda1',
          zone: 'Toalett',
          text: 'Öppna handfatskranen (varmt & kallt) och töm ev. mindre varmvattenberedare',
          optional: false
        },
        {
          id: 'an-r1-3',
          phase: 'runda1',
          zone: 'Allmänt',
          text: 'Töm sopor, ta hem fuktkänsliga saker och dra ur kontakter',
          optional: false
        },
        // Runda 2: Slutkontroll & frostskydd
        {
          id: 'an-r2-1',
          phase: 'runda2',
          zone: 'Toalett',
          text: 'Häll frostskyddsmedel i WC-skål och handfatets vattenlås',
          optional: false
        },
        {
          id: 'an-r2-2',
          phase: 'runda2',
          zone: 'Allmänt',
          text: 'Ställ element/el i vinterläge, stäng fönster och lås Andreas stuga',
          optional: false
        },
        // Valfria / Under huset
        {
          id: 'an-opt-1',
          phase: 'runda1',
          zone: 'Under huset',
          text: 'Öppna ev. dräneringskran under Andreas stuga',
          optional: true
        },
        {
          id: 'an-opt-2',
          phase: 'runda2',
          zone: 'Under huset',
          text: 'Kontrollera krypgrund och rörgenomföringar under stugan',
          optional: true
        }
      ]
    },

    {
      id: 'joakims_stuga',
      name: 'Joakims stuga',
      shortName: 'Joakim',
      subtitle: 'Stuga längst fram & utekök (endast kallvatten)',
      mapRect: { cx: 182, cy: 341, w: 68, h: 80, angle: 5 },
      labelOffset: { dx: 0, dy: 0 },
      floorplanImage: '',
      floorplanNote: 'Planlösning för Joakims stuga och utekök kan läggas in via floorplanImage i config.js.',
      checklist: [
        // Runda 1: Tömning
        {
          id: 'jo-r1-1',
          phase: 'runda1',
          zone: 'Utekök',
          text: 'Stäng av kallvattnet till uteköket och koppla loss ev. slang/koppling',
          optional: false
        },
        {
          id: 'jo-r1-2',
          phase: 'runda1',
          zone: 'Utekök',
          text: 'Öppna kallvattenkranen i uteköket så röret töms helt',
          optional: false
        },
        {
          id: 'jo-r1-3',
          phase: 'runda1',
          zone: 'Allmänt',
          text: 'Plocka in lösa prylar från uteköket, töm skåp och dra ur elkontakter',
          optional: false
        },
        // Runda 2: Slutkontroll & frostskydd
        {
          id: 'jo-r2-1',
          phase: 'runda2',
          zone: 'Utekök',
          text: 'Töm/frostsäkra ev. vattenlås eller avlopp vid uteköket och låt kranen stå öppen',
          optional: false
        },
        {
          id: 'jo-r2-2',
          phase: 'runda2',
          zone: 'Allmänt',
          text: 'Stäng av el/element, kontrollera fönster och lås Joakims stuga',
          optional: false
        },
        // Valfria / Under huset
        {
          id: 'jo-opt-1',
          phase: 'runda1',
          zone: 'Under huset',
          text: 'Kontrollera och töm kallvattenledning/avtappning under Joakims stuga',
          optional: true
        },
        {
          id: 'jo-opt-2',
          phase: 'runda2',
          zone: 'Under huset',
          text: 'Kolla grund/plintar och skydd runt rör under stugan',
          optional: true
        }
      ]
    },

    {
      id: 'forrad',
      name: 'Förråd',
      shortName: 'Förråd',
      subtitle: 'Förråd längst till höger (kallvattenkran)',
      mapRect: { cx: 740, cy: 574, w: 66, h: 102, angle: 5 },
      labelOffset: { dx: 0, dy: 0 },
      floorplanImage: '',
      floorplanNote: 'Planlösning / hyllöversikt för Förrådet kan läggas in via floorplanImage i config.js.',
      checklist: [
        // Runda 1: Tömning
        {
          id: 'fo-r1-1',
          phase: 'runda1',
          zone: 'Kallvattenkran',
          text: 'Stäng av vattenmatningen till förrådet och koppla loss ev. trädgårdsslang',
          optional: false
        },
        {
          id: 'fo-r1-2',
          phase: 'runda1',
          zone: 'Kallvattenkran',
          text: 'Öppna kallvattenkranen i förrådet så ledningen rinner ur helt',
          optional: false
        },
        {
          id: 'fo-r1-3',
          phase: 'runda1',
          zone: 'Allmänt',
          text: 'Ställ in redskap och ta hand om frostkänslig färg, lim eller vätskor',
          optional: false
        },
        // Runda 2: Slutkontroll & frostskydd
        {
          id: 'fo-r2-1',
          phase: 'runda2',
          zone: 'Kallvattenkran',
          text: 'Dubbelkolla att kallvattenkranen står öppen/dränerad och att inget droppar',
          optional: false
        },
        {
          id: 'fo-r2-2',
          phase: 'runda2',
          zone: 'Allmänt',
          text: 'Koppla ur batteriladdare/el, släck belysning och lås förrådet',
          optional: false
        },
        // Valfria / Under huset
        {
          id: 'fo-opt-1',
          phase: 'runda1',
          zone: 'Under huset',
          text: 'Kontrollera ev. dräneringsventil för kallvattenröret under förrådet',
          optional: true
        }
      ]
    }
  ],

  // Standardtaggar för To-Do-fliken (byggs ut automatiskt med alla hus + Tomt/Allmänt)
  extraTodoTags: [
    { id: 'allmant', label: 'Tomt / Allmänt' }
  ],

  // Exempeluppgifter första gången appen öppnas (kan fritt redigeras eller raderas)
  defaultTodos: [
    {
      id: 'todo-seed-1',
      title: 'Kolla tätningslist på dörren till brunnshuset',
      notes: 'Se till att den sluter tätt innan vintern.',
      tag: 'storstugan',
      priority: 'high',
      done: false,
      createdAt: 1735000001000
    },
    {
      id: 'todo-seed-2',
      title: 'Rensa hängrännor på baksidan av bastuhuset',
      notes: '',
      tag: 'bastu',
      priority: 'medium',
      done: false,
      createdAt: 1735000002000
    },
    {
      id: 'todo-seed-3',
      title: 'Köpa miljövänlig glykol / frostskyddsmedel (2 dunkar)',
      notes: 'Räcker till Storstugan, Bastun och Andreas stuga.',
      tag: 'allmant',
      priority: 'high',
      done: false,
      createdAt: 1735000003000
    }
  ]
};
