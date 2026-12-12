import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { eventAPI } from '../../services/api';
import toast from 'react-hot-toast';
import { FiPlus, FiEdit, FiTrash2, FiCalendar, FiMapPin, FiX } from 'react-icons/fi';
import DataTable from '../../components/DataTable';
import LocationPicker from '../../components/LocationPicker';

const emptyEvent = {
  name: '', code: '', description: '', startDate: '', endDate: '',
  state: '', district: '', status: 'DRAFT',
  location: { address: '', latitude: '', longitude: '' },
  contactInfo: { phone: '', email: '', emergencyNumbers: [] },
};

export default function EventManagement() {
  const queryClient = useQueryClient();
  const [showModal, setShowModal] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [formData, setFormData] = useState({ ...emptyEvent });

  const { data, isLoading } = useQuery({
    queryKey: ['events'],
    queryFn: () => eventAPI.list().then(res => res.data),
  });

  const createMutation = useMutation({
    mutationFn: (data) => eventAPI.create(data),
    onSuccess: () => {
      toast.success('Event created');
      closeModal();
      queryClient.invalidateQueries(['events']);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to create event'),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => eventAPI.update(id, data),
    onSuccess: () => {
      toast.success('Event updated');
      closeModal();
      queryClient.invalidateQueries(['events']);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to update event'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => eventAPI.delete(id),
    onSuccess: () => {
      toast.success('Event deleted');
      queryClient.invalidateQueries(['events']);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to delete event'),
  });

  const handleDelete = (event) => {
    if (window.confirm(`Delete event "${event.name}"?\n\nThe event will be archived. Departments, assets and complaints remain in the database for records.`)) {
      deleteMutation.mutate(event._id);
    }
  };

  const events = data?.data || [];

  const openCreateModal = () => {
    setEditingEvent(null);
    setFormData({ ...emptyEvent });
    setShowModal(true);
  };

  const openEditModal = (e) => {
    setEditingEvent(e);
    setFormData({
      name: e.name || '',
      code: e.code || '',
      description: e.description || '',
      startDate: e.startDate ? new Date(e.startDate).toISOString().slice(0, 10) : '',
      endDate: e.endDate ? new Date(e.endDate).toISOString().slice(0, 10) : '',
      state: e.state || '',
      district: e.district || '',
      status: e.status || 'DRAFT',
      location: {
        address: e.location?.address || '',
        latitude: e.location?.latitude?.toString() || '',
        longitude: e.location?.longitude?.toString() || '',
      },
      contactInfo: {
        phone: e.contactInfo?.phone || '',
        email: e.contactInfo?.email || '',
        emergencyNumbers: e.contactInfo?.emergencyNumbers || [],
      },
    });
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingEvent(null);
  };

  const handleSubmit = () => {
    if (!formData.name || !formData.code || !formData.startDate || !formData.endDate) {
      toast.error('Name, code, start date and end date are required');
      return;
    }
    if (new Date(formData.endDate) < new Date(formData.startDate)) {
      toast.error('End date cannot be before start date');
      return;
    }
    if (!formData.location.latitude || !formData.location.longitude) {
      toast.error('Please pin the event location on the map');
      return;
    }
    const payload = {
      ...formData,
      location: {
        address: formData.location.address,
        latitude: parseFloat(formData.location.latitude),
        longitude: parseFloat(formData.location.longitude),
      },
    };
    if (editingEvent) {
      updateMutation.mutate({ id: editingEvent._id, data: payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const columns = [
    {
      header: 'Event Name',
      accessorKey: 'name',
      cell: (row) => (
        <div>
          <div className="font-semibold text-gray-800">{row.name}</div>
          <div className="text-xs text-primary-600 font-mono">{row.code}</div>
        </div>
      ),
    },
    {
      header: 'Dates',
      accessorKey: 'startDate',
      cell: (row) => (
        <div className="text-sm">
          <div className="flex items-center">
            <FiCalendar className="mr-1 text-gray-400" size={12} />
            {new Date(row.startDate).toLocaleDateString()}
          </div>
          <div className="text-xs text-gray-500">to {new Date(row.endDate).toLocaleDateString()}</div>
        </div>
      ),
    },
    {
      header: 'Location',
      accessorKey: 'location',
      cell: (row) => (
        <div className="flex items-start text-sm">
          <FiMapPin className="mr-1 mt-0.5 text-gray-400 flex-shrink-0" size={14} />
          <span className="truncate max-w-xs">
            {row.location?.address || `${row.state || ''}, ${row.district || ''}`.replace(/^,\s|,$/g, '') || 'No location'}
          </span>
        </div>
      ),
    },
    {
      header: 'Status',
      accessorKey: 'status',
      cell: (row) => (
        <span className={`px-2 py-1 text-xs rounded-full ${
          row.status === 'ACTIVE' ? 'bg-green-100 text-green-800' :
          row.status === 'DRAFT' ? 'bg-yellow-100 text-yellow-800' :
          'bg-gray-100 text-gray-600'
        }`}>
          {row.status}
        </span>
      ),
    },
    {
      header: 'Description',
      accessorKey: 'description',
      cell: (row) => (
        <div className="text-sm text-gray-600 max-w-xs truncate">
          {row.description || '-'}
        </div>
      ),
    },
    {
      header: 'Actions',
      cell: (row) => (
        <div className="flex space-x-2">
          <button onClick={() => openEditModal(row)} className="text-blue-600 hover:text-blue-800" title="Edit">
            <FiEdit size={16} />
          </button>
          <button onClick={() => handleDelete(row)} className="text-red-600 hover:text-red-800" title="Delete">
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
        <h2 className="text-xl font-bold">Event Management</h2>
        <button onClick={openCreateModal} className="btn-primary flex items-center">
          <FiPlus className="mr-2" /> Create Event
        </button>
      </div>

      <DataTable
        columns={columns}
        data={events}
        isLoading={isLoading}
        title="Events"
        emptyMessage='No events created yet. Click "Create Event" to start.'
      />

      {/* Create / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
          <div className="bg-white rounded-xl shadow-xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">{editingEvent ? 'Edit Event' : 'Create New Event'}</h3>
              <button onClick={closeModal} className="text-gray-400 hover:text-gray-600">
                <FiX size={20} />
              </button>
            </div>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">Event Name *</label>
                  <input
                    className="input"
                    value={formData.name}
                    onChange={(e) => setFormData({...formData, name: e.target.value})}
                    placeholder="e.g., Kumbh Mela 2026"
                  />
                </div>
                <div>
                  <label className="label">Event Code *</label>
                  <input
                    className="input"
                    value={formData.code}
                    onChange={(e) => setFormData({...formData, code: e.target.value.toUpperCase()})}
                    placeholder="e.g., KUMBH26"
                  />
                </div>
              </div>
              <div>
                <label className="label">Description</label>
                <textarea
                  className="input"
                  rows={2}
                  value={formData.description}
                  onChange={(e) => setFormData({...formData, description: e.target.value})}
                  placeholder="Brief description of the event"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">Start Date *</label>
                  <input
                    className="input"
                    type="date"
                    value={formData.startDate}
                    onChange={(e) => setFormData({...formData, startDate: e.target.value})}
                  />
                </div>
                <div>
                  <label className="label">End Date *</label>
                  <input
                    className="input"
                    type="date"
                    value={formData.endDate}
                    onChange={(e) => setFormData({...formData, endDate: e.target.value})}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">State</label>
                  <input
                    className="input"
                    value={formData.state}
                    onChange={(e) => setFormData({...formData, state: e.target.value})}
                    placeholder="Maharashtra"
                  />
                </div>
                <div>
                  <label className="label">District</label>
                  <input
                    className="input"
                    value={formData.district}
                    onChange={(e) => setFormData({...formData, district: e.target.value})}
                    placeholder="Nagpur"
                  />
                </div>
              </div>
              <LocationPicker
                value={formData.location}
                onChange={(location) => setFormData({...formData, location})}
                label="Event Location (pin on Google Map)"
                required={true}
              />
              <div>
                <label className="label">Status</label>
                <select
                  className="input"
                  value={formData.status}
                  onChange={(e) => setFormData({...formData, status: e.target.value})} aria-label="Status">
                  <option value="DRAFT">Draft</option>
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                  <option value="ARCHIVED">Archived (completed)</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">Contact Phone</label>
                  <input
                    className="input"
                    value={formData.contactInfo.phone}
                    onChange={(e) => setFormData({...formData, contactInfo: {...formData.contactInfo, phone: e.target.value}})}
                  />
                </div>
                <div>
                  <label className="label">Contact Email</label>
                  <input
                    className="input"
                    type="email"
                    value={formData.contactInfo.email}
                    onChange={(e) => setFormData({...formData, contactInfo: {...formData.contactInfo, email: e.target.value}})}
                  />
                </div>
              </div>
              <div>
                <label className="label">Emergency Numbers (comma separated)</label>
                <input
                  className="input"
                  value={(formData.contactInfo.emergencyNumbers || []).join(', ')}
                  onChange={(e) => setFormData({...formData, contactInfo: {...formData.contactInfo, emergencyNumbers: e.target.value.split(',').map(s => s.trim()).filter(Boolean)}})}
                  placeholder="100, 101, 102, 108"
                />
              </div>
            </div>
            <div className="flex justify-end space-x-2 mt-6">
              <button onClick={closeModal} className="btn-secondary">Cancel</button>
              <button
                onClick={handleSubmit}
                disabled={createMutation.isPending || updateMutation.isPending || !formData.name || !formData.code || !formData.startDate || !formData.endDate}
                className="btn-primary disabled:opacity-50"
              >
                {(createMutation.isPending || updateMutation.isPending) ? 'Saving...' : (editingEvent ? 'Update Event' : 'Create Event')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
