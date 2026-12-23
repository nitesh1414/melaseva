import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { facilityAPI, mastersAPI } from '../../services/api';
import { useAuthStore } from '../../contexts/AuthContext';
import toast from 'react-hot-toast';
import { FiPlus, FiEdit, FiTrash2, FiX } from 'react-icons/fi';
import DataTable from '../../components/DataTable';
import LocationPicker from '../../components/LocationPicker';

const FALLBACK_FACILITY_TYPES = ['HOSPITAL', 'POLICE_STATION', 'POLICE_POST', 'TOILET', 'PARKING', 'GHAT', 'SHELTER', 'FIRE_STATION', 'DRINKING_WATER', 'HELP_CENTRE', 'CONTROL_ROOM', 'MEDICAL_CENTRE'];

const emptyForm = {
  name: '', type: '', department: '', location: { latitude: '', longitude: '', address: '' },
  description: '', contactNumber: '', status: 'ACTIVE',
  openTime: '', closeTime: '', twentyFourSeven: false, capacity: '', amenities: [],
};

export default function FacilityList() {
  const user = useAuthStore((state) => state.user);
  const eventId = user?.event?._id || user?.event;
  const queryClient = useQueryClient();
  const [showModal, setShowModal] = useState(false);
  const [editingFacility, setEditingFacility] = useState(null);
  const [filters, setFilters] = useState({ page: 1, limit: 20, type: '', search: '' });
  const [formData, setFormData] = useState({ ...emptyForm });

  // Facility types come from Master Data (with fallback defaults)
  const { data: typeEntries } = useQuery({
    queryKey: ['master-FACILITY_TYPE', eventId],
    queryFn: () => mastersAPI.listEntries({ type: 'FACILITY_TYPE', event: eventId }).then(res => res.data.data),
  });
  const facilityTypes = (typeEntries?.length ? typeEntries.map(t => t.code || t.name) : FALLBACK_FACILITY_TYPES);

  const { data: amenityEntries } = useQuery({
    queryKey: ['master-AMENITY', eventId],
    queryFn: () => mastersAPI.listEntries({ type: 'AMENITY', event: eventId }).then(res => res.data.data),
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
    setFormData({ ...emptyForm, type: facilityTypes[0] || '' });
    setShowModal(true);
  };

  const openEditModal = (f) => {
    setEditingFacility(f);
    setFormData({
      name: f.name || '',
      type: f.type || '',
      department: f.department?._id || f.department || f.managedBy?.department?._id || '',
      location: {
        latitude: f.location?.coordinates?.[1]?.toString() || '',
        longitude: f.location?.coordinates?.[0]?.toString() || '',
        address: f.address?.text || '',
      },
      description: f.description || '',
      contactNumber: f.contactNumber || '',
      status: f.status || 'ACTIVE',
      openTime: f.operatingHours?.open || '',
      closeTime: f.operatingHours?.close || '',
      twentyFourSeven: f.operatingHours?.twentyFourSeven || false,
      capacity: f.capacity?.toString() || '',
      amenities: f.amenities || [],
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
      department: formData.department || '', // optional — cleared when empty
      latitude: parseFloat(formData.location.latitude),
      longitude: parseFloat(formData.location.longitude),
      address: { text: formData.location.address },
      description: formData.description,
      contactNumber: formData.contactNumber,
      status: formData.status,
      operatingHours: {
        open: formData.openTime,
        close: formData.closeTime,
        twentyFourSeven: formData.twentyFourSeven,
      },
      capacity: formData.capacity ? parseInt(formData.capacity) : undefined,
      amenities: formData.amenities,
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
            onChange={(e) => setFilters({ ...filters, type: e.target.value, page: 1 })} aria-label="All Types">
            <option value="">All Types</option>
            {facilityTypes.map(t => (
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
                <label className="label">Type * <span className="text-xs font-normal text-gray-400">(managed in Master Data)</span></label>
                <select
                  className="input"
                  value={formData.type}
                  onChange={(e) => setFormData({...formData, type: e.target.value})} aria-label="Name">
                  <option value="">Select Type</option>
                  {facilityTypes.map(t => (
                    <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Department (optional)</label>
                <select
                  className="input"
                  value={formData.department}
                  onChange={(e) => setFormData({...formData, department: e.target.value})} aria-label="Department (optional)">
                  <option value="">None — not linked to a department</option>
                  {(departments || []).map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
                </select>
              </div>
              <LocationPicker
                value={formData.location}
                onChange={(location) => setFormData({...formData, location})}
                label="Location (pin on Google Map)"
                required={true}
              />
              <div className="grid grid-cols-2 gap-4">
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
                  <label className="label">Capacity (persons)</label>
                  <input
                    className="input"
                    type="number"
                    min="0"
                    value={formData.capacity}
                    onChange={(e) => setFormData({...formData, capacity: e.target.value})}
                    placeholder="e.g. 200"
                  />
                </div>
              </div>
              <div>
                <label className="label">Operating Hours</label>
                <label className="flex items-center gap-2 text-sm text-gray-600 mb-2 cursor-pointer">
                  <input
                    type="checkbox"
                    className="rounded text-primary-600"
                    checked={formData.twentyFourSeven}
                    onChange={(e) => setFormData({...formData, twentyFourSeven: e.target.checked})}
                  />
                  Open 24 × 7
                </label>
                {!formData.twentyFourSeven && (
                  <div className="grid grid-cols-2 gap-4">
                    <input
                      className="input"
                      type="time"
                      value={formData.openTime}
                      onChange={(e) => setFormData({...formData, openTime: e.target.value})}
                    />
                    <input
                      className="input"
                      type="time"
                      value={formData.closeTime}
                      onChange={(e) => setFormData({...formData, closeTime: e.target.value})}
                    />
                  </div>
                )}
              </div>
              {(amenityEntries?.length > 0) && (
                <div>
                  <label className="label">Amenities</label>
                  <div className="flex flex-wrap gap-2">
                    {amenityEntries.map(a => {
                      const selected = formData.amenities.includes(a.name);
                      return (
                        <button
                          key={a._id}
                          type="button"
                          onClick={() => setFormData({
                            ...formData,
                            amenities: selected
                              ? formData.amenities.filter(x => x !== a.name)
                              : [...formData.amenities, a.name],
                          })}
                          className={`px-3 py-1 rounded-full text-xs border transition-colors ${
                            selected ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50'
                          }`}
                        >
                          {a.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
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
                  onChange={(e) => setFormData({...formData, status: e.target.value})} aria-label="Status">
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                  <option value="TEMPORARILY_CLOSED">Temporarily Closed</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end space-x-2 mt-6">
              <button onClick={closeModal} className="btn-secondary">Cancel</button>
              <button
                onClick={handleSubmit}
                disabled={createMutation.isPending || updateMutation.isPending || !formData.name || !formData.type || !formData.location.latitude || !formData.location.longitude}
                className="btn-primary disabled:opacity-50"
              >
                {(createMutation.isPending || updateMutation.isPending) ? 'Saving...' : (editingFacility ? 'Update Facility' : 'Create Facility')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
