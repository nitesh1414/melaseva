import { useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { complaintAPI } from '../../services/api';
import { useTranslation } from 'react-i18next';
import { CoordinateLink } from '../../components/GoogleMap';
import {
  FiSearch, FiCheckCircle, FiClock, FiAlertCircle, FiArrowRight,
  FiUser, FiPhone, FiMail, FiMapPin, FiFile, FiImage, FiFileText,
  FiDownload, FiExternalLink
} from 'react-icons/fi';

const statusIcons = {
  NEW: FiClock, RECEIVED: FiClock, VERIFICATION: FiSearch, ASSIGNED: FiAlertCircle,
  IN_PROGRESS: FiClock, RESOLVED: FiCheckCircle, CLOSED: FiCheckCircle,
  ESCALATED: FiAlertCircle, REJECTED: FiAlertCircle, REOPENED: FiClock,
};

const statusColors = {
  NEW: 'bg-blue-500', RECEIVED: 'bg-blue-500', VERIFICATION: 'bg-indigo-500',
  ASSIGNED: 'bg-yellow-500', IN_PROGRESS: 'bg-orange-500', RESOLVED: 'bg-green-500',
  CLOSED: 'bg-gray-500', ESCALATED: 'bg-red-500', REJECTED: 'bg-red-500', REOPENED: 'bg-purple-500',
};

const priorityColors = {
  LOW: 'bg-gray-100 text-gray-700',
  MEDIUM: 'bg-blue-100 text-blue-700',
  HIGH: 'bg-orange-100 text-orange-700',
  CRITICAL: 'bg-red-100 text-red-700',
};

export default function TrackComplaint() {
  const [searchParams] = useSearchParams();
  const { t, i18n } = useTranslation();
  const [complaintNumber, setComplaintNumber] = useState(searchParams.get('number') || '');
  const [mobile, setMobile] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleTrack = async (e) => {
    e.preventDefault();
    if (!complaintNumber) { setError('Please enter complaint number'); return; }
    setLoading(true);
    setError('');
    try {
      const res = await complaintAPI.track({ complaintNumber, mobile });
      setResult(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Complaint not found');
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const formatDateTime = (dateStr) => {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    return d.toLocaleString('en-IN', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });
  };

  return (
    <main id="main-content" className="min-h-screen bg-gray-50">
      <div className="bg-primary-800 text-white p-4">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <div className="flex items-center">
            <div className="w-10 h-10 bg-saffron-700 rounded-lg flex items-center justify-center mr-3">
              <span className="text-white font-bold">MS</span>
            </div>
            <h1 className="font-bold text-lg">{t('trackComplaint')}</h1>
          </div>
          <button onClick={() => { const l = i18n.language === 'en' ? 'hi' : 'en'; i18n.changeLanguage(l); localStorage.setItem('language', l); }} className="text-sm bg-primary-700 px-3 py-1 rounded">
            {i18n.language === 'en' ? 'हिन्दी' : 'English'}
          </button>
        </div>
      </div>

      <div className="max-w-2xl mx-auto p-4 space-y-4">
        {/* Search Form */}
        <form onSubmit={handleTrack} className="card space-y-4">
          <div>
            <label className="label">{t('complaintNumber')} *</label>
            <input className="input font-mono" placeholder="e.g. MELA2026-2026-000001" value={complaintNumber} onChange={(e) => setComplaintNumber(e.target.value)} />
          </div>
          <div>
            <label className="label">{t('mobile')} (optional)</label>
            <input className="input" type="tel" maxLength={10} placeholder="Registered mobile number" value={mobile} onChange={(e) => setMobile(e.target.value)} />
          </div>
          <button type="submit" disabled={loading} className="w-full btn-primary py-3 flex items-center justify-center disabled:opacity-50">
            <FiSearch className="mr-2" /> {loading ? t('loading') : t('trackComplaint')}
          </button>
        </form>

        {error && <div className="card bg-red-50 border-red-200 text-center"><p className="text-red-600">{error}</p></div>}

        {result && (
          <div className="space-y-4">

            {/* Header Card */}
            <div className="card">
              <div className="text-center mb-4">
                <p className="text-sm text-gray-500">Complaint Number</p>
                <p className="text-xl font-mono font-bold text-primary-700">{result.complaintNumber}</p>
                <div className="flex items-center justify-center gap-2 mt-2">
                  <span className={`inline-block px-3 py-1 rounded-full text-sm font-medium text-white ${statusColors[result.status]}`}>
                    {result.status.replace(/_/g, ' ')}
                  </span>
                  <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${priorityColors[result.priority] || 'bg-gray-100 text-gray-600'}`}>
                    {result.priority}
                  </span>
                </div>
              </div>
            </div>

            {/* Complaint Details */}
            <div className="card">
              <h3 className="font-semibold text-gray-800 mb-3 flex items-center">
                <FiFile className="mr-2 text-primary-600" size={18} /> Complaint Details
              </h3>
              <div className="text-sm space-y-2">
                <div className="flex justify-between">
                  <span className="text-gray-500">Category:</span>
                  <span className="font-medium">{result.category}</span>
                </div>
                {result.subCategory && (
                  <div className="flex justify-between">
                    <span className="text-gray-500">Sub-Category:</span>
                    <span className="font-medium">{result.subCategory}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-gray-500">Department:</span>
                  <span className="font-medium">{result.department?.name || '-'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Registered:</span>
                  <span className="font-medium">{formatDateTime(result.createdAt)}</span>
                </div>
                {result.description && (
                  <div className="mt-2 pt-2 border-t">
                    <span className="text-gray-500 block mb-1">Description:</span>
                    <p className="text-gray-700 bg-gray-50 rounded p-2">{result.description}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Complainant Info */}
            {result.complainant && (
              <div className="card">
                <h3 className="font-semibold text-gray-800 mb-3 flex items-center">
                  <FiUser className="mr-2 text-primary-600" size={18} /> Complainant
                </h3>
                <div className="text-sm space-y-2">
                  <div className="flex items-center">
                    <FiUser className="text-gray-400 mr-2" size={14} />
                    <span className="font-medium">{result.complainant.name}</span>
                  </div>
                  {result.complainant.mobile && (
                    <div className="flex items-center">
                      <FiPhone className="text-gray-400 mr-2" size={14} />
                      <a href={`tel:${result.complainant.mobile}`} className="text-primary-600">{result.complainant.mobile}</a>
                    </div>
                  )}
                  {result.complainant.email && (
                    <div className="flex items-center">
                      <FiMail className="text-gray-400 mr-2" size={14} />
                      <a href={`mailto:${result.complainant.email}`} className="text-primary-600">{result.complainant.email}</a>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Location */}
            {result.location?.coordinates && (
              <div className="card">
                <h3 className="font-semibold text-gray-800 mb-3 flex items-center">
                  <FiMapPin className="mr-2 text-primary-600" size={18} /> Location
                </h3>
                <CoordinateLink
                  lat={result.location.coordinates[1]}
                  lng={result.location.coordinates[0]}
                  label="Complaint location"
                />
              </div>
            )}

            {/* Assigned To */}
            {result.assignedTo && (
              <div className="card">
                <h3 className="font-semibold text-gray-800 mb-3 flex items-center">
                  <FiUser className="mr-2 text-primary-600" size={18} /> Assigned To
                </h3>
                <div className="text-sm space-y-1">
                  <p className="font-medium">{result.assignedTo.name}</p>
                  {result.assignedTo.mobile && (
                    <p className="text-gray-500 flex items-center">
                      <FiPhone className="mr-1" size={12} /> {result.assignedTo.mobile}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Attachments */}
            {result.attachments && result.attachments.length > 0 && (
              <div className="card">
                <h3 className="font-semibold text-gray-800 mb-3 flex items-center">
                  <FiFile className="mr-2 text-primary-600" size={18} /> Attachments ({result.attachments.length})
                </h3>
                <div className="space-y-3">
                  {result.attachments.map((att, i) => (
                    <div key={i} className="flex items-start gap-3 bg-gray-50 rounded-lg p-3">
                      {att.url?.match(/\.(jpg|jpeg|png|gif)$/i) ? (
                        <div className="w-16 h-16 flex-shrink-0">
                          <img src={att.url} alt="Attachment" className="w-full h-full object-cover rounded" />
                        </div>
                      ) : att.url?.match(/\.pdf$/i) ? (
                        <div className="w-16 h-16 bg-red-50 rounded flex items-center justify-center flex-shrink-0">
                          <FiFileText size={24} className="text-red-500" />
                        </div>
                      ) : (
                        <div className="w-16 h-16 bg-blue-50 rounded flex items-center justify-center flex-shrink-0">
                          <FiFile size={24} className="text-blue-500" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{att.type || 'Attachment'}</p>
                        {att.gps && (
                          <CoordinateLink lat={att.gps.latitude} lng={att.gps.longitude} />
                        )}
                      </div>
                      <a href={att.url} target="_blank" rel="noopener noreferrer"
                        className="flex-shrink-0 p-2 text-primary-600 hover:bg-primary-50 rounded">
                        <FiExternalLink size={16} />
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Resolution — the message back to the person who raised it */}
            {result.resolution && (
              <div className="card bg-gradient-to-br from-green-50 to-emerald-50 border-2 border-green-300 overflow-hidden animate-fade-up">
                <div className="flex items-start gap-4 px-5 pt-5">
                  <span className="grid place-items-center w-12 h-12 rounded-full bg-green-600 text-white
                                 shadow-lg shadow-green-600/30 flex-shrink-0 animate-scale-in" aria-hidden="true">
                    <FiCheckCircle size={24} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-lg font-extrabold text-green-900 leading-snug">
                      Your complaint has been resolved
                    </p>
                    <p className="text-sm text-green-700 mt-0.5">
                      Thank you for reporting it — here is what was done.
                    </p>
                  </div>
                </div>
                <div className="text-sm space-y-2 px-5 pb-5 pt-4">
                  {result.resolution.actionTaken && (
                    <div>
                      <span className="text-green-700 block mb-1 font-medium">Action Taken:</span>
                      <p className="text-green-800 bg-white rounded p-2">{result.resolution.actionTaken}</p>
                    </div>
                  )}
                  {result.resolution.remarks && (
                    <div>
                      <span className="text-green-700 block mb-1 font-medium">Remarks:</span>
                      <p className="text-green-800 bg-white rounded p-2">{result.resolution.remarks}</p>
                    </div>
                  )}
                  {result.resolution.resolvedAt && (
                    <p className="text-green-600 text-xs">
                      Resolved on {formatDateTime(result.resolution.resolvedAt)}
                    </p>
                  )}
                  {result.resolution.photograph && (
                    <div className="mt-2">
                      <img src={result.resolution.photograph} alt="Resolution proof" className="max-w-full rounded-lg border border-green-200" />
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Status Timeline */}
            <div className="card">
              <h3 className="font-semibold text-gray-800 mb-4 flex items-center">
                <FiClock className="mr-2 text-primary-600" size={18} /> Action Timeline
              </h3>
              <div className="relative">
                {/* Vertical line */}
                <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-gray-200" />

                <div className="space-y-4">
                  {(result.statusHistory || []).map((h, i) => {
                    const Icon = statusIcons[h.status] || FiClock;
                    return (
                      <div key={i} className="flex items-start relative">
                        {/* Icon circle */}
                        <div className={`w-8 h-8 ${statusColors[h.status] || 'bg-gray-400'} rounded-full flex items-center justify-center flex-shrink-0 z-10 ring-4 ring-white`}>
                          <Icon className="text-white" size={14} />
                        </div>
                        {/* Content */}
                        <div className="ml-4 flex-1 bg-gray-50 rounded-lg p-3">
                          <div className="flex items-center justify-between flex-wrap gap-1">
                            <p className="text-sm font-semibold text-gray-800">
                              {h.status.replace(/_/g, ' ')}
                            </p>
                            <p className="text-xs text-gray-500">
                              {formatDateTime(h.changedAt)}
                            </p>
                          </div>
                          {h.changedBy?.name && (
                            <p className="text-xs text-gray-500 mt-0.5">
                              by {h.changedBy.name}
                              {h.changedBy.role && <span className="text-gray-400"> ({h.changedBy.role.replace(/_/g, ' ')})</span>}
                            </p>
                          )}
                          {h.remarks && (
                            <p className="text-sm text-gray-600 mt-1 bg-white rounded p-2 border-l-2 border-primary-300">
                              {h.remarks}
                            </p>
                          )}
                          {h.fromStatus && (
                            <p className="text-xs text-gray-400 mt-1">
                              Previous: {h.fromStatus.replace(/_/g, ' ')}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

          </div>
        )}

        <div className="text-center space-y-2">
          <Link to="/complaint/register" className="block text-sm text-primary-600 hover:text-primary-800">Register New Complaint</Link>
          <Link to="/map" className="block text-sm text-primary-600 hover:text-primary-800">View Smart Map</Link>
        </div>
      </div>
    </main>
  );
}
