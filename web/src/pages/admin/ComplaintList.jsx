import { useState, Fragment, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { complaintAPI, mastersAPI, userAPI } from '../../services/api';
import { useAuthStore } from '../../contexts/AuthContext';
import toast from 'react-hot-toast';
import { FiSearch, FiDownload, FiEye, FiUserPlus, FiCheck, FiX } from 'react-icons/fi';
import { io } from 'socket.io-client';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || import.meta.env.VITE_API_URL || '';

export default function ComplaintList() {
  const user = useAuthStore((state) => state.user);
  const eventId = user?.event?._id || user?.event;
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState({
    page: 1, limit: 20, status: '', department: '', search: '', priority: '',
  });
  const [assigningId, setAssigningId] = useState(null);
  const [assignData, setAssignData] = useState({ department: '', assignedTo: '', priority: 'MEDIUM', remarks: '' });

  const { data, isLoading } = useQuery({
    queryKey: ['complaints', eventId, filters],
    queryFn: () => complaintAPI.list({ event: eventId, ...filters }).then(res => res.data),
    enabled: !!eventId,
  });

  const { data: departments } = useQuery({
    queryKey: ['departments', eventId],
    queryFn: () => mastersAPI.listDepartments({ event: eventId }).then(res => res.data.data),
    enabled: !!eventId,
  });

  // Fetch assignable staff
  const { data: staffUsers } = useQuery({
    queryKey: ['staff-users-list', eventId, assignData.department],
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

  const assignMutation = useMutation({
    mutationFn: ({ id, data }) => complaintAPI.assign(id, data),
    onSuccess: () => {
      toast.success('Complaint assigned');
      queryClient.invalidateQueries(['complaints', eventId]);
      setAssigningId(null);
      setAssignData({ department: '', assignedTo: '', priority: 'MEDIUM', remarks: '' });
    },
    onError: (err) => {
      toast.error(err.response?.data?.message || 'Failed to assign');
    },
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
      // Invalidate complaint queries to refresh the list
      queryClient.invalidateQueries({ queryKey: ['complaints', eventId] });
    });
    return () => socket.disconnect();
  }, [eventId, queryClient]);

  const handleAssign = (complaintId) => {
    if (!assignData.assignedTo) {
      toast.error('Please select a staff member');
      return;
    }
    const staffMember = staffUsers?.find(u => u._id === assignData.assignedTo);
    assignMutation.mutate({
      id: complaintId,
      data: {
        assignedTo: assignData.assignedTo,
        priority: assignData.priority,
        assignedRemarks: assignData.remarks || `Assigned to ${staffMember?.name || 'staff'}`,
      },
    });
  };

  const complaints = data?.data || [];
  const pagination = data?.pagination || {};
  const canAssign = ['SUPER_ADMIN', 'EVENT_ADMIN', 'CONTROL_ROOM_OPERATOR', 'MIS_EXECUTIVE'].includes(user?.role);

  const statusColors = {
    NEW: 'bg-blue-100 text-blue-800',
    ASSIGNED: 'bg-yellow-100 text-yellow-800',
    IN_PROGRESS: 'bg-orange-100 text-orange-800',
    RESOLVED: 'bg-green-100 text-green-800',
    CLOSED: 'bg-gray-100 text-gray-800',
    ESCALATED: 'bg-red-100 text-red-800',
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">Complaint Management</h2>
        <button className="btn-primary flex items-center">
          <FiDownload className="mr-2" /> Export
        </button>
      </div>

      {/* Filters */}
      <div className="card">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <div className="relative">
            <FiSearch className="absolute left-3 top-3 text-gray-400" />
            <input
              type="text"
              placeholder="Search complaints..."
              className="input pl-10"
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value, page: 1 })}
            />
          </div>
          <select
            className="input"
            value={filters.status}
            onChange={(e) => setFilters({ ...filters, status: e.target.value, page: 1 })}
          >
            <option value="">All Status</option>
            <option value="NEW">New</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed</option>
            <option value="ESCALATED">Escalated</option>
          </select>
          <select
            className="input"
            value={filters.department}
            onChange={(e) => setFilters({ ...filters, department: e.target.value, page: 1 })}
          >
            <option value="">All Departments</option>
            {(departments || []).map(d => (
              <option key={d._id} value={d._id}>{d.name}</option>
            ))}
          </select>
          <select
            className="input"
            value={filters.priority}
            onChange={(e) => setFilters({ ...filters, priority: e.target.value, page: 1 })}
          >
            <option value="">All Priorities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Complaint #</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Category</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Department</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Priority</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Assigned To</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {isLoading ? (
                <tr><td colSpan={8} className="px-4 py-8 text-center text-gray-500">Loading...</td></tr>
              ) : complaints.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-8 text-center text-gray-500">No complaints found</td></tr>
              ) : (
                complaints.map((c) => (
                  <Fragment key={c._id}>
                    <tr className="hover:bg-gray-50">
                      <td className="px-4 py-3 text-sm font-mono font-semibold text-primary-700">
                        {c.complaintNumber}
                      </td>
                      <td className="px-4 py-3 text-sm">{c.category}</td>
                      <td className="px-4 py-3 text-sm">{c.department?.name || '-'}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-1 text-xs rounded-full font-medium ${statusColors[c.status] || 'bg-gray-100'}`}>
                          {c.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`text-xs font-medium ${
                          c.priority === 'CRITICAL' ? 'text-red-600' :
                          c.priority === 'HIGH' ? 'text-orange-600' :
                          c.priority === 'MEDIUM' ? 'text-yellow-600' : 'text-gray-600'
                        }`}>
                          {c.priority}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm">
                        {c.assignedTo ? (
                          <span className="text-green-700 font-medium">{c.assignedTo.name}</span>
                        ) : (
                          <span className="text-gray-400 italic">Unassigned</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-500">
                        {new Date(c.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center space-x-2">
                          <Link to={`/complaints/${c._id}`} className="text-primary-600 hover:text-primary-800" title="View details">
                            <FiEye size={18} />
                          </Link>
                          {canAssign && c.status !== 'CLOSED' && (
                            <button
                              onClick={() => {
                                if (assigningId === c._id) {
                                  setAssigningId(null);
                                  setAssignData({ department: '', assignedTo: '', priority: 'MEDIUM', remarks: '' });
                                } else {
                                  setAssigningId(c._id);
                                  setAssignData({ 
                                    department: c.department?._id || '',
                                    assignedTo: c.assignedTo?._id || '',
                                    priority: c.priority || 'MEDIUM',
                                    remarks: ''
                                  });
                                }
                              }}
                              className={`p-1 rounded ${assigningId === c._id ? 'bg-primary-100 text-primary-700' : 'text-amber-600 hover:bg-amber-50'}`}
                              title={c.assignedTo ? 'Re-assign' : 'Assign staff'}
                            >
                              <FiUserPlus size={16} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {/* Inline assign row */}
                    {assigningId === c._id && (
                      <tr className="bg-amber-50 border-l-4 border-amber-400">
                        <td colSpan={8} className="px-4 py-3">
                          <div className="flex flex-wrap items-end gap-3">
                            <div className="min-w-[150px]">
                              <label className="block text-xs font-medium text-gray-600 mb-1">Department</label>
                              <select
                                className="input w-full text-sm"
                                value={assignData.department}
                                onChange={(e) => setAssignData({ ...assignData, department: e.target.value, assignedTo: '' })}
                              >
                                <option value="">All Depts</option>
                                {(departments || []).map(d => (
                                  <option key={d._id} value={d._id}>{d.name}</option>
                                ))}
                              </select>
                            </div>
                            <div className="flex-1 min-w-[200px]">
                              <label className="block text-xs font-medium text-gray-600 mb-1">Assign to Officer *</label>
                              <select
                                className="input w-full text-sm"
                                value={assignData.assignedTo}
                                onChange={(e) => setAssignData({ ...assignData, assignedTo: e.target.value })}
                              >
                                <option value="">-- Select Officer --</option>
                                {(staffUsers || []).map(u => (
                                  <option key={u._id} value={u._id}>
                                    {u.name} ({u.role?.replace(/_/g, ' ')}) {u.department?.name ? `- ${u.department.name}` : ''}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="min-w-[120px]">
                              <label className="block text-xs font-medium text-gray-600 mb-1">Priority</label>
                              <select
                                className="input w-full text-sm"
                                value={assignData.priority}
                                onChange={(e) => setAssignData({ ...assignData, priority: e.target.value })}
                              >
                                <option value="CRITICAL">Critical</option>
                                <option value="HIGH">High</option>
                                <option value="MEDIUM">Medium</option>
                                <option value="LOW">Low</option>
                              </select>
                            </div>
                            <div className="flex-1 min-w-[180px]">
                              <label className="block text-xs font-medium text-gray-600 mb-1">Remarks</label>
                              <input
                                type="text"
                                className="input w-full text-sm"
                                value={assignData.remarks}
                                onChange={(e) => setAssignData({ ...assignData, remarks: e.target.value })}
                                placeholder="Optional remarks..."
                              />
                            </div>
                            <button
                              onClick={() => handleAssign(c._id)}
                              disabled={!assignData.assignedTo || assignMutation.isPending}
                              className="btn-primary text-sm flex items-center disabled:opacity-50"
                            >
                              {assignMutation.isPending ? (
                                <><div className="animate-spin h-4 w-4 border-2 border-white rounded-full border-t-transparent mr-1" /> Assigning...</>
                              ) : (
                                <><FiCheck className="mr-1" size={14} /> Assign</>
                              )}
                            </button>
                            <button
                              onClick={() => { setAssigningId(null); setAssignData({ department: '', assignedTo: '', priority: 'MEDIUM', remarks: '' }); }}
                              className="btn-secondary text-sm flex items-center"
                            >
                              <FiX className="mr-1" size={14} /> Cancel
                            </button>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {pagination.pages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t">
            <p className="text-sm text-gray-500">
              Showing {((pagination.page - 1) * pagination.limit) + 1} to {Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total}
            </p>
            <div className="flex space-x-2">
              <button
                onClick={() => setFilters({ ...filters, page: filters.page - 1 })}
                disabled={filters.page <= 1}
                className="btn-secondary text-sm disabled:opacity-50"
              >
                Previous
              </button>
              <span className="flex items-center px-3 text-sm">
                Page {pagination.page} of {pagination.pages}
              </span>
              <button
                onClick={() => setFilters({ ...filters, page: filters.page + 1 })}
                disabled={filters.page >= pagination.pages}
                className="btn-secondary text-sm disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
