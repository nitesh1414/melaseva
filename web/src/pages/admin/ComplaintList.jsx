import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { complaintAPI, mastersAPI, userAPI } from '../../services/api';
import { useAuthStore } from '../../contexts/AuthContext';
import toast from 'react-hot-toast';
import { FiEye, FiUserPlus, FiCheck, FiX } from 'react-icons/fi';
import DataTable from '../../components/DataTable';

export default function ComplaintList() {
  const user = useAuthStore((state) => state.user);
  const eventId = user?.event?._id || user?.event;
  const queryClient = useQueryClient();
  const [assigningId, setAssigningId] = useState(null);
  const [assignData, setAssignData] = useState({ department: '', assignedTo: '', priority: 'MEDIUM', remarks: '' });
  const [filters, setFilters] = useState({ page: 1, limit: 20, status: '', department: '', search: '', priority: '' });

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
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to assign'),
  });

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

  const columns = [
    {
      header: 'Complaint #',
      accessorKey: 'complaintNumber',
      cell: (row) => (
        <div>
          <Link to={`/complaints/${row._id}`} className="font-mono font-semibold text-primary-700 hover:underline">
            {row.complaintNumber}
          </Link>
          <div className="text-xs text-gray-500">{new Date(row.createdAt).toLocaleDateString()}</div>
        </div>
      ),
    },
    {
      header: 'Category',
      accessorKey: 'category',
    },
    {
      header: 'Complainant',
      accessorKey: 'complainant',
      cell: (row) => (
        <div>
          <div className="font-medium">{row.complainant?.name || '-'}</div>
          <div className="text-xs text-gray-500">{row.complainant?.mobile}</div>
        </div>
      ),
    },
    {
      header: 'Status',
      accessorKey: 'status',
      cell: (row) => {
        const statusColors = {
          NEW: 'bg-blue-100 text-blue-800',
          ASSIGNED: 'bg-yellow-100 text-yellow-800',
          IN_PROGRESS: 'bg-orange-100 text-orange-800',
          RESOLVED: 'bg-green-100 text-green-800',
          CLOSED: 'bg-gray-100 text-gray-800',
          ESCALATED: 'bg-red-100 text-red-800',
        };
        return (
          <span className={`px-2 py-1 text-xs rounded-full font-medium ${statusColors[row.status] || 'bg-gray-100 text-gray-800'}`}>
            {row.status}
          </span>
        );
      },
    },
    {
      header: 'Priority',
      accessorKey: 'priority',
      cell: (row) => (
        <span className={`text-xs font-medium ${
          row.priority === 'CRITICAL' ? 'text-red-600' :
          row.priority === 'HIGH' ? 'text-orange-600' :
          row.priority === 'MEDIUM' ? 'text-yellow-600' : 'text-gray-600'
        }`}>
          {row.priority}
        </span>
      ),
    },
    {
      header: 'Assigned To',
      accessorKey: 'assignedTo',
      cell: (row) => row.assignedTo ? (
        <span className="text-green-700 font-medium">{row.assignedTo.name}</span>
      ) : (
        <span className="text-gray-400 italic">Unassigned</span>
      ),
    },
    {
      header: 'Actions',
      cell: (row) => (
        <div className="flex items-center space-x-2">
          <Link to={`/complaints/${row._id}`} className="text-primary-600 hover:text-primary-800" title="View details">
            <FiEye size={18} />
          </Link>
          {canAssign && row.status !== 'CLOSED' && (
            <button
              onClick={() => {
                if (assigningId === row._id) {
                  setAssigningId(null);
                  setAssignData({ department: '', assignedTo: '', priority: 'MEDIUM', remarks: '' });
                } else {
                  setAssigningId(row._id);
                  setAssignData({ 
                    department: row.department?._id || '',
                    assignedTo: row.assignedTo?._id || '',
                    priority: row.priority || 'MEDIUM',
                    remarks: ''
                  });
                }
              }}
              className={`p-1 rounded ${assigningId === row._id ? 'bg-primary-100 text-primary-700' : 'text-amber-600 hover:bg-amber-50'}`}
              title={row.assignedTo ? 'Re-assign' : 'Assign staff'}
            >
              <FiUserPlus size={16} />
            </button>
          )}
        </div>
      ),
      sortable: false,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">Complaint Management</h2>
      </div>

      {/* Filters */}
      <div className="card">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <select className="input" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value, page: 1 })}>
            <option value="">All Status</option>
            <option value="NEW">New</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed</option>
            <option value="ESCALATED">Escalated</option>
          </select>
          <select className="input" value={filters.department} onChange={(e) => setFilters({ ...filters, department: e.target.value, page: 1 })}>
            <option value="">All Departments</option>
            {(departments || []).map(d => (
              <option key={d._id} value={d._id}>{d.name}</option>
            ))}
          </select>
          <select className="input" value={filters.priority} onChange={(e) => setFilters({ ...filters, priority: e.target.value, page: 1 })}>
            <option value="">All Priorities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
        </div>
      </div>

      {/* DataTable */}
      <DataTable
        columns={columns}
        data={complaints}
        isLoading={isLoading}
        pagination={pagination}
        onPaginationChange={({ page, limit }) => setFilters({ ...filters, page, limit })}
        onSearch={(search) => setFilters({ ...filters, search, page: 1 })}
        emptyMessage="No complaints found"
      />

      {/* Inline assign row */}
      {assigningId && (
        <div className="card bg-amber-50 border-l-4 border-amber-400">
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
              onClick={() => handleAssign(assigningId)}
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
        </div>
      )}
    </div>
  );
}
