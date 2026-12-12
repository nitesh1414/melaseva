import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { userAPI, mastersAPI } from '../../services/api';
import { useAuthStore } from '../../contexts/AuthContext';
import toast from 'react-hot-toast';
import { FiPlus, FiEdit, FiTrash2, FiKey, FiX } from 'react-icons/fi';
import DataTable from '../../components/DataTable';

const ROLES = ['SUPER_ADMIN','EVENT_ADMIN','CONTROL_ROOM_OPERATOR','DEPARTMENT_ADMIN','DEPARTMENT_OFFICER','FIELD_STAFF','SURVEYOR','MIS_EXECUTIVE'];

export default function UserList() {
  const user = useAuthStore((state) => state.user);
  const eventId = user?.event?._id || user?.event;
  const queryClient = useQueryClient();
  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [createdCreds, setCreatedCreds] = useState(null);
  const [filters, setFilters] = useState({ page: 1, limit: 20, search: '', role: '', department: '' });
  const emptyForm = {
    name: '', mobile: '', email: '', loginId: '', password: 'Mela@123',
    role: 'FIELD_STAFF', department: '', category: '', employeeId: '', status: 'ACTIVE',
  };
  const [formData, setFormData] = useState({ ...emptyForm });

  const { data, isLoading } = useQuery({
    queryKey: ['users', eventId, filters],
    queryFn: () => userAPI.list({ event: eventId, ...filters }).then(res => res.data),
    enabled: !!eventId,
  });

  const { data: departments } = useQuery({
    queryKey: ['departments', eventId],
    queryFn: () => mastersAPI.listDepartments({ event: eventId }).then(res => res.data.data),
    enabled: !!eventId,
  });

  // Categories of the selected department (master entries)
  const { data: deptCategories } = useQuery({
    queryKey: ['dept-categories', eventId, formData.department],
    queryFn: () => mastersAPI.listCategories({ event: eventId, department: formData.department }).then(res => res.data.data),
    enabled: !!eventId && !!formData.department,
  });

  const createMutation = useMutation({
    mutationFn: (data) => userAPI.create({ ...data, event: eventId }),
    onSuccess: (res) => {
      toast.success('User created successfully');
      closeModal();
      // Show the mobile-app credentials so the admin can share them
      if (res.data?.credentials) setCreatedCreds(res.data.credentials);
      queryClient.invalidateQueries(['users', eventId]);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to create user'),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => userAPI.update(id, data),
    onSuccess: () => {
      toast.success('User updated successfully');
      closeModal();
      queryClient.invalidateQueries(['users', eventId]);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to update user'),
  });

  const resetPwMutation = useMutation({
    mutationFn: (id) => userAPI.resetPassword(id, { password: 'Mela@123' }),
    onSuccess: () => toast.success('Password reset to Mela@123'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => userAPI.delete(id),
    onSuccess: () => {
      toast.success('User deleted');
      queryClient.invalidateQueries(['users', eventId]);
    },
  });

  const users = data?.data || [];
  const pagination = data?.pagination || {};

  const openCreateModal = () => {
    setEditingUser(null);
    setFormData({ ...emptyForm });
    setShowModal(true);
  };

  const openEditModal = (u) => {
    setEditingUser(u);
    setFormData({
      name: u.name || '',
      mobile: u.mobile || '',
      email: u.email || '',
      loginId: u.loginId || '',
      password: '',
      role: u.role || 'FIELD_STAFF',
      department: u.department?._id || u.department || '',
      category: u.category?._id || u.category || '',
      employeeId: u.employeeId || '',
      status: u.status || 'ACTIVE',
    });
    setShowModal(true);
  };

  const generatePassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789@#';
    let pw = '';
    for (let i = 0; i < 10; i++) pw += chars[Math.floor(Math.random() * chars.length)];
    setFormData(prev => ({ ...prev, password: pw }));
  };

  const suggestLoginId = () => {
    const base = (formData.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '');
    if (base) setFormData(prev => ({ ...prev, loginId: base.substring(0, 20) }));
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingUser(null);
  };

  const handleSubmit = () => {
    if (!formData.name || !formData.mobile) {
      toast.error('Name and mobile are required');
      return;
    }
    if (!/^[\d]{10}$/.test(formData.mobile)) {
      toast.error('Please enter a valid 10-digit mobile number');
      return;
    }
    if (formData.loginId && !/^[a-zA-Z0-9._-]{3,}$/.test(formData.loginId)) {
      toast.error('Login ID must be at least 3 characters (letters, numbers, . _ -)');
      return;
    }
    if (!editingUser && formData.password && formData.password.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }

    const payload = { ...formData, loginId: formData.loginId || undefined };
    if (editingUser) {
      if (!payload.password) delete payload.password;
      updateMutation.mutate({ id: editingUser._id, data: payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const columns = [
    {
      header: 'Name',
      accessorKey: 'name',
      cell: (row) => (
        <div>
          <div className="font-medium">{row.name}</div>
          <div className="text-xs text-gray-500">{row.employeeId || '-'}</div>
        </div>
      ),
    },
    {
      header: 'Login ID',
      accessorKey: 'loginId',
      cell: (row) => row.loginId
        ? <span className="font-mono text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded">{row.loginId}</span>
        : <span className="text-gray-400 text-xs">-</span>,
    },
    {
      header: 'Mobile',
      accessorKey: 'mobile',
    },
    {
      header: 'Email',
      accessorKey: 'email',
      cell: (row) => row.email || '-',
    },
    {
      header: 'Role',
      accessorKey: 'role',
      cell: (row) => (
        <span className="px-2 py-1 text-xs rounded-full bg-primary-100 text-primary-800">
          {row.role?.replace(/_/g, ' ')}
        </span>
      ),
    },
    {
      header: 'Department',
      accessorKey: 'department',
      cell: (row) => row.department?.name || '-',
    },
    {
      header: 'Category',
      accessorKey: 'category',
      cell: (row) => row.category?.name || '-',
    },
    {
      header: 'Status',
      accessorKey: 'status',
      cell: (row) => (
        <span className={`px-2 py-1 text-xs rounded-full ${row.status === 'ACTIVE' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}>
          {row.status}
        </span>
      ),
    },
    {
      header: 'Actions',
      cell: (row) => (
        <div className="flex space-x-2">
          <button onClick={() => openEditModal(row)} className="text-blue-600 hover:text-blue-800" title="Edit">
            <FiEdit size={16} />
          </button>
          <button
            onClick={() => { if (confirm('Reset password to Mela@123?')) resetPwMutation.mutate(row._id); }}
            className="text-yellow-600 hover:text-yellow-800"
            title="Reset Password"
          >
            <FiKey size={16} />
          </button>
          <button
            onClick={() => { if (confirm('Delete this user?')) deleteMutation.mutate(row._id); }}
            className="text-red-600 hover:text-red-800"
            title="Delete"
          >
            <FiTrash2 size={16} />
          </button>
        </div>
      ),
      sortable: false,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">User Management</h2>
        <button onClick={openCreateModal} className="btn-primary flex items-center">
          <FiPlus className="mr-2" /> Add User
        </button>
      </div>

      <div className="card">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <select
            className="input"
            value={filters.role}
            onChange={(e) => setFilters({ ...filters, role: e.target.value, page: 1 })} aria-label="All Roles">
            <option value="">All Roles</option>
            {ROLES.map(r => <option key={r} value={r}>{r.replace(/_/g, ' ')}</option>)}
          </select>
          <select
            className="input"
            value={filters.department}
            onChange={(e) => setFilters({ ...filters, department: e.target.value, page: 1 })} aria-label="All Departments">
            <option value="">All Departments</option>
            {(departments || []).map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
          </select>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={users}
        isLoading={isLoading}
        pagination={pagination}
        onPaginationChange={({ page, limit }) => setFilters({ ...filters, page, limit })}
        onSearch={(search) => setFilters({ ...filters, search, page: 1 })}
        emptyMessage="No users found"
      />

      {/* Add/Edit User Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
          <div className="bg-white rounded-xl shadow-xl p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">{editingUser ? 'Edit User' : 'Add New User'}</h3>
              <button onClick={closeModal} className="text-gray-400 hover:text-gray-600">
                <FiX size={20} />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="label">Name *</label>
                <input
                  className="input"
                  value={formData.name}
                  onChange={(e) => setFormData({...formData, name: e.target.value})}
                  placeholder="Full name"
                />
              </div>
              <div>
                <label className="label">Mobile *</label>
                <input
                  className="input"
                  type="tel"
                  maxLength={10}
                  value={formData.mobile}
                  onChange={(e) => setFormData({...formData, mobile: e.target.value.replace(/\D/g, '')})}
                  placeholder="10-digit mobile"
                />
              </div>
              <div>
                <label className="label">Email</label>
                <input
                  className="input"
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({...formData, email: e.target.value})}
                  placeholder="Email address"
                />
              </div>
              <div>
                <label className="label">Employee ID</label>
                <input
                  className="input"
                  value={formData.employeeId}
                  onChange={(e) => setFormData({...formData, employeeId: e.target.value})}
                  placeholder="Employee ID"
                />
              </div>

              {/* Mobile app login credentials */}
              <div className="border rounded-lg p-3 bg-blue-50/50 space-y-3">
                <p className="text-xs font-semibold text-blue-800 uppercase tracking-wide">📱 Mobile App Login Credentials</p>
                <div>
                  <label className="label">Login ID {editingUser ? '' : '(auto-generated if blank)'}</label>
                  <div className="flex gap-2">
                    <input
                      className="input flex-1 font-mono"
                      value={formData.loginId}
                      onChange={(e) => setFormData({...formData, loginId: e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, '')})}
                      placeholder="e.g. rahul.verma"
                    />
                    {!editingUser && (
                      <button type="button" onClick={suggestLoginId} className="btn-secondary text-xs px-2" title="Suggest from name">
                        Suggest
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <label className="label">
                    {editingUser ? 'New Password (leave blank to keep current)' : 'Password *'}
                  </label>
                  <div className="flex gap-2">
                    <input
                      className="input flex-1 font-mono"
                      type="text"
                      value={formData.password}
                      onChange={(e) => setFormData({...formData, password: e.target.value})}
                      placeholder={editingUser ? 'Leave blank to keep current' : 'Default: Mela@123'}
                    />
                    <button type="button" onClick={generatePassword} className="btn-secondary text-xs px-2" title="Generate strong password">
                      Generate
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-gray-500">
                  The user signs into the mobile app with this Login ID (or mobile number) and password to scan QR codes and GIS-tag assets.
                </p>
              </div>

              <div>
                <label className="label">Role *</label>
                <select
                  className="input"
                  value={formData.role}
                  onChange={(e) => setFormData({...formData, role: e.target.value})} aria-label="Role">
                  {ROLES.map(r => <option key={r} value={r}>{r.replace(/_/g, ' ')}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Department</label>
                <select
                  className="input"
                  value={formData.department}
                  onChange={(e) => setFormData({...formData, department: e.target.value, category: ''})} aria-label="Department">
                  <option value="">Select Department</option>
                  {(departments || []).map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Category (within department)</label>
                <select
                  className="input"
                  value={formData.category}
                  onChange={(e) => setFormData({...formData, category: e.target.value})}
                  disabled={!formData.department} aria-label="Category (within department)">
                  <option value="">{formData.department ? 'Select Category (optional)' : 'Select a department first'}</option>
                  {(deptCategories || []).map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
                </select>
              </div>
              {editingUser && (
                <div>
                  <label className="label">Status</label>
                  <select
                    className="input"
                    value={formData.status}
                    onChange={(e) => setFormData({...formData, status: e.target.value})} aria-label="Status">
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                    <option value="SUSPENDED">Suspended</option>
                  </select>
                </div>
              )}
            </div>
            <div className="flex justify-end space-x-2 mt-6">
              <button onClick={closeModal} className="btn-secondary">Cancel</button>
              <button
                onClick={handleSubmit}
                disabled={createMutation.isPending || updateMutation.isPending || !formData.name || !formData.mobile}
                className="btn-primary disabled:opacity-50"
              >
                {(createMutation.isPending || updateMutation.isPending) ? 'Saving...' : (editingUser ? 'Update User' : 'Create User')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Credentials handover modal (after create) */}
      {createdCreds && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
          <div className="bg-white rounded-xl shadow-xl p-6 w-full max-w-sm">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-bold">✅ User Created</h3>
              <button onClick={() => setCreatedCreds(null)} className="text-gray-400 hover:text-gray-600"><FiX size={20} /></button>
            </div>
            <p className="text-sm text-gray-600 mb-4">Share these mobile-app login credentials with the user:</p>
            <div className="bg-gray-50 rounded-lg p-4 space-y-2 font-mono text-sm">
              <div className="flex justify-between"><span className="text-gray-500">Login ID:</span><span className="font-bold text-blue-700">{createdCreds.loginId}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Mobile:</span><span>{createdCreds.mobile}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Password:</span><span className="font-bold">{createdCreds.password}</span></div>
            </div>
            <div className="flex gap-2 mt-4">
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(`Mela Seva App Login\nLogin ID: ${createdCreds.loginId}\nMobile: ${createdCreds.mobile}\nPassword: ${createdCreds.password}`);
                  toast.success('Credentials copied');
                }}
                className="btn-secondary flex-1 text-sm"
              >
                Copy
              </button>
              <button onClick={() => setCreatedCreds(null)} className="btn-primary flex-1 text-sm">Done</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
