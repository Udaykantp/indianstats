import { LanguageCode } from '../types/portal';

export interface TranslationDict {
  brandName: string;
  navPortal: string;
  navPrivateJobs: string;
  navCalendar: string;
  navDashboard: string;
  navAnalytics: string;
  navAlerts: string;
  navAdmin: string;
  signIn: string;
  signOut: string;
  heroTitle: string;
  heroSubtitle: string;
  searchPlaceholder: string;
  sectionAll: string;
  sectionLatestJob: string;
  sectionResult: string;
  sectionAdmitCard: string;
  sectionAnswerKey: string;
  sectionSyllabus: string;
  sectionAdmission: string;
  filterCategory: string;
  filterState: string;
  filterQualification: string;
  sortBy: string;
  sortLatest: string;
  sortClosingSoon: string;
  sortVacancies: string;
  sortSalary: string;
  resetFilters: string;
  allCategories: string;
  allStates: string;
  allQualifications: string;
  vacanciesLabel: string;
  payScaleLabel: string;
  lastDateLabel: string;
  examDateLabel: string;
  directApply: string;
  applyNow: string;
  downloadAdmitCard: string;
  officialNotification: string;
  previewNotificationPdf: string;
  officialPortal: string;
  viewDetails: string;
  saveJob: string;
  savedJob: string;
  noResultsTitle: string;
  noResultsDesc: string;
  liveUpdatesTitle: string;
  admitCardSlipTitle: string;
  admitCardSlipDesc: string;
  candidateName: string;
  registrationNo: string;
  dobLabel: string;
  examCenter: string;
  printSlip: string;
  dashboardTitle: string;
  dashboardSubtitle: string;
  signInPromptTitle: string;
  signInPromptDesc: string;
  stageSaved: string;
  stageApplied: string;
  stageAdmitCard: string;
  stageExamGiven: string;
  stageSelected: string;
  stageClosed: string;
  preparationProgress: string;
  personalNotes: string;
  reminderDate: string;
  saveChanges: string;
  removeJob: string;
  analyticsTitle: string;
  analyticsSubtitle: string;
  logActivityTitle: string;
  studyMinutes: string;
  mockScore: string;
  activityType: string;
  logEntry: string;
  alertsTitle: string;
  alertsSubtitle: string;
  enableBrowserAlerts: string;
  markAllRead: string;
  adminTitle: string;
  adminSubtitle: string;
  publishPost: string;
  generateReport: string;
  exportCsv: string;
  printReport: string;
  syncCatalog: string;
  offlineBanner: string;
  installApp: string;
  darkMode: string;
  lightMode: string;
  totalActivePosts: string;
  totalVacanciesOpen: string;
  admitCardsLive: string;
  resultsDeclared: string;
}

export const TRANSLATIONS: Record<LanguageCode, TranslationDict> = {
  en: {
    brandName: 'Indian Stats',
    navPortal: 'Portal',
    navPrivateJobs: 'Private Jobs',
    navCalendar: 'Exam Calendar',
    navDashboard: 'Dashboard',
    navAnalytics: 'Analytics',
    navAlerts: 'Alerts',
    navAdmin: 'Admin',
    signIn: 'Sign In',
    signOut: 'Sign Out',
    heroTitle: 'Real-Time Indian Government Jobs, Results & Admit Cards',
    heroSubtitle:
      'Verified central and state recruitment notices, direct official application links, instant admit card downloads, and cloud-synced exam tracking.',
    searchPlaceholder: 'Search UPSC, SSC CGL, Railway, UP Police, Admit Card, Result...',
    sectionAll: 'All Updates',
    sectionLatestJob: 'Latest Jobs',
    sectionResult: 'Results',
    sectionAdmitCard: 'Admit Cards',
    sectionAnswerKey: 'Answer Keys',
    sectionSyllabus: 'Syllabus',
    sectionAdmission: 'Admissions',
    filterCategory: 'Category',
    filterState: 'State',
    filterQualification: 'Qualification',
    sortBy: 'Sort',
    sortLatest: 'Latest Updated',
    sortClosingSoon: 'Closing Soonest',
    sortVacancies: 'Highest Vacancies',
    sortSalary: 'Highest Pay Scale',
    resetFilters: 'Reset',
    allCategories: 'All Categories',
    allStates: 'All States',
    allQualifications: 'All Qualifications',
    vacanciesLabel: 'Vacancies',
    payScaleLabel: 'Pay Scale',
    lastDateLabel: 'Last Date',
    examDateLabel: 'Exam Date',
    directApply: 'Direct Apply / Link',
    applyNow: 'Apply Now',
    downloadAdmitCard: 'Download Admit Card',
    officialNotification: 'Official Notification PDF',
    previewNotificationPdf: 'Notification PDF',
    officialPortal: 'Official Website',
    viewDetails: 'View Details',
    saveJob: 'Save',
    savedJob: 'Saved',
    noResultsTitle: 'No matching government updates found',
    noResultsDesc: 'Try adjusting your search keywords, state, or qualification filter.',
    liveUpdatesTitle: 'Live Govt Jobs & Results Board',
    admitCardSlipTitle: 'Admit Card & Exam-Day Slip',
    admitCardSlipDesc:
      'Download directly from the official board link or generate an offline printable exam-day verification checklist.',
    candidateName: 'Candidate Full Name',
    registrationNo: 'Registration / Roll Number',
    dobLabel: 'Date of Birth',
    examCenter: 'Allotted Exam Center / City',
    printSlip: 'Print Exam Slip',
    dashboardTitle: 'Personal Job Dashboard',
    dashboardSubtitle:
      'Track saved vacancies, update application stages, set deadline reminders, and sync across all your devices.',
    signInPromptTitle: 'Sign in for Cloud-Synced Tracking',
    signInPromptDesc:
      'Your saved jobs work offline right now. Sign in with Google to sync bookmarks, notes, study analytics, and alert preferences across devices.',
    stageSaved: 'Saved',
    stageApplied: 'Applied',
    stageAdmitCard: 'Admit Card Ready',
    stageExamGiven: 'Exam Given',
    stageSelected: 'Selected',
    stageClosed: 'Closed',
    preparationProgress: 'Preparation Progress',
    personalNotes: 'Personal Exam Notes',
    reminderDate: 'Reminder Date',
    saveChanges: 'Save Changes',
    removeJob: 'Remove',
    analyticsTitle: 'Exam Preparation & Progress Analytics',
    analyticsSubtitle:
      'Monitor your application funnel, study consistency, mock test scores, and category readiness in real time.',
    logActivityTitle: 'Log Study Session or Mock Score',
    studyMinutes: 'Study Duration (Minutes)',
    mockScore: 'Mock Test Score (%)',
    activityType: 'Activity Type',
    logEntry: 'Save Activity Log',
    alertsTitle: 'Real-Time Notification Center',
    alertsSubtitle:
      'Instant alerts for newly announced vacancies, declared results, released admit cards, and approaching deadlines.',
    enableBrowserAlerts: 'Enable Browser Alerts',
    markAllRead: 'Mark All Read',
    adminTitle: 'Admin Publishing & Report Studio',
    adminSubtitle:
      'Publish live recruitment notices, broadcast real-time alerts, and generate exportable vacancy & deadline reports.',
    publishPost: 'Publish Live Update',
    generateReport: 'Generate Report Snapshot',
    exportCsv: 'Download CSV',
    printReport: 'Print Report',
    syncCatalog: 'Sync Default Catalog to Cloud',
    offlineBanner: 'Offline Mode — Showing locally cached Indian Stats updates.',
    installApp: 'Install App',
    darkMode: 'Dark',
    lightMode: 'Light',
    totalActivePosts: 'Active Notices',
    totalVacanciesOpen: 'Open Vacancies',
    admitCardsLive: 'Admit Cards Live',
    resultsDeclared: 'Results Declared',
  },
  hi: {
    brandName: 'Indian Stats',
    navPortal: 'पोर्टल',
    navPrivateJobs: 'प्राइवेट जॉब्स',
    navCalendar: 'परीक्षा कैलेंडर',
    navDashboard: 'डैशबोर्ड',
    navAnalytics: 'एनालिटिक्स',
    navAlerts: 'अलर्ट्स',
    navAdmin: 'एडमिन',
    signIn: 'लॉग इन',
    signOut: 'लॉग आउट',
    heroTitle: 'रियल-टाइम सरकारी नौकरी, परीक्षा परिणाम और एडमिट कार्ड',
    heroSubtitle:
      'केंद्र और राज्य सरकार की सत्यापित भर्तियां, डायरेक्ट आवेदन लिंक, एडमिट कार्ड डाउनलोड और क्लाउड-सिंक परीक्षा ट्रैकर।',
    searchPlaceholder: 'UPSC, SSC CGL, रेलवे, यूपी पुलिस, एडमिट कार्ड या रिजल्ट खोजें...',
    sectionAll: 'सभी अपडेट',
    sectionLatestJob: 'लेटेस्ट जॉब्स',
    sectionResult: 'रिजल्ट',
    sectionAdmitCard: 'एडमिट कार्ड',
    sectionAnswerKey: 'आंसर की',
    sectionSyllabus: 'सिलेबस',
    sectionAdmission: 'एडमिशन',
    filterCategory: 'श्रेणी',
    filterState: 'राज्य',
    filterQualification: 'योग्यता',
    sortBy: 'क्रम',
    sortLatest: 'नवीनतम अपडेट',
    sortClosingSoon: 'अंतिम तिथि निकट',
    sortVacancies: 'सर्वाधिक पद',
    sortSalary: 'सर्वाधिक वेतनमान',
    resetFilters: 'रीसेट',
    allCategories: 'सभी श्रेणियां',
    allStates: 'सभी राज्य',
    allQualifications: 'सभी योग्यताएं',
    vacanciesLabel: 'कुल पद',
    payScaleLabel: 'वेतनमान',
    lastDateLabel: 'अंतिम तिथि',
    examDateLabel: 'परीक्षा तिथि',
    directApply: 'ऑनलाइन आवेदन / लिंक',
    applyNow: 'अभी आवेदन करें',
    downloadAdmitCard: 'एडमिट कार्ड डाउनलोड',
    officialNotification: 'आधिकारिक नोटिफिकेशन PDF',
    previewNotificationPdf: 'नोटिफिकेशन PDF',
    officialPortal: 'आधिकारिक वेबसाइट',
    viewDetails: 'विवरण देखें',
    saveJob: 'सेव करें',
    savedJob: 'सेव किया गया',
    noResultsTitle: 'कोई संबंधित सरकारी अपडेट नहीं मिला',
    noResultsDesc: 'कृपया खोज शब्द, राज्य या योग्यता फ़िल्टर बदलकर पुनः प्रयास करें।',
    liveUpdatesTitle: 'लाइव नौकरी एवं परिणाम बोर्ड',
    admitCardSlipTitle: 'एडमिट कार्ड व परीक्षा दिवस पर्ची',
    admitCardSlipDesc:
      'आधिकारिक लिंक से सीधे एडमिट कार्ड डाउनलोड करें या ऑफलाइन प्रिंट करने योग्य परीक्षा चेकलिस्ट तैयार करें।',
    candidateName: 'अभ्यर्थी का पूरा नाम',
    registrationNo: 'रजिस्ट्रेशन / रोल नंबर',
    dobLabel: 'जन्म तिथि',
    examCenter: 'परीक्षा केंद्र / शहर',
    printSlip: 'पर्ची प्रिंट करें',
    dashboardTitle: 'मेरा जॉब डैशबोर्ड',
    dashboardSubtitle:
      'सेव की गई नौकरियां, आवेदन की स्थिति, रिमाइंडर और नोट्स को सभी डिवाइस पर सिंक करें।',
    signInPromptTitle: 'क्लाउड-सिंक ट्रैकिंग के लिए लॉग इन करें',
    signInPromptDesc:
      'आपकी सेव की गई नौकरियां ऑफलाइन भी उपलब्ध हैं। सभी डिवाइस पर सिंक करने के लिए Google से लॉग इन करें।',
    stageSaved: 'सेव किया गया',
    stageApplied: 'आवेदन पूर्ण',
    stageAdmitCard: 'एडमिट कार्ड प्राप्त',
    stageExamGiven: 'परीक्षा दी गई',
    stageSelected: 'चयनित',
    stageClosed: 'समाप्त',
    preparationProgress: 'तैयारी प्रगति',
    personalNotes: 'व्यक्तिगत परीक्षा नोट्स',
    reminderDate: 'रिमाइंडर तिथि',
    saveChanges: 'परिवर्तन सेव करें',
    removeJob: 'हटाएं',
    analyticsTitle: 'परीक्षा तैयारी एवं प्रगति एनालिटिक्स',
    analyticsSubtitle:
      'अपनी आवेदन प्रगति, दैनिक अध्ययन समय, मॉक टेस्ट स्कोर और श्रेणीवार तैयारी का विश्लेषण देखें।',
    logActivityTitle: 'अध्ययन सत्र या मॉक टेस्ट स्कोर जोड़ें',
    studyMinutes: 'अध्ययन समय (मिनट)',
    mockScore: 'मॉक टेस्ट स्कोर (%)',
    activityType: 'गतिविधि का प्रकार',
    logEntry: 'लॉग सेव करें',
    alertsTitle: 'रियल-टाइम नोटिफिकेशन केंद्र',
    alertsSubtitle:
      'नई भर्तियों, घोषित परिणामों, एडमिट कार्ड और अंतिम तिथि की तुरंत सूचनाएं।',
    enableBrowserAlerts: 'ब्राउज़र अलर्ट चालू करें',
    markAllRead: 'सभी पढ़ा हुआ चिह्नित करें',
    adminTitle: 'एडमिन प्रकाशन व रिपोर्ट स्टूडियो',
    adminSubtitle:
      'लाइव भर्ती नोटिस प्रकाशित करें, तुरंत अलर्ट भेजें और CSV/प्रिंट रिपोर्ट तैयार करें।',
    publishPost: 'लाइव अपडेट प्रकाशित करें',
    generateReport: 'रिपोर्ट तैयार करें',
    exportCsv: 'CSV डाउनलोड',
    printReport: 'रिपोर्ट प्रिंट करें',
    syncCatalog: 'डिफ़ॉल्ट कैटलॉग क्लाउड में सिंक करें',
    offlineBanner: 'ऑफलाइन मोड — कैश किया गया सरकारी डेटा दिखाया जा रहा है।',
    installApp: 'ऐप इंस्टॉल करें',
    darkMode: 'डार्क',
    lightMode: 'लाइट',
    totalActivePosts: 'सक्रिय नोटिस',
    totalVacanciesOpen: 'कुल रिक्त पद',
    admitCardsLive: 'लाइव एडमिट कार्ड',
    resultsDeclared: 'घोषित परिणाम',
  },
  mr: {
    brandName: 'Indian Stats',
    navPortal: 'पोर्टल',
    navPrivateJobs: 'खाजगी नोकऱ्या',
    navCalendar: 'परीक्षा दिनदर्शिका',
    navDashboard: 'डॅशबोर्ड',
    navAnalytics: 'विश्लेषण',
    navAlerts: 'सूचना',
    navAdmin: 'अॅडमिन',
    signIn: 'साइन इन',
    signOut: 'साइन आउट',
    heroTitle: 'रिअल-टाइम सरकारी नोकरी, निकाल आणि प्रवेशपत्र अपडेट्स',
    heroSubtitle:
      'केंद्र आणि राज्य शासनाच्या अधिकृत भरती जाहिराती, थेट अर्ज लिंक, प्रवेशपत्र डाउनलोड आणि क्लाउड-सिंक परीक्षा ट्रॅकर.',
    searchPlaceholder: 'UPSC, SSC CGL, रेल्वे, महाराष्ट्र पोलीस, निकाल किंवा प्रवेशपत्र शोधा...',
    sectionAll: 'सर्व अपडेट्स',
    sectionLatestJob: 'नवीन नोकऱ्या',
    sectionResult: 'निकाल',
    sectionAdmitCard: 'प्रवेशपत्र',
    sectionAnswerKey: 'उत्तरतालिका',
    sectionSyllabus: 'अभ्यासक्रम',
    sectionAdmission: 'प्रवेश',
    filterCategory: 'विभाग',
    filterState: 'राज्य',
    filterQualification: 'पात्रता',
    sortBy: 'क्रम',
    sortLatest: 'नवीनतम',
    sortClosingSoon: 'अंतिम तारीख जवळ',
    sortVacancies: 'सर्वाधिक पदे',
    sortSalary: 'सर्वाधिक वेतनश्रेणी',
    resetFilters: 'रीसेट',
    allCategories: 'सर्व विभाग',
    allStates: 'सर्व राज्ये',
    allQualifications: 'सर्व पात्रता',
    vacanciesLabel: 'एकूण पदे',
    payScaleLabel: 'वेतनश्रेणी',
    lastDateLabel: 'अंतिम तारीख',
    examDateLabel: 'परीक्षा तारीख',
    directApply: 'थेट अर्ज / लिंक',
    applyNow: 'आता अर्ज करा',
    downloadAdmitCard: 'प्रवेशपत्र डाउनलोड',
    officialNotification: 'अधिकृत जाहिरात PDF',
    previewNotificationPdf: 'जाहिरात PDF',
    officialPortal: 'अधिकृत संकेतस्थळ',
    viewDetails: 'तपशील पहा',
    saveJob: 'जतन करा',
    savedJob: 'जतन केले',
    noResultsTitle: 'संबंधित सरकारी अपडेट आढळले नाही',
    noResultsDesc: 'कृपया शोध शब्द किंवा फिल्टर बदलून पुन्हा प्रयत्न करा.',
    liveUpdatesTitle: 'लाईव्ह नोकरी व निकाल बोर्ड',
    admitCardSlipTitle: 'प्रवेशपत्र आणि परीक्षा दिवस स्लिप',
    admitCardSlipDesc:
      'अधिकृत बोर्ड लिंकवरून प्रवेशपत्र डाउनलोड करा किंवा ऑफलाइन प्रिंट करण्यायोग्य परीक्षा चेकलिस्ट तयार करा.',
    candidateName: 'उमेदवाराचे पूर्ण नाव',
    registrationNo: 'नोंदणी / बैठक क्रमांक',
    dobLabel: 'जन्मतारीख',
    examCenter: 'परीक्षा केंद्र / शहर',
    printSlip: 'स्लिप प्रिंट करा',
    dashboardTitle: 'वैयक्तिक नोकरी डॅशबोर्ड',
    dashboardSubtitle:
      'जतन केलेल्या नोकऱ्या, अर्जाची स्थिती आणि नोट्स सर्व डिव्हाइसवर सिंक करा.',
    signInPromptTitle: 'क्लाउड-सिंकसाठी साइन इन करा',
    signInPromptDesc:
      'जतन केलेल्या नोकऱ्या ऑफलाइन उपलब्ध आहेत. सर्व डिव्हाइसवर सिंक करण्यासाठी Google ने साइन इन करा.',
    stageSaved: 'जतन केले',
    stageApplied: 'अर्ज केला',
    stageAdmitCard: 'प्रवेशपत्र तयार',
    stageExamGiven: 'परीक्षा दिली',
    stageSelected: 'निवड झाली',
    stageClosed: 'बंद',
    preparationProgress: 'तयारी प्रगती',
    personalNotes: 'वैयक्तिक परीक्षा नोट्स',
    reminderDate: 'स्मरणपत्र तारीख',
    saveChanges: 'बदल जतन करा',
    removeJob: 'काढा',
    analyticsTitle: 'परीक्षा तयारी व प्रगती विश्लेषण',
    analyticsSubtitle:
      'तुमची अर्ज प्रगती, अभ्यासाचे तास, मॉक टेस्ट गुण आणि विभागनिहाय तयारी तपासा.',
    logActivityTitle: 'अभ्यास सत्र किंवा मॉक टेस्ट नोंदवा',
    studyMinutes: 'अभ्यास वेळ (मिनिटे)',
    mockScore: 'मॉक टेस्ट गुण (%)',
    activityType: 'प्रकार',
    logEntry: 'नोंद जतन करा',
    alertsTitle: 'रिअल-टाइम सूचना केंद्र',
    alertsSubtitle:
      'नवीन भरती, जाहीर निकाल, प्रवेशपत्र आणि अंतिम तारखांच्या त्वरित सूचना.',
    enableBrowserAlerts: 'ब्राउझर सूचना सुरू करा',
    markAllRead: 'सर्व वाचलेले करा',
    adminTitle: 'अॅडमिन प्रकाशन व अहवाल स्टुडिओ',
    adminSubtitle:
      'नवीन भरती अपडेट प्रकाशित करा, त्वरित सूचना पाठवा आणि CSV/प्रिंट अहवाल तयार करा.',
    publishPost: 'अपडेट प्रकाशित करा',
    generateReport: 'अहवाल तयार करा',
    exportCsv: 'CSV डाउनलोड',
    printReport: 'अहवाल प्रिंट करा',
    syncCatalog: 'डिफॉल्ट यादी क्लाउडवर सिंक करा',
    offlineBanner: 'ऑफलाइन मोड — कॅश केलेले सरकारी अपडेट्स दिसत आहेत.',
    installApp: 'अॅप इंस्टॉल करा',
    darkMode: 'डार्क',
    lightMode: 'लाईट',
    totalActivePosts: 'सक्रिय जाहिराती',
    totalVacanciesOpen: 'एकूण रिक्त पदे',
    admitCardsLive: 'लाईव्ह प्रवेशपत्रे',
    resultsDeclared: 'जाहीर निकाल',
  },
};
