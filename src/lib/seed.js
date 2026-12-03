import { todayISO } from './util'

// All seed records are SAMPLE / DEMO data (flagged demo: true) for one pilot block.
// Dates are relative to the day the demo data is loaded so the demo always looks current.

export function buildSeed() {
  const d = (n) => todayISO(n)
  const range = (from, to, skip = []) => {
    const out = []
    for (let i = from; i <= to; i++) if (!skip.includes(i)) out.push(d(i))
    return out
  }
  const now = Date.now()

  const villages = [
    { id: 'v_sir', ml: 'സിറുനാത്തൂർ', hi: 'सिरुनाथूर', kn: 'ಸಿರುನಾತೂರ್', name: 'Sirunathur', ta: 'சிறுநாத்தூர்', lat: 12.231, lng: 79.072 },
    { id: 'v_kil', ml: 'കീഴ്നാത്തൂർ', hi: 'कीलनाथूर', kn: 'ಕೀಳ್ನಾತೂರ್', name: 'Kilnathur', ta: 'கீழ்நாத்தூர்', lat: 12.248, lng: 79.091 },
    { id: 'v_mel', ml: 'മേൽപ്പേട്ട', hi: 'मेलपेट्टै', kn: 'ಮೇಲ್‌ಪೇಟೆ', name: 'Melpettai', ta: 'மேல்பேட்டை', lat: 12.212, lng: 79.098 },
    { id: 'v_put', ml: 'പുതൂർ', hi: 'पुतूर', kn: 'ಪುತ್ತೂರ್', name: 'Puthur', ta: 'புதூர்', lat: 12.256, lng: 79.054 },
    { id: 'v_vad', ml: 'വടക്കുപ്പട്ട്', hi: 'वडक्कुपट्टु', kn: 'ವಡಕ್ಕುಪಟ್ಟು', name: 'Vadakkupattu', ta: 'வடக்குப்பட்டு', lat: 12.276, lng: 79.083 },
    { id: 'v_then', ml: 'തെങ്കര', hi: 'तेनकरै', kn: 'ತೆಂಕರೈ', name: 'Thenkarai', ta: 'தென்கரை', lat: 12.196, lng: 79.061 },
    { id: 'v_per', ml: 'പെരിയകുളം', hi: 'पेरियकुलम', kn: 'ಪೆರಿಯಕುಳಂ', name: 'Periyakulam', ta: 'பெரியகுளம்', lat: 12.226, lng: 79.121 },
  ].map((v) => ({ ...v, state: 'Tamil Nadu', district: 'Tiruvannamalai', block: 'Tiruvannamalai' }))

  const masters = {
    crops: [
      { id: 'paddy', ml: 'നെല്ല്', hi: 'धान', kn: 'ಭತ್ತ', en: 'Paddy', ta: 'நெல்' },
      { id: 'sugarcane', ml: 'കരിമ്പ്', hi: 'गन्ना', kn: 'ಕಬ್ಬು', en: 'Sugarcane', ta: 'கரும்பு' },
      { id: 'groundnut', ml: 'നിലക്കടല', hi: 'मूंगफली', kn: 'ಶೇಂಗಾ', en: 'Groundnut', ta: 'நிலக்கடலை' },
      { id: 'banana', ml: 'വാഴ', hi: 'केला', kn: 'ಬಾಳೆ', en: 'Banana', ta: 'வாழை' },
      { id: 'coconut', ml: 'തെങ്ങ്', hi: 'नारियल', kn: 'ತೆಂಗು', en: 'Coconut', ta: 'தென்னை' },
      { id: 'vegetables', ml: 'പച്ചക്കറികൾ', hi: 'सब्ज़ियाँ', kn: 'ತರಕಾರಿಗಳು', en: 'Vegetables', ta: 'காய்கறிகள்' },
    ],
    types: {
      machinery: [
        { id: 'harvester', ml: 'കൊയ്ത്ത് യന്ത്രം', hi: 'कंबाइन हार्वेस्टर', kn: 'ಕೊಯ್ಲು ಯಂತ್ರ', en: 'Combine harvester', ta: 'அறுவடை இயந்திரம்' },
        { id: 'rotavator', ml: 'ട്രാക്ടർ (റോട്ടവേറ്റർ)', hi: 'ट्रैक्टर (रोटावेटर)', kn: 'ಟ್ರ್ಯಾಕ್ಟರ್ (ರೋಟವೇಟರ್)', en: 'Tractor with rotavator', ta: 'டிராக்டர் (ரோட்டவேட்டர்)' },
        { id: 'transplanter', ml: 'ഞാറുനടീൽ യന്ത്രം', hi: 'धान रोपाई मशीन', kn: 'ನಾಟಿ ಯಂತ್ರ', en: 'Paddy transplanter', ta: 'நாற்று நடவு இயந்திரம்' },
        { id: 'baler', ml: 'വൈക്കോൽ കെട്ട് യന്ത്രം', hi: 'पुआल बेलर', kn: 'ಹುಲ್ಲು ಕಟ್ಟುವ ಯಂತ್ರ', en: 'Straw baler', ta: 'வைக்கோல் கட்டும் இயந்திரம்' },
        { id: 'sprayer', ml: 'പവർ സ്പ്രേയർ', hi: 'पावर स्प्रेयर', kn: 'ಪವರ್ ಸಿಂಪಡಣೆ ಯಂತ್ರ', en: 'Power sprayer', ta: 'தெளிப்பான்' },
      ],
      labour: [
        { id: 'harvest_labour', ml: 'കൊയ്ത്ത് തൊഴിലാളികൾ', hi: 'कटाई मज़दूर', kn: 'ಕೊಯ್ಲು ಕಾರ್ಮಿಕರು', en: 'Harvest labour', ta: 'அறுவடை கூலியாட்கள்' },
        { id: 'transplant_labour', ml: 'ഞാറുനടീൽ തൊഴിലാളികൾ', hi: 'रोपाई मज़दूर', kn: 'ನಾಟಿ ಕಾರ್ಮಿಕರು', en: 'Transplanting labour', ta: 'நடவு கூலியாட்கள்' },
        { id: 'general_labour', ml: 'പൊതു കൃഷിപ്പണി', hi: 'सामान्य खेत काम', kn: 'ಸಾಮಾನ್ಯ ಹೊಲದ ಕೆಲಸ', en: 'General farm work', ta: 'பொது வயல் வேலை' },
      ],
      transport: [
        { id: 'tractor_trailer', ml: 'ട്രാക്ടർ ട്രെയിലർ', hi: 'ट्रैक्टर ट्रॉली', kn: 'ಟ್ರ್ಯಾಕ್ಟರ್ ಟ್ರೇಲರ್', en: 'Tractor trailer', ta: 'டிராக்டர் டிரெய்லர்' },
        { id: 'mini_truck', ml: 'മിനി ട്രക്ക്', hi: 'मिनी ट्रक', kn: 'ಮಿನಿ ಟ್ರಕ್', en: 'Mini truck', ta: 'சிறிய லாரி' },
        { id: 'lorry', ml: 'ലോറി', hi: 'लॉरी', kn: 'ಲಾರಿ', en: 'Lorry', ta: 'லாரி' },
      ],
      drying: [
        { id: 'drying_yard', ml: 'ഉണക്കൽ കളം', hi: 'सुखाने का यार्ड', kn: 'ಒಣಗಿಸುವ ಕಣ', en: 'Drying yard', ta: 'உலர்த்தும் களம்' },
        { id: 'dryer', ml: 'യന്ത്ര ഡ്രയർ', hi: 'मशीन ड्रायर', kn: 'ಯಾಂತ್ರಿಕ ಡ್ರೈಯರ್', en: 'Mechanical dryer', ta: 'இயந்திர உலர்த்தி' },
      ],
      storage: [
        { id: 'godown', ml: 'ഗോഡൗൺ', hi: 'गोदाम', kn: 'ಗೋದಾಮು', en: 'Godown / warehouse', ta: 'கிடங்கு' },
      ],
      processing: [
        { id: 'rice_mill', ml: 'അരി മിൽ', hi: 'चावल मिल', kn: 'ಅಕ್ಕಿ ಗಿರಣಿ', en: 'Rice mill', ta: 'அரிசி ஆலை' },
        { id: 'oil_mill', ml: 'എണ്ണ മിൽ', hi: 'तेल मिल', kn: 'ಎಣ್ಣೆ ಗಿರಣಿ', en: 'Oil mill', ta: 'எண்ணெய் ஆலை' },
      ],
    },
    materials: [
      { id: 'paddy_straw', ml: 'നെല്ല് വൈക്കോൽ', hi: 'धान की पराली', kn: 'ಭತ್ತದ ಹುಲ್ಲು', en: 'Paddy straw', ta: 'நெல் வைக்கோல்', crop: 'paddy', users: 'Mushroom growers, cattle farms, compost users' },
      { id: 'paddy_husk', ml: 'നെല്ലുമി', hi: 'धान की भूसी', kn: 'ಭತ್ತದ ಹೊಟ್ಟು', en: 'Paddy husk', ta: 'நெல் உமி', crop: 'paddy', users: 'Biomass and processing industries' },
      { id: 'rice_bran', ml: 'തവിട്', hi: 'चावल की भूसी (चोकर)', kn: 'ಅಕ್ಕಿ ತೌಡು', en: 'Rice bran', ta: 'அரிசி தவிடு', crop: 'paddy', users: 'Feed manufacturers' },
      { id: 'banana_stem', ml: 'വാഴത്തട', hi: 'केले का तना', kn: 'ಬಾಳೆ ದಿಂಡು', en: 'Banana pseudostem', ta: 'வாழைத் தண்டு', crop: 'banana', users: 'Fibre extraction units' },
      { id: 'groundnut_shell', ml: 'നിലക്കടല തോട് / വള്ളി', hi: 'मूंगफली छिलका / बेल', kn: 'ಶೇಂಗಾ ಸಿಪ್ಪೆ / ಬಳ್ಳಿ', en: 'Groundnut shells / haulms', ta: 'நிலக்கடலை ஓடு / கொடி', crop: 'groundnut', users: 'Biomass users, compost units, livestock farms' },
      { id: 'cane_trash', ml: 'കരിമ്പിൻ ചണ്ടി / പ്രസ്‌മഡ്', hi: 'गन्ने की पत्ती / प्रेस मड', kn: 'ಕಬ್ಬಿನ ತರಗು / ಪ್ರೆಸ್ ಮಡ್', en: 'Sugarcane trash / press mud', ta: 'கரும்பு சோகை / அழுக்கு', crop: 'sugarcane', users: 'Compost, bioenergy, soil-input makers' },
      { id: 'coconut_husk', ml: 'ചകിരി / ചിരട്ട / ചകിരിച്ചോറ്', hi: 'नारियल भूसी / खोल / कॉयर पिथ', kn: 'ತೆಂಗಿನ ಸಿಪ್ಪೆ / ಚಿಪ್ಪು / ನಾರಿನ ಪುಡಿ', en: 'Coconut husk / shells / coir pith', ta: 'தேங்காய் மட்டை / ஓடு / நார்க்கழிவு', crop: 'coconut', users: 'Coir and growing-media industries' },
      { id: 'veg_residue', ml: 'പച്ചക്കറി അവശിഷ്ടം', hi: 'सब्ज़ी अवशेष', kn: 'ತರಕಾರಿ ಉಳಿಕೆ', en: 'Vegetable residues', ta: 'காய்கறிக் கழிவுகள்', crop: 'vegetables', users: 'Compost and biogas units' },
    ],
    // admin-approved equivalents for residue matching
    equivalents: [],
  }

  const U = (id, name, ta, roles, village, extra = {}) => ({
    id, name, nameTa: ta, phone: '9' + String(Math.abs(hash(id)) % 1e9).padStart(9, '0'),
    roles, village, lang: 'en', verified: true, status: 'active', demo: true, createdAt: now, ...extra,
  })
  const users = [
    U('u_murugan', 'Murugan', 'முருகன்', ['farmer'], 'v_sir'),
    U('u_selvi', 'Selvi', 'செல்வி', ['farmer'], 'v_kil'),
    U('u_ravi', 'Ravi', 'ரவி', ['farmer'], 'v_put'),
    U('u_kannan', 'Kannan', 'கண்ணன்', ['farmer'], 'v_mel'),
    U('u_kumar', 'Kumar Agro Services', 'குமார் அக்ரோ சேவை', ['machinery'], 'v_kil'),
    U('u_arul', 'Arul Machinery', 'அருள் இயந்திரங்கள்', ['machinery'], 'v_per'),
    U('u_lakshmi', 'Lakshmi (labour group)', 'லட்சுமி (கூலியாட்கள் குழு)', ['labour'], 'v_sir'),
    U('u_senthil', 'Senthil Transport', 'செந்தில் போக்குவரத்து', ['transport'], 'v_mel'),
    U('u_mill', 'Sri Lakshmi Rice Mill', 'ஸ்ரீ லட்சுமி அரிசி ஆலை', ['processing'], 'v_mel'),
    U('u_dry', 'Vadakkupattu Drying Yard', 'வடக்குப்பட்டு உலர் களம்', ['processing'], 'v_vad'),
    U('u_anitha', 'Anitha Mushroom Farm', 'அனிதா காளான் பண்ணை', ['buyer'], 'v_put'),
    U('u_green', 'Green Earth Compost', 'கிரீன் எர்த் உரம்', ['buyer'], 'v_then'),
    U('u_new', 'Pandian (new provider)', 'பாண்டியன் (புதிய வழங்குநர்)', ['machinery'], 'v_then', { verified: false }),
    U('u_admin', 'Block Admin', 'வட்டார நிர்வாகி', ['admin'], 'v_sir'),
  ]

  const L = (id, providerId, category, type, village, o) => ({
    id, providerId, category, type, village, status: 'active', verified: true, demo: true,
    availableDates: range(0, 21), createdAt: now, ...o,
  })
  const listings = [
    L('l_harv1', 'u_kumar', 'machinery', 'harvester', 'v_kil', { title: 'Combine harvester (track type)', capacity: 8, rate: 2500, visitFee: 1500, radius: 15, availableDates: range(0, 21, [5, 6]) }),
    L('l_harv2', 'u_arul', 'machinery', 'harvester', 'v_per', { title: 'Combine harvester (wheel type)', capacity: 6, rate: 2300, visitFee: 2000, radius: 12, availableDates: range(0, 21, [2]) }),
    L('l_rota', 'u_arul', 'machinery', 'rotavator', 'v_per', { title: 'Tractor + rotavator', capacity: 5, rate: 1400, visitFee: 500, radius: 10 }),
    L('l_baler', 'u_kumar', 'machinery', 'baler', 'v_kil', { title: 'Straw baler', capacity: 10, rate: 900, visitFee: 800, radius: 15 }),
    L('l_lab', 'u_lakshmi', 'labour', 'harvest_labour', 'v_sir', { title: 'Harvest & bundling team', capacity: 12, rate: 550, radius: 10 }),
    L('l_lab2', 'u_lakshmi', 'labour', 'transplant_labour', 'v_sir', { title: 'Transplanting team', capacity: 15, rate: 500, radius: 10 }),
    L('l_trk1', 'u_senthil', 'transport', 'tractor_trailer', 'v_mel', { title: 'Tractor trailer (3 t)', capacity: 9000, loadPerTrip: 3000, rate: 1200, radius: 20 }),
    L('l_trk2', 'u_senthil', 'transport', 'mini_truck', 'v_mel', { title: 'Mini truck (1.5 t)', capacity: 6000, loadPerTrip: 1500, rate: 900, radius: 25 }),
    L('l_mill', 'u_mill', 'processing', 'rice_mill', 'v_mel', { title: 'Paddy hulling & polishing', capacity: 10000, rate: 180, radius: 30 }),
    L('l_yard', 'u_dry', 'drying', 'drying_yard', 'v_vad', { title: 'Cement drying yard (covered area)', capacity: 6000, rate: 40, radius: 20 }),
    L('l_dryer', 'u_mill', 'drying', 'dryer', 'v_mel', { title: 'Mechanical paddy dryer', capacity: 4000, rate: 90, radius: 30 }),
    L('l_godown', 'u_dry', 'storage', 'godown', 'v_vad', { title: 'Dry godown storage', capacity: 20000, rate: 25, radius: 25 }),
    L('l_new', 'u_new', 'machinery', 'harvester', 'v_then', { title: 'Combine harvester', capacity: 6, rate: 2200, visitFee: 1200, radius: 15, verified: false, status: 'pending' }),
  ]

  const R = (id, requesterId, category, type, village, o) => ({
    id, requesterId, category, type, village, module: 'direct', status: 'open', poolOk: false, maxDistance: 15,
    crop: 'paddy', createdAt: now, demo: true, ...o,
  })
  const requests = [
    R('r_selvi', 'u_selvi', 'machinery', 'harvester', 'v_kil', { qty: 1.5, date: d(3), poolOk: true, module: 'pool', notes: 'Samba paddy, field ready' }),
    R('r_ravi', 'u_ravi', 'machinery', 'harvester', 'v_put', { qty: 1, date: d(4), poolOk: true, module: 'pool' }),
    R('r_kannan_lab', 'u_kannan', 'labour', 'harvest_labour', 'v_mel', { qty: 6, date: d(6), module: 'direct' }),
    R('r_kannan_trk', 'u_kannan', 'transport', '', 'v_mel', { qty: 2500, date: d(7), module: 'direct' }),
  ]

  const RS = (id, sellerId, material, village, o) => ({
    id, sellerId, material, village, unit: 'kg', condition: 'dry', negotiable: true, pickup: 'buyer_pickup',
    availableFrom: d(0), expiry: d(30), status: 'active', demo: true, createdAt: now, ...o,
  })
  const residues = [
    RS('rs_selvi', 'u_selvi', 'paddy_straw', 'v_kil', { sourceCrop: 'paddy', qty: 300, price: 3, quality: 'Baled, stored under shed' }),
    RS('rs_ravi', 'u_ravi', 'paddy_straw', 'v_put', { sourceCrop: 'paddy', qty: 500, price: 2.5, quality: 'Loose straw, dry' }),
    RS('rs_kannan', 'u_kannan', 'paddy_straw', 'v_mel', { sourceCrop: 'paddy', qty: 800, price: 2.8, availableFrom: d(5), quality: 'Will be ready after harvest' }),
    RS('rs_banana', 'u_kannan', 'banana_stem', 'v_mel', { sourceCrop: 'banana', qty: 2000, price: 1, condition: 'wet', quality: 'Fresh pseudostem after bunch harvest' }),
    RS('rs_gnut', 'u_selvi', 'groundnut_shell', 'v_kil', { sourceCrop: 'groundnut', qty: 600, price: 4, quality: 'Clean shells' }),
  ]

  const buyerReqs = [
    { id: 'br_green', buyerId: 'u_green', material: 'veg_residue', qty: 2000, unit: 'kg', condition: 'any', village: 'v_then', maxDistance: 20, budgetMin: 0.5, budgetMax: 1.5, requiredBy: d(14), pickup: 'buyer_pickup', status: 'open', demo: true, createdAt: now, notes: 'For compost windrows' },
    { id: 'br_green2', buyerId: 'u_green', material: 'groundnut_shell', qty: 1000, unit: 'kg', condition: 'dry', village: 'v_then', maxDistance: 20, budgetMin: 3, budgetMax: 4.5, requiredBy: d(10), pickup: 'buyer_pickup', status: 'open', demo: true, createdAt: now },
  ]

  const bookings = [
    { id: 'b_seed1', requestIds: ['r_kannan_lab'], listingId: 'l_lab', providerId: 'u_lakshmi', farmerIds: ['u_kannan'], date: d(6), qty: 6, rate: 550, estCost: 3300, status: 'accepted', createdAt: now, demo: true },
  ]

  const notifications = []
  const reports = [
    { id: 'rep_1', reporterId: 'u_ravi', targetType: 'listing', targetId: 'l_new', reason: 'Not sure this harvester exists; number not reachable', status: 'open', createdAt: now },
  ]

  return {
    version: 1,
    seededAt: now,
    villages, masters, users, listings, requests, bookings, plans: [], groups: [],
    residues, buyerReqs, offers: [], notifications, reports, audit: [],
  }
}

function hash(s) {
  let h = 7
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0
  return h
}
