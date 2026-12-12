import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { complaintAPI, mastersAPI, SOCKET_URL } from '../../services/api';
import { useAuthStore } from '../../contexts/AuthContext';
import toast from 'react-hot-toast';
import { GoogleMap, Marker, InfoWindow, useJsApiLoader } from '@react-google-maps/api';
import { io } from 'socket.io-client';
import {
  FiAlertCircle, FiClock, FiCheckCircle, FiUsers, FiMapPin,
  FiPhone, FiMessageSquare, FiArrowRight, FiExternalLink
} from 'react-icons/fi';

// Marker colours — vivid on purpose, they sit on a map not on white text.
const statusColors = {
  NEW: '#3b82f6', RECEIVED: '#6366f1', VERIFICATION: '#8b5cf6',
  ASSIGNED: '#f59e0b', IN_PROGRESS: '#f97316', RESOLVED: '#10b981',
  CLOSED: '#6b7280', ESCALATED: '#ef4444', REJECTED: '#dc2626',
  REOPENED: '#a855f7', DUPLICATE: '#9ca3af', INVALID: '#9ca3af',
};

// The same statuses as text on a 12% tint. The marker colours above only
// reach 2.25:1 there, so pills use this darker set instead.
const statusTextColors = {
  NEW: '#1d4ed8', RECEIVED: '#4338ca', VERIFICATION: '#6d28d9',
  ASSIGNED: '#92400e', IN_PROGRESS: '#c2410c', RESOLVED: '#047857',
  CLOSED: '#475569', ESCALATED: '#b91c1c', REJECTED: '#991b1b',
  REOPENED: '#7e22ce', DUPLICATE: '#4b5563', INVALID: '#4b5563',
};

function ControlRoomMap({ points = [], statusColors = {} }) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  const { isLoaded } = useJsApiLoader({ googleMapsApiKey: apiKey, libraries: ['places'] });
  const [selected, setSelected] = useState(null);

  if (!apiKey) {
    return (
      <div className="h-full flex items-center justify-center bg-gray-50 text-sm text-gray-500">
        Set <code className="bg-gray-200 text-gray-800 px-1 rounded mx-1">VITE_GOOGLE_MAPS_API_KEY</code> in web/.env
      </div>
    );
  }
  if (!isLoaded) return <div className="h-full flex items-center justify-center"><div className="animate-spin h-6 w-6 border-2 border-blue-500 rounded-full border-t-transparent" /></div>;

  const center = points.length > 0 ? { lat: points[0].coordinates[1], lng: points[0].coordinates[0] } : { lat: 21.1458, lng: 79.0882 };

  return (
    <GoogleMap mapContainerStyle={{ width: '100%', height: '100%' }} center={center} zoom={14}
      options={{ zoomControl: true, streetViewControl: false, fullscreenControl: true }}>
      {points.map(p => (
        <Marker key={p.id} position={{ lat: p.coordinates[1], lng: p.coordinates[0] }} onClick={() => setSelected(p)} />
      ))}
      {selected && (
        <InfoWindow position={{ lat: selected.coordinates[1], lng: selected.coordinates[0] }} onCloseClick={() => setSelected(null)}>
          <div style={{ minWidth: 160 }} className="text-sm">
            <strong>{selected.complaintNumber}</strong><br />
            {selected.category}<br />
            Status: {selected.status}<br />
            Priority: {selected.priority}
            <a href={`https://www.google.com/maps?q=${selected.coordinates[1]},${selected.coordinates[0]}`} target="_blank" rel="noopener noreferrer"
              className="mt-1 inline-flex items-center text-blue-600 hover:underline text-xs">
              Google Maps <FiExternalLink size={10} className="ml-1" />
            </a>
          </div>
        </InfoWindow>
      )}
    </GoogleMap>
  );
}

export default function ControlRoom() {
  const user = useAuthStore((state) => state.user);
  const eventId = user?.event?._id || user?.event;
  const queryClient = useQueryClient();
  const [selectedComplaint, setSelectedComplaint] = useState(null);
  const [assignModal, setAssignModal] = useState(false);
  const [assignData, setAssignData] = useState({ department: '', assignedTo: '', priority: 'MEDIUM', remarks: '' });
  const [filter, setFilter] = useState({ status: '', department: '' });

  // Fetch complaints
  const { data: complaintsData, isLoading } = useQuery({
    queryKey: ['controlRoom', eventId, filter],
    queryFn: () => complaintAPI.list({
      event: eventId,
      status: filter.status,
      department: filter.department,
      limit: 100,
      sort: '-createdAt',
    }).then(res => res.data),
    enabled: !!eventId,
    staleTime: 15000,
  });

  // Fetch departments
  const { data: deptsData } = useQuery({
    queryKey: ['departments', eventId],
    queryFn: () => mastersAPI.listDepartments({ event: eventId }).then(res => res.data.data),
    enabled: !!eventId,
  });

  // Fetch users for assignment
  const { data: usersData } = useQuery({
    queryKey: ['officers', eventId, assignData.department],
    queryFn: async () => {
      const params = { event: eventId, limit: 200 };
      if (assignData.department) params.department = assignData.department;
      const res = await userAPI.list(params);
      const allUsers = res.data?.data || res.data?.users || [];
      return allUsers.filter(u =>
        ['FIELD_STAFF', 'DEPARTMENT_OFFICER', 'DEPARTMENT_ADMIN', 'FIELD_OFFICER', 'VERIFICATION_OFFICER'].includes(u.role)
      );
    },
    enabled: !!eventId,
  });

  // Fetch map data (socket handles real-time; poll every 60s as fallback)
  const { data: mapData } = useQuery({
    queryKey: ['complaintMap', eventId],
    queryFn: () => complaintAPI.map(eventId).then(res => res.data.data),
    enabled: !!eventId,
    staleTime: 30000,
    refetchInterval: 60000,
  });

  // Fetch dashboard stats (socket handles real-time; poll every 60s as fallback)
  const { data: statsData } = useQuery({
    queryKey: ['crStats', eventId],
    queryFn: () => complaintAPI.dashboard(eventId).then(res => res.data.data),
    enabled: !!eventId,
    staleTime: 30000,
    refetchInterval: 60000,
  });

  // Socket for real-time updates
  useEffect(() => {
    const socket = io(SOCKET_URL || '/', { transports: ['websocket', 'polling'] });
    socket.on('connect', () => {
      if (eventId) socket.emit('join_event', eventId);
    });
    socket.on('notification', (data) => {
      // Show toast notification for new complaints
      if (data.type === 'NEW_COMPLAINT') {
        toast.success(`New Complaint: ${data.complaintNumber || 'Received'}`, {
          duration: 5000,
          icon: '🆕',
        });
      }
      queryClient.invalidateQueries({ queryKey: ['crStats', eventId] });
      queryClient.invalidateQueries({ queryKey: ['complaintMap', eventId] });
      // Invalidate all complaint queries for this event
      queryClient.invalidateQueries({ predicate: (query) => {
        const key = query.queryKey;
        return Array.isArray(key) && key[1] === eventId && (
          key[0] === 'complaints' || key[0] === 'complaint'
        );
      }});
    });
    return () => socket.disconnect();
  }, [eventId, queryClient]);

  // Assign complaint mutation
  const assignMutation = useMutation({
    mutationFn: (data) => complaintAPI.assign(selectedComplaint?._id, data),
    onSuccess: () => {
      toast.success('Complaint assigned successfully');
      setAssignModal(false);
      queryClient.invalidateQueries({ queryKey: ['crStats', eventId] });
      queryClient.invalidateQueries({ queryKey: ['complaintMap', eventId] });
      queryClient.invalidateQueries({ predicate: (query) => {
        const key = query.queryKey;
        return Array.isArray(key) && key[1] === eventId && (
          key[0] === 'complaints' || key[0] === 'complaint'
        );
      }});
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Assignment failed'),
  });

  const complaints = complaintsData?.data || [];
  const stats = statsData?.summary || {};

  const openAssignModal = (complaint) => {
    setSelectedComplaint(complaint);
    setAssignData({ assignedTo: '', priority: complaint.priority || 'MEDIUM', remarks: '' });
    setAssignModal(true);
  };

  return (
    <div className="space-y-4">
      {/* Stats Bar */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-2">
        {[
          { label: 'Total', value: stats.total, color: 'bg-gray-100 text-gray-800' },
          { label: 'New', value: stats.new, color: 'bg-blue-100 text-blue-800' },
          { label: 'Unassigned', value: stats.unassigned, color: 'bg-purple-100 text-purple-800' },
          { label: 'Assigned', value: stats.assigned, color: 'bg-yellow-100 text-yellow-800' },
          { label: 'In Progress', value: stats.inProgress, color: 'bg-orange-100 text-orange-800' },
          { label: 'Resolved', value: stats.resolved, color: 'bg-green-100 text-green-800' },
          { label: 'Closed', value: stats.closed, color: 'bg-gray-200 text-gray-600' },
          { label: 'Overdue', value: stats.overdue, color: 'bg-red-100 text-red-800' },
        ].map((s, i) => (
          <div key={i} className={`${s.color} rounded-lg p-3 text-center`}>
            <p className="text-xs font-medium">{s.label}</p>
            <p className="text-2xl font-bold">{s.value || 0}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Complaint List */}
        <div className="lg:col-span-1 card overflow-hidden flex flex-col" style={{ maxHeight: 'calc(100vh - 250px)' }}>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-lg font-semibold">Incoming Complaints</h3>
            <span className="text-sm text-gray-500">{complaints.length} complaints</span>
          </div>
          
          <div className="flex space-x-2 mb-3">
            <select
              value={filter.status}
              onChange={(e) => setFilter({ ...filter, status: e.target.value })}
              className="input text-sm py-1" aria-label="All Status">
              <option value="">All Status</option>
              <option value="NEW">New</option>
              <option value="ASSIGNED">Assigned</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="ESCALATED">Escalated</option>
            </select>
            <select
              value={filter.department}
              onChange={(e) => setFilter({ ...filter, department: e.target.value })}
              className="input text-sm py-1" aria-label="All Depts">
              <option value="">All Depts</option>
              {(deptsData || []).map(d => (
                <option key={d._id} value={d._id}>{d.name}</option>
              ))}
            </select>
          </div>

          <div className="overflow-y-auto flex-1 space-y-2" tabIndex={0} role="region" aria-label="Live complaint feed">
            {isLoading ? (
              <p className="text-center text-gray-500 py-8">Loading...</p>
            ) : complaints.length === 0 ? (
              <p className="text-center text-gray-500 py-8">No complaints found</p>
            ) : (
              complaints.map((c) => (
                <div
                  key={c._id}
                  onClick={() => setSelectedComplaint(c)}
                  className={`border rounded-lg p-3 cursor-pointer transition-all hover:shadow-md ${
                    selectedComplaint?._id === c._id ? 'border-primary-500 bg-primary-50' : 'border-gray-200'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-sm font-semibold text-primary-700">
                      {c.complaintNumber}
                    </span>
                    <span
                      className="text-xs px-2 py-0.5 rounded-full font-medium"
                      style={{ backgroundColor: (statusTextColors[c.status] || '#475569') + '14', color: statusTextColors[c.status] || '#475569' }}
                    >
                      {c.status}
                    </span>
                  </div>
                  <p className="text-sm text-gray-700 mt-1">{c.category}</p>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-xs text-gray-500">
                      {c.department?.name || 'No dept'}
                    </span>
                    <span className="text-xs text-gray-500">
                      {new Date(c.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                  {c.priority === 'CRITICAL' && (
                    <span className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded mt-1 inline-block">
                      CRITICAL
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Map and Detail */}
        <div className="lg:col-span-2 space-y-4">
          {/* Map */}
          <div className="card p-0 overflow-hidden rounded-lg" style={{ height: '400px' }}>
            <ControlRoomMap points={mapData || []} statusColors={statusColors} />
          </div>

          {/* Complaint Detail */}
          {selectedComplaint && (
            <div className="card">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-lg font-bold text-primary-700">
                    {selectedComplaint.complaintNumber}
                  </h3>
                  <p className="text-sm text-gray-500">
                    {new Date(selectedComplaint.createdAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex space-x-2">
                  {!selectedComplaint.assignedTo && (
                    <button
                      onClick={() => openAssignModal(selectedComplaint)}
                      className="btn-primary text-sm flex items-center"
                    >
                      <FiArrowRight className="mr-1" /> Assign
                    </button>
                  )}
                  <a
                    href={`/complaints/${selectedComplaint._id}`}
                    className="btn-secondary text-sm"
                  >
                    View Details
                  </a>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-gray-500">Category:</span>
                  <span className="ml-2 font-medium">{selectedComplaint.category}</span>
                </div>
                <div>
                  <span className="text-gray-500">Department:</span>
                  <span className="ml-2 font-medium">{selectedComplaint.department?.name || '-'}</span>
                </div>
                <div>
                  <span className="text-gray-500">Priority:</span>
                  <span className={`ml-2 font-medium ${
                    selectedComplaint.priority === 'CRITICAL' ? 'text-red-600' :
                    selectedComplaint.priority === 'HIGH' ? 'text-orange-600' : ''
                  }`}>{selectedComplaint.priority}</span>
                </div>
                <div>
                  <span className="text-gray-500">Status:</span>
                  <span
                    className="ml-2 px-2 py-0.5 rounded-full text-xs font-medium"
                    style={{ backgroundColor: (statusTextColors[selectedComplaint.status] || '#475569') + '14', color: statusTextColors[selectedComplaint.status] || '#475569' }}
                  >
                    {selectedComplaint.status}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-gray-500">Complainant:</span>
                  <span className="ml-2 font-medium">{selectedComplaint.complainant?.name}</span>
                  <span className="ml-2 text-gray-500">{selectedComplaint.complainant?.mobile}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-gray-500">Description:</span>
                  <p className="mt-1">{selectedComplaint.description}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Assign Modal */}
      {assignModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
          <div className="bg-white rounded-xl shadow-xl p-6 w-full max-w-md">
            <h3 className="text-lg font-bold mb-4">Assign Complaint</h3>
            <p className="text-sm text-gray-600 mb-4">
              {selectedComplaint?.complaintNumber} - {selectedComplaint?.category}
            </p>
            
            <div className="space-y-4">
              <div>
                <label className="label">Department (optional filter)</label>
                <select
                  className="input"
                  value={assignData.department}
                  onChange={(e) => setAssignData({ ...assignData, department: e.target.value, assignedTo: '' })} aria-label="Department (optional filter)">
                  <option value="">All Departments</option>
                  {(deptsData || []).map(d => (
                    <option key={d._id} value={d._id}>{d.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Assign to Officer *</label>
                <select
                  className="input"
                  value={assignData.assignedTo}
                  onChange={(e) => setAssignData({ ...assignData, assignedTo: e.target.value })}
                  required aria-label="Assign to Officer">
                  <option value="">-- Select Officer --</option>
                  {(usersData || []).map(u => (
                    <option key={u._id} value={u._id}>
                      {u.name} ({u.role?.replace(/_/g, ' ')}) {u.department?.name ? `- ${u.department.name}` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Priority</label>
                <select
                  className="input"
                  value={assignData.priority}
                  onChange={(e) => setAssignData({ ...assignData, priority: e.target.value })} aria-label="Priority">
                  <option value="CRITICAL">Critical</option>
                  <option value="HIGH">High</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="LOW">Low</option>
                </select>
              </div>
              <div>
                <label className="label">Assignment Remarks</label>
                <textarea
                  className="input"
                  rows={3}
                  value={assignData.remarks}
                  onChange={(e) => setAssignData({ ...assignData, remarks: e.target.value })}
                  placeholder="Optional remarks for assignment..."
                />
              </div>
            </div>

            <div className="flex justify-end space-x-2 mt-6">
              <button onClick={() => setAssignModal(false)} className="btn-secondary">
                Cancel
              </button>
              <button
                onClick={() => {
                  if (!assignData.assignedTo) {
                    toast.error('Please select an officer');
                    return;
                  }
                  assignMutation.mutate({
                    assignedTo: assignData.assignedTo,
                    priority: assignData.priority,
                    assignedRemarks: assignData.remarks || `Assigned to officer`,
                  });
                }}
                disabled={assignMutation.isPending || !assignData.assignedTo}
                className="btn-primary"
              >
                {assignMutation.isPending ? 'Assigning...' : 'Assign'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
