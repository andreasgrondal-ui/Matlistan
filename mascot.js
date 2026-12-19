(function () {
  'use strict';

  window.Matlistan = window.Matlistan || {};

  let confettiAnimFrame = null;
  let celebrationCloseTimer = null;
  let playCelebrationSoundFn = function () {};

  function playCelebrationSound() {
    playCelebrationSoundFn();
  }

  /* Årstidsinspirerade bakgrundslandskap som ligger bakom Kassen */
  function isNightThemeActive() {
    return document.documentElement.getAttribute('data-theme') === 'dark';
  }

  function buildSeasonSceneSvg(season) {
    if (season === 'spring') {
      return (
        '<svg class="season-scene-bg" viewBox="0 0 160 160" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<defs><linearGradient id="skySpring" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#BAE6FD"/><stop offset="65%" stop-color="#E0F2FE"/><stop offset="100%" stop-color="#FCE7F3"/></linearGradient></defs>' +
          '<rect width="160" height="160" fill="url(#skySpring)"/>' +
          '<g fill="#FFFFFF" opacity="0.88">' +
            '<circle cx="38" cy="36" r="11"/><circle cx="50" cy="33" r="14"/><circle cx="64" cy="37" r="10"/>' +
            '<circle cx="118" cy="46" r="9"/><circle cx="129" cy="44" r="12"/><circle cx="140" cy="48" r="8"/>' +
          '</g>' +
          '<path d="M-10 124 Q45 96 98 118 T170 112 L170 170 L-10 170 Z" fill="#86EFAC"/>' +
          '<path d="M-10 136 Q65 112 170 132 L170 170 L-10 170 Z" fill="#4ADE80"/>' +
          '<circle cx="28" cy="132" r="3" fill="#F472B6"/><circle cx="28" cy="132" r="1.2" fill="#FDE047"/>' +
          '<circle cx="132" cy="128" r="3" fill="#FBBF24"/><circle cx="132" cy="128" r="1.2" fill="#FFFFFF"/>' +
          '<circle cx="116" cy="144" r="2.6" fill="#A78BFA"/>' +
        '</svg>'
      );
    }
    if (season === 'summer') {
      return (
        '<svg class="season-scene-bg" viewBox="0 0 160 160" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<defs><linearGradient id="skySummer" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#38BDF8"/><stop offset="68%" stop-color="#BAE6FD"/><stop offset="100%" stop-color="#FEF9C3"/></linearGradient></defs>' +
          '<rect width="160" height="160" fill="url(#skySummer)"/>' +
          '<circle cx="126" cy="34" r="24" fill="#FEF08A" opacity="0.45"/>' +
          '<circle cx="126" cy="34" r="15" fill="#FACC15"/>' +
          '<g fill="#FFFFFF" opacity="0.85">' +
            '<circle cx="34" cy="44" r="10"/><circle cx="46" cy="40" r="13"/><circle cx="58" cy="44" r="9"/>' +
          '</g>' +
          '<path d="M-10 116 Q40 110 80 116 T170 114 L170 170 L-10 170 Z" fill="#0EA5E9" opacity="0.55"/>' +
          '<path d="M-10 128 Q55 114 170 128 L170 170 L-10 170 Z" fill="#FDE68A"/>' +
          '<path d="M-10 140 Q70 128 170 142 L170 170 L-10 170 Z" fill="#FCD34D"/>' +
        '</svg>'
      );
    }
    if (season === 'autumn') {
      return (
        '<svg class="season-scene-bg" viewBox="0 0 160 160" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<defs><linearGradient id="skyAutumn" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#FDE68A"/><stop offset="60%" stop-color="#FED7AA"/><stop offset="100%" stop-color="#FDBA74"/></linearGradient></defs>' +
          '<rect width="160" height="160" fill="url(#skyAutumn)"/>' +
          '<circle cx="40" cy="46" r="18" fill="#FEF3C7" opacity="0.7"/>' +
          '<circle cx="26" cy="108" r="16" fill="#EA580C" opacity="0.75"/>' +
          '<circle cx="136" cy="106" r="18" fill="#D97706" opacity="0.75"/>' +
          '<circle cx="122" cy="112" r="13" fill="#DC2626" opacity="0.65"/>' +
          '<path d="M-10 122 Q50 100 105 120 T170 116 L170 170 L-10 170 Z" fill="#FB923C"/>' +
          '<path d="M-10 136 Q75 118 170 136 L170 170 L-10 170 Z" fill="#EA580C" opacity="0.85"/>' +
          '<ellipse cx="32" cy="64" rx="5" ry="2.6" fill="#DC2626" transform="rotate(-25 32 64)" opacity="0.7"/>' +
          '<ellipse cx="128" cy="54" rx="5" ry="2.6" fill="#B45309" transform="rotate(30 128 54)" opacity="0.7"/>' +
        '</svg>'
      );
    }
    if (season === 'winter') {
      return (
        '<svg class="season-scene-bg" viewBox="0 0 160 160" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<defs><linearGradient id="skyWinter" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#7DD3FC"/><stop offset="65%" stop-color="#BAE6FD"/><stop offset="100%" stop-color="#E0F2FE"/></linearGradient></defs>' +
          '<rect width="160" height="160" fill="url(#skyWinter)"/>' +
          '<g fill="#FFFFFF" opacity="0.85">' +
            '<circle cx="28" cy="34" r="2.2"/><circle cx="56" cy="24" r="1.8"/><circle cx="108" cy="28" r="2.4"/>' +
            '<circle cx="134" cy="48" r="2"/><circle cx="24" cy="72" r="1.8"/><circle cx="138" cy="78" r="2.2"/>' +
          '</g>' +
          '<polygon points="24,120 34,86 44,120" fill="#64748B" opacity="0.45"/>' +
          '<polygon points="122,122 134,82 146,122" fill="#475569" opacity="0.4"/>' +
          '<path d="M-10 122 Q48 102 102 122 T170 116 L170 170 L-10 170 Z" fill="#E0F2FE"/>' +
          '<path d="M-10 134 Q68 118 170 134 L170 170 L-10 170 Z" fill="#FFFFFF"/>' +
        '</svg>'
      );
    }
    return (
      '<svg class="season-scene-bg" viewBox="0 0 160 160" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
        '<defs><linearGradient id="skyXmas" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1E3A5F"/><stop offset="62%" stop-color="#334E78"/><stop offset="100%" stop-color="#991B1B"/></linearGradient></defs>' +
        '<rect width="160" height="160" fill="url(#skyXmas)"/>' +
        '<g fill="#FEF08A">' +
          '<circle cx="34" cy="30" r="2"/><circle cx="62" cy="22" r="1.6"/><circle cx="118" cy="26" r="2.2"/>' +
          '<path d="M132 42 L133.4 45.6 L137 47 L133.4 48.4 L132 52 L130.6 48.4 L127 47 L130.6 45.6 Z"/>' +
        '</g>' +
        '<g fill="#FFFFFF" opacity="0.75">' +
          '<circle cx="24" cy="58" r="1.6"/><circle cx="140" cy="70" r="1.8"/><circle cx="46" cy="48" r="1.4"/>' +
        '</g>' +
        '<polygon points="16,124 28,84 40,124" fill="#166534"/>' +
        '<circle cx="28" cy="83" r="3" fill="#FACC15"/>' +
        '<circle cx="24" cy="102" r="2" fill="#EF4444"/><circle cx="32" cy="112" r="2" fill="#FDE047"/>' +
        '<polygon points="122,124 134,88 146,124" fill="#15803D"/>' +
        '<circle cx="134" cy="87" r="2.8" fill="#FACC15"/>' +
        '<path d="M-10 124 Q48 106 105 124 T170 118 L170 170 L-10 170 Z" fill="#E2E8F0"/>' +
        '<path d="M-10 136 Q70 120 170 136 L170 170 L-10 170 Z" fill="#FFFFFF"/>' +
      '</svg>'
    );
  }

  /* Årstidsmaskoten "Kassen" – 100 % inbyggd SVG utan externa filer */
  function buildKasseSvg(season) {
    const hasHat = season === 'autumn' || season === 'winter' || season === 'christmas';
    let headAccessory = '';
    let rightHandProp = '';
    let floatingFriend = '';
    let scarfLayer = '';

    const pupilHighlight = season === 'christmas'
      ? (
          '<path d="M49 59.5 L49.9 61.6 L52 62.5 L49.9 63.4 L49 65.5 L48.1 63.4 L46 62.5 L48.1 61.6 Z" fill="#FDE047"/>' +
          '<path d="M74.5 59.8 L75.3 61.7 L77.2 62.5 L75.3 63.3 L74.5 65.2 L73.7 63.3 L71.8 62.5 L73.7 61.7 Z" fill="#FDE047"/>'
        )
      : (
          '<circle cx="49.5" cy="61.2" r="2.1" fill="#FFFFFF"/>' +
          '<circle cx="45.8" cy="65.6" r="1" fill="#FFFFFF"/>' +
          '<circle cx="74.8" cy="61.5" r="1.9" fill="#FFFFFF"/>' +
          '<circle cx="71.4" cy="65.6" r="0.9" fill="#FFFFFF"/>'
        );

    let faceDetails =
      '<g class="kasse-eyes-blink">' +
        '<ellipse cx="47" cy="63" rx="7.6" ry="8.4" fill="#FFFFFF" stroke="#14492D" stroke-width="1.8"/>' +
        '<ellipse cx="73" cy="63.5" rx="6.8" ry="7.6" fill="#FFFFFF" stroke="#14492D" stroke-width="1.8"/>' +
        '<g class="kasse-pupils">' +
          '<circle cx="47.8" cy="63.5" r="4.8" fill="#2563EB"/>' +
          '<circle cx="47.8" cy="65.1" r="2.6" fill="#60A5FA" opacity="0.65"/>' +
          '<circle cx="47.8" cy="63.5" r="2.6" fill="#0F172A"/>' +
          '<circle cx="73.5" cy="63.8" r="4.4" fill="#2563EB"/>' +
          '<circle cx="73.5" cy="65.2" r="2.3" fill="#60A5FA" opacity="0.65"/>' +
          '<circle cx="73.5" cy="63.8" r="2.4" fill="#0F172A"/>' +
          pupilHighlight +
        '</g>' +
      '</g>' +
      '<path d="M40 53.5 Q47 49 54 53" fill="none" stroke="#14492D" stroke-width="2.4" stroke-linecap="round"/>' +
      '<path d="M67 54 Q73.5 50 80 54" fill="none" stroke="#14492D" stroke-width="2.4" stroke-linecap="round"/>' +
      '<ellipse cx="38.5" cy="72.5" rx="5.2" ry="3" fill="#FDA4AF" opacity="0.85"/>' +
      '<ellipse cx="81.5" cy="72.5" rx="5.2" ry="3" fill="#FDA4AF" opacity="0.85"/>' +
      '<path d="M48 74.5 Q60 89 72 74.5 Z" fill="#17201A"/>' +
      '<path d="M53 80.5 Q60 85.5 67 80.5 Q60 78 53 80.5 Z" fill="#FB7185"/>' +
      '<path d="M47 74.5 Q60 77.5 73 74.5" fill="none" stroke="#17201A" stroke-width="2.4" stroke-linecap="round"/>';

    if (season === 'spring') {
      headAccessory =
        '<g transform="translate(84, 44)">' +
          '<circle cx="0" cy="-7" r="5.2" fill="#F472B6"/>' +
          '<circle cx="7" cy="-2" r="5.2" fill="#F472B6"/>' +
          '<circle cx="4.5" cy="6" r="5.2" fill="#F472B6"/>' +
          '<circle cx="-4.5" cy="6" r="5.2" fill="#F472B6"/>' +
          '<circle cx="-7" cy="-2" r="5.2" fill="#F472B6"/>' +
          '<circle cx="0" cy="0" r="4.2" fill="#FDE047"/>' +
        '</g>' +
        '<g transform="translate(36, 46) scale(0.72)">' +
          '<circle cx="0" cy="-6" r="4.5" fill="#A78BFA"/>' +
          '<circle cx="6" cy="-1.5" r="4.5" fill="#A78BFA"/>' +
          '<circle cx="3.5" cy="5.5" r="4.5" fill="#A78BFA"/>' +
          '<circle cx="-3.5" cy="5.5" r="4.5" fill="#A78BFA"/>' +
          '<circle cx="-6" cy="-1.5" r="4.5" fill="#A78BFA"/>' +
          '<circle cx="0" cy="0" r="3.6" fill="#FEF08A"/>' +
        '</g>';
      floatingFriend =
        '<g class="kasse-flutter" transform="translate(102, 26)">' +
          '<ellipse cx="-4" cy="-2" rx="5" ry="3.5" fill="#F472B6" transform="rotate(-25 -4 -2)"/>' +
          '<ellipse cx="4" cy="-2" rx="5" ry="3.5" fill="#F472B6" transform="rotate(25 4 -2)"/>' +
          '<ellipse cx="-3.5" cy="3" rx="3.5" ry="2.5" fill="#FBBF24" transform="rotate(15 -3.5 3)"/>' +
          '<ellipse cx="3.5" cy="3" rx="3.5" ry="2.5" fill="#FBBF24" transform="rotate(-15 3.5 3)"/>' +
          '<line x1="0" y1="-4" x2="0" y2="5" stroke="#17201A" stroke-width="1.6" stroke-linecap="round"/>' +
        '</g>';
    } else if (season === 'summer') {
      faceDetails =
        '<g>' +
          '<path d="M39 52 Q46 48.5 53 52" fill="none" stroke="#14492D" stroke-width="2.2" stroke-linecap="round"/>' +
          '<path d="M67 52 Q74 48.5 81 52" fill="none" stroke="#14492D" stroke-width="2.2" stroke-linecap="round"/>' +
          '<path d="M31 59 L36 59.5" stroke="#1E293B" stroke-width="2.6" stroke-linecap="round"/>' +
          '<path d="M84 59.5 L89 59" stroke="#1E293B" stroke-width="2.6" stroke-linecap="round"/>' +
          '<path d="M35.5 57.5 C35.5 55.8 38 55 46 55 C53 55 56.5 56 56.5 58.2 C56.5 64.5 52.5 69.5 46 69.5 C39.2 69.5 35.5 65 35.5 57.5 Z" fill="#1E293B" stroke="#0F172A" stroke-width="1.8"/>' +
          '<path d="M37.5 58.2 C37.5 57 39.5 56.5 46 56.5 C51.8 56.5 54.5 57.2 54.5 58.8 C54.5 63.8 51.3 67.6 46 67.6 C40.5 67.6 37.5 64.2 37.5 58.2 Z" fill="#0F172A"/>' +
          '<path d="M38.5 63.5 Q46 66.5 53.5 62.5 C52.2 66 49.5 67.6 46 67.6 C42 67.6 39.4 66 38.5 63.5 Z" fill="#38BDF8" opacity="0.32"/>' +
          '<path d="M40.5 58.5 L45 64.5" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" opacity="0.48"/>' +
          '<path d="M44.5 58 L46.8 61.2" stroke="#FFFFFF" stroke-width="1.4" stroke-linecap="round" opacity="0.35"/>' +
          '<path d="M84.5 57.5 C84.5 55.8 82 55 74 55 C67 55 63.5 56 63.5 58.2 C63.5 64.5 67.5 69.5 74 69.5 C80.8 69.5 84.5 65 84.5 57.5 Z" fill="#1E293B" stroke="#0F172A" stroke-width="1.8"/>' +
          '<path d="M82.5 58.2 C82.5 57 80.5 56.5 74 56.5 C68.2 56.5 65.5 57.2 65.5 58.8 C65.5 63.8 68.7 67.6 74 67.6 C79.5 67.6 82.5 64.2 82.5 58.2 Z" fill="#0F172A"/>' +
          '<path d="M66.5 62.5 Q74 66.5 81.5 63.5 C80.6 66 78 67.6 74 67.6 C70.5 67.6 67.8 66 66.5 62.5 Z" fill="#38BDF8" opacity="0.32"/>' +
          '<path d="M68.5 58.5 L73 64.5" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" opacity="0.48"/>' +
          '<path d="M72.5 58 L74.8 61.2" stroke="#FFFFFF" stroke-width="1.4" stroke-linecap="round" opacity="0.35"/>' +
          '<path d="M56 58.5 Q60 56 64 58.5" fill="none" stroke="#F59E0B" stroke-width="2.4" stroke-linecap="round"/>' +
          '<circle cx="38.2" cy="57.4" r="1.05" fill="#FBBF24"/>' +
          '<circle cx="81.8" cy="57.4" r="1.05" fill="#FBBF24"/>' +
          '<ellipse cx="38.5" cy="74" rx="5" ry="2.8" fill="#FDA4AF" opacity="0.82"/>' +
          '<ellipse cx="81.5" cy="74" rx="5" ry="2.8" fill="#FDA4AF" opacity="0.82"/>' +
          '<path d="M48 75 Q60 89.5 72 75 Z" fill="#17201A"/>' +
          '<path d="M53 81 Q60 86 67 81 Q60 78.5 53 81 Z" fill="#FB7185"/>' +
        '</g>';
      rightHandProp =
        '<g transform="translate(107, 43) rotate(14)">' +
          '<polygon points="-5,0 5,0 0,14" fill="#F59E0B" stroke="#D97706" stroke-width="1"/>' +
          '<circle cx="0" cy="-3" r="6.2" fill="#F472B6"/>' +
          '<circle cx="-3.5" cy="-1.5" r="3.2" fill="#FDE047"/>' +
          '<circle cx="3.5" cy="-1.5" r="3.2" fill="#34D399"/>' +
          '<circle cx="0" cy="-9" r="2" fill="#EF4444"/>' +
        '</g>';
    } else if (season === 'autumn') {
      headAccessory =
        '<g>' +
          '<path d="M35 46 C37 22 83 22 85 46 Z" fill="#EA580C"/>' +
          '<path d="M40 34 Q60 28 80 34" fill="none" stroke="#FDE047" stroke-width="3.5" stroke-linecap="round"/>' +
          '<rect x="32" y="40" width="56" height="10" rx="5" fill="#F59E0B"/>' +
          '<circle cx="60" cy="21" r="6.5" fill="#FEF3C7"/>' +
        '</g>';
      scarfLayer =
        '<g>' +
          '<rect x="29" y="85" width="62" height="9" rx="4.5" fill="#DC2626"/>' +
          '<path d="M72 91 L80 105 L71 107 L65 92 Z" fill="#B91C1C"/>' +
          '<line x1="40" y1="85" x2="40" y2="94" stroke="#FBBF24" stroke-width="3"/>' +
          '<line x1="56" y1="85" x2="56" y2="94" stroke="#FBBF24" stroke-width="3"/>' +
          '<line x1="72" y1="85" x2="72" y2="94" stroke="#FBBF24" stroke-width="3"/>' +
        '</g>';
      rightHandProp =
        '<g transform="translate(107, 44) rotate(8)">' +
          '<rect x="-5.5" y="-5" width="11" height="11" rx="2.5" fill="#FFF7ED" stroke="#C2410C" stroke-width="1.6"/>' +
          '<path d="M5.5 -2.5 Q9.5 -2.5 9.5 1 Q9.5 4.5 5.5 4.5" fill="none" stroke="#C2410C" stroke-width="1.6"/>' +
          '<path d="M-2 -8 Q-3 -12 -1 -14" fill="none" stroke="#FB923C" stroke-width="1.4" stroke-linecap="round"/>' +
          '<path d="M2 -8 Q1 -12 3 -14" fill="none" stroke="#FB923C" stroke-width="1.4" stroke-linecap="round"/>' +
        '</g>';
    } else if (season === 'winter') {
      headAccessory =
        '<g>' +
          '<path d="M35 46 C37 22 83 22 85 46 Z" fill="#0284C7"/>' +
          '<path d="M41 34 Q60 28 79 34" fill="none" stroke="#E0F2FE" stroke-width="3.4" stroke-dasharray="5 4" stroke-linecap="round"/>' +
          '<rect x="32" y="40" width="56" height="10" rx="5" fill="#38BDF8"/>' +
          '<circle cx="60" cy="21" r="6.8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>' +
        '</g>';
      scarfLayer =
        '<g>' +
          '<rect x="29" y="85" width="62" height="9" rx="4.5" fill="#0284C7"/>' +
          '<path d="M40 91 L33 105 L42 107 L48 92 Z" fill="#0369A1"/>' +
          '<line x1="44" y1="85" x2="44" y2="94" stroke="#E0F2FE" stroke-width="3"/>' +
          '<line x1="60" y1="85" x2="60" y2="94" stroke="#E0F2FE" stroke-width="3"/>' +
          '<line x1="76" y1="85" x2="76" y2="94" stroke="#E0F2FE" stroke-width="3"/>' +
        '</g>';
      rightHandProp =
        '<g transform="translate(107, 43)">' +
          '<line x1="0" y1="-9" x2="0" y2="9" stroke="#38BDF8" stroke-width="2.2" stroke-linecap="round"/>' +
          '<line x1="-9" y1="0" x2="9" y2="0" stroke="#38BDF8" stroke-width="2.2" stroke-linecap="round"/>' +
          '<line x1="-6.3" y1="-6.3" x2="6.3" y2="6.3" stroke="#38BDF8" stroke-width="2" stroke-linecap="round"/>' +
          '<line x1="6.3" y1="-6.3" x2="-6.3" y2="6.3" stroke="#38BDF8" stroke-width="2" stroke-linecap="round"/>' +
          '<circle cx="0" cy="0" r="2.6" fill="#FFFFFF"/>' +
        '</g>';
    } else if (season === 'christmas') {
      headAccessory =
        '<g>' +
          '<path d="M36 45 C42 17 77 15 92 36 C83 36 78 40 84 45 Z" fill="#DC2626"/>' +
          '<rect x="32" y="39" width="56" height="11" rx="5.5" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1.2"/>' +
          '<circle cx="93" cy="36" r="7" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1.2"/>' +
        '</g>';
      scarfLayer =
        '<g>' +
          '<rect x="29" y="85" width="62" height="9" rx="4.5" fill="#DC2626"/>' +
          '<path d="M40 91 L33 105 L42 107 L48 92 Z" fill="#991B1B"/>' +
          '<line x1="44" y1="85" x2="44" y2="94" stroke="#FEF08A" stroke-width="3"/>' +
          '<line x1="60" y1="85" x2="60" y2="94" stroke="#FEF08A" stroke-width="3"/>' +
          '<line x1="76" y1="85" x2="76" y2="94" stroke="#FEF08A" stroke-width="3"/>' +
        '</g>';
      rightHandProp =
        '<g transform="translate(107, 45) rotate(12)">' +
          '<path d="M0 10 V-5 A4.5 4.5 0 0 1 9 -5" fill="none" stroke="#FFFFFF" stroke-width="4.5" stroke-linecap="round"/>' +
          '<path d="M0 10 V-5 A4.5 4.5 0 0 1 9 -5" fill="none" stroke="#EF4444" stroke-width="4.5" stroke-dasharray="3 3" stroke-linecap="round"/>' +
        '</g>';
    }

    const topContentLayer = hasHat
      ? ''
      : (
          '<g class="kasse-groceries">' +
            '<g transform="translate(43, 37) rotate(-20)">' +
              '<rect x="-6.5" y="-17" width="13" height="29" rx="6.5" fill="#F2B866" stroke="#C58337" stroke-width="1.5"/>' +
              '<line x1="-3" y1="-10" x2="3" y2="-7" stroke="#C58337" stroke-width="1.5" stroke-linecap="round"/>' +
              '<line x1="-3" y1="-3" x2="3" y2="0" stroke="#C58337" stroke-width="1.5" stroke-linecap="round"/>' +
            '</g>' +
            '<path d="M54 43 C54 27 65 18 74 22 C68 27 65 34 65 43 Z" fill="#FACC15" stroke="#CA8A04" stroke-width="1.4" stroke-linejoin="round"/>' +
            '<circle cx="75" cy="39" r="8.5" fill="#EF4444"/>' +
            '<circle cx="72.5" cy="36.5" r="2.2" fill="#FCA5A5" opacity="0.8"/>' +
            '<path d="M75 30 Q78 24 83 26 Q80 31 75 30 Z" fill="#22C55E"/>' +
          '</g>' +
          '<path d="M44 46 V34 A16 16 0 0 1 76 34 V46" fill="none" stroke="#14492D" stroke-width="4.8" stroke-linecap="round"/>'
        );

    return (
      '<svg class="kasse-svg" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
        '<ellipse class="kasse-shadow" cx="60" cy="112" rx="28" ry="5.5" fill="#17201A"/>' +
        '<path class="kasse-sparkle" d="M13 28 L15.5 21 L18 28 L25 30.5 L18 33 L15.5 40 L13 33 L6 30.5 Z" fill="#FBBF24"/>' +
        '<path class="kasse-sparkle" style="animation-delay:0.25s;" d="M105 18 L107 13 L109 18 L114 20 L109 22 L107 27 L105 22 L100 20 Z" fill="#34D399"/>' +
        '<circle class="kasse-sparkle" style="animation-delay:0.45s;" cx="19" cy="86" r="3" fill="#F472B6"/>' +
        floatingFriend +
        '<g class="kasse-body-group">' +
          topContentLayer +
          '<g class="kasse-leg-left">' +
            '<path d="M47 95 L44 106" stroke="#14492D" stroke-width="4.8" stroke-linecap="round"/>' +
            '<ellipse cx="41" cy="107" rx="5.5" ry="3.2" fill="#14492D"/>' +
          '</g>' +
          '<g class="kasse-leg-right">' +
            '<path d="M73 95 L76 106" stroke="#14492D" stroke-width="4.8" stroke-linecap="round"/>' +
            '<ellipse cx="79" cy="107" rx="5.5" ry="3.2" fill="#14492D"/>' +
          '</g>' +
          '<g class="kasse-arm-left">' +
            '<path d="M30 67 Q14 57 12 44" fill="none" stroke="#14492D" stroke-width="4.8" stroke-linecap="round"/>' +
            '<circle cx="12" cy="43" r="4.8" fill="#FEF3C7" stroke="#14492D" stroke-width="1.8"/>' +
          '</g>' +
          '<g class="kasse-arm-right">' +
            '<path d="M90 67 Q105 57 107 45" fill="none" stroke="#14492D" stroke-width="4.8" stroke-linecap="round"/>' +
            rightHandProp +
            '<circle cx="107" cy="44" r="4.8" fill="#FEF3C7" stroke="#14492D" stroke-width="1.8"/>' +
          '</g>' +
          '<rect x="28" y="43" width="64" height="55" rx="14" fill="#1B6B42"/>' +
          '<rect x="32" y="47" width="56" height="47" rx="11" fill="#2CA363"/>' +
          '<path d="M37 51 H62" stroke="#6EE7B7" stroke-width="3" stroke-linecap="round" opacity="0.55"/>' +
          faceDetails +
          scarfLayer +
          headAccessory +
        '</g>' +
      '</svg>'
    );
  }

  const SEASON_THEMES = {
    spring: {
      stageBg: '#E0F2FE',
      cardBg: 'linear-gradient(180deg, #F0FDF4 0%, #FFFFFF 55%, #FDF2F8 100%)',
      overlayBg: 'rgba(20, 83, 45, 0.22)',
      cardBorder: '#F9A8D4',
      accent: '#1B5E3A',
      cheers: ['Vårfräscht handlat! 🌸', 'Full pott i butiken! ✨', 'Klara, färdiga – mot kassan! 🛍️'],
      particleType: 'blossom',
      colors: ['#F472B6', '#FBCFE8', '#34D399', '#FBBF24', '#A78BFA']
    },
    summer: {
      stageBg: '#BAE6FD',
      cardBg: 'linear-gradient(180deg, #FEFCE8 0%, #FFFFFF 55%, #E0F2FE 100%)',
      overlayBg: 'rgba(12, 74, 110, 0.22)',
      cardBorder: '#FACC15',
      accent: '#D97706',
      cheers: ['Sommarproffs! Mot kassan! ☀️', 'Snyggt handlat i värmen! 🍦', 'Dags att packa kassarna! 🍓'],
      particleType: 'summer',
      colors: ['#F59E0B', '#EF4444', '#10B981', '#38BDF8', '#FDE047']
    },
    autumn: {
      stageBg: '#FED7AA',
      cardBg: 'linear-gradient(180deg, #FFF7ED 0%, #FFFFFF 55%, #FEF3C7 100%)',
      overlayBg: 'rgba(124, 45, 18, 0.24)',
      cardBorder: '#FB923C',
      accent: '#C2410C',
      cheers: ['Höstmyset är räddat! 🍂', 'Inte en vara glömd! ☕', 'Proffshandlat! Mot kassan! 🍁'],
      particleType: 'leaf',
      colors: ['#EA580C', '#F59E0B', '#DC2626', '#EAB308', '#9A3412']
    },
    winter: {
      stageBg: '#BAE6FD',
      cardBg: 'linear-gradient(180deg, #F0F9FF 0%, #FFFFFF 55%, #E0F2FE 100%)',
      overlayBg: 'rgba(15, 23, 42, 0.26)',
      cardBorder: '#7DD3FC',
      accent: '#0369A1',
      cheers: ['Klara, färdiga – in i värmen! ❄️', 'Vinterproffs i butiken! ⭐', 'Allt klart – hem till myset! 🧣'],
      particleType: 'snow',
      colors: ['#38BDF8', '#93C5FD', '#FBBF24', '#FFFFFF', '#E0F2FE']
    },
    christmas: {
      stageBg: '#1E3A5F',
      cardBg: 'linear-gradient(180deg, #FEF2F2 0%, #FFFFFF 55%, #F0FDF4 100%)',
      overlayBg: 'rgba(30, 27, 75, 0.34)',
      cardBorder: '#F87171',
      accent: '#B91C1C',
      cheers: ['God jul-handling! 🎅', 'Julmaten är fixad – mot kassan! 🎄', 'Ho-ho-handlat! Inte en vara glömd! ⭐'],
      particleType: 'snow',
      colors: ['#EF4444', '#22C55E', '#FBBF24', '#FFFFFF', '#FCA5A5']
    }
  };

  function detectCurrentSeasonId() {
    const now = new Date();
    const m = now.getMonth(); /* 0 = jan, 11 = dec */
    const d = now.getDate();  /* 1–31 */
    if (m === 11 && d >= 20 && d <= 26) return 'christmas';
    if (m >= 2 && m <= 4) return 'spring';
    if (m >= 5 && m <= 7) return 'summer';
    if (m >= 8 && m <= 10) return 'autumn';
    return 'winter';
  }

  function closeCelebration() {
    const overlay = document.getElementById('celebrationOverlay');
    if (overlay) overlay.classList.remove('open');
    if (celebrationCloseTimer) {
      clearTimeout(celebrationCloseTimer);
      celebrationCloseTimer = null;
    }
    if (confettiAnimFrame) {
      cancelAnimationFrame(confettiAnimFrame);
      confettiAnimFrame = null;
    }
    const canvas = document.getElementById('confettiCanvas');
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
      canvas.style.display = 'none';
    }
  }

  function triggerCelebration() {
    const seasonId = detectCurrentSeasonId();
    const isDarkTheme = isNightThemeActive();
    const theme = SEASON_THEMES[seasonId] || SEASON_THEMES.winter;

    closeCelebration();
    playCelebrationSound();

    const overlay = document.getElementById('celebrationOverlay');
    const card = document.getElementById('celebrationCard');
    const stage = document.getElementById('celebrationStage');
    const title = document.getElementById('celebrationTitle');
    const sub = document.getElementById('celebrationSub');
    const progress = document.getElementById('celebrationProgress');

    if (overlay && card && stage && title && sub && progress) {
      overlay.style.background = isDarkTheme ? 'rgba(0, 0, 0, 0.56)' : theme.overlayBg;
      card.style.background = isDarkTheme
        ? 'linear-gradient(180deg, #2B2D30 0%, #242629 100%)'
        : theme.cardBg;
      card.style.borderColor = isDarkTheme ? '#4A4E54' : theme.cardBorder;
      stage.style.background = isDarkTheme ? '#1B1D20' : theme.stageBg;
      stage.innerHTML =
        buildSeasonSceneSvg(seasonId) +
        '<div class="celebration-sunburst" aria-hidden="true"></div>' +
        buildKasseSvg(seasonId);
      title.textContent = theme.cheers[Math.floor(Math.random() * theme.cheers.length)];
      sub.textContent = 'Allt i listan är avbockat!';
      progress.style.background = theme.accent;

      progress.style.animation = 'none';
      progress.offsetHeight;
      progress.style.animation = '';

      overlay.classList.add('open');
    }

    const canvas = document.getElementById('confettiCanvas');
    if (!canvas) {
      celebrationCloseTimer = setTimeout(closeCelebration, 3200);
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      celebrationCloseTimer = setTimeout(closeCelebration, 3200);
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    canvas.style.display = 'block';

    const particles = [];
    const count = isDarkTheme ? 42 : 64;
    const isSnowOrLeaf = theme.particleType === 'snow' || theme.particleType === 'leaf';

    for (let i = 0; i < count; i++) {
      particles.push({
        x: isSnowOrLeaf ? Math.random() * width : width * (0.2 + Math.random() * 0.6),
        y: isSnowOrLeaf ? -20 - Math.random() * (height * 0.45) : height * 0.35 + (Math.random() * 40 - 20),
        vx: isSnowOrLeaf ? (Math.random() - 0.5) * 2.2 : (Math.random() - 0.5) * 11,
        vy: isSnowOrLeaf ? 1.8 + Math.random() * 2.8 : -(4 + Math.random() * 8),
        size: 6 + Math.random() * 6,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.16,
        sway: Math.random() * Math.PI * 2,
        color: theme.colors[i % theme.colors.length],
        alpha: 1
      });
    }

    const startTime = performance.now();
    const duration = 3200;

    function step(now) {
      const elapsed = now - startTime;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (isSnowOrLeaf) {
          p.sway += 0.05;
          p.x += p.vx + Math.sin(p.sway) * 0.9;
          p.y += p.vy;
        } else {
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 0.25;
          p.vx *= 0.99;
        }
        p.rot += p.vrot;

        if (elapsed > duration * 0.72) {
          p.alpha = Math.max(0, 1 - (elapsed - duration * 0.72) / (duration * 0.28));
        }

        if (p.alpha > 0.02 && p.y < height + 30) {
          ctx.save();
          ctx.globalAlpha = isDarkTheme ? p.alpha * 0.62 : p.alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;

          if (theme.particleType === 'snow') {
            ctx.beginPath();
            ctx.arc(0, 0, p.size * 0.42, 0, Math.PI * 2);
            ctx.fill();
          } else if (theme.particleType === 'leaf' || theme.particleType === 'blossom') {
            ctx.beginPath();
            ctx.ellipse(0, 0, p.size * 0.65, p.size * 0.35, 0, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
          }
          ctx.restore();
        }
      }

      if (elapsed < duration) {
        confettiAnimFrame = requestAnimationFrame(step);
      } else {
        closeCelebration();
      }
    }

    confettiAnimFrame = requestAnimationFrame(step);
    celebrationCloseTimer = setTimeout(closeCelebration, duration);
  }

  window.Matlistan.Mascot = {
    init: function (deps) {
      if (deps && typeof deps.playCelebrationSound === 'function') {
        playCelebrationSoundFn = deps.playCelebrationSound;
      }
    },
    triggerCelebration: triggerCelebration,
    closeCelebration: closeCelebration
  };
})();
