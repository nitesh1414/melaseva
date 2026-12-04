import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { facilityAPI, mastersAPI } from '../../services/api';
import { useAuthStore } from '../../contexts/AuthContext';
import toast from 'react-hot-toast';
import { FiPlus, FiEdit, FiTrash2, FiX } from 'react-icons/fi';
import DataTable from '../../components/DataTable';
import LocationPicker from '../../components/LocationPicker';

const FACILITY_TYPES = ['HOSPITAL', 'POLICE_STATION', 'POLICE_POST', 'TOILET', 'PARKING', 'GHAT', 'SHELTER', 'FIRE_STATION', 'DRINKING_WATER', 'HELP_CENTRE', 'CONTROL_ROOM', 'MEDICAL_CENTRE'];

export default function FacilityList() {
  const user = useAuthStore((state) => state.user);
  const eventId = user?.event?._id || user?.event;
  const queryClient = useQueryClient();
  const [showModal, setShowModal] = useState(false);
  const [editingFacility, setEditingFacility] = useState(null);
  const [filters, setFilters] = useState({ page: 1, limit: 20, type: '', search: '' });
  const [formData, setFormData] = useState({
    name: '', type: 'HOSPITAL', department: '', location: { latitude: '', longitude: '', address: '' },
    description: '', contactNumber: '', status: 'ACTIVE',
  });

  const { data, isLoading } = useQuery({
    queryKey: ['facilities', eventId, filters],
    queryFn: () => facilityAPI.list({ event: eventId, ...filters }).then(res => res.data),
    enabled: !!eventId,
  });

  const { data: departments } = useQuery({
    queryKey: ['departments', eventId],
    queryFn: () => mastersAPI.listDepartments({ event: eventId }).then(res => res.data.data),
    enabled: !!eventId,
  });

  const createMutation = useMutation({
    mutationFn: (data) => facilityAPI.create({ ...data, event: eventId }),
    onSuccess: () => {
      toast.success('Facility created');
      closeModal();
      queryClient.invalidateQueries(['facilities', eventId]);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to create facility'),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => facilityAPI.update(id, data),
    onSuccess: () => {
      toast.success('Facility updated');
      closeModal();
      queryClient.invalidateQueries(['facilities', eventId]);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to update facility'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => facilityAPI.delete(id),
    onSuccess: () => {
      toast.success('Facility deleted');
      queryClient.invalidateQueries(['facilities', eventId]);
    },
    onError: () => toast.error('Failed to delete facility'),
  });

  const facilities = data?.data || [];
  const pagination = data?.pagination || {};

  const openCreateModal = () => {
    setEditingFacility(null);
    setFormData({
      name: '', type: 'HOSPITAL', department: '', location: { latitude: '', longitude: '', address: '' },
      description: '', contactNumber: '', status: 'ACTIVE',
    });
    setShowModal(true);
  };

  const openEditModal = (f) => {
    setEditingFacility(f);
    setFormData({
      name: f.name || '',
      type: f.type || 'HOSPITAL',
      department: f.department?._id || f.department || '',
      location: {
        latitude: f.location?.coordinates?.[1]?.toString() || '',
        longitude: f.location?.coordinates?.[0]?.toString() || '',
        address: f.address?.text || '',
      },
      description: f.description || '',
      contactNumber: f.contactNumber || '',
      status: f.status || 'ACTIVE',
    });
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingFacility(null);
  };

  const handleSubmit = () => {
    if (!formData.name || !formData.type || !formData.location.latitude || !formData.location.longitude) {
      toast.error('Name, type, and location are required');
      return;
    }

    const payload = {
      name: formData.name,
      type: formData.type,
      department: formData.department || undefined,
      location: {
        type: 'Point',
        coordinates: [parseFloat(formData.location.longitude), parseFloat(formData.location.latitude)],
      },
      address: { text: formData.location.address },
      description: formData.description,
      contactNumber: formData.contactNumber,
      status: formData.status,
    };

    if (editingFacility) {
      updateMutation.mutate({ id: editingFacility._id, data: payload });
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
          <div className="font-semibold text-gray-800">{row.name}</div>
          <div className="text-xs text-gray-500">{row.type?.replace(/_/g, ' ')}</div>
        </div>
      ),
    },
    {
      header: 'Department',
      accessorKey: 'department',
      cell: (row) => row.department?.name || '-',
    },
    {
      header: 'Contact',
      accessorKey: 'contactNumber',
      cell: (row) => row.contactNumber || '-',
    },
    {
      header: 'Address',
      accessorKey: 'address',
      cell: (row) => (
        <div className="max-w-xs truncate" title={row.address?.text}>
          {row.address?.text || row.location?.coordinates ? `${row.location?.coordinates?.[1]?.toFixed(4)}, ${row.location?.coordinates?.[0]?.toFixed(4)}` : '-'}
        </div>
      ),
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
            onClick={() => { if (confirm(`Delete facility "${row.name}"?`)) deleteMutation.mutate(row._id); }}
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
        <h2 className="text-xl font-bold">Facility Management</h2>
        <button onClick={openCreateModal} className="btn-primary flex items-center">
          <FiPlus className="mr-2" /> Add Facility
        </button>
      </div>

      <div className="card">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <select
            className="input"
            value={filters.type}
            onChange={(e) => setFilters({ ...filters, type: e.target.value, page: 1 })}
          >
            <option value="">All Types</option>
            {FACILITY_TYPES.map(t => (
              <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
            ))}
          </select>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={facilities}
        isLoading={isLoading}
        pagination={pagination}
        onPaginationChange={({ page, limit }) => setFilters({ ...filters, page, limit })}
        onSearch={(search) => setFilters({ ...filters, search, page: 1 })}
        emptyMessage="No facilities found"
      />

      {/* Add/Edit Facility Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
          <div className="bg-white rounded-xl shadow-xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">{editingFacility ? 'Edit Facility' : 'Add Facility'}</h3>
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
                  placeholder="Facility name"
                />
              </div>
              <div>
                <label className="label">Type *</label>
                <select
                  className="input"
                  value={formData.type}
                  onChange={(e) => setFormData({...formData, type: e.target.value})}
                >
                  {FACILITY_TYPES.map(t => (
                    <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Department (optional)</label>
                <select
                  className="input"
                  value={formData.department}
                  onChange={(e) => setFormData({...formData, department: e.target.value})}
                >
                  <option value="">Select Department</option>
                  {(departments || []).map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
                </select>
              </div>
              <LocationPicker
                value={formData.location}
                onChange={(location) => setFormData({...formData, location})}
                label="Location"
                required={true}
              />
              <div>
                <label className="label">Contact Number</label>
                <input
                  className="input"
                  value={formData.contactNumber}
                  onChange={(e) => setFormData({...formData, contactNumber: e.target.value})}
                  placeholder="Contact number"
                />
              </div>
              <div>
                <label className="label">Description</label>
                <textarea
                  className="input"
                  rows={2}
                  value={formData.description}
                  onChange={(e) => setFormData({...formData, description: e.target.value})}
                  placeholder="Brief description"
                />
              </div>
              <div>
                <label className="label">Status</label>
                <select
                  className="input"
                  value={formData.status}
                  onChange={(e) => setFormData({...formData, status: e.target.value})}
                >
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end space-x-2 mt-6">
              <button onClick={closeModal} className="btn-secondary">Cancel</button>
              <button
                onClick={handleSubmit}
                disabled={createMutation.isLoading || updateMutation.isLoading || !formData.name || !formData.type || !formData.location.latitude || !formData.location.longitude}
                className="btn-primary disabled:opacity-50"
              >
                {(createMutation.isLoading || updateMutation.isLoading) ? 'Saving...' : (editingFacility ? 'Update Facility' : 'Create Facility')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
