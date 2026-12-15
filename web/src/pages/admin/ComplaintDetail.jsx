import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api, { complaintAPI, mastersAPI, userAPI } from '../../services/api';
import { useAuthStore } from '../../contexts/AuthContext';
import { useState, useRef } from 'react';
import toast from 'react-hot-toast';
import {
  FiArrowLeft, FiClock, FiUser, FiMapPin, FiPhone, FiCheck,
  FiAlertTriangle, FiUserPlus, FiUpload, FiX, FiCamera, FiImage, FiBox,
  FiFile, FiFileText, FiExternalLink
} from 'react-icons/fi';
import GoogleMapView, { CoordinateLink } from '../../components/GoogleMap';

export default function ComplaintDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const eventId = user?.event?._id || user?.event;
  const queryClient = useQueryClient();
  const [assignUserId, setAssignUserId] = useState('');
  const [assignRemarks, setAssignRemarks] = useState('');
  const [showAssignForm, setShowAssignForm] = useState(false);

  // Resolve modal state
  const [showResolveModal, setShowResolveModal] = useState(false);
  const [resolveRemarks, setResolveRemarks] = useState('');
  const [resolveAction, setResolveAction] = useState('');
  const [resolveFiles, setResolveFiles] = useState([]);
  const resolveFileRef = useRef(null);

  // Department reassignment state
  const [showDeptReassignModal, setShowDeptReassignModal] = useState(false);
  const [newDeptId, setNewDeptId] = useState('');
  const [deptReassignRemarks, setDeptReassignRemarks] = useState('');

  const { data: complaint, isLoading } = useQuery({
    queryKey: ['complaint', id],
    queryFn: () => complaintAPI.get(id).then(res => res.data.data),
  });

  const { data: departments } = useQuery({
    queryKey: ['departments', eventId],
    queryFn: () => mastersAPI.listDepartments({ event: eventId }).then(res => res.data.data),
    enabled: !!eventId,
  });

  const { data: staffUsers } = useQuery({
    queryKey: ['staff-users', eventId, complaint?.department?._id],
    queryFn: async () => {
      const params = { event: eventId, limit: 200 };
      if (complaint?.department?._id) params.department = complaint.department._id;
      const res = await userAPI.list(params);
      const allUsers = res.data?.data || res.data?.users || [];
      return allUsers.filter(u =>
        ['FIELD_STAFF', 'DEPARTMENT_OFFICER', 'DEPARTMENT_ADMIN'].includes(u.role)
      );
    },
    enabled: !!eventId && showAssignForm,
  });

  const updateStatusMutation = useMutation({
    mutationFn: (data) => complaintAPI.updateStatus(id, data),
    onSuccess: () => {
      toast.success('Status updated');
      queryClient.invalidateQueries(['complaint', id]);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to update status'),
  });

  const assignMutation = useMutation({
    mutationFn: (data) => complaintAPI.assign(id, data),
    onSuccess: () => {
      toast.success('Complaint assigned successfully');
      queryClient.invalidateQueries(['complaint', id]);
      setShowAssignForm(false);
      setAssignUserId('');
      setAssignRemarks('');
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to assign complaint'),
  });

  const resolveMutation = useMutation({
    mutationFn: async (formData) => {
      return api.put(`/complaints/${id}/resolve`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    },
    onSuccess: () => {
      toast.success('Complaint resolved successfully');
      queryClient.invalidateQueries(['complaint', id]);
      setShowResolveModal(false);
      setResolveRemarks('');
      setResolveAction('');
      setResolveFiles([]);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to resolve complaint'),
  });

  const reassignDeptMutation = useMutation({
    mutationFn: (data) => complaintAPI.reassignDepartment(id, data),
    onSuccess: (res) => {
      toast.success(res.data.message || 'Department reassigned successfully');
      queryClient.invalidateQueries(['complaint', id]);
      setShowDeptReassignModal(false);
      setNewDeptId('');
      setDeptReassignRemarks('');
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to reassign department'),
  });

  const handleAssign = () => {
    if (!assignUserId) { toast.error('Please select a staff member'); return; }
    assignMutation.mutate({
      assignedTo: assignUserId,
      assignedRemarks: assignRemarks || `Assigned to ${staffUsers?.find(u => u._id === assignUserId)?.name || 'staff'}`,
    });
  };

  const handleResolveFiles = (e) => {
    const files = Array.from(e.target.files);
    setResolveFiles(prev => [...prev, ...files]);
    e.target.value = '';
  };

  const handleResolve = () => {
    const formData = new FormData();
    formData.append('remarks', resolveRemarks);
    formData.append('actionTaken', resolveAction);
    resolveFiles.forEach(file => {
      formData.append('resolutionPhoto', file);
    });
    resolveMutation.mutate(formData);
  };

  if (isLoading) {
    return <div className="flex justify-center py-12"><div className="animate-spin h-8 w-8 border-2 border-primary-600 rounded-full border-t-transparent"></div></div>;
  }
  if (!complaint) {
    return <div className="card text-center py-12"><p className="text-gray-500">Complaint not found</p></div>;
  }

  const c = complaint;
  const canAssign = ['SUPER_ADMIN', 'EVENT_ADMIN', 'CONTROL_ROOM_OPERATOR', 'MIS_EXECUTIVE'].includes(user?.role);
  const canResolve = ['SUPER_ADMIN', 'EVENT_ADMIN', 'DEPARTMENT_ADMIN', 'DEPARTMENT_OFFICER', 'FIELD_STAFF'].includes(user?.role);

  // QR scan info — asset.qrCode.id is the fully populated QRCode doc
  const boundQrCode = c.asset?.qrCode?.id; // full populated QRCode document
  const qrCodeInfo = c.qrCode || c.asset?.qrCode; // fallback with just code/url
  const boundAsset = c.asset;
  const userLoc = c.location;

  return (
    <div className="space-y-6">
      {/* Resolve Modal */}
      {showResolveModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="text-lg font-bold text-green-700 flex items-center"><FiCheck className="mr-2" /> Resolve Complaint</h3>
              <button onClick={() => setShowResolveModal(false)} className="text-gray-400 hover:text-gray-600"><FiX size={20} /></button>
            </div>
            <div className="p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Action Taken *</label>
                <textarea className="input w-full" rows={3} placeholder="Describe what action was taken to resolve this complaint..."
                  value={resolveAction} onChange={(e) => setResolveAction(e.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Remarks</label>
                <textarea className="input w-full" rows={2} placeholder="Additional remarks..."
                  value={resolveRemarks} onChange={(e) => setResolveRemarks(e.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Upload Proof (optional)</label>
                <p className="text-xs text-gray-400 mb-2">Images, PDF, or Word documents — before/after photos, reports, receipts</p>
                <button type="button" onClick={() => resolveFileRef.current?.click()}
                  className="w-full flex items-center justify-center gap-2 py-3 border-2 border-dashed border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50">
                  <FiUpload size={20} />
                  <span className="text-sm">Attach Files</span>
                </button>
                <input ref={resolveFileRef} type="file"
                  accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt"
                  multiple className="hidden" onChange={handleResolveFiles} />
                {resolveFiles.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {resolveFiles.map((f, i) => (
                      <div key={i} className="flex items-center bg-gray-100 rounded px-2 py-1 text-xs">
                        {f.type.startsWith('image/')
                          ? <FiImage className="mr-1 text-blue-500" size={12} />
                          : f.name.match(/\.pdf$/i)
                            ? <FiFileText className="mr-1 text-red-500" size={12} />
                            : f.name.match(/\.(doc|docx)$/i)
                              ? <FiFileText className="mr-1 text-blue-700" size={12} />
                              : <FiFile className="mr-1 text-gray-500" size={12} />
                        }
                        <span className="truncate max-w-[120px]">{f.name}</span>
                        <button onClick={() => setResolveFiles(prev => prev.filter((_, j) => j !== i))} className="ml-1 text-gray-400 hover:text-red-500">
                          <FiX size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div className="p-4 border-t flex gap-2">
              <button onClick={() => setShowResolveModal(false)} className="flex-1 btn-secondary">Cancel</button>
              <button onClick={handleResolve} disabled={!resolveAction || resolveMutation.isPending}
                className="flex-1 btn-success disabled:opacity-50 flex items-center justify-center">
                {resolveMutation.isPending ? (
                  <><div className="animate-spin h-4 w-4 border-2 border-white rounded-full border-t-transparent mr-2" /> Resolving...</>
                ) : (
                  <><FiCheck className="mr-1" /> Confirm Resolution</>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center">
          <button onClick={() => navigate(-1)} className="mr-4 text-gray-500 hover:text-gray-700">
            <FiArrowLeft size={24} />
          </button>
          <div>
            <h2 className="text-2xl font-bold text-primary-700">{c.complaintNumber}</h2>
            <p className="text-gray-500 text-sm">{new Date(c.createdAt).toLocaleString()}</p>
          </div>
        </div>
        <span className={`px-4 py-2 rounded-full text-sm font-semibold ${
          c.status === 'NEW' ? 'bg-blue-100 text-blue-800' :
          c.status === 'ASSIGNED' ? 'bg-yellow-100 text-yellow-800' :
          c.status === 'IN_PROGRESS' ? 'bg-orange-100 text-orange-800' :
          c.status === 'RESOLVED' ? 'bg-green-100 text-green-800' :
          c.status === 'CLOSED' ? 'bg-gray-100 text-gray-800' :
          c.status === 'ESCALATED' ? 'bg-red-100 text-red-800' :
          'bg-gray-100 text-gray-800'
        }`}>
          {c.status}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Info */}
        <div className="lg:col-span-2 space-y-6">
          {/* Complaint Info */}
          <div className="card">
            <h3 className="text-lg font-semibold mb-4">Complaint Details</h3>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div><span className="text-gray-500">Category:</span> <span className="font-medium">{c.category}</span></div>
              <div><span className="text-gray-500">Department:</span> <span className="font-medium">{c.department?.name || '-'}</span></div>
              <div><span className="text-gray-500">Priority:</span> <span className={`font-medium ${c.priority === 'CRITICAL' ? 'text-red-600' : ''}`}>{c.priority}</span></div>
              <div><span className="text-gray-500">Source:</span> <span className="font-medium">{c.source}</span></div>
              <div className="col-span-2"><span className="text-gray-500">Description:</span><p className="mt-1">{c.description}</p></div>
            </div>
          </div>

          {/* Complainant Info */}
          <div className="card">
            <h3 className="text-lg font-semibold mb-4">Complainant Information</h3>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div><FiUser className="inline mr-2 text-gray-400" /><span className="font-medium">{c.complainant?.name}</span></div>
              <div><FiPhone className="inline mr-2 text-gray-400" /><a href={`tel:${c.complainant?.mobile}`} className="text-primary-600 font-medium">{c.complainant?.mobile}</a></div>
              {c.complainant?.email && <div><span className="text-gray-500">Email:</span> <span className="font-medium">{c.complainant.email}</span></div>}
              {userLoc?.coordinates && (
                <div className="col-span-2">
                  <span className="text-gray-500"><FiMapPin className="inline mr-2 text-gray-400" />Complainant Location:</span>{' '}
                  <CoordinateLink lat={userLoc.coordinates[1]} lng={userLoc.coordinates[0]} label={c.source} />
                </div>
              )}
            </div>
          </div>

          {/* QR Scan & Location Details */}
          {(boundQrCode || qrCodeInfo || boundAsset || userLoc) && (
            <div className="card">
              <h3 className="text-lg font-semibold mb-4 flex items-center"><FiBox className="mr-2" /> QR Code & Asset Details</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

                {/* QR Code Details */}
                {(boundQrCode || qrCodeInfo) && (
                  <div className="bg-blue-50 rounded-lg p-3 border border-blue-200">
                    <p className="text-xs text-blue-500 font-semibold mb-2 uppercase tracking-wide">QR Code Details</p>
                    <div className="text-sm space-y-1">
                      {(boundQrCode?.code || qrCodeInfo?.code) && (
                        <p><span className="text-gray-500">QR Code:</span> <span className="font-mono font-medium">{boundQrCode?.code || qrCodeInfo?.code}</span></p>
                      )}
                      {boundQrCode?.poleNumber && <p><span className="text-gray-500">Pole #:</span> <span className="font-medium">{boundQrCode.poleNumber}</span></p>}
                      {boundQrCode?.label?.roadName && <p><span className="text-gray-500">Road:</span> {boundQrCode.label.roadName}</p>}
                      {boundQrCode?.label?.sectorName && <p><span className="text-gray-500">Sector:</span> {boundQrCode.label.sectorName}</p>}
                      {boundQrCode?.label?.zoneName && <p><span className="text-gray-500">Zone:</span> {boundQrCode.label.zoneName}</p>}
                      {boundQrCode?.label?.eventName && <p><span className="text-gray-500">Event:</span> {boundQrCode.label.eventName}</p>}
                      {boundQrCode?.label?.address && <p><span className="text-gray-500">Address:</span> {boundQrCode.label.address}</p>}
                      {boundQrCode?.bindingStatus && (
                        <p>
                          <span className="text-gray-500">Binding:</span>{' '}
                          <span className={`text-xs px-2 py-0.5 rounded font-medium ${
                            boundQrCode.bindingStatus === 'BOUND' ? 'bg-green-100 text-green-700' :
                            boundQrCode.bindingStatus === 'VERIFIED' ? 'bg-blue-100 text-blue-700' :
                            'bg-gray-100 text-gray-600'
                          }`}>{boundQrCode.bindingStatus}</span>
                        </p>
                      )}
                      {boundQrCode?.installationStatus && (
                        <p><span className="text-gray-500">Installation:</span> <span className="font-medium">{boundQrCode.installationStatus}</span></p>
                      )}
                      {boundQrCode?.scanCount !== undefined && (
                        <p><span className="text-gray-500">Scan Count:</span> <span className="font-medium">{boundQrCode.scanCount}</span></p>
                      )}
                      {boundQrCode?.location?.coordinates && (
                        <div className="mt-2 bg-blue-100 rounded px-2 py-1">
                          <CoordinateLink lat={boundQrCode.location.coordinates[1]} lng={boundQrCode.location.coordinates[0]} />
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Bound Asset Details */}
                {boundAsset && (
                  <div className="bg-purple-50 rounded-lg p-3 border border-purple-200">
                    <p className="text-xs text-purple-500 font-semibold mb-2 uppercase tracking-wide">Bound Asset</p>
                    <div className="text-sm space-y-1">
                      {boundAsset.assetId && <p><span className="text-gray-500">Asset ID:</span> <span className="font-mono font-medium">{boundAsset.assetId}</span></p>}
                      {boundAsset.assetNumber && <p><span className="text-gray-500">Asset #:</span> <span className="font-medium">{boundAsset.assetNumber}</span></p>}
                      {boundAsset.assetType && <p><span className="text-gray-500">Type:</span> <span className="font-medium">{boundAsset.assetType}</span></p>}
                      {boundAsset.poleNumber && <p><span className="text-gray-500">Pole #:</span> {boundAsset.poleNumber}</p>}
                      {boundAsset.manufacturer && <p><span className="text-gray-500">Manufacturer:</span> {boundAsset.manufacturer}</p>}
                      {boundAsset.installationDate && <p><span className="text-gray-500">Installed:</span> {new Date(boundAsset.installationDate).toLocaleDateString()}</p>}
                      {boundAsset.status && (
                        <p>
                          <span className="text-gray-500">Status:</span>{' '}
                          <span className={`text-xs px-2 py-0.5 rounded font-medium ${
                            boundAsset.status === 'ACTIVE' ? 'bg-green-100 text-green-700' :
                            boundAsset.status === 'MAINTENANCE' ? 'bg-yellow-100 text-yellow-700' :
                            'bg-gray-100 text-gray-600'
                          }`}>{boundAsset.status}</span>
                        </p>
                      )}
                      {boundAsset.department?.name && <p><span className="text-gray-500">Dept:</span> {boundAsset.department.name}</p>}
                      {boundAsset.location?.coordinates && (
                        <div className="mt-2 bg-purple-100 rounded px-2 py-1">
                          <CoordinateLink lat={boundAsset.location.coordinates[1]} lng={boundAsset.location.coordinates[0]} />
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* User / Complainant Location */}
                {userLoc?.coordinates && (
                  <div className="bg-green-50 rounded-lg p-3 border border-green-200">
                    <p className="text-xs text-green-500 font-semibold mb-2 uppercase tracking-wide">Complainant Location</p>
                    <div className="text-sm space-y-1">
                      <div className="bg-green-100 rounded px-2 py-1">
                        <CoordinateLink lat={userLoc.coordinates[1]} lng={userLoc.coordinates[0]} />
                      </div>
                      {c.source === 'WEB' && <p className="text-xs text-gray-400 mt-1">Captured from browser GPS</p>}
                      {c.source === 'MOBILE' && <p className="text-xs text-gray-400 mt-1">Captured from mobile device</p>}
                    </div>
                  </div>
                )}
              </div>
              {/* Photo attachments with GPS */}
              {c.attachments?.filter(a => a.gps).length > 0 && (
                <div className="mt-4 pt-3 border-t">
                  <p className="text-xs text-gray-500 font-medium mb-2">PHOTO LOCATIONS</p>
                  <div className="flex flex-wrap gap-2">
                    {c.attachments.filter(a => a.gps).map((a, i) => (
                      <div key={i} className="text-xs bg-gray-50 rounded px-2 py-1 flex items-center">
                        <FiMapPin className="text-red-400 mr-1" size={10} />
                        <span className="font-mono">{a.gps.latitude?.toFixed(4)}, {a.gps.longitude?.toFixed(4)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Map */}
          {c.location?.coordinates && (
            <div className="card p-0 overflow-hidden rounded-lg" style={{ height: '300px' }}>
              <GoogleMapView
                markers={[
                  { lat: c.location.coordinates[1], lng: c.location.coordinates[0], label: c.complaintNumber },
                ]}
                zoom={16}
                height="300px"
              />
            </div>
          )}

          {/* Attachments */}
          {c.attachments?.length > 0 && (
            <div className="card">
              <h3 className="text-lg font-semibold mb-4">Attachments & Evidence</h3>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {c.attachments.map((a, i) => (
                  <a key={i} href={a.url} target="_blank" rel="noopener noreferrer" className="relative group block">
                    {a.url.match(/\.(jpg|jpeg|png|gif)$/i) ? (
                      <img src={a.url} alt="Attachment" className="w-full h-32 object-cover rounded-lg border hover:shadow-md transition-shadow" />
                    ) : a.url.match(/\.pdf$/i) ? (
                      <div className="w-full h-32 bg-red-50 rounded-lg border flex flex-col items-center justify-center hover:shadow-md transition-shadow">
                        <FiFileText size={32} className="text-red-500 mb-1" />
                        <span className="text-xs text-red-600 font-medium">PDF</span>
                      </div>
                    ) : a.url.match(/\.(doc|docx)$/i) ? (
                      <div className="w-full h-32 bg-blue-50 rounded-lg border flex flex-col items-center justify-center hover:shadow-md transition-shadow">
                        <FiFileText size={32} className="text-blue-700 mb-1" />
                        <span className="text-xs text-blue-700 font-medium">DOC</span>
                      </div>
                    ) : (
                      <div className="w-full h-32 bg-gray-50 rounded-lg border flex flex-col items-center justify-center hover:shadow-md transition-shadow">
                        <FiFile size={32} className="text-gray-400 mb-1" />
                        <span className="text-xs text-gray-500">File</span>
                      </div>
                    )}
                    {a.type && (
                      <span className="absolute top-1 left-1 bg-black/60 text-white text-[10px] px-1.5 py-0.5 rounded">
                        {a.type}
                      </span>
                    )}
                    {a.gps && (
                      <span className="absolute bottom-1 left-1 bg-black/60 text-green-400 text-[10px] px-1.5 py-0.5 rounded flex items-center">
                        <FiMapPin size={8} className="mr-0.5" /> GPS
                      </span>
                    )}
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Status History */}
          <div className="card">
            <h3 className="text-lg font-semibold mb-4">Status History</h3>
            <div className="space-y-3">
              {(c.statusHistory || []).map((h, i) => (
                <div key={i} className="flex items-start">
                  <div className="w-3 h-3 bg-primary-500 rounded-full mt-1.5 mr-3 flex-shrink-0"></div>
                  <div>
                    <p className="text-sm font-medium">{h.status}</p>
                    <p className="text-xs text-gray-500">
                      {new Date(h.changedAt).toLocaleString()}
                      {h.changedBy?.name && ` by ${h.changedBy.name}`}
                    </p>
                    {h.remarks && <p className="text-xs text-gray-600 mt-1">{h.remarks}</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Resolution Details */}
          {c.resolution && (
            <div className="card">
              <h3 className="text-lg font-semibold mb-4 text-green-700">Resolution Details</h3>
              <div className="text-sm space-y-2">
                {c.resolution.actionTaken && <p><span className="text-gray-500">Action Taken:</span> {c.resolution.actionTaken}</p>}
                {c.resolution.remarks && <p><span className="text-gray-500">Remarks:</span> {c.resolution.remarks}</p>}
                {c.resolution.resolvedBy?.name && <p><span className="text-gray-500">Resolved By:</span> {c.resolution.resolvedBy.name}</p>}
                {c.resolution.resolvedAt && <p><span className="text-gray-500">Resolved At:</span> {new Date(c.resolution.resolvedAt).toLocaleString()}</p>}
                {c.resolution.photograph && (
                  <div className="mt-2">
                    <span className="text-gray-500">Proof:</span>
                    <a href={c.resolution.photograph} target="_blank" rel="noopener noreferrer" className="ml-2 text-primary-600 underline">
                      View proof document
                    </a>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Assignment Section */}
          <div className="card">
            <h3 className="text-lg font-semibold mb-4 flex items-center"><FiUserPlus className="mr-2" /> Assignment</h3>
            {c.assignedTo ? (
              <div className="space-y-3">
                <div className="flex items-center bg-green-50 border border-green-200 rounded-lg p-3">
                  <div className="w-10 h-10 bg-green-200 rounded-full flex items-center justify-center mr-3">
                    <span className="text-green-800 font-bold text-sm">{c.assignedTo?.name?.charAt(0) || '?'}</span>
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-green-800">{c.assignedTo?.name}</p>
                    <p className="text-xs text-green-600">{c.assignedTo?.role || 'Staff'}</p>
                  </div>
                </div>
                <div className="text-sm space-y-1">
                  <p><span className="text-gray-500">Assigned At:</span> {c.assignedAt ? new Date(c.assignedAt).toLocaleString() : '-'}</p>
                  {c.assignedRemarks && <p><span className="text-gray-500">Remarks:</span> {c.assignedRemarks}</p>}
                </div>
                {canAssign && c.status !== 'CLOSED' && (
                  <button onClick={() => setShowAssignForm(!showAssignForm)}
                    className="w-full mt-2 text-sm text-primary-600 hover:text-primary-800 font-medium py-1.5 border border-primary-200 rounded-lg hover:bg-primary-50">
                    {showAssignForm ? 'Cancel' : 'Re-assign to another staff'}
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-gray-500 text-sm">Not yet assigned</p>
                {canAssign && (
                  <button onClick={() => setShowAssignForm(!showAssignForm)}
                    className="w-full btn-primary text-sm flex items-center justify-center">
                    <FiUserPlus className="mr-2" size={16} /> Assign to Staff
                  </button>
                )}
              </div>
            )}
            {showAssignForm && (
              <div className="mt-4 pt-4 border-t space-y-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Select Staff Member *</label>
                  <select className="input w-full" value={assignUserId} onChange={(e) => setAssignUserId(e.target.value)} aria-label="Select Staff Member">
                    <option value="">-- Choose Staff --</option>
                    {(staffUsers || []).map(u => (
                      <option key={u._id} value={u._id}>
                        {u.name} ({u.role?.replace(/_/g, ' ')}) {u.department?.name ? `- ${u.department.name}` : ''}
                      </option>
                    ))}
                  </select>
                  {!(staffUsers?.length) && <p className="text-xs text-amber-600 mt-1">No staff found.</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Remarks</label>
                  <textarea className="input w-full" rows={2} placeholder="Optional assignment notes..."
                    value={assignRemarks} onChange={(e) => setAssignRemarks(e.target.value)} />
                </div>
                <button onClick={handleAssign} disabled={!assignUserId || assignMutation.isPending}
                  className="w-full btn-primary text-sm disabled:opacity-50 flex items-center justify-center">
                  {assignMutation.isPending ? 'Assigning...' : <><FiCheck className="mr-1" /> Confirm Assignment</>}
                </button>
              </div>
            )}
          </div>

          {/* SLA Info */}
          <div className="card">
            <h3 className="text-lg font-semibold mb-4 flex items-center"><FiClock className="mr-2" /> SLA Information</h3>
            <div className="text-sm space-y-2">
              {c.sla?.deadline ? (
                <>
                  <p><span className="text-gray-500">Deadline:</span> {new Date(c.sla.deadline).toLocaleString()}</p>
                  <p><span className="text-gray-500">Hours:</span> {c.sla.hours}</p>
                  {c.sla.breached && <p className="text-red-600 font-medium"><FiAlertTriangle className="inline mr-1" /> SLA Breached</p>}
                </>
              ) : <p className="text-gray-400 text-sm">No SLA configured</p>}
            </div>
          </div>

          {/* Actions */}
          <div className="card">
            <h3 className="text-lg font-semibold mb-4">Actions</h3>
            <div className="space-y-2">
              {c.status === 'NEW' && (
                <>
                  <button onClick={() => updateStatusMutation.mutate({ status: 'RECEIVED' })} className="w-full btn-primary text-sm">Mark as Received</button>
                  <button onClick={() => updateStatusMutation.mutate({ status: 'REJECTED', remarks: 'Rejected' })} className="w-full btn-danger text-sm">Reject</button>
                </>
              )}
              {c.status === 'ASSIGNED' && (
                <button onClick={() => updateStatusMutation.mutate({ status: 'IN_PROGRESS' })} className="w-full btn-primary text-sm">Start Work</button>
              )}
              {c.status === 'IN_PROGRESS' && canResolve && (
                <button onClick={() => setShowResolveModal(true)} className="w-full btn-success text-sm flex items-center justify-center">
                  <FiCheck className="mr-1" /> Resolve with Proof
                </button>
              )}
              {c.status === 'RESOLVED' && (
                <>
                  <button onClick={() => updateStatusMutation.mutate({ status: 'CLOSED', remarks: 'Verified and closed' })} className="w-full btn-success text-sm flex items-center justify-center">
                    <FiCheck className="mr-1" /> Approve & Close
                  </button>
                  <button onClick={() => updateStatusMutation.mutate({ status: 'REOPENED', remarks: 'Resolution not satisfactory' })} className="w-full btn-danger text-sm">Reopen</button>
                </>
              )}
              {['NEW', 'ASSIGNED'].includes(c.status) && (
                <button onClick={() => updateStatusMutation.mutate({ status: 'ESCALATED', remarks: 'Escalated' })} className="w-full bg-red-100 text-red-700 hover:bg-red-200 font-medium py-2 px-4 rounded-lg text-sm">Escalate</button>
              )}
              
              {/* Department Reassignment */}
              {['NEW', 'ASSIGNED', 'RECEIVED', 'IN_PROGRESS'].includes(c.status) && (
                <button 
                  onClick={() => setShowDeptReassignModal(true)}
                  className="w-full bg-orange-100 text-orange-700 hover:bg-orange-200 font-medium py-2 px-4 rounded-lg text-sm"
                >
                  Reassign Department
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Department Reassignment Modal */}
      {showDeptReassignModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setShowDeptReassignModal(false)}>
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold">Reassign Department</h3>
              <button onClick={() => setShowDeptReassignModal(false)} className="text-gray-400 hover:text-gray-600">
                <FiX className="w-5 h-5" />
              </button>
            </div>
            
            <div className="mb-4">
              <p className="text-sm text-gray-600 mb-2">
                Current Department: <span className="font-medium">{c.department?.name || 'None'}</span>
              </p>
              <p className="text-xs text-gray-500">
                Warning: This will unassign the current user and reset status to NEW.
              </p>
            </div>

            <div className="mb-4">
              <label className="block text-sm font-medium mb-2">Select New Department *</label>
              <select
                value={newDeptId}
                onChange={(e) => setNewDeptId(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2"
                required aria-label="Select New Department">
                <option value="">-- Select Department --</option>
                {departments?.map((dept) => (
                  <option key={dept._id} value={dept._id}>
                    {dept.name}{dept._id === c.department?._id ? ' (Current)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="mb-4">
              <label className="block text-sm font-medium mb-2">Remarks</label>
              <textarea
                value={deptReassignRemarks}
                onChange={(e) => setDeptReassignRemarks(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2"
                rows={3}
                placeholder="Reason for reassignment..."
              />
            </div>

            <div className="flex gap-2">
              <button 
                onClick={() => setShowDeptReassignModal(false)} 
                className="flex-1 btn-secondary"
              >
                Cancel
              </button>
              <button 
                onClick={() => {
                  if (!newDeptId) {
                    toast.error('Please select a department');
                    return;
                  }
                  reassignDeptMutation.mutate({
                    departmentId: newDeptId,
                    remarks: deptReassignRemarks || 'Department reassigned',
                  });
                }}
                disabled={reassignDeptMutation.isPending || !newDeptId}
                className="flex-1 btn-primary"
              >
                {reassignDeptMutation.isPending ? 'Reassigning...' : 'Reassign'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
