// OWNER: Tirth (apps/web). All user-visible strings live here (no inline UI copy in components).
// Hinglish default; Hindi, Gujarati and English supported cleanly.

export type UiLang = 'hinglish' | 'hi' | 'gu' | 'en';
export type SpeechLang = 'hi-IN' | 'gu-IN' | 'en-IN';
export type ThemeId = 'parchment' | 'night';

export interface Strings {
  todaySales: string;
  counterHero: string;
  remindAll: string;
  reviewReminders: string;
  supplierDraft: string;
  appName: string;
  tagline: string;
  loading: string;
  retry: string;
  cancel: string;
  close: string;
  skip: string;
  next: string;
  done: string;
  back: string;
  yes: string;
  no: string;
  undo: string;
  undoneBadge: string;
  undoLastHint: string;
  undone: string;
  nothingToUndo: string;
  round2Note: string;
  cancelledNote: string;
  offlineBadge: string;
  mockBadge: string;
  savedPrefix: string;
  notePrefix: string;
  answerPrefix: string;
  youLabel: string;
  mitraLabel: string;
  historyToggle: (n: number) => string;
  historyHide: string;
  parsedMeta: (ms: number | undefined, layer: string | undefined) => string;

  // Navigation
  navHome: string;
  navCustomers: string;
  navSuppliers: string;
  navToday: string;
  navSettings: string;
  navSpeak: string;
  statusMicReady: string;
  statusMicOff: string;
  locationRefreshLabel: string;
  inputPlaceholder: string;
  quickHistory: string;
  quickRemind: string;
  quickBillScan: string;
  lastEntryLabel: string;
  viewLedgerLabel: string;
  walkInSaleLabel: string;
  txBadgeUdhaar: string;
  txBadgePaid: string;
  txBadgeCash: string;
  txBadgeUpi: string;
  txBadgePurchase: string;
  txBadgePaymentOut: string;
  historySheetTitle: string;
  historyEmptyTitle: string;
  historyEmptyBody: string;
  remindSheetTitle: string;
  remindEmptyTitle: string;
  remindEmptyBody: string;
  remindReviewHint: string;
  statusInstallLater: string;
  statusInstallNow: string;
  toastHeader: string;
  zeroAmountError: string;
  welcomeLink: string;

  // Languages
  speechLangLabel: string;
  speechHi: string;
  speechGu: string;
  speechEn: string;
  uiLangLabel: string;
  uiHinglish: string;
  uiHi: string;
  uiGu: string;
  uiEn: string;

  // Voice & Home Counter
  typeHere: string;
  send: string;
  micStart: string;
  micStop: string;
  micListening: string;
  micThinking: string;
  micTapHint: string;
  micSpaceHint: string;
  micUnsupported: string;
  micErrPermission: string;
  micErrNetwork: string;
  micErrNoMatch: string;
  micErrSilence: string;
  micErrGeneric: string;
  counterEmptyTitle: string;
  counterEmptyBody: string;
  promptBalanceTpl: (name: string) => string;
  promptReminderTpl: (name: string) => string;
  promptSummary: string;
  promptSaleGeneric: string;
  promptPaymentGeneric: string;
  promptUndoGeneric: string;
  sendWhatsApp: string;
  payUpi: string;
  openKhata: string;
  serverDown: string;
  serverTimeout: string;
  setupNoDb: (why: string) => string;
  setupNoAi: (keys: string) => string;
  // learning the shop's language (v1.2)
  setupNoLearning: string;
  editEntry: string;
  fixSave: string;
  fieldParty: string;
  fieldItem: string;
  fieldQty: string;
  fieldUnit: string;
  fieldAmount: string;
  newPartyOption: (name: string) => string;
  learnedBadge: string;
  /** Khata score badge for a customer with too little history to judge (band 'new') */
  khataNew: string;
  suggestionAsk: (phrase: string, label: string) => string;
  fixQueued: string;
  fixSynced: (n: number) => string;
  fixFailed: (why: string) => string;
  learnedTitle: string;
  learnedHint: string;
  learnedEmpty: string;
  learnedTrusted: string;
  learnedOnce: (n: number) => string;
  learnedOffline: string;

  // Pakka & HoldSeal
  pakkaTitle: string;
  pakkaHint: string;
  pakkaDefault: string;
  holdSealLabel: string;
  holdSealHolding: string;
  holdSealHint: string;
  holdSealKeyboard: string;
  holdSealConfirmed: string;
  holdSealConfirmAlt: string;

  // Engine Replies
  balanceReply: (name: string, formatted: string) => string;
  summaryReply: (total: string, upi: string, cash: string, udhaarGiven: string, udhaarBack: string) => string;
  reminderReply: (name: string, formatted: string) => string;
  reminderNoPhone: (name: string) => string;
  reminderNoDue: (name: string) => string;
  saveFailed: string;
  engineFailed: string;
  partyLookupFailed: string;

  // Payment methods
  methodUpi: string;
  methodCash: string;
  methodCard: string;
  methodUdhaar: string;

  // Parties (Customers / Suppliers)
  customersTitle: string;
  suppliersTitle: string;
  totalReceivable: string;
  totalPayable: string;
  partiesCount: (n: number) => string;
  dueLabel: string;
  settledLabel: string;
  search: string;
  clearSearch: string;
  filterAll: string;
  filterMostDue: string;
  filterRecent: string;
  rowActionsLabel: string;
  refreshLabel: string;
  swipeRemind: string;
  noCustomersTitle: string;
  noCustomersBody: string;
  noSuppliersTitle: string;
  noSuppliersBody: string;
  noMatchesTitle: string;
  noMatchesBody: string;
  goToMic: string;
  customerRole: string;
  supplierRole: string;
  limitLabel: (pct: number) => string;

  // LedgerBook
  ledgerTitle: string;
  ledgerEmptyTitle: string;
  ledgerEmptyBody: string;
  ledgerNotFoundTitle: string;
  ledgerNotFoundBody: string;
  runningBalance: string;
  showUpiQr: string;
  hideUpiQr: string;
  upiQrTitle: string;
  upiQrMissing: string;
  copyUpi: string;
  upiCopied: string;
  openUpiApp: string;
  missingPhoneHint: string;
  entriesLabel: (n: number) => string;
  entriesMoreLabel: (n: number) => string;
  loadMore: string;
  splitBarLabel: string;
  lastUpdatedLabel: (time: string) => string;

  // Today & Live Rail
  todayTitle: string;
  todayCollected: string;
  todayUpi: string;
  todayCash: string;
  todayCard: string;
  todayUdhaarGiven: string;
  todayUdhaarBack: string;
  todayTrendLabel: string;
  todayEmptyTitle: string;
  todayEmptyBody: string;
  speakSummary: string;
  stopSpeaking: string;
  speakUnsupported: string;
  liveLedgerTitle: string;
  openToday: string;
  openCustomers: string;
  topDuesTitle: string;

  // Onboarding
  onboardingWelcome: string;
  onboardingLangTitle: string;
  onboardingLangBody: string;
  onboardingMicTitle: string;
  onboardingMicBody: string;
  onboardingMicAllow: string;
  onboardingMicGranted: string;
  onboardingMicDenied: string;
  onboardingTryTitle: string;
  onboardingTryBody: string;
  onboardingStartBtn: string;

  // Settings & Themes
  settingsTitle: string;
  shopSection: string;
  shopNameLabel: string;
  upiIdLabel: string;
  confirmLimitLabel: string;
  shopReadOnlyHint: string;
  notSet: string;
  themeSection: string;
  themeParchment: string;
  themeParchmentDesc: string;
  themeNight: string;
  themeNightDesc: string;
  soundLabel: string;
  soundHint: string;
  volumeLabel: string;
  soundOn: string;
  soundOff: string;
  soundTest: string;
  perfLabel: string;
  perfAuto: string;
  perfFull: string;
  perfLite: string;
  perfLiteActive: string;
  perfFullActive: string;
  installSection: string;
  installButton: string;
  installedLabel: string;
  iosInstallHint: string;
  desktopInstallHint: string;
  androidInstallHint: string;
  connectionSection: string;
  modeMock: string;
  modeLive: string;

  // Errors & Boundary
  loadErrorTitle: string;
  loadErrorBody: string;
  boundaryTitle: string;
  boundaryBody: string;
  reloadApp: string;
  notFoundTitle: string;
  notFoundBody: string;
  goHome: string;
  apiUrlMissingTitle: string;
  apiUrlMissingBody: string;

  // Editorial /welcome story
  storySkip: string;
  storyHeroTitle: string;
  storyHeroSub: string;
  storyHeroCta: string;
  storyMarigoldEyebrow: string;
  storyMarigoldSub: string;
  storyMarigoldTitle: string;
  storyStatementBefore: string;
  storyStatementHighlight: string;
  storyStatementAfter: string;
  fig1Caption: string;
  fig2Caption: string;
  fig3Caption: string;
  fig4Caption: string;
  figLabelCustomer: string;
  figLabelSupplier: string;
  figLabelUpi: string;
  figLabelStock: string;
  storyClosingTitle: string;
  storyClosingCta: string;
  storyClosingLiveTpl: (formatted: string) => string;
  storyClosingFallback: string;
  storyFooterLine: string;
  storyFooterOpenApp: string;
  storyFooterSettings: string;
  storyExample1: string;
  storyExample2: string;
  storyExample3: string;
}

export const STRINGS: Record<UiLang, Strings> = {
  hinglish: {
    todaySales: "Bikri",
    counterHero: "Hisaab {{bolo}}",
    remindAll: "Sabko reminder bhejo",
    reviewReminders: "Har message WhatsApp mein dekh kar bhejo.",
    supplierDraft: "Namaste {name}, {shop} se aapko {amount} dene hain. Kripya hisaab confirm karein.",
    appName: 'Vyapaar Mitra',
    tagline: 'Bolke hisaab rakho',
    loading: 'Load ho raha hai…',
    retry: 'Dobara try karo',
    cancel: 'Band karo',
    close: 'Close',
    skip: 'Skip',
    next: 'Aage',
    done: 'Ho gaya',
    back: 'Peeche',
    yes: 'Haan',
    no: 'Nahi',
    undo: 'Undo',
    undoneBadge: 'Undone',
    undoLastHint: 'Last entry undo karega',
    undone: 'Last entry hata di',
    nothingToUndo: 'Kuch undo karne ko nahi hai',
    round2Note: 'Round 2 me save hoga',
    cancelledNote: 'Cancel kar diya — kuch save nahi hua.',
    offlineBadge: 'Offline',
    mockBadge: 'Mock',
    savedPrefix: 'Save hua',
    notePrefix: 'Note',
    answerPrefix: 'Jawab',
    youLabel: 'Aap',
    mitraLabel: 'Mitra',
    historyToggle: (n) => `Pichli ${n} entries dikhao`,
    historyHide: 'History chhupao',
    parsedMeta: (ms, layer) =>
      ms !== undefined && layer ? `parsed in ${ms} ms by ${layer}` : layer ? `by ${layer}` : '',

    navHome: 'Counter',
    navCustomers: 'Grahak',
    navSuppliers: 'Supplier',
    navToday: 'Aaj',
    navSettings: 'Settings',
    navSpeak: 'Bolo',
    statusMicReady: 'Mic ready',
    statusMicOff: 'Type mode',
    statusInstallLater: 'Later',
    statusInstallNow: 'Install',
    toastHeader: 'Notification from Mitra',
    zeroAmountError: 'Amount batao',
    locationRefreshLabel: 'Asli jagah refresh karo',
    inputPlaceholder: 'Entry likho ya sawaal poochho...',
    quickHistory: 'History',
    quickRemind: 'Remind',
    quickBillScan: 'Bill scan',
    lastEntryLabel: 'Last entry',
    viewLedgerLabel: 'View ledger',
    walkInSaleLabel: 'Cash sale',
    txBadgeUdhaar: 'Udhaar',
    txBadgePaid: 'Payment received',
    txBadgeCash: 'Cash sale',
    txBadgeUpi: 'UPI',
    txBadgePurchase: 'Purchase',
    txBadgePaymentOut: 'Payment sent',
    historySheetTitle: 'Recent history',
    historyEmptyTitle: 'Abhi koi entry nahi hai',
    historyEmptyBody: 'Counter se bol kar ya likh kar entry save karo.',
    remindSheetTitle: 'Payment reminders',
    remindEmptyTitle: 'Sabka hisaab clear hai',
    remindEmptyBody: 'Kisi grahak ka udhaar baaki nahi hai.',
    remindReviewHint: 'WhatsApp bhejne se pehle message check karo. Kuch bhi apne aap nahi jata.',
    welcomeLink: 'Story dekho',

    speechLangLabel: 'Bolne ki bhasha',
    speechHi: 'हिंदी',
    speechGu: 'ગુજરાતી',
    speechEn: 'Hinglish',
    uiLangLabel: 'App ki bhasha',
    uiHinglish: 'Hinglish',
    uiHi: 'हिंदी',
    uiGu: 'ગુજરાતી',
    uiEn: 'English',

    typeHere: 'Ya yahan likho…',
    send: 'Bhejo',
    micStart: 'Mic chalu karo',
    micStop: 'Mic band karo',
    micListening: 'Sun raha hu…',
    micThinking: 'Samajh raha hu…',
    micTapHint: 'Bolne ke liye orb dabao',
    micSpaceHint: 'Space dabao',
    micUnsupported: 'Voice ke liye Chrome use karo — type karke sab chalega.',
    micErrPermission: 'Mic permission nahi mili. Settings me allow karo ya neeche likho.',
    micErrNetwork: 'Internet issue lag raha hai. Type karke entry kar sakte ho.',
    micErrNoMatch: 'Saaf sunai nahi diya. Phir se bolo ya type karo.',
    micErrSilence: 'Kuch sunai nahi diya. Orb tap karke phir bolo.',
    micErrGeneric: 'Mic kaam nahi kiya. Neeche type karo.',
    counterEmptyTitle: 'Bolke hisaab shuru karo',
    counterEmptyBody: 'Sale, payment, udhaar ya balance — sab ek line me.',
    promptBalanceTpl: (name) => `${name} ka kitna baaki?`,
    promptReminderTpl: (name) => `${name} ko reminder bhejo`,
    promptSummary: 'Aaj kitna bika?',
    promptSaleGeneric: '2 kilo cheeni udhaar',
    promptPaymentGeneric: '50 UPI baaki cash',
    promptUndoGeneric: 'Last wala galat tha',
    sendWhatsApp: 'WhatsApp bhejo',
    payUpi: 'UPI se pay',
    openKhata: 'Khata page',
    serverDown: 'Server se connect nahi ho paya. Check karo ki npm run demo chal raha hai.',
    serverTimeout: 'AI thoda slow chal raha hai — dobara bolo ya likho.',
    setupNoDb: (why) => `Demo data chal raha hai, Supabase nahi: ${why}. Entries database me save nahi hongi.`,
    setupNoAi: (keys) => `AI band hai: .env me ${keys} nahi hai. Mushkil sentence aur salah offline jawab denge.`,
    setupNoLearning: "Seekhna band hai: database me supabase/migrations/005_learning.sql chalao.",
    editEntry: "Badlo",
    fixSave: "Theek karo",
    fieldParty: "Grahak / supplier",
    fieldItem: "Saman",
    fieldQty: "Kitna",
    fieldUnit: "Unit",
    fieldAmount: "Rakam ₹",
    newPartyOption: (name) => `${name} (naya)`,
    learnedBadge: "Sikh liya ✓",
    khataNew: "Naya",
    suggestionAsk: (phrase, label) => `"${phrase}" = ${label}?`,
    fixQueued: "Net nahi hai: sudhaar phone me rakha, net aate hi bhej dunga.",
    fixSynced: (n) => `${n} sudhaar bhej diye.`,
    fixFailed: (why) => `Sudhaar save nahi hua: ${why}`,
    learnedTitle: "Seekhi hui baatein",
    learnedHint: "Card par galti theek karo: ek baar = sujhav, do baar = pakka seekh liya.",
    learnedEmpty: "Abhi kuch nahi seekha.",
    learnedTrusted: "pakka",
    learnedOnce: (n) => `${n}/2 baar`,
    learnedOffline: "Net nahi hai: phone me rakhi copy.",

    pakkaTitle: 'Pakka?',
    pakkaHint: 'Confirm karne ke baad hi khate me save hoga.',
    pakkaDefault: 'Kya yeh save kar du?',
    holdSealLabel: 'Daba ke rakho',
    holdSealHolding: 'Stamp lag raha hai…',
    holdSealHint: 'Badi rakam hai — seal 0.7s daba ke rakho',
    holdSealKeyboard: 'Ya Enter daba ke rakho',
    holdSealConfirmed: 'Pakka!',
    holdSealConfirmAlt: 'Confirm (bina dabaye)',

    balanceReply: (name, formatted) => `${name} ka ${formatted} baaki hai.`,
    summaryReply: (total, upi, cash, udhaarGiven, udhaarBack) =>
      `Aaj ${total} aaye (UPI ${upi}, cash ${cash}). Udhaar diya ${udhaarGiven}, wapas mila ${udhaarBack}.`,
    reminderReply: (name, formatted) => `${name} ko ${formatted} ka WhatsApp reminder ready hai.`,
    reminderNoPhone: (name) => `${name} ka phone number save nahi hai.`,
    reminderNoDue: (name) => `${name} ka koi baaki nahi hai.`,
    saveFailed: 'Save nahi ho paya. Dobara try karo.',
    engineFailed: 'Samajhne me dikkat aayi. Dobara bolo ya likho.',
    partyLookupFailed: 'Party ki jaankari nahi mili.',

    methodUpi: 'UPI',
    methodCash: 'Cash',
    methodCard: 'Card',
    methodUdhaar: 'Udhaar',

    customersTitle: 'Grahak Khata',
    suppliersTitle: 'Supplier Khata',
    totalReceivable: 'Kul lena hai',
    totalPayable: 'Kul dena hai',
    partiesCount: (n) => `${n} khate`,
    dueLabel: 'Baaki',
    settledLabel: 'Saaf',
    search: 'Naam ya phone khojo…',
    clearSearch: 'Saaf karo',
    filterAll: 'Sab',
    filterMostDue: 'Zyada baaki',
    filterRecent: 'Purana baaki',
    rowActionsLabel: 'Reminder options',
    refreshLabel: 'Refresh',
    swipeRemind: 'Remind',
    noCustomersTitle: 'Abhi koi grahak nahi',
    noCustomersBody: 'Counter pe sale bolte hi grahak yahan dikhega.',
    noSuppliersTitle: 'Abhi koi supplier nahi',
    noSuppliersBody: 'Purchase ya payment bolte hi yahan dikhega.',
    noMatchesTitle: 'Koi khata nahi mila',
    noMatchesBody: 'Doosra naam likho ya filter badlo.',
    goToMic: 'Counter pe jao',
    customerRole: 'Grahak',
    supplierRole: 'Supplier',
    limitLabel: (pct) => `${pct}% limit`,

    ledgerTitle: 'Khata Book',
    ledgerEmptyTitle: 'Abhi koi entry nahi',
    ledgerEmptyBody: 'Is khate me pehli sale ya payment Counter se bolo.',
    ledgerNotFoundTitle: 'Khata nahi mila',
    ledgerNotFoundBody: 'Wapas jaakar sahi party chuno.',
    runningBalance: 'Balance',
    showUpiQr: 'UPI QR dikhao',
    hideUpiQr: 'QR chhupao',
    upiQrTitle: 'Scan karke pay karo',
    upiQrMissing: 'Shop UPI ID set nahi hai.',
    copyUpi: 'UPI ID copy karo',
    upiCopied: 'UPI ID copy ho gaya',
    openUpiApp: 'UPI app me kholo',
    missingPhoneHint: 'WhatsApp reminder ke liye phone chahiye.',
    entriesLabel: (n) => `${n} ${n === 1 ? 'entry' : 'entries'}`,
    entriesMoreLabel: (n) => `${n}+ entries`,
    loadMore: 'Aur dikhao',
    splitBarLabel: 'Payment split',
    lastUpdatedLabel: (time) => `Last updated ${time}`,

    todayTitle: 'Aaj ka Hisaab',
    todayCollected: 'Kul aaya',
    todayUpi: 'UPI',
    todayCash: 'Cash',
    todayCard: 'Card',
    todayUdhaarGiven: 'Udhaar diya',
    todayUdhaarBack: 'Udhaar wapas',
    todayTrendLabel: 'Activity',
    todayEmptyTitle: 'Aaj abhi koi entry nahi hui',
    todayEmptyBody: 'Pehli bikri ya payment bolo — yahan live total dikhega.',
    speakSummary: 'Sunao',
    stopSpeaking: 'Roko',
    speakUnsupported: 'Browser me bolke sunane ki suvidha nahi hai.',
    liveLedgerTitle: 'Live Khata',
    openToday: 'Poora hisaab',
    openCustomers: 'Sab grahak',
    topDuesTitle: 'Zyada baaki',

    onboardingWelcome: 'Namaste! Vyapaar Mitra me swagat hai',
    onboardingLangTitle: 'Apni bhasha {{chuno}}',
    onboardingLangBody: 'App aur voice dono isi bhasha me chalenge.',
    onboardingMicTitle: 'Mic {{chalao}}',
    onboardingMicBody: 'Sirf tab sunega jab aap orb dabao — koi background recording nahi.',
    onboardingMicAllow: 'Mic allow karo',
    onboardingMicGranted: 'Mic ready hai',
    onboardingMicDenied: 'Permission band hai — type karke bhi chalega.',
    onboardingTryTitle: 'Ek sentence {{try}} karo',
    onboardingTryBody: 'Orb dabao ya likho. Send se Counter par entry jayegi.',
    onboardingStartBtn: 'Counter kholo',

    settingsTitle: 'Settings',
    shopSection: 'Dukaan ki jaankari',
    shopNameLabel: 'Dukaan ka naam',
    upiIdLabel: 'UPI ID',
    confirmLimitLabel: 'Pakka limit',
    shopReadOnlyHint: 'Data layer se aata hai (Round 2 me edit hoga).',
    notSet: 'Set nahi hai',
    themeSection: 'Theme chuno',
    themeParchment: 'Parchment',
    themeParchmentDesc: 'Saaf kagaz, gehri syaahi',
    themeNight: 'Night',
    themeNightDesc: 'Shant raat, soft roshni',
    soundLabel: 'Sound effects',
    soundHint: 'Har theme ka apna halka sound timbre.',
    volumeLabel: 'Volume',
    soundOn: 'On',
    soundOff: 'Off',
    soundTest: 'Test',
    perfLabel: 'Performance mode',
    perfAuto: 'Auto',
    perfFull: 'Full',
    perfLite: 'Lite',
    perfLiteActive: 'Lite mode chalu (smooth 60fps)',
    perfFullActive: 'Full glass effects chalu',
    installSection: 'App install karo',
    installButton: 'Home screen pe lagao',
    installedLabel: 'App installed hai',
    iosInstallHint: 'iPhone/Safari: Share dabao → "Add to Home Screen".',
    desktopInstallHint: 'Browser address bar se install karo.',
    androidInstallHint: 'Android Chrome: ⋮ menu → "Install app" dabao.',
    connectionSection: 'Data source',
    modeMock: 'Mock (in-memory)',
    modeLive: 'Supabase (live)',

    loadErrorTitle: 'Data load nahi hua',
    loadErrorBody: 'Connection check karke dobara try karo.',
    boundaryTitle: 'Kuch gadbad ho gayi',
    boundaryBody: 'Saved entries surakshit hain. Reload karo.',
    reloadApp: 'Reload karo',
    notFoundTitle: 'Yeh page nahi mila',
    notFoundBody: 'Counter pe wapas jaake kaam jaari rakho.',
    goHome: 'Counter pe jao',
    apiUrlMissingTitle: 'API URL set nahi hai',
    apiUrlMissingBody: 'Production build me VITE_API_BASE missing hai.',

    storySkip: 'Seedha content pe jao',
    storyHeroTitle: 'Dukaan ka munim. Bas bolo.',
    storyHeroSub: 'Sale, udhaar aur reminder — awaaz se likha, pakka karke save kiya. Apni hi bhasha me.',
    storyHeroCta: 'Dekho kaise',
    storyMarigoldEyebrow: 'Ek naye tarike ka khata',
    storyMarigoldSub: 'Bina training, bina form bhare — dukaan ki roz ki baat seedha hisaab ban jaati hai.',
    storyMarigoldTitle: 'Jahan dukaan shuru karna ek pocket-notebook jitna aasaan ho.',
    storyStatementBefore: 'Notebook, WhatsApp aur UPI app teen alag jagah hain, par ',
    storyStatementHighlight: 'ek hi dukaan ke hisaab.',
    storyStatementAfter: ' Unhe ek munim chahiye.',
    fig1Caption: 'Alag-alag khate',
    fig2Caption: 'Awaaz se ek jagah',
    fig3Caption: 'Mitra sab sambhalta hai',
    fig4Caption: 'Poori dukaan sync',
    figLabelCustomer: 'Grahak',
    figLabelSupplier: 'Supplier',
    figLabelUpi: 'UPI',
    figLabelStock: 'Stock',
    storyClosingTitle: 'Bas boliye. Baaki Mitra sambhalega.',
    storyClosingCta: 'Mitra kholo',
    storyClosingLiveTpl: (formatted) => `Aaj ${formatted} bikri · live khata se`,
    storyClosingFallback: 'Aaj ka pehla entry bolne ke liye ready hai.',
    storyFooterLine: 'Shanti se rakha hua hisaab, har roz.',
    storyFooterOpenApp: 'Counter kholo',
    storyFooterSettings: 'Settings',
    storyExample1: 'Ramesh ko 2 kilo cheeni, 50 UPI baaki udhaar',
    storyExample2: 'Sharma ko 12000 payment',
    storyExample3: 'Ramesh ka kitna baaki?',
  },

  hi: {
    todaySales: "बिक्री",
    counterHero: "हिसाब {{बोलें}}",
    remindAll: "सबको रिमाइंडर भेजें",
    reviewReminders: "हर संदेश WhatsApp में देखकर भेजें।",
    supplierDraft: "नमस्ते {name}, {shop} से आपको {amount} देने हैं। कृपया हिसाब की पुष्टि करें।",
    appName: 'व्यापार मित्र',
    tagline: 'बोलकर हिसाब रखें',
    loading: 'लोड हो रहा है…',
    retry: 'फिर कोशिश करें',
    cancel: 'रद्द करें',
    close: 'बंद करें',
    skip: 'छोड़ें',
    next: 'आगे',
    done: 'हो गया',
    back: 'वापस',
    yes: 'हाँ',
    no: 'नहीं',
    undo: 'पूर्ववत करें',
    undoneBadge: 'हटाया गया',
    undoLastHint: 'पिछली एंट्री हटेगी',
    undone: 'पिछली एंट्री हटा दी गई',
    nothingToUndo: 'हटाने के लिए कुछ नहीं है',
    round2Note: 'राउंड 2 में सेव होगा',
    cancelledNote: 'रद्द किया गया — कुछ सेव नहीं हुआ।',
    offlineBadge: 'ऑफ़लाइन',
    mockBadge: 'मॉक',
    savedPrefix: 'सेव हुआ',
    notePrefix: 'नोट',
    answerPrefix: 'जवाब',
    youLabel: 'आप',
    mitraLabel: 'मित्र',
    historyToggle: (n) => `पिछली ${n} एंट्री दिखाएँ`,
    historyHide: 'इतिहास छिपाएँ',
    parsedMeta: (ms, layer) =>
      ms !== undefined && layer ? `${layer} द्वारा ${ms} ms में` : layer ? `${layer} द्वारा` : '',

    navHome: 'काउंटर',
    navCustomers: 'ग्राहक',
    navSuppliers: 'सप्लायर',
    navToday: 'आज',
    navSettings: 'सेटिंग्स',
    navSpeak: 'बोलो',
    statusMicReady: 'माइक तैयार',
    statusMicOff: 'टाइप मोड',
    locationRefreshLabel: 'सही जगह रीफ्रेश करें',
    inputPlaceholder: 'एंट्री लिखें या सवाल पूछें...',
    quickHistory: 'इतिहास',
    quickRemind: 'रिमाइंड',
    quickBillScan: 'बिल स्कैन',
    lastEntryLabel: 'आख़िरी एंट्री',
    viewLedgerLabel: 'खाता देखें',
    walkInSaleLabel: 'नकद बिक्री',
    txBadgeUdhaar: 'उधार',
    txBadgePaid: 'पेमेंट मिला',
    txBadgeCash: 'नकद बिक्री',
    txBadgeUpi: 'UPI',
    txBadgePurchase: 'ख़रीद',
    txBadgePaymentOut: 'पेमेंट दिया',
    historySheetTitle: 'हाल की एंट्री',
    historyEmptyTitle: 'अभी कोई एंट्री नहीं है',
    historyEmptyBody: 'बोलकर या लिखकर पहली एंट्री जोड़ें।',
    remindSheetTitle: 'पेमेंट रिमाइंडर',
    remindEmptyTitle: 'सबका हिसाब साफ है',
    remindEmptyBody: 'किसी ग्राहक का उधार बाकी नहीं है।',
    remindReviewHint: 'WhatsApp भेजने से पहले संदेश जाँच लें। अपने आप कुछ नहीं भेजा जाता।',
    statusInstallLater: 'बाद में',
    statusInstallNow: 'इंस्टॉल',
    toastHeader: 'मित्र की सूचना',
    zeroAmountError: 'रकम बताओ',
    welcomeLink: 'कहानी देखें',

    speechLangLabel: 'बोलने की भाषा',
    speechHi: 'हिंदी',
    speechGu: 'ગુજરાતી',
    speechEn: 'Hinglish',
    uiLangLabel: 'ऐप की भाषा',
    uiHinglish: 'Hinglish',
    uiHi: 'हिंदी',
    uiGu: 'ગુજરાતી',
    uiEn: 'English',

    typeHere: 'या यहाँ लिखें…',
    send: 'भेजें',
    micStart: 'माइक चालू करें',
    micStop: 'माइक बंद करें',
    micListening: 'सुन रहा हूँ…',
    micThinking: 'समझ रहा हूँ…',
    micTapHint: 'बोलने के लिए ऑर्ब दबाएँ',
    micSpaceHint: 'Space दबाएँ',
    micUnsupported: 'आवाज़ के लिए Chrome उपयोग करें — नीचे लिखकर काम होगा।',
    micErrPermission: 'माइक अनुमति नहीं मिली। सेटिंग्स में अनुमति दें या लिखें।',
    micErrNetwork: 'इंटरनेट समस्या है। आप लिखकर एंट्री कर सकते हैं।',
    micErrNoMatch: 'साफ़ सुनाई नहीं दिया। फिर बोलें या लिखें।',
    micErrSilence: 'कुछ सुनाई नहीं दिया। फिर दबाकर बोलें।',
    micErrGeneric: 'माइक काम नहीं किया। नीचे लिखें।',
    counterEmptyTitle: 'बोलकर हिसाब शुरू करें',
    counterEmptyBody: 'बिक्री, भुगतान, उधार या बाकी — सब एक वाक्य में।',
    promptBalanceTpl: (name) => `${name} का कितना बाकी?`,
    promptReminderTpl: (name) => `${name} को रिमाइंडर भेजो`,
    promptSummary: 'आज कितना बिका?',
    promptSaleGeneric: '2 किलो चीनी उधार',
    promptPaymentGeneric: '50 UPI बाकी नकद',
    promptUndoGeneric: 'पिछली एंट्री गलत थी',
    sendWhatsApp: 'WhatsApp भेजें',
    payUpi: 'UPI से भुगतान',
    openKhata: 'खाता पेज',
    serverDown: 'सर्वर से कनेक्ट नहीं हो पाया। देखें कि npm run demo चल रहा है।',
    serverTimeout: 'AI जवाब देने में ज़्यादा समय ले रहा है — दोबारा कोशिश करें।',
    setupNoDb: (why) => `डेमो डेटा चल रहा है, Supabase नहीं: ${why}। एंट्री डेटाबेस में सेव नहीं होंगी।`,
    setupNoAi: (keys) => `AI बंद है: .env में ${keys} नहीं है। मुश्किल वाक्य और सलाह ऑफ़लाइन जवाब देंगे।`,
    setupNoLearning: "सीखना बंद है: डेटाबेस में supabase/migrations/005_learning.sql चलाएँ।",
    editEntry: "बदलें",
    fixSave: "ठीक करें",
    fieldParty: "ग्राहक / सप्लायर",
    fieldItem: "सामान",
    fieldQty: "मात्रा",
    fieldUnit: "इकाई",
    fieldAmount: "रकम ₹",
    newPartyOption: (name) => `${name} (नया)`,
    learnedBadge: "सीख लिया ✓",
    khataNew: "नया",
    suggestionAsk: (phrase, label) => `"${phrase}" = ${label}?`,
    fixQueued: "नेट नहीं है: सुधार फ़ोन में रखा, नेट आते ही भेज दूँगा।",
    fixSynced: (n) => `${n} सुधार भेज दिए।`,
    fixFailed: (why) => `सुधार सेव नहीं हुआ: ${why}`,
    learnedTitle: "सीखी हुई बातें",
    learnedHint: "कार्ड पर गलती ठीक करें: एक बार = सुझाव, दो बार = पक्का सीख लिया।",
    learnedEmpty: "अभी कुछ नहीं सीखा।",
    learnedTrusted: "पक्का",
    learnedOnce: (n) => `${n}/2 बार`,
    learnedOffline: "नेट नहीं है: फ़ोन में रखी कॉपी।",

    pakkaTitle: 'पक्का?',
    pakkaHint: 'पुष्टि के बाद ही खाते में सेव होगा।',
    pakkaDefault: 'क्या इसे सेव कर दूँ?',
    holdSealLabel: 'दबाए रखें',
    holdSealHolding: 'मोहर लग रही है…',
    holdSealHint: 'बड़ी रकम — सील 0.7 सेकंड दबाए रखें',
    holdSealKeyboard: 'या Enter दबाए रखें',
    holdSealConfirmed: 'पक्का!',
    holdSealConfirmAlt: 'पुष्टि करें (बिना दबाए)',

    balanceReply: (name, formatted) => `${name} का ${formatted} बाकी है।`,
    summaryReply: (total, upi, cash, udhaarGiven, udhaarBack) =>
      `आज ${total} आए (UPI ${upi}, नकद ${cash})। उधार दिया ${udhaarGiven}, वापस मिला ${udhaarBack}।`,
    reminderReply: (name, formatted) => `${name} को ${formatted} का WhatsApp रिमाइंडर तैयार है।`,
    reminderNoPhone: (name) => `${name} का फ़ोन नंबर सेव नहीं है।`,
    reminderNoDue: (name) => `${name} का कोई बाकी नहीं है।`,
    saveFailed: 'सेव नहीं हो पाया। फिर कोशिश करें।',
    engineFailed: 'समझने में दिक्कत आई। फिर बोलें या लिखें।',
    partyLookupFailed: 'खाते की जानकारी नहीं मिली।',

    methodUpi: 'UPI',
    methodCash: 'नकद',
    methodCard: 'कार्ड',
    methodUdhaar: 'उधार',

    customersTitle: 'ग्राहक खाता',
    suppliersTitle: 'सप्लायर खाता',
    totalReceivable: 'कुल लेना है',
    totalPayable: 'कुल देना है',
    partiesCount: (n) => `${n} खाते`,
    dueLabel: 'बाकी',
    settledLabel: 'साफ़',
    search: 'नाम या फ़ोन खोजें…',
    clearSearch: 'साफ़ करें',
    filterAll: 'सभी',
    filterMostDue: 'ज़्यादा बाकी',
    filterRecent: 'पुराना बाकी',
    rowActionsLabel: 'रिमाइंडर विकल्प',
    refreshLabel: 'ताज़ा करें',
    swipeRemind: 'रिमाइंडर',
    noCustomersTitle: 'अभी कोई ग्राहक नहीं',
    noCustomersBody: 'काउंटर पर बिक्री बोलते ही ग्राहक यहाँ दिखेगा।',
    noSuppliersTitle: 'अभी कोई सप्लायर नहीं',
    noSuppliersBody: 'खरीद या भुगतान बोलते ही यहाँ दिखेगा।',
    noMatchesTitle: 'कोई खाता नहीं मिला',
    noMatchesBody: 'दूसरा नाम लिखें या फ़िल्टर बदलें।',
    goToMic: 'काउंटर पर जाएँ',
    customerRole: 'ग्राहक',
    supplierRole: 'सप्लायर',
    limitLabel: (pct) => `${pct}% सीमा`,

    ledgerTitle: 'खाता बही',
    ledgerEmptyTitle: 'अभी कोई एंट्री नहीं',
    ledgerEmptyBody: 'इस खाते की पहली एंट्री काउंटर से बोलें।',
    ledgerNotFoundTitle: 'खाता नहीं मिला',
    ledgerNotFoundBody: 'वापस जाकर सही नाम चुनें।',
    runningBalance: 'बैलेंस',
    showUpiQr: 'UPI QR दिखाएँ',
    hideUpiQr: 'QR छिपाएँ',
    upiQrTitle: 'स्कैन करके पे करें',
    upiQrMissing: 'दुकान की UPI ID सेट नहीं है।',
    copyUpi: 'UPI ID कॉपी करें',
    upiCopied: 'UPI ID कॉपी हो गई',
    openUpiApp: 'UPI ऐप में खोलें',
    missingPhoneHint: 'WhatsApp रिमाइंडर के लिए फ़ोन चाहिए।',
    entriesLabel: (n) => `${n} एंट्री`,
    entriesMoreLabel: (n) => `${n}+ एंट्री`,
    loadMore: 'और दिखाएँ',
    splitBarLabel: 'पेमेंट विभाजन',
    lastUpdatedLabel: (time) => `आख़िरी अपडेट ${time}`,

    todayTitle: 'आज का हिसाब',
    todayCollected: 'कुल आया',
    todayUpi: 'UPI',
    todayCash: 'नकद',
    todayCard: 'कार्ड',
    todayUdhaarGiven: 'उधार दिया',
    todayUdhaarBack: 'उधार वापस',
    todayTrendLabel: 'गतिविधि',
    todayEmptyTitle: 'आज अभी कोई एंट्री नहीं',
    todayEmptyBody: 'पहली बिक्री या भुगतान बोलें — कुल यहाँ दिखेगा।',
    speakSummary: 'सुनाएँ',
    stopSpeaking: 'रोकें',
    speakUnsupported: 'ब्राउज़र में बोलकर सुनाने की सुविधा नहीं है।',
    liveLedgerTitle: 'लाइव खाता',
    openToday: 'पूरा हिसाब',
    openCustomers: 'सभी ग्राहक',
    topDuesTitle: 'ज़्यादा बाकी',

    onboardingWelcome: 'नमस्ते! व्यापार मित्र में स्वागत है',
    onboardingLangTitle: 'अपनी भाषा {{चुनें}}',
    onboardingLangBody: 'ऐप और आवाज़ दोनों इसी भाषा में चलेंगे।',
    onboardingMicTitle: 'माइक {{चालू करें}}',
    onboardingMicBody: 'केवल ऑर्ब दबाने पर सुनेगा — बैकग्राउंड में रिकॉर्डिंग नहीं।',
    onboardingMicAllow: 'माइक अनुमति दें',
    onboardingMicGranted: 'माइक तैयार है',
    onboardingMicDenied: 'अनुमति बंद है — लिखकर भी काम चलेगा।',
    onboardingTryTitle: 'एक वाक्य {{बोलकर}} देखें',
    onboardingTryBody: 'बोलें या लिखें। भेजने पर काउंटर पर एंट्री होगी।',
    onboardingStartBtn: 'काउंटर खोलें',

    settingsTitle: 'सेटिंग्स',
    shopSection: 'दुकान की जानकारी',
    shopNameLabel: 'दुकान का नाम',
    upiIdLabel: 'UPI ID',
    confirmLimitLabel: 'पक्का सीमा',
    shopReadOnlyHint: 'डेटा लेयर से आता है (राउंड 2 में संपादन)।',
    notSet: 'सेट नहीं',
    themeSection: 'थीम चुनें',
    themeParchment: 'पार्चमेंट',
    themeParchmentDesc: 'साफ़ कागज़, गहरी स्याही',
    themeNight: 'नाइट',
    themeNightDesc: 'शांत रात, हल्की रोशनी',
    soundLabel: 'ध्वनि प्रभाव',
    soundHint: 'हर थीम की अपनी हल्की आवाज़।',
    volumeLabel: 'आवाज़',
    soundOn: 'चालू',
    soundOff: 'बंद',
    soundTest: 'टेस्ट',
    perfLabel: 'परफ़ॉर्मेंस मोड',
    perfAuto: 'ऑटो',
    perfFull: 'फुल',
    perfLite: 'लाइट',
    perfLiteActive: 'लाइट मोड सक्रिय (तेज़ 60fps)',
    perfFullActive: 'फुल प्रभाव सक्रिय',
    installSection: 'ऐप इंस्टॉल करें',
    installButton: 'होम स्क्रीन पर जोड़ें',
    installedLabel: 'ऐप इंस्टॉल है',
    iosInstallHint: 'iPhone/Safari: Share दबाएँ → "Add to Home Screen"।',
    desktopInstallHint: 'ब्राउज़र एड्रेस बार से इंस्टॉल करें।',
    androidInstallHint: 'Android Chrome: ⋮ मेनू → "Install app" दबाएँ।',
    connectionSection: 'डेटा स्रोत',
    modeMock: 'मॉक (मेमोरी)',
    modeLive: 'Supabase (लाइव)',

    loadErrorTitle: 'डेटा लोड नहीं हुआ',
    loadErrorBody: 'कनेक्शन जाँचकर फिर कोशिश करें।',
    boundaryTitle: 'कुछ गड़बड़ हो गई',
    boundaryBody: 'सेव एंट्री सुरक्षित हैं। पेज रीलोड करें।',
    reloadApp: 'रीलोड करें',
    notFoundTitle: 'यह पेज नहीं मिला',
    notFoundBody: 'काउंटर पर वापस जाकर काम जारी रखें।',
    goHome: 'काउंटर पर जाएँ',
    apiUrlMissingTitle: 'API URL सेट नहीं है',
    apiUrlMissingBody: 'प्रोडक्शन बिल्ड में VITE_API_BASE नहीं दिया गया।',

    storySkip: 'सीधे मुख्य सामग्री पर जाएँ',
    storyHeroTitle: 'दुकान का मुनीम। बस बोलो।',
    storyHeroSub: 'बिक्री, उधार और रिमाइंडर — आवाज़ से लिखा, पक्का करके सेव किया। आपकी अपनी भाषा में।',
    storyHeroCta: 'देखो कैसे',
    storyMarigoldEyebrow: 'एक नए तरह का खाता',
    storyMarigoldSub: 'बिना ट्रेनिंग, बिना फ़ॉर्म भरे — रोज़ की बात सीधे हिसाब बन जाती है।',
    storyMarigoldTitle: 'जहाँ दुकान शुरू करना एक पॉकेट-नोटबुक जितना आसान हो।',
    storyStatementBefore: 'नोटबुक, WhatsApp और UPI ऐप तीन अलग जगह हैं, पर ',
    storyStatementHighlight: 'एक ही दुकान के हिसाब।',
    storyStatementAfter: ' उन्हें एक मुनीम चाहिए।',
    fig1Caption: 'अलग-अलग खाते',
    fig2Caption: 'आवाज़ से एक जगह',
    fig3Caption: 'मित्र सब संभालता है',
    fig4Caption: 'पूरी दुकान सिंक',
    figLabelCustomer: 'ग्राहक',
    figLabelSupplier: 'सप्लायर',
    figLabelUpi: 'UPI',
    figLabelStock: 'स्टॉक',
    storyClosingTitle: 'बस बोलिए। बाक़ी मित्र संभालेगा।',
    storyClosingCta: 'मित्र खोलो',
    storyClosingLiveTpl: (formatted) => `आज ${formatted} बिक्री · लाइव खाते से`,
    storyClosingFallback: 'आज की पहली एंट्री बोलने के लिए तैयार है।',
    storyFooterLine: 'सुकून से रखा गया हिसाब, हर रोज़।',
    storyFooterOpenApp: 'काउंटर खोलो',
    storyFooterSettings: 'सेटिंग्स',
    storyExample1: 'रमेश को 2 किलो चीनी, 50 UPI बाकी उधार',
    storyExample2: 'शर्मा को 12000 पेमेंट',
    storyExample3: 'रमेश का कितना बाकी है?',
  },

  gu: {
    todaySales: "વેચાણ",
    counterHero: "હિસાબ {{બોલો}}",
    remindAll: "બધાને રિમાઇન્ડર મોકલો",
    reviewReminders: "દરેક સંદેશ WhatsApp માં જોઈને મોકલો.",
    supplierDraft: "નમસ્તે {name}, {shop} થી તમને {amount} આપવાના છે. કૃપા કરીને હિસાબની ખાતરી કરો.",
    appName: 'વ્યાપાર મિત્ર',
    tagline: 'બોલીને હિસાબ રાખો',
    loading: 'લોડ થાય છે…',
    retry: 'ફરી પ્રયાસ કરો',
    cancel: 'રદ કરો',
    close: 'બંધ કરો',
    skip: 'છોડો',
    next: 'આગળ',
    done: 'થઈ ગયું',
    back: 'પાછળ',
    yes: 'હા',
    no: 'ના',
    undo: 'પાછું ખેંચો',
    undoneBadge: 'રદ થયેલ',
    undoLastHint: 'છેલ્લી એન્ટ્રી રદ થશે',
    undone: 'છેલ્લી એન્ટ્રી હટાવી દીધી',
    nothingToUndo: 'રદ કરવા જેવું કંઈ નથી',
    round2Note: 'રાઉન્ડ 2 માં સેવ થશે',
    cancelledNote: 'રદ કર્યું — કંઈ સેવ થયું નથી.',
    offlineBadge: 'ઓફલાઇન',
    mockBadge: 'મોક',
    savedPrefix: 'સેવ થયું',
    notePrefix: 'નોંધ',
    answerPrefix: 'જવાબ',
    youLabel: 'તમે',
    mitraLabel: 'મિત્ર',
    historyToggle: (n) => `અગાઉની ${n} એન્ટ્રી બતાવો`,
    historyHide: 'ઇતિહાસ છુપાવો',
    parsedMeta: (ms, layer) =>
      ms !== undefined && layer ? `${layer} દ્વારા ${ms} ms માં` : layer ? `${layer} દ્વારા` : '',

    navHome: 'કાઉન્ટર',
    navCustomers: 'ગ્રાહક',
    navSuppliers: 'સપ્લાયર',
    navToday: 'આજ',
    navSettings: 'સેટિંગ્સ',
    navSpeak: 'બોલો',
    statusMicReady: 'માઇક તૈયાર',
    statusMicOff: 'ટાઇપ મોડ',
    locationRefreshLabel: 'હાલની જગ્યા રિફ્રેશ કરો',
    inputPlaceholder: 'એન્ટ્રી લખો અથવા સવાલ પૂછો...',
    quickHistory: 'ઇતિહાસ',
    quickRemind: 'રિમાઇન્ડ',
    quickBillScan: 'બિલ સ્કેન',
    lastEntryLabel: 'છેલ્લી એન્ટ્રી',
    viewLedgerLabel: 'ખાતું જુઓ',
    walkInSaleLabel: 'રોકડ વેચાણ',
    txBadgeUdhaar: 'ઉધાર',
    txBadgePaid: 'પેમેન્ટ મળ્યું',
    txBadgeCash: 'રોકડ વેચાણ',
    txBadgeUpi: 'UPI',
    txBadgePurchase: 'ખરીદી',
    txBadgePaymentOut: 'પેમેન્ટ આપ્યું',
    historySheetTitle: 'તાજેતરની એન્ટ્રીઓ',
    historyEmptyTitle: 'હજી કોઈ એન્ટ્રી નથી',
    historyEmptyBody: 'બોલીને અથવા લખીને પહેલી એન્ટ્રી ઉમેરો.',
    remindSheetTitle: 'પેમેન્ટ રિમાઇન્ડર',
    remindEmptyTitle: 'બધાનો હિસાબ ક્લિયર છે',
    remindEmptyBody: 'કોઈ ગ્રાહકનું ઉધાર બાકી નથી.',
    remindReviewHint: 'WhatsApp મોકલતા પહેલા સંદેશ તપાસો. આપમેળે કંઈ મોકલાતું નથી.',
    statusInstallLater: 'પછી',
    statusInstallNow: 'ઇન્સ્ટોલ',
    toastHeader: 'મિત્રની સૂચના',
    zeroAmountError: 'રકમ જણાવો',
    welcomeLink: 'વાર્તા જુઓ',

    speechLangLabel: 'બોલવાની ભાષા',
    speechHi: 'हिंदी',
    speechGu: 'ગુજરાતી',
    speechEn: 'Hinglish',
    uiLangLabel: 'એપની ભાષા',
    uiHinglish: 'Hinglish',
    uiHi: 'हिंदी',
    uiGu: 'ગુજરાતી',
    uiEn: 'English',

    typeHere: 'અથવા અહીં લખો…',
    send: 'મોકલો',
    micStart: 'માઇક ચાલુ કરો',
    micStop: 'માઇક બંધ કરો',
    micListening: 'સાંભળું છું…',
    micThinking: 'સમજું છું…',
    micTapHint: 'બોલવા માટે ઓર્બ દબાવો',
    micSpaceHint: 'Space દબાવો',
    micUnsupported: 'અવાજ માટે Chrome વાપરો — લખીને બધું ચાલશે.',
    micErrPermission: 'માઇક પરવાનગી મળી નથી. સેટિંગ્સમાં મંજૂરી આપો અથવા લખો.',
    micErrNetwork: 'ઇન્ટરનેટ સમસ્યા છે. લખીને એન્ટ્રી કરી શકો છો.',
    micErrNoMatch: 'સ્પષ્ટ સંભળાયું નહીં. ફરી બોલો અથવા લખો.',
    micErrSilence: 'કંઈ સંભળાયું નહીં. ફરી દબાવી બોલો.',
    micErrGeneric: 'માઇક ચાલ્યું નહીં. નીચે લખો.',
    counterEmptyTitle: 'બોલીને હિસાબ શરૂ કરો',
    counterEmptyBody: 'વેચાણ, ચુકવણી, ઉધાર કે બાકી — એક જ વાક્યમાં.',
    promptBalanceTpl: (name) => `${name} ના કેટલા બાકી?`,
    promptReminderTpl: (name) => `${name} ને રિમાઇન્ડર મોકલો`,
    promptSummary: 'આજે કેટલું વેચાણ?',
    promptSaleGeneric: '2 કિલો ખાંડ ઉધાર',
    promptPaymentGeneric: '50 UPI બાકી રોકડ',
    promptUndoGeneric: 'છેલ્લી એન્ટ્રી ખોટી હતી',
    sendWhatsApp: 'WhatsApp મોકલો',
    payUpi: 'UPI થી ચૂકવો',
    openKhata: 'ખાતા પેજ',
    serverDown: 'સર્વર સાથે જોડાઈ શક્યું નહીં. npm run demo ચાલુ છે કે નહીં તે જુઓ.',
    serverTimeout: 'AI જવાબ આપવામાં વધુ સમય લઈ રહ્યું છે — ફરી પ્રયાસ કરો.',
    setupNoDb: (why) => `ડેમો ડેટા ચાલે છે, Supabase નહીં: ${why}. એન્ટ્રી ડેટાબેઝમાં સેવ નહીં થાય.`,
    setupNoAi: (keys) => `AI બંધ છે: .env માં ${keys} નથી. અઘરા વાક્ય અને સલાહ ઓફલાઇન જવાબ આપશે.`,
    setupNoLearning: "શીખવાનું બંધ છે: ડેટાબેઝમાં supabase/migrations/005_learning.sql ચલાવો.",
    editEntry: "બદલો",
    fixSave: "સુધારો",
    fieldParty: "ગ્રાહક / સપ્લાયર",
    fieldItem: "સામાન",
    fieldQty: "જથ્થો",
    fieldUnit: "એકમ",
    fieldAmount: "રકમ ₹",
    newPartyOption: (name) => `${name} (નવું)`,
    learnedBadge: "શીખી લીધું ✓",
    khataNew: "નવો",
    suggestionAsk: (phrase, label) => `"${phrase}" = ${label}?`,
    fixQueued: "નેટ નથી: સુધારો ફોનમાં રાખ્યો, નેટ આવતા જ મોકલીશ.",
    fixSynced: (n) => `${n} સુધારા મોકલ્યા.`,
    fixFailed: (why) => `સુધારો સેવ ન થયો: ${why}`,
    learnedTitle: "શીખેલી વાતો",
    learnedHint: "કાર્ડ પર ભૂલ સુધારો: એક વાર = સૂચન, બે વાર = પાકું શીખી લીધું.",
    learnedEmpty: "હજી કંઈ શીખ્યું નથી.",
    learnedTrusted: "પાકું",
    learnedOnce: (n) => `${n}/2 વાર`,
    learnedOffline: "નેટ નથી: ફોનમાં રાખેલી કોપી.",

    pakkaTitle: 'પાક્કું?',
    pakkaHint: 'પુષ્ટિ પછી જ ખાતામાં સેવ થશે.',
    pakkaDefault: 'શું આ સેવ કરું?',
    holdSealLabel: 'દબાવી રાખો',
    holdSealHolding: 'સિક્કો લાગી રહ્યો છે…',
    holdSealHint: 'મોટી રકમ — સીલ 0.7 સેકન્ડ દબાવી રાખો',
    holdSealKeyboard: 'અથવા Enter દબાવી રાખો',
    holdSealConfirmed: 'પાક્કું!',
    holdSealConfirmAlt: 'પુષ્ટિ કરો (દબાવ્યા વિના)',

    balanceReply: (name, formatted) => `${name} ના ${formatted} બાકી છે.`,
    summaryReply: (total, upi, cash, udhaarGiven, udhaarBack) =>
      `આજે ${total} આવ્યા (UPI ${upi}, રોકડ ${cash}). ઉધાર આપ્યું ${udhaarGiven}, પાછું મળ્યું ${udhaarBack}.`,
    reminderReply: (name, formatted) => `${name} ને ${formatted} નો WhatsApp રિમાઇન્ડર તૈયાર છે.`,
    reminderNoPhone: (name) => `${name} નો ફોન નંબર સેવ નથી.`,
    reminderNoDue: (name) => `${name} નું કોઈ બાકી નથી.`,
    saveFailed: 'સેવ થઈ શક્યું નહીં. ફરી પ્રયાસ કરો.',
    engineFailed: 'સમજવામાં મુશ્કેલી આવી. ફરી બોલો કે લખો.',
    partyLookupFailed: 'ખાતાની માહિતી મળી નહીં.',

    methodUpi: 'UPI',
    methodCash: 'રોકડ',
    methodCard: 'કાર્ડ',
    methodUdhaar: 'ઉધાર',

    customersTitle: 'ગ્રાહક ખાતું',
    suppliersTitle: 'સપ્લાયર ખાતું',
    totalReceivable: 'કુલ લેવાના',
    totalPayable: 'કુલ આપવાના',
    partiesCount: (n) => `${n} ખાતાં`,
    dueLabel: 'બાકી',
    settledLabel: 'ચૂકતે',
    search: 'નામ કે ફોન શોધો…',
    clearSearch: 'સાફ કરો',
    filterAll: 'બધા',
    filterMostDue: 'વધુ બાકી',
    filterRecent: 'જૂનું બાકી',
    rowActionsLabel: 'રિમાઇન્ડર વિકલ્પો',
    refreshLabel: 'તાજું કરો',
    swipeRemind: 'રિમાઇન્ડર',
    noCustomersTitle: 'હજી કોઈ ગ્રાહક નથી',
    noCustomersBody: 'કાઉન્ટર પર વેચાણ બોલતાં જ ગ્રાહક દેખાશે.',
    noSuppliersTitle: 'હજી કોઈ સપ્લાયર નથી',
    noSuppliersBody: 'ખરીદી કે ચુકવણી બોલતાં જ અહીં દેખાશે.',
    noMatchesTitle: 'કોઈ ખાતું મળ્યું નહીં',
    noMatchesBody: 'બીજું નામ લખો અથવા ફિલ્ટર બદલો.',
    goToMic: 'કાઉન્ટર પર જાઓ',
    customerRole: 'ગ્રાહક',
    supplierRole: 'સપ્લાયર',
    limitLabel: (pct) => `${pct}% મર્યાદા`,

    ledgerTitle: 'ખાતાવહી',
    ledgerEmptyTitle: 'હજી કોઈ એન્ટ્રી નથી',
    ledgerEmptyBody: 'આ ખાતાની પહેલી એન્ટ્રી કાઉન્ટરથી બોલો.',
    ledgerNotFoundTitle: 'ખાતું મળ્યું નહીં',
    ledgerNotFoundBody: 'પાછા જઈને યોગ્ય નામ પસંદ કરો.',
    runningBalance: 'બેલેન્સ',
    showUpiQr: 'UPI QR બતાવો',
    hideUpiQr: 'QR છુપાવો',
    upiQrTitle: 'સ્કેન કરીને પે કરો',
    upiQrMissing: 'દુકાનનું UPI ID સેટ નથી.',
    copyUpi: 'UPI ID કૉપિ કરો',
    upiCopied: 'UPI ID કૉપિ થઈ ગયું',
    openUpiApp: 'UPI ઍપમાં ખોલો',
    missingPhoneHint: 'WhatsApp રિમાઇન્ડર માટે ફોન નંબર જોઈએ.',
    entriesLabel: (n) => `${n} એન્ટ્રી`,
    entriesMoreLabel: (n) => `${n}+ એન્ટ્રી`,
    loadMore: 'વધુ બતાવો',
    splitBarLabel: 'ચુકવણી વિભાજન',
    lastUpdatedLabel: (time) => `છેલ્લું અપડેટ ${time}`,

    todayTitle: 'આજનો હિસાબ',
    todayCollected: 'કુલ આવ્યા',
    todayUpi: 'UPI',
    todayCash: 'રોકડ',
    todayCard: 'કાર્ડ',
    todayUdhaarGiven: 'ઉધાર આપ્યું',
    todayUdhaarBack: 'ઉધાર પાછું',
    todayTrendLabel: 'પ્રવૃત્તિ',
    todayEmptyTitle: 'આજે હજી કોઈ એન્ટ્રી નથી',
    todayEmptyBody: 'પહેલું વેચાણ કે ચુકવણી બોલો — કુલ અહીં દેખાશે.',
    speakSummary: 'સંભળાવો',
    stopSpeaking: 'રોકો',
    speakUnsupported: 'બ્રાઉઝરમાં બોલીને સંભળાવવાની સુવિધા નથી.',
    liveLedgerTitle: 'લાઇવ ખાતું',
    openToday: 'આખો હિસાબ',
    openCustomers: 'બધા ગ્રાહક',
    topDuesTitle: 'વધુ બાકી',

    onboardingWelcome: 'નમસ્તે! વ્યાપાર મિત્રમાં સ્વાગત છે',
    onboardingLangTitle: 'તમારી ભાષા પસંદ {{કરો}}',
    onboardingLangBody: 'એપ અને અવાજ બંને આ જ ભાષામાં ચાલશે.',
    onboardingMicTitle: 'માઇક {{ચાલુ કરો}}',
    onboardingMicBody: 'ફક્ત ઓર્બ દબાવો ત્યારે જ સાંભળશે — બેકગ્રાઉન્ડમાં નહીં.',
    onboardingMicAllow: 'માઇક મંજૂર કરો',
    onboardingMicGranted: 'માઇક તૈયાર છે',
    onboardingMicDenied: 'પરવાનગી બંધ છે — લખીને પણ ચાલશે.',
    onboardingTryTitle: 'એક વાક્ય {{બોલી}} જુઓ',
    onboardingTryBody: 'બોલો કે લખો. મોકલવાથી કાઉન્ટર પર એન્ટ્રી થશે.',
    onboardingStartBtn: 'કાઉન્ટર ખોલો',

    settingsTitle: 'સેટિંગ્સ',
    shopSection: 'દુકાનની માહિતી',
    shopNameLabel: 'દુકાનનું નામ',
    upiIdLabel: 'UPI ID',
    confirmLimitLabel: 'પાક્કું મર્યાદા',
    shopReadOnlyHint: 'ડેટા લેયરથી આવે છે (રાઉન્ડ 2 માં એડિટ થશે).',
    notSet: 'સેટ નથી',
    themeSection: 'થીમ પસંદ કરો',
    themeParchment: 'પાર્ચમેન્ટ',
    themeParchmentDesc: 'સાફ કાગળ, ઘેરી શાહી',
    themeNight: 'નાઇટ',
    themeNightDesc: 'શાંત રાત, હળવો પ્રકાશ',
    soundLabel: 'અવાજ અસરો',
    soundHint: 'દરેક થીમનો પોતાનો હળવો અવાજ.',
    volumeLabel: 'વોલ્યુમ',
    soundOn: 'ચાલુ',
    soundOff: 'બંધ',
    soundTest: 'ટેસ્ટ',
    perfLabel: 'પરફોર્મન્સ મોડ',
    perfAuto: 'ઓટો',
    perfFull: 'ફુલ',
    perfLite: 'લાઇટ',
    perfLiteActive: 'લાઇટ મોડ ચાલુ (સ્મૂથ 60fps)',
    perfFullActive: 'ફુલ અસરો ચાલુ',
    installSection: 'એપ ઇન્સ્ટોલ કરો',
    installButton: 'હોમ સ્ક્રીન પર ઉમેરો',
    installedLabel: 'એપ ઇન્સ્ટોલ છે',
    iosInstallHint: 'iPhone/Safari: Share દબાવો → "Add to Home Screen".',
    desktopInstallHint: 'બ્રાઉઝર એડ્રેસ બારથી ઇન્સ્ટોલ કરો.',
    androidInstallHint: 'Android Chrome: ⋮ મેનૂ → "Install app" દબાવો.',
    connectionSection: 'ડેટા સ્ત્રોત',
    modeMock: 'મોક (મેમરી)',
    modeLive: 'Supabase (લાઇવ)',

    loadErrorTitle: 'ડેટા લોડ થયો નહીં',
    loadErrorBody: 'કનેક્શન તપાસીને ફરી પ્રયાસ કરો.',
    boundaryTitle: 'કંઈક ખામી આવી',
    boundaryBody: 'સેવ એન્ટ્રી સુરક્ષિત છે. રીલોડ કરો.',
    reloadApp: 'રીલોડ કરો',
    notFoundTitle: 'આ પેજ મળ્યું નથી',
    notFoundBody: 'કાઉન્ટર પર પાછા જઈ કામ ચાલુ રાખો.',
    goHome: 'કાઉન્ટર પર જાઓ',
    apiUrlMissingTitle: 'API URL સેટ નથી',
    apiUrlMissingBody: 'પ્રોડક્શન બિલ્ડમાં VITE_API_BASE ખૂટે છે.',

    storySkip: 'સીધા મુખ્ય ભાગ પર જાઓ',
    storyHeroTitle: 'દુકાનનો મુનીમ. બસ બોલો.',
    storyHeroSub: 'વેચાણ, ઉધાર અને રિમાઇન્ડર — અવાજથી લખેલું, પાક્કું કરીને સેવ કરેલું. તમારી ભાષામાં.',
    storyHeroCta: 'જુઓ કેવી રીતે',
    storyMarigoldEyebrow: 'નવી રીતનું ખાતું',
    storyMarigoldSub: 'ટ્રેનિંગ વગર, ફોર્મ વગર — રોજની વાત સીધો હિસાબ બની જાય છે.',
    storyMarigoldTitle: 'જ્યાં દુકાન શરૂ કરવી એક પોકેટ-નોટબુક જેટલી સરળ હોય.',
    storyStatementBefore: 'નોટબુક, WhatsApp અને UPI એપ ત્રણ અલગ જગ્યાએ છે, પણ ',
    storyStatementHighlight: 'એક જ દુકાનનો હિસાબ.',
    storyStatementAfter: ' તેમને એક મુનીમ જોઈએ.',
    fig1Caption: 'અલગ-અલગ ખાતાં',
    fig2Caption: 'અવાજથી એક જગ્યાએ',
    fig3Caption: 'મિત્ર બધું સંભાળે છે',
    fig4Caption: 'આખી દુકાન સિંક',
    figLabelCustomer: 'ગ્રાહક',
    figLabelSupplier: 'સપ્લાયર',
    figLabelUpi: 'UPI',
    figLabelStock: 'સ્ટોક',
    storyClosingTitle: 'બસ બોલો. બાકી મિત્ર સંભાળશે.',
    storyClosingCta: 'મિત્ર ખોલો',
    storyClosingLiveTpl: (formatted) => `આજે ${formatted} વેચાણ · લાઇવ ખાતામાંથી`,
    storyClosingFallback: 'આજની પહેલી એન્ટ્રી બોલવા માટે તૈયાર છે.',
    storyFooterLine: 'શાંતિથી રાખેલો હિસાબ, દરરોજ.',
    storyFooterOpenApp: 'કાઉન્ટર ખોલો',
    storyFooterSettings: 'સેટિંગ્સ',
    storyExample1: 'રમેશને 2 કિલો ખાંડ, 50 UPI બાકી ઉધાર',
    storyExample2: 'શર્માને 12000 પેમેન્ટ',
    storyExample3: 'રમેશના કેટલા બાકી છે?',
  },

  en: {
    todaySales: "Sales",
    counterHero: "{{Speak}} your entry",
    remindAll: "Remind everyone",
    reviewReminders: "Review and send each message in WhatsApp.",
    supplierDraft: "Hello {name}, {shop} owes you {amount}. Please confirm the balance.",
    appName: 'Vyapaar Mitra',
    tagline: 'Voice-first shop ledger',
    loading: 'Loading…',
    retry: 'Try again',
    cancel: 'Cancel',
    close: 'Close',
    skip: 'Skip',
    next: 'Next',
    done: 'Done',
    back: 'Back',
    yes: 'Confirm',
    no: 'Cancel',
    undo: 'Undo',
    undoneBadge: 'Undone',
    undoLastHint: 'Undoes the latest entry',
    undone: 'Last entry marked as undone',
    nothingToUndo: 'Nothing to undo right now',
    round2Note: 'Saves in Round 2',
    cancelledNote: 'Cancelled — nothing was saved.',
    offlineBadge: 'Offline',
    mockBadge: 'Mock',
    savedPrefix: 'Saved',
    notePrefix: 'Note',
    answerPrefix: 'Answer',
    youLabel: 'You',
    mitraLabel: 'Mitra',
    historyToggle: (n) => `Show ${n} earlier entries`,
    historyHide: 'Hide history',
    parsedMeta: (ms, layer) =>
      ms !== undefined && layer ? `parsed in ${ms} ms by ${layer}` : layer ? `by ${layer}` : '',

    navHome: 'Counter',
    navCustomers: 'Customers',
    navSuppliers: 'Suppliers',
    navToday: 'Today',
    navSettings: 'Settings',
    navSpeak: 'Speak',
    statusMicReady: 'Mic ready',
    statusMicOff: 'Type mode',
    statusInstallLater: 'Later',
    statusInstallNow: 'Install',
    toastHeader: 'Notification from Mitra',
    zeroAmountError: 'Please state an amount',
    locationRefreshLabel: 'Refresh live location',
    inputPlaceholder: 'Type an entry or ask a question...',
    quickHistory: 'History',
    quickRemind: 'Remind',
    quickBillScan: 'Bill scan',
    lastEntryLabel: 'Last entry',
    viewLedgerLabel: 'View ledger',
    walkInSaleLabel: 'Cash sale',
    txBadgeUdhaar: 'Udhaar',
    txBadgePaid: 'Payment received',
    txBadgeCash: 'Cash sale',
    txBadgeUpi: 'UPI',
    txBadgePurchase: 'Purchase',
    txBadgePaymentOut: 'Payment sent',
    historySheetTitle: 'Recent history',
    historyEmptyTitle: 'No entries yet',
    historyEmptyBody: 'Speak or type your first entry from the Counter.',
    remindSheetTitle: 'Payment reminders',
    remindEmptyTitle: 'All balances are settled',
    remindEmptyBody: 'No customer currently has an outstanding balance.',
    remindReviewHint: 'Review each WhatsApp message before sending. Nothing is sent automatically.',
    welcomeLink: 'Read the story',

    speechLangLabel: 'Speech language',
    speechHi: 'हिंदी',
    speechGu: 'ગુજરાતી',
    speechEn: 'Hinglish',
    uiLangLabel: 'App language',
    uiHinglish: 'Hinglish',
    uiHi: 'हिंदी',
    uiGu: 'ગુજરાતી',
    uiEn: 'English',

    typeHere: 'Or type here…',
    send: 'Send',
    micStart: 'Start microphone',
    micStop: 'Stop microphone',
    micListening: 'Listening…',
    micThinking: 'Understanding…',
    micTapHint: 'Tap orb to speak',
    micSpaceHint: 'Press Space',
    micUnsupported: 'Use Chrome for voice — typing below runs the same engine.',
    micErrPermission: 'Mic permission denied. Allow it in browser settings or type below.',
    micErrNetwork: 'Network error during speech. You can still type entries below.',
    micErrNoMatch: 'Could not catch that clearly. Speak again or type.',
    micErrSilence: 'No speech detected. Tap the orb and try again.',
    micErrGeneric: 'Microphone error. Please type below.',
    counterEmptyTitle: 'Start today’s ledger',
    counterEmptyBody: 'Sales, payments, credit, or balance — one spoken sentence.',
    promptBalanceTpl: (name) => `${name} ka kitna baaki?`,
    promptReminderTpl: (name) => `${name} ko reminder bhejo`,
    promptSummary: 'Aaj kitna bika?',
    promptSaleGeneric: '2 kilo cheeni udhaar',
    promptPaymentGeneric: '50 UPI baaki cash',
    promptUndoGeneric: 'Last wala galat tha',
    sendWhatsApp: 'WhatsApp',
    payUpi: 'Pay by UPI',
    openKhata: 'Khata page',
    serverDown: 'Could not reach the server. Check that npm run demo is running.',
    serverTimeout: 'AI took too long to respond — please try again.',
    setupNoDb: (why) => `Running on demo data, not Supabase: ${why}. Entries are not saved to the database.`,
    setupNoAi: (keys) => `AI is off: ${keys} missing in .env. Unclear sentences and advice get offline replies.`,
    setupNoLearning: "Learning is off: run supabase/migrations/005_learning.sql on the database.",
    editEntry: "Edit",
    fixSave: "Save fix",
    fieldParty: "Customer / supplier",
    fieldItem: "Item",
    fieldQty: "Qty",
    fieldUnit: "Unit",
    fieldAmount: "Amount ₹",
    newPartyOption: (name) => `${name} (new)`,
    learnedBadge: "Learned ✓",
    khataNew: "New",
    suggestionAsk: (phrase, label) => `"${phrase}" = ${label}?`,
    fixQueued: "Offline: the fix is kept on this phone and sent when you are back online.",
    fixSynced: (n) => `${n} fixes sent.`,
    fixFailed: (why) => `Fix not saved: ${why}`,
    learnedTitle: "What Mitra learned",
    learnedHint: "Fix mistakes on a card: once = a suggestion, twice = learned for good.",
    learnedEmpty: "Nothing learned yet.",
    learnedTrusted: "learned",
    learnedOnce: (n) => `${n}/2 times`,
    learnedOffline: "Offline: copy saved on this phone.",

    pakkaTitle: 'Confirm?',
    pakkaHint: 'Saved to the ledger only after you confirm.',
    pakkaDefault: 'Save this entry?',
    holdSealLabel: 'Press & hold',
    holdSealHolding: 'Stamping seal…',
    holdSealHint: 'Large amount — hold seal for 0.7s',
    holdSealKeyboard: 'Or hold Enter',
    holdSealConfirmed: 'Confirmed!',
    holdSealConfirmAlt: 'Confirm without holding',

    balanceReply: (name, formatted) => `${name} owes ${formatted}.`,
    summaryReply: (total, upi, cash, udhaarGiven, udhaarBack) =>
      `Today ${total} collected (UPI ${upi}, cash ${cash}). Credit given ${udhaarGiven}, recovered ${udhaarBack}.`,
    reminderReply: (name, formatted) => `WhatsApp reminder for ${name} (${formatted}) is ready.`,
    reminderNoPhone: (name) => `${name} does not have a phone saved.`,
    reminderNoDue: (name) => `${name} has no pending due.`,
    saveFailed: 'Could not save entry. Please try again.',
    engineFailed: 'Could not process that message. Please try again.',
    partyLookupFailed: 'Could not fetch party balance.',

    methodUpi: 'UPI',
    methodCash: 'Cash',
    methodCard: 'Card',
    methodUdhaar: 'Credit',

    customersTitle: 'Customers',
    suppliersTitle: 'Suppliers',
    totalReceivable: 'Total receivable',
    totalPayable: 'Total payable',
    partiesCount: (n) => `${n} accounts`,
    dueLabel: 'Due',
    settledLabel: 'Settled',
    search: 'Search name or phone…',
    clearSearch: 'Clear',
    filterAll: 'All',
    filterMostDue: 'Most due',
    filterRecent: 'Oldest due',
    rowActionsLabel: 'Reminder actions',
    refreshLabel: 'Refresh',
    swipeRemind: 'Remind',
    noCustomersTitle: 'No customers yet',
    noCustomersBody: 'Record a sale on Counter and customers appear here.',
    noSuppliersTitle: 'No suppliers yet',
    noSuppliersBody: 'Record a purchase or payment and suppliers appear here.',
    noMatchesTitle: 'No matching accounts',
    noMatchesBody: 'Try another search or change the filter.',
    goToMic: 'Go to Counter',
    customerRole: 'Customer',
    supplierRole: 'Supplier',
    limitLabel: (pct) => `${pct}% limit`,

    ledgerTitle: 'Ledger Book',
    ledgerEmptyTitle: 'No entries yet',
    ledgerEmptyBody: 'Speak the first sale or payment for this account.',
    ledgerNotFoundTitle: 'Account not found',
    ledgerNotFoundBody: 'Go back and choose a valid account.',
    runningBalance: 'Balance',
    showUpiQr: 'Show UPI QR',
    hideUpiQr: 'Hide QR',
    upiQrTitle: 'Scan to pay',
    upiQrMissing: 'Shop UPI ID is not configured.',
    copyUpi: 'Copy UPI ID',
    upiCopied: 'UPI ID copied',
    openUpiApp: 'Open UPI app',
    missingPhoneHint: 'Add a phone number for WhatsApp reminders.',
    entriesLabel: (n) => `${n} ${n === 1 ? 'entry' : 'entries'}`,
    entriesMoreLabel: (n) => `${n}+ entries`,
    loadMore: 'Load more',
    splitBarLabel: 'Payment split',
    lastUpdatedLabel: (time) => `Last updated ${time}`,

    todayTitle: 'Today’s Summary',
    todayCollected: 'Collected today',
    todayUpi: 'UPI',
    todayCash: 'Cash',
    todayCard: 'Card',
    todayUdhaarGiven: 'Credit given',
    todayUdhaarBack: 'Credit recovered',
    todayTrendLabel: 'Activity',
    todayEmptyTitle: 'No entries yet today',
    todayEmptyBody: 'Speak your first sale or payment — totals update live.',
    speakSummary: 'Read aloud',
    stopSpeaking: 'Stop',
    speakUnsupported: 'Speech synthesis is unavailable in this browser.',
    liveLedgerTitle: 'Live Ledger',
    openToday: 'Full summary',
    openCustomers: 'All customers',
    topDuesTitle: 'Top dues',

    onboardingWelcome: 'Welcome to Vyapaar Mitra',
    onboardingLangTitle: '{{Pick}} your language',
    onboardingLangBody: 'Both the interface and voice engine use this language.',
    onboardingMicTitle: '{{Enable}} the mic',
    onboardingMicBody: 'Only listens when you tap the orb — never in the background.',
    onboardingMicAllow: 'Allow microphone',
    onboardingMicGranted: 'Microphone ready',
    onboardingMicDenied: 'Permission blocked — typing still works everywhere.',
    onboardingTryTitle: '{{Try}} one sentence',
    onboardingTryBody: 'Speak or edit the sentence. Send submits it to your Counter.',
    onboardingStartBtn: 'Open Counter',

    settingsTitle: 'Settings',
    shopSection: 'Shop record',
    shopNameLabel: 'Shop name',
    upiIdLabel: 'UPI ID',
    confirmLimitLabel: 'Confirm limit',
    shopReadOnlyHint: 'Loaded from data layer (editable in Round 2).',
    notSet: 'Not set',
    themeSection: 'Theme',
    themeParchment: 'Parchment',
    themeParchmentDesc: 'Warm paper, calm ink',
    themeNight: 'Night',
    themeNightDesc: 'Quiet dark journal',
    soundLabel: 'Sound effects',
    soundHint: 'Subtle synthesized timbre per theme.',
    volumeLabel: 'Volume',
    soundOn: 'On',
    soundOff: 'Off',
    soundTest: 'Test',
    perfLabel: 'Performance mode',
    perfAuto: 'Auto',
    perfFull: 'Full',
    perfLite: 'Lite',
    perfLiteActive: 'Lite mode active (smooth 60fps)',
    perfFullActive: 'Full glass & motion effects active',
    installSection: 'Install app',
    installButton: 'Add to Home Screen',
    installedLabel: 'App is installed',
    iosInstallHint: 'iPhone/Safari: tap Share → "Add to Home Screen".',
    desktopInstallHint: 'Install from your browser address bar.',
    androidInstallHint: 'Android Chrome: ⋮ menu → "Install app".',
    connectionSection: 'Data source',
    modeMock: 'Mock (in-memory)',
    modeLive: 'Supabase (live)',

    loadErrorTitle: 'Could not load data',
    loadErrorBody: 'Check your connection and try again.',
    boundaryTitle: 'Something went wrong',
    boundaryBody: 'Saved entries are safe. Reload to continue.',
    reloadApp: 'Reload app',
    notFoundTitle: 'Page not found',
    notFoundBody: 'Head back to the Counter to continue.',
    goHome: 'Go to Counter',
    apiUrlMissingTitle: 'API URL not configured',
    apiUrlMissingBody: 'Set VITE_API_BASE in your production environment.',

    storySkip: 'Skip to content',
    storyHeroTitle: 'Your shop’s munim. Just speak.',
    storyHeroSub: 'Sales, credit and reminders — captured by voice, saved only after you confirm. In your own language.',
    storyHeroCta: 'See how it works',
    storyMarigoldEyebrow: 'A quieter kind of ledger',
    storyMarigoldSub: 'No training, no forms — everyday shop talk turns cleanly into your daily books.',
    storyMarigoldTitle: 'Where running a shop feels as simple as a pocket notebook.',
    storyStatementBefore: 'Notebooks, WhatsApp and UPI live in three separate apps, yet they tell ',
    storyStatementHighlight: 'one shop’s story.',
    storyStatementAfter: ' They deserve one munim.',
    fig1Caption: 'Scattered ledgers',
    fig2Caption: 'Pulled together by voice',
    fig3Caption: 'Mitra keeps it tidy',
    fig4Caption: 'The whole shop in sync',
    figLabelCustomer: 'Customer',
    figLabelSupplier: 'Supplier',
    figLabelUpi: 'UPI',
    figLabelStock: 'Stock',
    storyClosingTitle: 'Just speak. Mitra handles the rest.',
    storyClosingCta: 'Open Mitra',
    storyClosingLiveTpl: (formatted) => `Today ${formatted} collected · live ledger`,
    storyClosingFallback: 'Ready for your first spoken entry today.',
    storyFooterLine: 'Calm books, kept every day.',
    storyFooterOpenApp: 'Open Counter',
    storyFooterSettings: 'Settings',
    storyExample1: 'Ramesh ko 2 kilo cheeni, 50 UPI baaki udhaar',
    storyExample2: 'Sharma ko 12000 payment',
    storyExample3: 'Ramesh ka kitna baaki?',
  },
};

export function formatInr(amount: number): string {
  const abs = Math.round(amount);
  return '₹' + abs.toLocaleString('en-IN');
}

export const MANAGE = {
  hinglish: {
    total: "Kul",
    active: "Chalu",
    archived: "Band",
    due: "Kul baaki",
    over: "Limit se zyada",
    missing: "Phone nahi",
    recent: "Haal ki entry",
    most: "Sabse zyada baaki",
    name: "Naam",
    phone: "Mobile number",
    limit: "Udhaar limit (optional)",
    add: "Customer jodo",
    archive: "Archive karein",
    restore: "Wapas laayein",
    confirm: "ko archive karein? Hisaab safe rahega, delete nahi hoga.",
    invite: "Invite bhejein",
    reminder: "Reminder bhejein",
    copy: "Link copy karein",
    copied: "Copy ho gaya",
    whatsapp: "WhatsApp par bhejein",
    join: "Apna khata yahan kholein",
    code: "Code ki aakhri tareekh",
    duplicate: "Naam ya phone pehle se hai",
    invalidName: "Naam 2–60 akshar ka ho",
    invalidPhone: "Sahi 10 ank ka mobile daalein",
    invalidLimit: "Limit 0 ya zyada honi chahiye",
    none: "Invite nahi bheja",
    pending: "Invite bheja",
    used: "Code istemaal hua",
    expired: "Code expire hua",
    hold: "Daba kar rakhein",
    sort: "Kram",
  },
  en: {
    total: "Total",
    active: "Active",
    archived: "Archived",
    due: "Total due",
    over: "Over limit",
    missing: "No phone",
    recent: "Recent activity",
    most: "Most due",
    name: "Name",
    phone: "Mobile number",
    limit: "Credit limit (optional)",
    add: "Add customer",
    archive: "Archive",
    restore: "Restore",
    confirm: "will be archived. Keep all balances and history?",
    invite: "Send invite",
    reminder: "Send reminder",
    copy: "Copy link",
    copied: "Link copied",
    whatsapp: "Send on WhatsApp",
    join: "Open your ledger here",
    code: "Code expires",
    duplicate: "Name or phone already exists",
    invalidName: "Enter 2–60 characters",
    invalidPhone: "Enter a valid 10-digit Indian mobile",
    invalidLimit: "Enter a valid nonnegative limit",
    none: "No invite",
    pending: "Invite pending",
    used: "Code used",
    expired: "Code expired",
    hold: "Press and hold",
    sort: "Sort",
  },
  hi: {
    total: "कुल",
    active: "सक्रिय",
    archived: "बंद",
    due: "कुल बकाया",
    over: "सीमा पार",
    missing: "फ़ोन नहीं",
    recent: "हाल की एंट्री",
    most: "सबसे ज़्यादा बकाया",
    name: "नाम",
    phone: "मोबाइल नंबर",
    limit: "उधार सीमा (वैकल्पिक)",
    add: "ग्राहक जोड़ें",
    archive: "बंद करें",
    restore: "बहाल करें",
    confirm: "का खाता बंद करें? सारा हिसाब सुरक्षित रहेगा।",
    invite: "निमंत्रण भेजें",
    reminder: "याद दिलाएँ",
    copy: "लिंक कॉपी करें",
    copied: "लिंक कॉपी हुआ",
    whatsapp: "व्हाट्सऐप पर भेजें",
    join: "यहाँ अपना खाता खोलें",
    code: "कोड की अंतिम तारीख",
    duplicate: "नाम या फ़ोन पहले से मौजूद है",
    invalidName: "2–60 अक्षर लिखें",
    invalidPhone: "सही 10 अंकों का मोबाइल डालें",
    invalidLimit: "सही सीमा डालें",
    none: "निमंत्रण नहीं भेजा",
    pending: "निमंत्रण भेजा",
    used: "कोड उपयोग हुआ",
    expired: "कोड की अवधि समाप्त",
    hold: "दबाकर रखें",
    sort: "क्रम",
  },
  gu: {
    total: "કુલ",
    active: "સક્રિય",
    archived: "બંધ",
    due: "કુલ બાકી",
    over: "મર્યાદા ઉપર",
    missing: "ફોન નથી",
    recent: "તાજેતરની નોંધ",
    most: "સૌથી વધુ બાકી",
    name: "નામ",
    phone: "મોબાઇલ નંબર",
    limit: "ઉધાર મર્યાદા (વૈકલ્પિક)",
    add: "ગ્રાહક ઉમેરો",
    archive: "બંધ કરો",
    restore: "પુનઃસ્થાપિત કરો",
    confirm: "નું ખાતું બંધ કરવું છે? હિસાબ સુરક્ષિત રહેશે.",
    invite: "આમંત્રણ મોકલો",
    reminder: "યાદ અપાવો",
    copy: "લિંક કૉપિ કરો",
    copied: "લિંક કૉપિ થઈ",
    whatsapp: "વોટ્સએપ પર મોકલો",
    join: "તમારું ખાતું અહીં ખોલો",
    code: "કોડની છેલ્લી તારીખ",
    duplicate: "નામ અથવા ફોન પહેલેથી છે",
    invalidName: "2–60 અક્ષર લખો",
    invalidPhone: "સાચો 10 અંકનો મોબાઇલ નાખો",
    invalidLimit: "યોગ્ય મર્યાદા નાખો",
    none: "આમંત્રણ નથી",
    pending: "આમંત્રણ મોકલ્યું",
    used: "કોડ વપરાયો",
    expired: "કોડની મુદત પૂરી",
    hold: "દબાવી રાખો",
    sort: "ક્રમ",
  },
};

export const PORTAL = {
  hinglish: {
    khata: "Khata",
    history: "Poora hisaab",
    spending: "Kharcha",
    profile: "Profile",
    due: "Aapko dena hai",
    credit: "Aapka advance",
    since: "din se",
    pay: "UPI se pay karo",
    share: "Statement share karo",
    latest: "Pichhli 5 entries",
    updated: "Update hua",
    empty: "Koi entry nahi",
    all: "Sab",
    udhaar: "Udhaar",
    payment: "Payment",
    sale: "Kharidari",
    cash: "Cash",
    upi: "UPI",
    card: "Card",
    search: "Dhoondhein",
    month: "Mahina",
    issue: "Galat lag raha hai?",
    review: "Namaste, ye entry check karein",
    six: "Pichhle 6 mahine",
    average: "Ausat kharidari",
    biggest: "Sabse badi kharidari",
    delta: "Pichhle mahine se",
    mix: "Kharidari ka tarika",
    paid: "Chukaya",
    preview: "Preview",
    more: "Aur dekhein",
    qr: "QR dikhao",
    source: "Mool entry",
    exportCsv: "CSV nikalo",
    unavailable: "UPI abhi uplabdh nahi hai",
  },
  en: {
    khata: "Ledger",
    history: "Full history",
    spending: "Spending",
    profile: "Profile",
    due: "You owe",
    credit: "Your credit",
    since: "days outstanding",
    pay: "Pay by UPI",
    share: "Share statement",
    latest: "Last 5 entries",
    updated: "Updated",
    empty: "No entries",
    all: "All",
    udhaar: "Credit",
    payment: "Payment",
    sale: "Purchase",
    cash: "Cash",
    upi: "UPI",
    card: "Card",
    search: "Search",
    month: "Month",
    issue: "Something wrong?",
    review: "Please check this entry",
    six: "Last 6 months",
    average: "Average basket",
    biggest: "Biggest purchase",
    delta: "vs previous month",
    mix: "Purchase split",
    paid: "Payments",
    preview: "Preview",
    more: "Load more",
    qr: "Show QR",
    source: "Source text",
    exportCsv: "Export CSV",
    unavailable: "UPI unavailable",
  },
  hi: {
    khata: "खाता",
    history: "पूरा हिसाब",
    spending: "खर्च",
    profile: "प्रोफ़ाइल",
    due: "आपको देना है",
    credit: "आपकी अग्रिम राशि",
    since: "दिन से",
    pay: "यूपीआई से भुगतान करें",
    share: "विवरण साझा करें",
    latest: "पिछली 5 एंट्री",
    updated: "अपडेट",
    empty: "कोई एंट्री नहीं",
    all: "सभी",
    udhaar: "उधार",
    payment: "भुगतान",
    sale: "खरीदारी",
    cash: "नकद",
    upi: "यूपीआई",
    card: "कार्ड",
    search: "खोजें",
    month: "महीना",
    issue: "कुछ गलत है?",
    review: "कृपया यह एंट्री जाँचें",
    six: "पिछले 6 महीने",
    average: "औसत खरीद",
    biggest: "सबसे बड़ी खरीद",
    delta: "पिछले महीने से",
    mix: "खरीद का विभाजन",
    paid: "चुकाया",
    preview: "पूर्वावलोकन",
    more: "और देखें",
    qr: "क्यूआर दिखाएँ",
    source: "मूल एंट्री",
    exportCsv: "CSV निकालें",
    unavailable: "यूपीआई उपलब्ध नहीं है",
  },
  gu: {
    khata: "ખાતું",
    history: "સંપૂર્ણ હિસાબ",
    spending: "ખર્ચ",
    profile: "પ્રોફાઇલ",
    due: "તમારે આપવાનું છે",
    credit: "તમારી જમા રકમ",
    since: "દિવસથી",
    pay: "UPI થી ચૂકવો",
    share: "સ્ટેટમેન્ટ મોકલો",
    latest: "છેલ્લી 5 નોંધ",
    updated: "અપડેટ",
    empty: "કોઈ નોંધ નથી",
    all: "બધા",
    udhaar: "ઉધાર",
    payment: "ચુકવણી",
    sale: "ખરીદી",
    cash: "રોકડ",
    upi: "UPI",
    card: "કાર્ડ",
    search: "શોધો",
    month: "મહિનો",
    issue: "કંઈ ખોટું છે?",
    review: "કૃપા કરી આ નોંધ તપાસો",
    six: "છેલ્લા 6 મહિના",
    average: "સરેરાશ ખરીદી",
    biggest: "સૌથી મોટી ખરીદી",
    delta: "ગયા મહિનાથી",
    mix: "ખરીદીનો હિસ્સો",
    paid: "ચૂકવ્યું",
    preview: "પૂર્વદર્શન",
    more: "વધુ જુઓ",
    qr: "QR બતાવો",
    source: "મૂળ નોંધ",
    exportCsv: "CSV મેળવો",
    unavailable: "UPI ઉપલબ્ધ નથી",
  },
};

export const LOGIN = {
  hinglish: {
    headline: "Namaste, kaun hain aap?",
    shopkeeper: "Dukaandaar",
    customer: "Grahak",
    counter: "Dukaan sambhalein",
    book: "Apna khata dekhein",
    remember: "Yaad rakho",
    setup: "Naya PIN banao",
    repeat: "PIN phir daalo",
    pin: "PIN daalo",
    digits: "4–6 ank",
    erase: "Aakhri ank hatao",
    forgot: "PIN bhool gaye?",
    help: "PIN reset ke liye dukaan ke maalik se baat karein.",
    hello: "Namaste, grahak",
    invite: "Invite link ya code",
    last: "Phone ke aakhri 4 ank",
    open: "Khata kholo",
    wrong: "Galat PIN",
    mismatch: "PIN match nahi hua",
    attempts: "koshish baaki",
    wait: "Dobara koshish karein",
    invalid: "Invite ya ank galat hain, ya code expire hua.",
    archived: "Account band hai. Dukaandaar se baat karein.",
    offline: "Internet nahi hai",
    down: "Server se sampark nahi hua",
    again: "Phir se login karein",
    lock: "Lock karein",
    logout: "Logout",
    confirm: "Logout karein?",
    users: "Grahak prabandhan",
    choose: "Role badlein",
  },
  en: {
    headline: "Welcome. Who’s here?",
    shopkeeper: "Shopkeeper",
    customer: "Customer",
    counter: "Run your shop",
    book: "View your ledger",
    remember: "Remember me",
    setup: "Create your PIN",
    repeat: "Confirm your PIN",
    pin: "Enter your PIN",
    digits: "4–6 digits",
    erase: "Erase last digit",
    forgot: "Forgot PIN?",
    help: "Contact the shop owner to reset the PIN.",
    hello: "Welcome back",
    invite: "Invite link or code",
    last: "Last 4 phone digits",
    open: "Open my ledger",
    wrong: "Incorrect PIN",
    mismatch: "PINs do not match",
    attempts: "attempts left",
    wait: "Try again in",
    invalid: "Check your invite and digits. The code may have expired.",
    archived: "Account archived. Contact your shopkeeper.",
    offline: "You’re offline",
    down: "Server unavailable",
    again: "Please sign in again",
    lock: "Lock",
    logout: "Sign out",
    confirm: "Sign out now?",
    users: "Users",
    choose: "Switch role",
  },
  hi: {
    headline: "नमस्ते, आप कौन हैं?",
    shopkeeper: "दुकानदार",
    customer: "ग्राहक",
    counter: "दुकान संभालें",
    book: "अपना खाता देखें",
    remember: "याद रखें",
    setup: "नया पिन बनाएँ",
    repeat: "पिन दोहराएँ",
    pin: "पिन डालें",
    digits: "4–6 अंक",
    erase: "आखिरी अंक हटाएँ",
    forgot: "पिन भूल गए?",
    help: "पिन बदलने के लिए दुकान के मालिक से संपर्क करें।",
    hello: "नमस्ते, ग्राहक",
    invite: "निमंत्रण लिंक या कोड",
    last: "फ़ोन के आखिरी 4 अंक",
    open: "खाता खोलें",
    wrong: "गलत पिन",
    mismatch: "पिन मेल नहीं खाते",
    attempts: "कोशिश बाकी",
    wait: "फिर कोशिश करें",
    invalid: "लिंक और अंक जाँचें। कोड की अवधि खत्म हो सकती है।",
    archived: "खाता बंद है। दुकानदार से बात करें।",
    offline: "इंटरनेट उपलब्ध नहीं है",
    down: "सर्वर उपलब्ध नहीं है",
    again: "फिर लॉग इन करें",
    lock: "लॉक करें",
    logout: "लॉग आउट",
    confirm: "लॉग आउट करें?",
    users: "ग्राहक प्रबंधन",
    choose: "भूमिका बदलें",
  },
  gu: {
    headline: "નમસ્તે, તમે કોણ છો?",
    shopkeeper: "દુકાનદાર",
    customer: "ગ્રાહક",
    counter: "દુકાન સંભાળો",
    book: "તમારું ખાતું જુઓ",
    remember: "યાદ રાખો",
    setup: "નવો પિન બનાવો",
    repeat: "પિન ફરી નાખો",
    pin: "પિન નાખો",
    digits: "4–6 અંક",
    erase: "છેલ્લો અંક કાઢો",
    forgot: "પિન ભૂલી ગયા?",
    help: "પિન બદલવા દુકાનના માલિકનો સંપર્ક કરો.",
    hello: "નમસ્તે, ગ્રાહક",
    invite: "આમંત્રણ લિંક કે કોડ",
    last: "ફોનના છેલ્લા 4 અંક",
    open: "ખાતું ખોલો",
    wrong: "ખોટો પિન",
    mismatch: "પિન મળતા નથી",
    attempts: "પ્રયાસ બાકી",
    wait: "ફરી પ્રયાસ કરો",
    invalid: "લિંક અને અંક તપાસો. કોડની મુદત પૂરી થઈ હોઈ શકે.",
    archived: "ખાતું બંધ છે. દુકાનદારનો સંપર્ક કરો.",
    offline: "ઇન્ટરનેટ ઉપલબ્ધ નથી",
    down: "સર્વર ઉપલબ્ધ નથી",
    again: "ફરી લૉગ ઇન કરો",
    lock: "લૉક કરો",
    logout: "લૉગ આઉટ",
    confirm: "લૉગ આઉટ કરવું છે?",
    users: "ગ્રાહક વ્યવસ્થા",
    choose: "ભૂમિકા બદલો",
  },
};
