import { useState, useEffect, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import api, { complaintAPI, qrCodeAPI } from '../../services/api';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { FiAlertCircle, FiCheckCircle, FiMapPin, FiArrowLeft, FiCamera, FiX, FiImage, FiUpload } from 'react-icons/fi';
import { haversineMeters, pointFromGeoJSON, DEFAULT_COMPLAINT_RADIUS_M } from '../../utils/geo';

export default function PublicComplaint() {
  const [searchParams] = useSearchParams();
  const { t, i18n } = useTranslation();
  const assetCode = searchParams.get('code');
  const assetId = searchParams.get('asset');

  const [step, setStep] = useState('form');
  const [complaintNumber, setComplaintNumber] = useState('');
  const [formData, setFormData] = useState({
    complainant: { name: '', mobile: '', email: '' },
    department: '', category: '', description: '', priority: 'MEDIUM',
    asset: assetId || '', event: '',
  });
  const [photos, setPhotos] = useState([]); // { file, preview, location }
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraStream, setCameraStream] = useState(null);
  const [userLocation, setUserLocation] = useState(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);

  // ── Geolocation ────────────────────────────────────────
  // Browsers only expose geolocation on a SECURE CONTEXT (https:// or
  // localhost). On a plain-http LAN/tunnel address `navigator.geolocation`
  // exists but every call fails, which used to surface as a dead
  // "Location not available" with no explanation and no way to retry.
  const isSecureContext = typeof window !== 'undefined' &&
    (window.isSecureContext || window.location.protocol === 'https:' ||
      ['localhost', '127.0.0.1'].includes(window.location.hostname));

  /** Human-readable reason for a GeolocationPositionError */
  const describeGeoError = (err) => {
    // err.code: 1 = PERMISSION_DENIED, 2 = POSITION_UNAVAILABLE, 3 = TIMEOUT
    switch (err?.code) {
      case 1:
        return 'Location permission was blocked. Click the lock icon in the address bar, allow Location, then retry.';
      case 2:
        return 'This device could not determine its location. Turn on GPS/Location services, then retry.';
      case 3:
        return 'Getting your location took too long. Move to an open area and retry.';
      default:
        return 'Could not read your location.';
    }
  };

  const requestLocation = () => {
    if (!isSecureContext) {
      setLocationError('unavailable-context');
      return;
    }
    if (!navigator.geolocation) {
      setLocationError('unsupported');
      return;
    }
    setLocating(true);
    setLocationError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        });
        setLocating(false);
      },
      (err) => {
        setLocationError(err?.code === 1 ? 'denied' : err?.code === 3 ? 'timeout' : 'unavailable');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  // Get user location on mount
  useEffect(() => {
    requestLocation();
  }, []);

  // Fetch QR/asset info
  const { data: qrData } = useQuery({
    queryKey: ['qrAsset', assetCode],
    queryFn: () => qrCodeAPI.scan(assetCode).then(res => res.data.data),
    enabled: !!assetCode,
  });

  useEffect(() => {
    if (qrData) {
      setFormData(prev => ({
        ...prev,
        event: qrData.event?._id || '',
        department: qrData.asset?.department?._id || '',
        asset: qrData.asset?._id || prev.asset,
      }));
    }
  }, [qrData]);

  const { data: departments } = useQuery({
    queryKey: ['publicDepts', formData.event],
    queryFn: () => api.get('/masters/public/departments', { params: { event: formData.event } }).then(res => res.data.data),
    enabled: !!formData.event,
  });

  const { data: categories } = useQuery({
    queryKey: ['publicCats', formData.event, formData.department],
    queryFn: () => api.get('/masters/public/complaint-categories', { params: { event: formData.event, department: formData.department } }).then(res => res.data.data),
    enabled: !!formData.event && !!formData.department,
  });

  const { data: allCategories } = useQuery({
    queryKey: ['publicAllCats', formData.event],
    queryFn: () => api.get('/masters/public/complaint-categories', { params: { event: formData.event } }).then(res => res.data.data),
    enabled: !!formData.event && !formData.department,
  });

  const displayCategories = categories || allCategories || [];

  // GIS-tagged point from the scanned QR — the target for the 50 m rule.
  // The reporter's own device GPS must be within `radius` of this point.
  const taggedPoint = pointFromGeoJSON(qrData?.location) || pointFromGeoJSON(qrData?.asset?.location);
  const radius = qrData?.complaintRadiusMeters || DEFAULT_COMPLAINT_RADIUS_M;
  const distanceToAsset = taggedPoint && userLocation
    ? haversineMeters(taggedPoint.latitude, taggedPoint.longitude, userLocation.latitude, userLocation.longitude)
    : null;
  const withinRange = distanceToAsset != null && distanceToAsset <= radius;

  // Camera functions
  const openCamera = async () => {
    // Check if camera API is available
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      toast.error('Camera API is not supported in this browser. Please use a modern browser.');
      return;
    }

    // Check if we're on HTTPS (required for camera access in most browsers)
    if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
      toast.error('Camera access requires HTTPS. Please use a secure connection.');
      return;
    }

    try {
      // First, check permission status
      if (navigator.permissions && navigator.permissions.query) {
        const permissionStatus = await navigator.permissions.query({ name: 'camera' });
        
        if (permissionStatus.state === 'denied') {
          toast.error('Camera permission was denied. Please enable camera access in your browser settings for this site.', { duration: 6000 });
          return;
        }
        
        if (permissionStatus.state === 'prompt') {
          // Permission hasn't been asked yet - show a message
          toast('Camera permission will be requested. Please allow access when prompted.', { duration: 3000 });
        }
      }

      // Request camera access
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      
      setCameraStream(stream);
      setCameraOpen(true);
      
      // Attach stream to video element
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
        }
      }, 100);
      
    } catch (err) {
      console.error('Camera error:', err);
      
      // Handle different error types
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        toast.error('Camera access was denied. Please allow camera permission in your browser settings.', { duration: 6000 });
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        toast.error('No camera found on this device. Please use the upload option instead.');
      } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
        toast.error('Camera is already in use by another application. Please close other apps and try again.');
      } else if (err.name === 'OverconstrainedError') {
        toast.error('Camera constraints cannot be satisfied. Trying with default settings...');
        // Retry with simpler constraints
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ video: true });
          setCameraStream(stream);
          setCameraOpen(true);
          setTimeout(() => {
            if (videoRef.current) {
              videoRef.current.srcObject = stream;
              videoRef.current.play();
            }
          }, 100);
        } catch (retryErr) {
          toast.error('Unable to access camera. Please use the upload option instead.');
        }
      } else {
        toast.error(`Camera error: ${err.message || 'Unable to access camera'}`);
      }
    }
  };

  const capturePhoto = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0);

    canvas.toBlob((blob) => {
      if (!blob) return;
      // Create a file with timestamp name
      const file = new File([blob], `complaint_${Date.now()}.jpg`, { type: 'image/jpeg' });
      setPhotos(prev => [...prev, {
        file,
        preview: canvas.toDataURL('image/jpeg', 0.7),
        location: userLocation,
        timestamp: new Date().toISOString(),
      }]);
      toast.success('Photo captured with location');
      closeCamera();
    }, 'image/jpeg', 0.85);
  };

  const closeCamera = () => {
    if (cameraStream) {
      cameraStream.getTracks().forEach(track => track.stop());
      setCameraStream(null);
    }
    setCameraOpen(false);
  };

  const removePhoto = (index) => {
    setPhotos(prev => prev.filter((_, i) => i !== index));
  };

  const handleFileUpload = (e) => {
    const files = Array.from(e.target.files);
    files.forEach(file => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        setPhotos(prev => [...prev, {
          file,
          preview: ev.target.result,
          location: userLocation,
          timestamp: new Date().toISOString(),
        }]);
      };
      reader.readAsDataURL(file);
    });
    e.target.value = ''; // Reset so same file can be selected again
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.complainant.name || !formData.complainant.mobile) {
      toast.error('Please enter your name and mobile number');
      return;
    }
    if (!/^[0-9]{10}$/.test(formData.complainant.mobile)) {
      toast.error('Please enter a valid 10-digit mobile number');
      return;
    }
    if (!formData.description) {
      toast.error('Please describe the issue');
      return;
    }

    // 50 m rule: the reporter must be on-site. The backend re-checks this
    // against the GIS-tagged QR coordinates and is authoritative.
    if (taggedPoint && !userLocation) {
      toast.error(`Please allow location access — complaints for this QR must be registered within ${radius} m of the asset`);
      return;
    }
    if (taggedPoint && distanceToAsset > radius) {
      toast.error(`You are ${Math.round(distanceToAsset)} m from the asset. Move within ${radius} m of the QR code and try again.`);
      return;
    }

    // Always send the reporter's own device GPS — never substitute the QR's
    // location, or the proximity verification would be meaningless.
    const finalLocation = userLocation || null;

    // Build multipart form data if we have photos
    if (photos.length > 0) {
      const formPayload = new FormData();
      formPayload.append('complainantName', formData.complainant.name);
      formPayload.append('complainantMobile', formData.complainant.mobile);
      formPayload.append('complainantEmail', formData.complainant.email || '');
      formPayload.append('department', formData.department);
      formPayload.append('category', formData.category || formData.description.substring(0, 30));
      formPayload.append('description', formData.description);
      formPayload.append('priority', formData.priority);
      formPayload.append('source', 'WEB');
      if (formData.event) formPayload.append('event', formData.event);
      if (formData.asset) formPayload.append('asset', formData.asset);
      if (finalLocation) {
        formPayload.append('userLocation', JSON.stringify(finalLocation));
      }
      // Attach photos
      photos.forEach((p, i) => {
        formPayload.append('attachments', p.file);
        if (p.location) {
          formPayload.append(`photoLocations`, JSON.stringify({
            index: i,
            latitude: p.location.latitude,
            longitude: p.location.longitude,
          }));
        }
      });

      try {
        const response = await api.post('/complaints/public', formPayload, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        setComplaintNumber(response.data.data.complaintNumber);
        setStep('success');
      } catch (err) {
        toast.error(err.response?.data?.message || 'Failed to register complaint');
      }
    } else {
      // No photos — use JSON
      const submitData = {
        ...formData,
        category: formData.category || formData.description.substring(0, 30),
        complainantName: formData.complainant.name,
        complainantMobile: formData.complainant.mobile,
        complainantEmail: formData.complainant.email,
        source: 'WEB',
      };
      if (finalLocation) submitData.userLocation = finalLocation;
      delete submitData.complainant;

      try {
        const response = await api.post('/complaints/public', submitData);
        setComplaintNumber(response.data.data.complaintNumber);
        setStep('success');
      } catch (err) {
        toast.error(err.response?.data?.message || 'Failed to register complaint');
      }
    }
  };

  const toggleLanguage = () => {
    const newLang = i18n.language === 'en' ? 'hi' : 'en';
    i18n.changeLanguage(newLang);
    localStorage.setItem('language', newLang);
  };

  const poleNumber = qrData?.qrCode?.poleNumber || qrData?.asset?.poleNumber;
  const qrLocation = qrData?.location?.coordinates;

  if (step === 'success') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="card max-w-md w-full text-center">
          <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <FiCheckCircle className="text-green-600" size={40} />
          </div>
          <h2 className="text-2xl font-bold text-gray-800 mb-2">Complaint Registered!</h2>
          <p className="text-gray-600 mb-4">Your complaint has been submitted successfully.</p>
          <div className="bg-gray-50 rounded-lg p-4 mb-6">
            <p className="text-sm text-gray-500">Complaint Number</p>
            <p className="text-xl font-mono font-bold text-primary-700">{complaintNumber}</p>
          </div>
          <p className="text-sm text-gray-500 mb-6">You will receive an SMS confirmation shortly. You can track your complaint status using this number.</p>
          <div className="space-y-2">
            <Link to={`/complaint/track?number=${complaintNumber}`} className="btn-primary w-full block text-center">Track Complaint</Link>
            <Link to="/map" className="btn-secondary w-full block text-center">View Smart Map</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Camera Modal */}
      {cameraOpen && (
        <div className="fixed inset-0 z-50 bg-black flex flex-col">
          <div className="flex items-center justify-between p-4 bg-black/80">
            <span className="text-white font-medium">Capture Photo</span>
            <button onClick={closeCamera} className="text-white p-2"><FiX size={24} /></button>
          </div>
          <div className="flex-1 flex items-center justify-center bg-black relative">
            <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
            {userLocation && (
              <div className="absolute bottom-4 left-4 bg-black/60 text-green-400 text-xs px-3 py-1.5 rounded-full flex items-center">
                <FiMapPin className="mr-1" size={12} />
                {userLocation.latitude.toFixed(5)}, {userLocation.longitude.toFixed(5)}
              </div>
            )}
          </div>
          <div className="p-6 bg-black/80 flex justify-center">
            <button onClick={capturePhoto} className="w-16 h-16 bg-white rounded-full border-4 border-gray-300 active:scale-90 transition-transform flex items-center justify-center">
              <div className="w-12 h-12 bg-white rounded-full border-2 border-gray-400" />
            </button>
          </div>
          <canvas ref={canvasRef} className="hidden" />
        </div>
      )}

      <div className="bg-primary-800 text-white p-4">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <div className="flex items-center">
            <div className="w-10 h-10 bg-saffron-700 rounded-lg flex items-center justify-center mr-3">
              <span className="text-white font-bold">MS</span>
            </div>
            <h1 className="font-bold text-lg">{t('registerComplaint')}</h1>
          </div>
          <button onClick={toggleLanguage} className="text-sm bg-primary-700 px-3 py-1 rounded">
            {i18n.language === 'en' ? 'हिन्दी' : 'English'}
          </button>
        </div>
      </div>

      <div className="max-w-lg mx-auto p-4">
        {/* QR / Pole Info Banner */}
        {qrData && (
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
            <div className="flex items-center mb-2">
              <FiMapPin className="text-blue-600 mr-2" />
              <span className="font-medium text-blue-800">Location Identified from QR</span>
            </div>
            <div className="text-sm text-blue-700 space-y-1">
              {poleNumber && <p><strong>Pole #:</strong> {poleNumber}</p>}
              {qrData.qrCode?.code && <p><strong>QR Code:</strong> {qrData.qrCode.code}</p>}
              {qrData.asset?.assetId && <p><strong>Asset:</strong> {qrData.asset.assetId}</p>}
              {qrData.label?.roadName && <p><strong>Road:</strong> {qrData.label.roadName}</p>}
              {qrData.label?.sectorName && <p><strong>Sector:</strong> {qrData.label.sectorName}</p>}
              {qrLocation && (
                <p className="text-xs font-mono">📍 {qrLocation[1]?.toFixed(6)}, {qrLocation[0]?.toFixed(6)}</p>
              )}
            </div>
          </div>
        )}

        {/* Location Status */}
        <div className="flex items-center text-xs mb-4 px-1">
          {locating ? (
            <span className="text-amber-700 flex items-center"><div className="animate-spin h-3 w-3 border border-amber-600 rounded-full border-t-transparent mr-1.5" /> Getting your location...</span>
          ) : userLocation ? (
            <span className="text-green-600 flex items-center"><FiMapPin className="mr-1" size={12} /> Location captured ({userLocation.latitude.toFixed(4)}, {userLocation.longitude.toFixed(4)})</span>
          ) : (
            <span className="text-amber-700 flex items-center">
              <FiMapPin className="mr-1" size={12} />
              {locationError === 'unavailable-context'
                ? 'Location is blocked on an insecure (http://) connection'
                : locationError === 'denied'
                  ? 'Location permission blocked'
                  : locationError === 'unsupported'
                    ? 'This browser cannot provide location'
                    : 'Location not available'}
            </span>
          )}
        </div>

        {/* Explain and offer a retry instead of a silent dead end */}
        {!userLocation && !locating && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-4 flex items-start">
            <FiAlertCircle className="text-amber-700 mr-2 mt-0.5 flex-shrink-0" />
            <div className="text-sm text-amber-800">
              {locationError === 'unavailable-context' ? (
                <>
                  <p className="font-medium">Your browser blocks location on this address</p>
                  <p>
                    Browsers only share GPS on <strong>https://</strong> addresses or <code>localhost</code>.
                    This page is open over <code>http://{typeof window !== 'undefined' ? window.location.host : ''}</code>,
                    so location can never be read and a complaint for this QR cannot be verified.
                  </p>
                  <p className="mt-1">Open this page over HTTPS (or from the mobile app) and try again.</p>
                </>
              ) : locationError === 'denied' ? (
                <>
                  <p className="font-medium">Location permission is blocked</p>
                  <p>
                    Click the <strong>lock / tune icon</strong> in your browser's address bar, set
                    <strong> Location</strong> to <em>Allow</em>, then press Retry.
                  </p>
                </>
              ) : locationError === 'unsupported' ? (
                <>
                  <p className="font-medium">This browser cannot provide location</p>
                  <p>Try Chrome, Edge, Firefox or Safari, or register the complaint from the mobile app.</p>
                </>
              ) : (
                <>
                  <p className="font-medium">We could not get your location</p>
                  <p>Turn on GPS / Location services, move to an open area, then retry.</p>
                </>
              )}
              {locationError !== 'unavailable-context' && locationError !== 'unsupported' && (
                <button type="button" onClick={requestLocation}
                  className="mt-2 text-xs font-semibold underline">
                  Retry my location
                </button>
              )}
            </div>
          </div>
        )}

        {/* 50 m proximity verification against the GIS-tagged QR location */}
        {taggedPoint && (
          distanceToAsset == null ? (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-4 flex items-start">
              <FiMapPin className="text-amber-700 mr-2 mt-0.5 flex-shrink-0" />
              <div className="text-sm text-amber-800">
                <p className="font-medium">Location verification required</p>
                <p>Allow location access and stay within <strong>{radius} m</strong> of the QR code to register this complaint.</p>
              </div>
            </div>
          ) : withinRange ? (
            <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-4 flex items-start">
              <FiCheckCircle className="text-green-600 mr-2 mt-0.5 flex-shrink-0" />
              <div className="text-sm text-green-800">
                <p className="font-medium">Location verified — {Math.round(distanceToAsset)} m from the asset</p>
                <p>You are within the allowed {radius} m radius of the GIS-tagged QR location.</p>
              </div>
            </div>
          ) : (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4 flex items-start">
              <FiAlertCircle className="text-red-600 mr-2 mt-0.5 flex-shrink-0" />
              <div className="text-sm text-red-800">
                <p className="font-medium">Too far from the asset — {Math.round(distanceToAsset)} m away</p>
                <p>Complaints for this QR can only be registered within <strong>{radius} m</strong> of its GIS-tagged location. Please move closer and refresh your location.</p>
                <button type="button" onClick={requestLocation}
                  className="mt-2 text-xs font-semibold underline">Refresh my location</button>
              </div>
            </div>
          )
        )}

        <form onSubmit={handleSubmit} className="card space-y-4">
          <div>
            <label className="label">{t('name')} *</label>
            <input className="input" placeholder="Enter your name" value={formData.complainant.name}
              onChange={(e) => setFormData({...formData, complainant: {...formData.complainant, name: e.target.value}})} required />
          </div>
          <div>
            <label className="label">{t('mobile')} *</label>
            <input className="input" type="tel" maxLength={10} placeholder="10-digit mobile number"
              value={formData.complainant.mobile}
              onChange={(e) => setFormData({...formData, complainant: {...formData.complainant, mobile: e.target.value.replace(/\D/g, '')}})} required />
          </div>
          <div>
            <label className="label">{t('email')} (optional)</label>
            <input className="input" type="email" placeholder="Email address"
              value={formData.complainant.email}
              onChange={(e) => setFormData({...formData, complainant: {...formData.complainant, email: e.target.value}})} />
          </div>
          <div>
            <label className="label">{t('department')} *</label>
            <select className="input" value={formData.department}
              onChange={(e) => setFormData({...formData, department: e.target.value, category: ''})} required aria-label="Select Department">
              <option value="">Select Department</option>
              {(departments || []).map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
            </select>
          </div>

          <div>
            <label className="label">{t('category')}</label>
            {displayCategories.length > 0 ? (
              <select className="input" value={formData.category}
                onChange={(e) => setFormData({...formData, category: e.target.value})} aria-label="Select Category (or type below)">
                <option value="">Select Category (or type below)</option>
                {displayCategories.map(c => <option key={c._id} value={c.name}>{c.name}</option>)}
                <option value="__other__">Other (type in description)</option>
              </select>
            ) : (
              <p className="text-sm text-gray-500 italic">
                {formData.department ? 'No specific categories. Just describe your issue below.' : 'Select a department first.'}
              </p>
            )}
          </div>

          <div>
            <label className="label">{t('priority')}</label>
            <select className="input" value={formData.priority} onChange={(e) => setFormData({...formData, priority: e.target.value})} aria-label="Low">
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="CRITICAL">Critical (Emergency)</option>
            </select>
          </div>
          <div>
            <label className="label">{t('description')} *</label>
            <textarea className="input" rows={4} placeholder="Describe the issue in detail..."
              value={formData.description} onChange={(e) => setFormData({...formData, description: e.target.value})} required />
          </div>

          {/* Photo Capture Section */}
          <div>
            <label className="label flex items-center">
              <FiCamera className="mr-1" /> Evidence Photos
              <span className="text-ink-400 font-normal ml-1">(with location)</span>
            </label>
            <div className="flex gap-2 mb-3">
              <button type="button" onClick={openCamera}
                className="flex-1 flex items-center justify-center gap-2 py-3 border-2 border-dashed border-primary-300 rounded-lg text-primary-700 hover:bg-primary-50 transition-colors">
                <FiCamera size={20} />
                <span className="text-sm font-medium">Capture Photo</span>
              </button>
              <button type="button" onClick={() => fileInputRef.current?.click()}
                className="flex-1 flex items-center justify-center gap-2 py-3 border-2 border-dashed border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50 transition-colors">
                <FiUpload size={20} />
                <span className="text-sm font-medium">Upload</span>
              </button>
              <input ref={fileInputRef} type="file" accept="image/*" multiple className="hidden" onChange={handleFileUpload} />
            </div>

            {/* Photo previews */}
            {photos.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {photos.map((p, i) => (
                  <div key={i} className="relative group">
                    <img src={p.preview} alt={`Photo ${i + 1}`} className="w-full h-24 object-cover rounded-lg border" />
                    {p.location && (
                      <div className="absolute bottom-1 left-1 bg-black/60 text-green-400 text-[10px] px-1.5 py-0.5 rounded-full flex items-center">
                        <FiMapPin size={8} className="mr-0.5" /> GPS
                      </div>
                    )}
                    <button type="button" onClick={() => removePhoto(i)}
                      className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-red-500 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                      <FiX size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <p className="text-xs text-ink-400 mt-2">Photos are optional. GPS location will be embedded automatically.</p>
          </div>

          <button type="submit"
            disabled={!!taggedPoint && distanceToAsset != null && !withinRange}
            className={`w-full btn-primary py-3 text-lg ${taggedPoint && distanceToAsset != null && !withinRange ? 'opacity-50 cursor-not-allowed' : ''}`}>
            {t('submit')} Complaint
          </button>
        </form>

        <div className="mt-4 text-center">
          <Link to="/" className="text-sm text-gray-500 hover:text-gray-700 flex items-center justify-center">
            <FiArrowLeft className="mr-1" /> Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
