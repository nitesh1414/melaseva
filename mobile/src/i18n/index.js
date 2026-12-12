import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking } from 'react-native';
import api from '../services/api';

/**
 * In-app language switching for the mobile UI (English / Hindi / Marathi),
 * plus a "Google Translate" helper that opens any text in Google Translate
 * for all other languages — mirroring the web app's translator option.
 */

export const LANGUAGES = [
  { code: 'en', name: 'English', nativeName: 'English' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी' },
  { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ' },
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം' },
  { code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ' },
  { code: 'or', name: 'Odia', nativeName: 'ଓଡ଼ିଆ' },
  { code: 'as', name: 'Assamese', nativeName: 'অসমীয়া' },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو' },
  { code: 'ne', name: 'Nepali', nativeName: 'नेपाली' },
];

// English, Hindi and Marathi ship as hand-written strings — they load instantly
// and read naturally. Every other language is fetched from Google Translate and
// cached on the device, so the list can keep growing without more copywriting.
export const BUILT_IN_LANGUAGES = ['en', 'hi', 'mr'];

const translations = {
  en: {
    appName: 'Mela Seva',
    tagline: 'Smart Asset & Complaint Management',
    login: 'Login',
    logout: 'Logout',
    staffLogin: 'Staff Login',
    loginIdOrMobile: 'Login ID or Mobile Number',
    password: 'Password',
    back: 'Back',
    home: 'Home',
    scanQR: 'Scan QR',
    map: 'Map',
    register: 'Register',
    track: 'Track',
    dashboard: 'Dashboard',
    surveyorDashboard: 'Surveyor Dashboard',
    addAsset: 'Add New Asset',
    assetName: 'Asset Name',
    assetType: 'Asset Type',
    description: 'Description',
    location: 'Location',
    captureLocation: 'Capture Current Location',
    updateLocation: 'Update Location',
    noLocation: 'No location captured yet',
    save: 'Save',
    cancel: 'Cancel',
    submit: 'Submit',
    gisTag: 'GIS Tag',
    gisTagAsset: 'GIS Tag Asset',
    gisTagged: 'GIS Tagged',
    gisPending: 'GIS Pending',
    shortAddress: 'Short Address',
    shortAddressHint: 'e.g. Near Gate 3, Main Road',
    saveGisTag: 'Save GIS Tag',
    scanAssetQR: 'Scan the QR pasted on the asset',
    pointCamera: 'Point camera at QR code on asset',
    scanAgain: 'Scan Again',
    grantPermission: 'Grant Permission',
    cameraPermission: 'Camera Permission Required',
    cameraPermissionText: 'We need camera access to scan QR codes on assets.',
    assetDetails: 'Asset Details',
    reportIssue: 'Report Issue',
    openInGoogleMaps: 'Open in Google Maps',
    translateWithGoogle: 'Translate with Google',
    language: 'Language',
    selectLanguage: 'Select Language',
    loading: 'Loading...',
    noAssets: 'No assets found',
    success: 'Success',
    error: 'Error',
    gpsAccuracy: 'GPS Accuracy',
    meters: 'm',
    refresh: 'Refresh',
    welcome: 'Welcome',
    continueAsGuest: 'Continue as Guest',
    staffLoginBtn: 'Staff Login',
    registerComplaint: 'Register Complaint',
    trackComplaint: 'Track Complaint',
    smartMap: 'Smart Map',
    // Home
    scanQRCode: 'Scan QR Code',
    scanQRDesc: 'View asset info or register complaint',
    workStages: 'Work Stages',
    workLog: 'Work Log',
    startWork: 'Start Work',
    completed: 'Completed',
    reassignDept: 'Assign to Another Department',
    reject: 'Reject',
    reasonRequired: 'A reason is required for every stage',
    cameraOnlyEvidence: 'Evidence must be captured from the camera',
    anotherOfficer: 'another officer',
    onlyAssignee: 'Only the assigned officer can record this stage',
    scanTagQR: 'Scan QR & GIS Tag',
    scanTagQRSub: 'Scan the QR on any asset or pole to save its exact GPS location',
    enterQrCode: 'Or enter the QR code manually',
    qrCodePlaceholder: 'e.g. QR-MELA2026-2026-000001',
    openGisTag: 'Open GIS Tag',
    smartMapDesc: 'Find nearby facilities',
    registerComplaintDesc: 'Report an issue',
    trackComplaintDesc: 'Check status of your complaint',
    heroSubtitle: 'Smart Asset & Complaint Management for Public Events',
    aboutTitle: 'About Mela Seva',
    aboutText: 'Mela Seva is a geo-tagged asset and complaint management system for large public events. Citizens can scan QR codes on infrastructure to view details, report issues, and track complaint resolution. Officials use the system to manage complaints efficiently with real-time location tracking.',
    noLoginRequired: 'No login required! Simply scan a QR code on any asset or use the features above.',
    // Complaint registration
    category: 'Category',
    yourNameOptional: 'Your Name (optional)',
    mobileOptional: 'Mobile (optional)',
    photosOptional: 'Photos (optional)',
    describeIssue: 'Describe the issue in detail...',
    namePlaceholder: 'Name',
    mobilePlaceholder: 'Mobile number',
    getCurrentLocation: 'Get Current Location',
    attachPhotos: 'Attach Photos',
    submitComplaint: 'Submit Complaint',
    permissionRequired: 'Permission required',
    locationPermissionNeeded: 'Location permission is needed.',
    failedGetLocation: 'Failed to get location',
    galleryPermissionNeeded: 'Gallery permission required to attach photos.',
    selectCategoryError: 'Please select a category',
    describeIssueError: 'Please describe the issue',
    provideLocationError: 'Please provide the location',
    complaintRegistered: 'Complaint Registered!',
    complaintRegisteredMsg: 'Your complaint has been registered.',
    trackInSection: 'You can track its status in the Track section.',
    failedRegisterComplaint: 'Failed to register complaint',
    ok: 'OK',
    // QR proximity verification (50 m rule)
    department: 'Department',
    selectDepartment: 'Select Department',
    departmentRequired: 'Please select a department',
    yourName: 'Your Name',
    mobileNumber: 'Mobile Number',
    nameMobileRequired: 'Please enter your name and mobile number',
    invalidMobile: 'Please enter a valid 10-digit mobile number',
    fromAsset: 'from the asset',
    withinRange: 'Within range — you can register the complaint',
    outsideRange: 'Too far from the asset',
    moveCloser: 'Move closer to the QR code location and try again',
    maxDistance: 'Maximum allowed distance',
    locationVerified: 'Location verified',
    enableLocationToVerify: 'Capture your location to verify you are near the asset',
    gisPendingNoVerify: 'This asset is not GIS-tagged yet — location cannot be verified',
    outOfRangeTitle: 'Too far from the asset',
    locationRequiredTitle: 'Location required',
    complaintRadiusHint: 'Complaints can be registered only within this distance of the GIS-tagged location',
    qrAssetInfo: 'QR Asset Information',
    qrOnlyHint: 'QR not linked to an asset yet — the tag is saved on the QR itself',
    // Track
    trackYourComplaint: 'Track Your Complaint',
    enterComplaintIdDesc: 'Enter your complaint ID to check its current status',
    enterComplaintId: 'Enter Complaint ID (e.g., CMP-001)',
    enterComplaintIdError: 'Please enter complaint ID',
    failedFetchStatus: 'Failed to fetch complaint status',
    complaintNotFound: 'Complaint Not Found',
    complaintNotFoundMsg: 'No complaint found with this ID. Please check the ID and try again.',
    registered: 'Registered',
    statusProgress: 'Status Progress',
    current: 'Current',
    resolutionNotes: 'Resolution Notes',
    resolved: 'Resolved',
    // Map
    loadingMap: 'Loading map...',
    facilitiesNearby: 'facilities nearby',
    all: 'ALL',
    // Officer
    assigned: 'Assigned',
    noComplaints: 'No complaints found',
    confirm: 'Confirm',
    changeStatusTo: 'Change status to',
    statusUpdated: 'Complaint status updated to',
    failedUpdateStatus: 'Failed to update status',
    reporterInfo: 'Reporter Information',
    anonymous: 'Anonymous',
    photos: 'Photos',
    timeline: 'Timeline',
    startWork: 'Start Work',
    reject: 'Reject',
    resolve: 'Resolve',
    // Resolve
    resolutionNotesRequired: 'Resolution Notes *',
    resolutionNotesPlaceholder: 'Describe what was done to resolve this complaint...',
    attachPhotosOptional: 'Attach Photos (optional)',
    camera: 'Camera',
    gallery: 'Gallery',
    photo: 'Photo',
    markAsResolved: 'Mark as Resolved',
    provideResolutionNotes: 'Please provide resolution notes',
    complaintResolved: 'Complaint resolved successfully',
    failedResolve: 'Failed to resolve complaint',
    cameraRollPermission: 'Camera roll permission is needed to attach photos.',
    cameraPermissionNeeded: 'Camera permission is needed to take photos.',
    // Status labels
    status_NEW: 'New', status_RECEIVED: 'Received', status_VERIFICATION: 'Verification',
    status_ASSIGNED: 'Assigned', status_IN_PROGRESS: 'In Progress', status_RESOLVED: 'Resolved',
    status_CLOSED: 'Closed', status_REJECTED: 'Rejected', status_VERIFIED: 'Verified',
    status_REOPENED: 'Reopened', status_ESCALATED: 'Escalated',
    status_REASSIGNED: 'Reassigned', status_INVALID: 'Invalid', status_DUPLICATE: 'Duplicate',
    myWork: 'My Work',
    logs: 'logs',
    statusHistory: 'Status History',
  },
  hi: {
    appName: 'मेला सेवा',
    tagline: 'स्मार्ट संपत्ति एवं शिकायत प्रबंधन',
    login: 'लॉगिन',
    logout: 'लॉगआउट',
    staffLogin: 'स्टाफ लॉगिन',
    loginIdOrMobile: 'लॉगिन आईडी या मोबाइल नंबर',
    password: 'पासवर्ड',
    back: 'वापस',
    home: 'होम',
    scanQR: 'QR स्कैन',
    map: 'नक्शा',
    register: 'दर्ज करें',
    track: 'ट्रैक',
    dashboard: 'डैशबोर्ड',
    surveyorDashboard: 'सर्वेक्षक डैशबोर्ड',
    addAsset: 'नई संपत्ति जोड़ें',
    assetName: 'संपत्ति का नाम',
    assetType: 'संपत्ति प्रकार',
    description: 'विवरण',
    location: 'स्थान',
    captureLocation: 'वर्तमान स्थान प्राप्त करें',
    updateLocation: 'स्थान अपडेट करें',
    noLocation: 'अभी तक स्थान प्राप्त नहीं हुआ',
    save: 'सहेजें',
    cancel: 'रद्द करें',
    submit: 'जमा करें',
    gisTag: 'GIS टैग',
    gisTagAsset: 'संपत्ति GIS टैग करें',
    gisTagged: 'GIS टैग हो गया',
    gisPending: 'GIS बाकी',
    shortAddress: 'संक्षिप्त पता',
    shortAddressHint: 'जैसे: गेट 3 के पास, मुख्य मार्ग',
    saveGisTag: 'GIS टैग सहेजें',
    scanAssetQR: 'संपत्ति पर लगे QR को स्कैन करें',
    pointCamera: 'संपत्ति के QR कोड पर कैमरा रखें',
    scanAgain: 'फिर स्कैन करें',
    grantPermission: 'अनुमति दें',
    cameraPermission: 'कैमरा अनुमति आवश्यक',
    cameraPermissionText: 'QR कोड स्कैन करने के लिए कैमरा अनुमति चाहिए।',
    assetDetails: 'संपत्ति विवरण',
    reportIssue: 'समस्या दर्ज करें',
    openInGoogleMaps: 'Google Maps में खोलें',
    translateWithGoogle: 'Google से अनुवाद करें',
    language: 'भाषा',
    selectLanguage: 'भाषा चुनें',
    loading: 'लोड हो रहा है...',
    noAssets: 'कोई संपत्ति नहीं मिली',
    success: 'सफल',
    error: 'त्रुटि',
    gpsAccuracy: 'GPS सटीकता',
    meters: 'मी',
    refresh: 'रिफ्रेश',
    welcome: 'स्वागत है',
    continueAsGuest: 'अतिथि के रूप में जारी रखें',
    staffLoginBtn: 'स्टाफ लॉगिन',
    registerComplaint: 'शिकायत दर्ज करें',
    trackComplaint: 'शिकायत ट्रैक करें',
    smartMap: 'स्मार्ट नक्शा',
    // Home
    scanQRCode: 'QR कोड स्कैन करें',
    scanQRDesc: 'संपत्ति जानकारी देखें या शिकायत दर्ज करें',
    workStages: 'कार्य चरण',
    workLog: 'कार्य लॉग',
    startWork: 'काम शुरू करें',
    completed: 'पूर्ण',
    reassignDept: 'दूसरे विभाग को सौंपें',
    reject: 'अस्वीकार करें',
    reasonRequired: 'हर चरण के लिए कारण आवश्यक है',
    cameraOnlyEvidence: 'प्रमाण कैमरे से ही कैप्चर करना होगा',
    anotherOfficer: 'अन्य अधिकारी',
    onlyAssignee: 'केवल आवंटित अधिकारी ही यह चरण दर्ज कर सकता है',
    scanTagQR: 'QR स्कैन करें और GIS टैग करें',
    scanTagQRSub: 'किसी भी संपत्ति या पोल पर लगे QR को स्कैन कर उसका सटीक GPS स्थान सहेजें',
    enterQrCode: 'या QR कोड मैन्युअल रूप से दर्ज करें',
    qrCodePlaceholder: 'जैसे QR-MELA2026-2026-000001',
    openGisTag: 'GIS टैग खोलें',
    smartMapDesc: 'निकट की सुविधाएं खोजें',
    registerComplaintDesc: 'समस्या दर्ज करें',
    trackComplaintDesc: 'अपनी शिकायत की स्थिति देखें',
    heroSubtitle: 'सार्वजनिक आयोजनों के लिए स्मार्ट संपत्ति एवं शिकायत प्रबंधन',
    aboutTitle: 'मेला सेवा के बारे में',
    aboutText: 'मेला सेवा बड़े सार्वजनिक आयोजनों के लिए भू-टैग की गई संपत्ति और शिकायत प्रबंधन प्रणाली है। नागरिक बुनियादी ढांचे पर लगे QR कोड स्कैन कर विवरण देख सकते हैं, समस्याएं दर्ज कर सकते हैं और शिकायत निवारण ट्रैक कर सकते हैं। अधिकारी वास्तविक समय स्थान ट्रैकिंग के साथ शिकायतों का कुशलता से प्रबंधन करते हैं।',
    noLoginRequired: 'लॉगिन आवश्यक नहीं! किसी भी संपत्ति पर लगा QR कोड स्कैन करें या ऊपर दी गई सुविधाओं का उपयोग करें।',
    // Complaint registration
    category: 'श्रेणी',
    yourNameOptional: 'आपका नाम (वैकल्पिक)',
    mobileOptional: 'मोबाइल (वैकल्पिक)',
    photosOptional: 'फोटो (वैकल्पिक)',
    describeIssue: 'समस्या का विस्तार से वर्णन करें...',
    namePlaceholder: 'नाम',
    mobilePlaceholder: 'मोबाइल नंबर',
    getCurrentLocation: 'वर्तमान स्थान प्राप्त करें',
    attachPhotos: 'फोटो संलग्न करें',
    submitComplaint: 'शिकायत जमा करें',
    permissionRequired: 'अनुमति आवश्यक',
    locationPermissionNeeded: 'स्थान अनुमति आवश्यक है।',
    failedGetLocation: 'स्थान प्राप्त करने में विफल',
    galleryPermissionNeeded: 'फोटो संलग्न करने के लिए गैलरी अनुमति आवश्यक है।',
    selectCategoryError: 'कृपया एक श्रेणी चुनें',
    describeIssueError: 'कृपया समस्या का वर्णन करें',
    provideLocationError: 'कृपया स्थान प्रदान करें',
    complaintRegistered: 'शिकायत दर्ज हो गई!',
    complaintRegisteredMsg: 'आपकी शिकायत दर्ज कर ली गई है।',
    trackInSection: 'आप ट्रैक अनुभाग में इसकी स्थिति देख सकते हैं।',
    failedRegisterComplaint: 'शिकायत दर्ज करने में विफल',
    ok: 'ठीक है',
    // QR proximity verification (50 m rule)
    department: 'विभाग',
    selectDepartment: 'विभाग चुनें',
    departmentRequired: 'कृपया विभाग चुनें',
    yourName: 'आपका नाम',
    mobileNumber: 'मोबाइल नंबर',
    nameMobileRequired: 'कृपया अपना नाम और मोबाइल नंबर दर्ज करें',
    invalidMobile: 'कृपया मान्य 10-अंकीय मोबाइल नंबर दर्ज करें',
    fromAsset: 'संपत्ति से दूर',
    withinRange: 'सीमा के भीतर — आप शिकायत दर्ज कर सकते हैं',
    outsideRange: 'संपत्ति से बहुत दूर',
    moveCloser: 'QR कोड वाले स्थान के पास जाएं और पुनः प्रयास करें',
    maxDistance: 'अधिकतम अनुमत दूरी',
    locationVerified: 'स्थान सत्यापित',
    enableLocationToVerify: 'यह सत्यापित करने के लिए अपना स्थान प्राप्त करें कि आप संपत्ति के पास हैं',
    gisPendingNoVerify: 'यह संपत्ति अभी GIS-टैग नहीं है — स्थान सत्यापित नहीं किया जा सकता',
    outOfRangeTitle: 'संपत्ति से बहुत दूर',
    locationRequiredTitle: 'स्थान आवश्यक',
    complaintRadiusHint: 'शिकायत केवल GIS-टैग स्थान से इस दूरी के भीतर दर्ज की जा सकती है',
    qrAssetInfo: 'QR संपत्ति जानकारी',
    qrOnlyHint: 'QR अभी किसी संपत्ति से जुड़ा नहीं है — टैग QR पर ही सहेजा जाएगा',
    // Track
    trackYourComplaint: 'अपनी शिकायत ट्रैक करें',
    enterComplaintIdDesc: 'वर्तमान स्थिति देखने के लिए अपनी शिकायत आईडी दर्ज करें',
    enterComplaintId: 'शिकायत आईडी दर्ज करें (जैसे CMP-001)',
    enterComplaintIdError: 'कृपया शिकायत आईडी दर्ज करें',
    failedFetchStatus: 'शिकायत स्थिति प्राप्त करने में विफल',
    complaintNotFound: 'शिकायत नहीं मिली',
    complaintNotFoundMsg: 'इस आईडी की कोई शिकायत नहीं मिली। कृपया आईडी जांचकर पुनः प्रयास करें।',
    registered: 'दर्ज',
    statusProgress: 'स्थिति प्रगति',
    current: 'वर्तमान',
    resolutionNotes: 'निवारण टिप्पणी',
    resolved: 'निवारित',
    // Map
    loadingMap: 'नक्शा लोड हो रहा है...',
    facilitiesNearby: 'सुविधाएं निकट में',
    all: 'सभी',
    // Officer
    assigned: 'सौंपी गई',
    noComplaints: 'कोई शिकायत नहीं मिली',
    confirm: 'पुष्टि करें',
    changeStatusTo: 'स्थिति बदलें:',
    statusUpdated: 'शिकायत स्थिति अपडेट हुई:',
    failedUpdateStatus: 'स्थिति अपडेट करने में विफल',
    reporterInfo: 'शिकायतकर्ता जानकारी',
    anonymous: 'अनाम',
    photos: 'फोटो',
    timeline: 'समयरेखा',
    startWork: 'कार्य शुरू करें',
    reject: 'अस्वीकार करें',
    resolve: 'निवारण करें',
    // Resolve
    resolutionNotesRequired: 'निवारण टिप्पणी *',
    resolutionNotesPlaceholder: 'शिकायत के निवारण के लिए क्या किया गया, वर्णन करें...',
    attachPhotosOptional: 'फोटो संलग्न करें (वैकल्पिक)',
    camera: 'कैमरा',
    gallery: 'गैलरी',
    photo: 'फोटो',
    markAsResolved: 'निवारित के रूप में चिह्नित करें',
    provideResolutionNotes: 'कृपया निवारण टिप्पणी प्रदान करें',
    complaintResolved: 'शिकायत सफलतापूर्वक निवारित',
    failedResolve: 'शिकायत निवारण में विफल',
    cameraRollPermission: 'फोटो संलग्न करने के लिए कैमरा रोल अनुमति आवश्यक है।',
    cameraPermissionNeeded: 'फोटो लेने के लिए कैमरा अनुमति आवश्यक है।',
    // Status labels
    status_NEW: 'नई', status_RECEIVED: 'प्राप्त', status_VERIFICATION: 'सत्यापन',
    status_ASSIGNED: 'सौंपी गई', status_IN_PROGRESS: 'प्रगति पर', status_RESOLVED: 'निवारित',
    status_CLOSED: 'बंद', status_REJECTED: 'अस्वीकृत', status_VERIFIED: 'सत्यापित',
    status_REOPENED: 'पुनः खोला', status_ESCALATED: 'उच्चीकृत',
    status_REASSIGNED: 'पुनः सौंपा', status_INVALID: 'अमान्य', status_DUPLICATE: 'दोहरा',
    myWork: 'मेरा काम',
    logs: 'लॉग',
    statusHistory: 'स्थिति इतिहास',
  },
  mr: {
    appName: 'मेळा सेवा',
    tagline: 'स्मार्ट मालमत्ता व तक्रार व्यवस्थापन',
    login: 'लॉगिन',
    logout: 'लॉगआउट',
    staffLogin: 'कर्मचारी लॉगिन',
    loginIdOrMobile: 'लॉगिन आयडी किंवा मोबाईल नंबर',
    password: 'पासवर्ड',
    back: 'मागे',
    home: 'मुख्यपृष्ठ',
    scanQR: 'QR स्कॅन',
    map: 'नकाशा',
    register: 'नोंदणी',
    track: 'ट्रॅक',
    dashboard: 'डॅशबोर्ड',
    surveyorDashboard: 'सर्वेक्षक डॅशबोर्ड',
    addAsset: 'नवीन मालमत्ता जोडा',
    assetName: 'मालमत्तेचे नाव',
    assetType: 'मालमत्ता प्रकार',
    description: 'वर्णन',
    location: 'स्थान',
    captureLocation: 'सध्याचे स्थान मिळवा',
    updateLocation: 'स्थान अद्यतनित करा',
    noLocation: 'अद्याप स्थान मिळालेले नाही',
    save: 'जतन करा',
    cancel: 'रद्द करा',
    submit: 'सबमिट करा',
    gisTag: 'GIS टॅग',
    gisTagAsset: 'मालमत्ता GIS टॅग करा',
    gisTagged: 'GIS टॅग झाले',
    gisPending: 'GIS प्रलंबित',
    shortAddress: 'संक्षिप्त पत्ता',
    shortAddressHint: 'उदा. गेट 3 जवळ, मुख्य रस्ता',
    saveGisTag: 'GIS टॅग जतन करा',
    scanAssetQR: 'मालमत्तेवरील QR स्कॅन करा',
    pointCamera: 'मालमत्तेच्या QR कोडवर कॅमेरा ठेवा',
    scanAgain: 'पुन्हा स्कॅन करा',
    grantPermission: 'परवानगी द्या',
    cameraPermission: 'कॅमेरा परवानगी आवश्यक',
    cameraPermissionText: 'QR कोड स्कॅन करण्यासाठी कॅमेरा परवानगी हवी.',
    assetDetails: 'मालमत्ता तपशील',
    reportIssue: 'समस्या नोंदवा',
    openInGoogleMaps: 'Google Maps मध्ये उघडा',
    translateWithGoogle: 'Google ने भाषांतर करा',
    language: 'भाषा',
    selectLanguage: 'भाषा निवडा',
    loading: 'लोड होत आहे...',
    noAssets: 'मालमत्ता आढळल्या नाहीत',
    success: 'यशस्वी',
    error: 'त्रुटी',
    gpsAccuracy: 'GPS अचूकता',
    meters: 'मी',
    refresh: 'रिफ्रेश',
    welcome: 'स्वागत आहे',
    continueAsGuest: 'पाहुणे म्हणून सुरू ठेवा',
    staffLoginBtn: 'कर्मचारी लॉगिन',
    registerComplaint: 'तक्रार नोंदवा',
    trackComplaint: 'तक्रार ट्रॅक करा',
    smartMap: 'स्मार्ट नकाशा',
    // Home
    scanQRCode: 'QR कोड स्कॅन करा',
    scanQRDesc: 'मालमत्ता माहिती पहा किंवा तक्रार नोंदवा',
    workStages: 'कामाचे टप्पे',
    workLog: 'कामाचा लॉग',
    startWork: 'काम सुरू करा',
    completed: 'पूर्ण',
    reassignDept: 'दुसऱ्या विभागाकडे द्या',
    reject: 'नाकारा',
    reasonRequired: 'प्रत्येक टप्प्यासाठी कारण आवश्यक आहे',
    cameraOnlyEvidence: 'पुरावा कॅमेऱ्यानेच कॅप्चर करावा',
    anotherOfficer: 'दुसरा अधिकारी',
    onlyAssignee: 'फक्त नियुक्त अधिकारीच हा टप्पा नोंदवू शकतो',
    scanTagQR: 'QR स्कॅन करा आणि GIS टॅग करा',
    scanTagQRSub: 'कोणत्याही मालमत्तेच्या किंवा खांबावरील QR स्कॅन करून त्याचे नेमके GPS स्थान जतन करा',
    enterQrCode: 'किंवा QR कोड स्वतः टाका',
    qrCodePlaceholder: 'उदा. QR-MELA2026-2026-000001',
    openGisTag: 'GIS टॅग उघडा',
    smartMapDesc: 'जवळील सुविधा शोधा',
    registerComplaintDesc: 'समस्या नोंदवा',
    trackComplaintDesc: 'तुमच्या तक्रारीची स्थिती पहा',
    heroSubtitle: 'सार्वजनिक कार्यक्रमांसाठी स्मार्ट मालमत्ता व तक्रार व्यवस्थापन',
    aboutTitle: 'मेळा सेवा बद्दल',
    aboutText: 'मेळा सेवा ही मोठ्या सार्वजनिक कार्यक्रमांसाठी भू-टॅग केलेली मालमत्ता आणि तक्रार व्यवस्थापन प्रणाली आहे. नागरिक पायाभूत सुविधांवरील QR कोड स्कॅन करून तपशील पाहू शकतात, समस्या नोंदवू शकतात आणि तक्रार निवारण ट्रॅक करू शकतात. अधिकारी रिअल-टाइम स्थान ट्रॅकिंगसह तक्रारींचे कार्यक्षमतेने व्यवस्थापन करतात.',
    noLoginRequired: 'लॉगिन आवश्यक नाही! कोणत्याही मालमत्तेवरील QR कोड स्कॅन करा किंवा वरील सुविधा वापरा.',
    // Complaint registration
    category: 'श्रेणी',
    yourNameOptional: 'तुमचे नाव (ऐच्छिक)',
    mobileOptional: 'मोबाइल (ऐच्छिक)',
    photosOptional: 'फोटो (ऐच्छिक)',
    describeIssue: 'समस्येचे तपशीलवार वर्णन करा...',
    namePlaceholder: 'नाव',
    mobilePlaceholder: 'मोबाइल नंबर',
    getCurrentLocation: 'सध्याचे स्थान मिळवा',
    attachPhotos: 'फोटो जोडा',
    submitComplaint: 'तक्रार सबमिट करा',
    permissionRequired: 'परवानगी आवश्यक',
    locationPermissionNeeded: 'स्थान परवानगी आवश्यक आहे.',
    failedGetLocation: 'स्थान मिळवण्यात अयशस्वी',
    galleryPermissionNeeded: 'फोटो जोडण्यासाठी गॅलरी परवानगी आवश्यक आहे.',
    selectCategoryError: 'कृपया एक श्रेणी निवडा',
    describeIssueError: 'कृपया समस्येचे वर्णन करा',
    provideLocationError: 'कृपया स्थान प्रदान करा',
    complaintRegistered: 'तक्रार नोंदवली गेली!',
    complaintRegisteredMsg: 'तुमची तक्रार नोंदवली गेली आहे.',
    trackInSection: 'तुम्ही ट्रॅक विभागात तिची स्थिती पाहू शकता.',
    failedRegisterComplaint: 'तक्रार नोंदवण्यात अयशस्वी',
    ok: 'ठीक आहे',
    // QR proximity verification (50 m rule)
    department: 'विभाग',
    selectDepartment: 'विभाग निवडा',
    departmentRequired: 'कृपया विभाग निवडा',
    yourName: 'तुमचे नाव',
    mobileNumber: 'मोबाइल क्रमांक',
    nameMobileRequired: 'कृपया तुमचे नाव आणि मोबाइल क्रमांक टाका',
    invalidMobile: 'कृपया वैध 10-अंकी मोबाइल क्रमांक टाका',
    fromAsset: 'मालमत्तेपासून',
    withinRange: 'मर्यादेत — तुम्ही तक्रार नोंदवू शकता',
    outsideRange: 'मालमत्तेपासून खूप दूर',
    moveCloser: 'QR कोडच्या ठिकाणाजवळ जा आणि पुन्हा प्रयत्न करा',
    maxDistance: 'कमाल अनुमत अंतर',
    locationVerified: 'स्थान सत्यापित',
    enableLocationToVerify: 'तुम्ही मालमत्तेजवळ आहात हे सत्यापित करण्यासाठी तुमचे स्थान मिळवा',
    gisPendingNoVerify: 'ही मालमत्ता अद्याप GIS-टॅग केलेली नाही — स्थान सत्यापित करता येत नाही',
    outOfRangeTitle: 'मालमत्तेपासून खूप दूर',
    locationRequiredTitle: 'स्थान आवश्यक',
    complaintRadiusHint: 'तक्रार फक्त GIS-टॅग स्थानापासून या अंतरात नोंदवता येते',
    qrAssetInfo: 'QR मालमत्ता माहिती',
    qrOnlyHint: 'QR अद्याप मालमत्तेशी जोडलेला नाही — टॅग QR वरच जतन होईल',
    // Track
    trackYourComplaint: 'तुमची तक्रार ट्रॅक करा',
    enterComplaintIdDesc: 'सध्याची स्थिती पाहण्यासाठी तुमची तक्रार आयडी प्रविष्ट करा',
    enterComplaintId: 'तक्रार आयडी प्रविष्ट करा (उदा. CMP-001)',
    enterComplaintIdError: 'कृपया तक्रार आयडी प्रविष्ट करा',
    failedFetchStatus: 'तक्रार स्थिती मिळवण्यात अयशस्वी',
    complaintNotFound: 'तक्रार आढळली नाही',
    complaintNotFoundMsg: 'या आयडीची कोणतीही तक्रार आढळली नाही. कृपया आयडी तपासून पुन्हा प्रयत्न करा.',
    registered: 'नोंदवले',
    statusProgress: 'स्थिती प्रगती',
    current: 'सध्याचे',
    resolutionNotes: 'निवारण टिप्पणी',
    resolved: 'निवारित',
    // Map
    loadingMap: 'नकाशा लोड होत आहे...',
    facilitiesNearby: 'सुविधा जवळ',
    all: 'सर्व',
    // Officer
    assigned: 'नियुक्त',
    noComplaints: 'कोणतीही तक्रार आढळली नाही',
    confirm: 'पुष्टी करा',
    changeStatusTo: 'स्थिती बदला:',
    statusUpdated: 'तक्रार स्थिती अद्यतनित झाली:',
    failedUpdateStatus: 'स्थिती अद्यतनित करण्यात अयशस्वी',
    reporterInfo: 'तक्रारदार माहिती',
    anonymous: 'अनामिक',
    photos: 'फोटो',
    timeline: 'कालरेखा',
    startWork: 'काम सुरू करा',
    reject: 'नाकारा',
    resolve: 'निवारण करा',
    // Resolve
    resolutionNotesRequired: 'निवारण टिप्पणी *',
    resolutionNotesPlaceholder: 'तक्रार निवारणासाठी काय केले ते वर्णन करा...',
    attachPhotosOptional: 'फोटो जोडा (ऐच्छिक)',
    camera: 'कॅमेरा',
    gallery: 'गॅलरी',
    photo: 'फोटो',
    markAsResolved: 'निवारित म्हणून चिन्हांकित करा',
    provideResolutionNotes: 'कृपया निवारण टिप्पणी प्रदान करा',
    complaintResolved: 'तक्रार यशस्वीरित्या निवारित',
    failedResolve: 'तक्रार निवारणात अयशस्वी',
    cameraRollPermission: 'फोटो जोडण्यासाठी कॅमेरा रोल परवानगी आवश्यक आहे.',
    cameraPermissionNeeded: 'फोटो काढण्यासाठी कॅमेरा परवानगी आवश्यक आहे.',
    // Status labels
    status_NEW: 'नवीन', status_RECEIVED: 'प्राप्त', status_VERIFICATION: 'पडताळणी',
    status_ASSIGNED: 'नियुक्त', status_IN_PROGRESS: 'प्रगतीपथावर', status_RESOLVED: 'निवारित',
    status_CLOSED: 'बंद', status_REJECTED: 'नाकारले', status_VERIFIED: 'पडताळले',
    status_REOPENED: 'पुन्हा उघडले', status_ESCALATED: 'वरिष्ठांकडे',
    status_REASSIGNED: 'पुन्हा सोपवले', status_INVALID: 'अवैध', status_DUPLICATE: 'दुहेरी',
    myWork: 'माझे काम',
    logs: 'लॉग',
    statusHistory: 'स्थिती इतिहास',
  },
};

const LanguageContext = createContext({
  language: 'en',
  setLanguage: () => {},
  t: (key) => key,
  translating: false,
});

const CACHE_PREFIX = 'i18n.cache.';

/**
 * Look up a key in a language bundle, falling back to English and finally to
 * the key itself. `t()` never returns undefined, so a missing string shows
 * something readable rather than blank space.
 */
function lookup(language, key) {
  const bundle = translations[language];
  if (bundle && bundle[key] !== undefined) return bundle[key];
  const en = translations.en;
  return en[key] !== undefined ? en[key] : key;
}

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState('en');
  // Google-translated strings for languages we don't hand-write.
  const [remote, setRemote] = useState({});
  const [translating, setTranslating] = useState(false);
  const pending = useRef(new Set());
  const remoteRef = useRef(remote);
  remoteRef.current = remote;

  useEffect(() => {
    AsyncStorage.getItem('appLanguage').then(async (saved) => {
      if (!saved || !LANGUAGES.some((l) => l.code === saved)) return;
      setLanguageState(saved);
      if (!BUILT_IN_LANGUAGES.includes(saved)) {
        const cached = await loadCachedBundle(saved);
        if (cached) setRemote((prev) => ({ ...prev, [saved]: cached }));
      }
    }).catch(() => {});
  }, []);

  const setLanguage = useCallback(async (code) => {
    if (!LANGUAGES.some((l) => l.code === code)) return;
    setLanguageState(code);
    AsyncStorage.setItem('appLanguage', code).catch(() => {});
    if (!BUILT_IN_LANGUAGES.includes(code)) {
      const cached = await loadCachedBundle(code);
      if (cached) setRemote((prev) => ({ ...prev, [code]: cached }));
    }
  }, []);

  /**
   * Fetch any keys we don't have for this language from the server's Google
   * Translate proxy, then memoise the whole bundle on the device.
   */
  const hydrate = useCallback(async (code, keys) => {
    if (BUILT_IN_LANGUAGES.includes(code)) return;
    const missing = keys.filter((k) => !remoteRef.current?.[code]?.[k] && !pending.current.has(`${code}:${k}`));
    if (!missing.length) return;

    missing.forEach((k) => pending.current.add(`${code}:${k}`));
    setTranslating(true);
    try {
      const sources = missing.map((k) => lookup('en', k));
      const res = await api.post('/translate', { texts: sources, target: code });
      const out = res.data?.data?.translations || [];
      const patch = {};
      missing.forEach((k, i) => { patch[k] = out[i] || sources[i]; });

      setRemote((prev) => {
        const next = { ...prev, [code]: { ...(prev[code] || {}), ...patch } };
        AsyncStorage.setItem(CACHE_PREFIX + code, JSON.stringify(next[code])).catch(() => {});
        return next;
      });
    } catch (e) {
      // Offline or the proxy is unavailable — English still renders, so the app
      // stays usable instead of showing a wall of untranslated keys.
      console.log('translate hydrate failed:', e?.message);
    } finally {
      missing.forEach((k) => pending.current.delete(`${code}:${k}`));
      setTranslating(false);
    }
  }, []);

  const t = useCallback((key) => {
    const local = lookup(language, key);
    // Hand-written bundles win; otherwise use what Google gave us.
    if (BUILT_IN_LANGUAGES.includes(language)) return local;
    return remote[language]?.[key] || local;
  }, [language, remote]);

  // When a generated language is active, translate the remaining English keys
  // in the background so `t()` returns better copy on the next render.
  useEffect(() => {
    if (BUILT_IN_LANGUAGES.includes(language)) return;
    const allKeys = Object.keys(translations.en);
    hydrate(language, allKeys);
  }, [language, hydrate]);

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t, translating }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}

async function loadCachedBundle(code) {
  try {
    const raw = await AsyncStorage.getItem(CACHE_PREFIX + code);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Translate arbitrary text (complaint descriptions, asset names) into the
 * chosen language via the same proxy. Cached by the server, so a repeat view
 * is free.
 */
export async function translateText(text, target) {
  if (!text || !target || target === 'en') return text;
  try {
    const res = await api.post('/translate', { texts: [String(text)], target });
    return res.data?.data?.translations?.[0] || text;
  } catch {
    return text;
  }
}

/**
 * Open Google Translate for arbitrary text (asset details, complaint text…).
 * Works for every Google-supported language without any API key.
 */
export function openGoogleTranslate(text, targetLang = 'hi') {
  const url = `https://translate.google.com/?sl=auto&tl=${targetLang}&text=${encodeURIComponent(text || '')}&op=translate`;
  Linking.openURL(url).catch(() => {});
}

export default translations;
