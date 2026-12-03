import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { facilityAPI } from '../../services/api';
import { useAuthStore } from '../../contexts/AuthContext';
import toast from 'react-hot-toast';
import { FiPlus, FiSearch, FiEdit, FiTrash2, FiX } from 'react-icons/fi';
import LocationPicker from '../../components/LocationPicker';

export default function FacilityList() {
  const user = useAuthStore((state) => state.user);
  const eventId = user?.event?._id || user?.event;
  const queryClient = useQueryClient();
  const [showModal, setShowModal] = useState(false);
  const [editingFacility, setEditingFacility] = useState(null);
  const [filters, setFilters] = useState({ page: 1, limit: 20, type: '', search: '' });
  const [formData, setFormData] = useState({
    name: '', type: 'HOSPITAL', location: { latitude: '', longitude: '', address: '' },
    description: '', contactNumber: '',
  });

  const { data, isLoading } = useQuery({
    queryKey: ['facilities', eventId, filters],
    queryFn: () => facilityAPI.list({ event: eventId, ...filters }).then(res => res.data),
    enabled: !!eventId,
  });

  const createMutation = useMutation({
    mutationFn: (data) => facilityAPI.create({ ...data, event: eventId }),
    onSuccess: () => {
      toast.success('Facility created');
      closeModal();
      queryClient.invalidateQueries(['facilities', eventId]);
    },
    onError: () => toast.error('Failed to create facility'),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => facilityAPI.update(id, data),
    onSuccess: () => {
      toast.success('Facility updated');
      closeModal();
      queryClient.invalidateQueries(['facilities', eventId]);
    },
    onError: () => toast.error('Failed to update facility'),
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

  const openAddModal = () => {
    setEditingFacility(null);
    setFormData({
      name: '', type: 'HOSPITAL', location: { latitude: '', longitude: '', address: '' },
      description: '', contactNumber: '',
    });
    setShowModal(true);
  };

  const openEditModal = (facility) => {
    setEditingFacility(facility);
    setFormData({
      name: facility.name || '',
      type: facility.type || 'HOSPITAL',
      location: {
        latitude: facility.location?.coordinates?.[1] || '',
        longitude: facility.location?.coordinates?.[0] || '',
        address: facility.address?.text || '',
      },
      description: facility.description || '',
      contactNumber: facility.contactNumber || '',
    });
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingFacility(null);
    setFormData({
      name: '', type: 'HOSPITAL', location: { latitude: '', longitude: '', address: '' },
      description: '', contactNumber: '',
    });
  };

  const handleSubmit = () => {
    if (!formData.name || !formData.location.latitude || !formData.location.longitude) {
      toast.error('Please fill all required fields including location');
      return;
    }

    const payload = {
      name: formData.name,
      type: formData.type,
      location: {
        type: 'Point',
        coordinates: [parseFloat(formData.location.longitude), parseFloat(formData.location.latitude)],
      },
      address: { text: formData.location.address },
      description: formData.description,
      contactNumber: formData.contactNumber,
    };

    if (editingFacility) {
      updateMutation.mutate({ id: editingFacility._id, data: payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const handleDelete = (id, name) => {
    if (window.confirm(`Are you sure you want to delete "${name}"?`)) {
      deleteMutation.mutate(id);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">Facility Management</h2>
        <button onClick={openAddModal} className="btn-primary flex items-center"><FiPlus className="mr-2" /> Add Facility</button>
      </div>

      <div className="card">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="relative">
            <FiSearch className="absolute left-3 top-3 text-gray-400" />
            <input type="text" placeholder="Search facilities..." className="input pl-10" value={filters.search} onChange={(e) => setFilters({ ...filters, search: e.target.value, page: 1 })} />
          </div>
          <select className="input" value={filters.type} onChange={(e) => setFilters({ ...filters, type: e.target.value, page: 1 })}>
            <option value="">All Types</option>
            {['HOSPITAL', 'POLICE_STATION', 'POLICE_POST', 'TOILET', 'PARKING', 'GHAT', 'SHELTER', 'FIRE_STATION', 'DRINKING_WATER', 'HELP_CENTRE', 'CONTROL_ROOM', 'MEDICAL_CENTRE'].map(t => (
              <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {(isLoading ? [] : facilities).map(f => (
          <div key={f._id} className="card">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-semibold text-gray-800">{f.name}</h3>
                <p className="text-sm text-gray-500 mt-1">{f.type?.replace(/_/g, ' ')}</p>
              </div>
              <span className={`px-2 py-1 text-xs rounded-full ${f.status === 'ACTIVE' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}>{f.status}</span>
            </div>
            <div className="mt-3 text-sm text-gray-600">
              {f.address?.text && <p>{f.address.text}</p>}
              {f.contactNumber && <p className="mt-1">📞 {f.contactNumber}</p>}
              {f.location?.coordinates && (
                <p className="mt-1 text-xs text-gray-400">
                  📍 {f.location.coordinates[1]?.toFixed(4)}, {f.location.coordinates[0]?.toFixed(4)}
                </p>
              )}
            </div>
            <div className="mt-3 flex space-x-2">
              <button onClick={() => openEditModal(f)} className="text-blue-600 hover:text-blue-800" title="Edit">
                <FiEdit size={16} />
              </button>
              <button onClick={() => handleDelete(f._id, f.name)} className="text-red-600 hover:text-red-800" title="Delete">
                <FiTrash2 size={16} />
              </button>
            </div>
          </div>
        ))}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
          <div className="bg-white rounded-xl shadow-xl p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">{editingFacility ? 'Edit Facility' : 'Add Facility'}</h3>
              <button onClick={closeModal} className="text-gray-400 hover:text-gray-600">
                <FiX size={24} />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="label">Name <span className="text-red-500">*</span></label>
                <input className="input" value={formData.name} onChange={(e) => setFormData({...formData, name: e.target.value})} required />
              </div>
              <div>
                <label className="label">Type</label>
                <select className="input" value={formData.type} onChange={(e) => setFormData({...formData, type: e.target.value})}>
                  {['HOSPITAL', 'POLICE_STATION', 'POLICE_POST', 'TOILET', 'PARKING', 'GHAT', 'SHELTER', 'FIRE_STATION', 'DRINKING_WATER', 'HELP_CENTRE', 'CONTROL_ROOM', 'MEDICAL_CENTRE'].map(t => (
                    <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
                  ))}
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
                <input className="input" value={formData.contactNumber} onChange={(e) => setFormData({...formData, contactNumber: e.target.value})} />
              </div>
              <div>
                <label className="label">Description</label>
                <textarea className="input" rows={2} value={formData.description} onChange={(e) => setFormData({...formData, description: e.target.value})} />
              </div>
            </div>
            <div className="flex justify-end space-x-2 mt-6">
              <button onClick={closeModal} className="btn-secondary">Cancel</button>
              <button
                onClick={handleSubmit}
                disabled={createMutation.isLoading || updateMutation.isLoading || !formData.name || !formData.location.latitude || !formData.location.longitude}
                className="btn-primary disabled:opacity-50"
              >
                {(createMutation.isLoading || updateMutation.isLoading) ? 'Saving...' : (editingFacility ? 'Update' : 'Create')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
