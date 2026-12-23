import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { mastersAPI } from '../../services/api';
import { useAuthStore } from '../../contexts/AuthContext';
import toast from 'react-hot-toast';
import { FiPlus, FiEdit2, FiTrash2, FiX, FiCheck, FiDatabase, FiInfo } from 'react-icons/fi';
import DataTable from '../../components/DataTable';

/**
 * Master Data — single place to manage every select option in the system.
 *  - Asset Types / Facility Types / Amenities / Asset Categories (generic entries)
 *  - Zones / Sectors / Roads (event geography masters)
 * Entries without an event are GLOBAL (available in all events).
 */
const TABS = [
  { key: 'ASSET_TYPE', label: 'Asset Types', kind: 'entry' },
  { key: 'FACILITY_TYPE', label: 'Facility Types', kind: 'entry' },
  { key: 'AMENITY', label: 'Amenities', kind: 'entry' },
  { key: 'ASSET_CATEGORY', label: 'Asset Categories', kind: 'entry' },
  { key: 'zones', label: 'Zones', kind: 'zone' },
  { key: 'sectors', label: 'Sectors', kind: 'sector' },
  { key: 'roads', label: 'Roads', kind: 'road' },
];

const emptyEntry = { name: '', nameHi: '', code: '', description: '', sortOrder: 0, isActive: true, eventScope: 'global' };
const emptyGeo = { name: '', code: '', description: '', status: 'ACTIVE', zone: '', sector: '' };

export default function MasterData() {
  const user = useAuthStore((state) => state.user);
  const eventId = user?.event?._id || user?.event;
  const queryClient = useQueryClient();
  const canManage = ['SUPER_ADMIN', 'EVENT_ADMIN'].includes(user?.role);

  const [activeTab, setActiveTab] = useState('ASSET_TYPE');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [entryForm, setEntryForm] = useState({ ...emptyEntry });
  const [geoForm, setGeoForm] = useState({ ...emptyGeo });

  const tab = TABS.find(t => t.key === activeTab);
  const isEntry = tab.kind === 'entry';

  // ── Data queries ───────────────────────────────────────
  const { data: entries, isLoading: entriesLoading } = useQuery({
    queryKey: ['master-entries-admin', activeTab, eventId],
    queryFn: () => mastersAPI.listEntries({ type: activeTab, event: eventId, includeInactive: true }).then(res => res.data.data),
    enabled: isEntry,
  });

  const { data: zones, isLoading: zonesLoading } = useQuery({
    queryKey: ['master-zones', eventId],
    queryFn: () => mastersAPI.listZones({ event: eventId }).then(res => res.data.data),
    enabled: !!eventId && ['zone', 'sector'].includes(tab.kind),
  });

  const { data: sectors, isLoading: sectorsLoading } = useQuery({
    queryKey: ['master-sectors', eventId],
    queryFn: () => mastersAPI.listSectors({ event: eventId }).then(res => res.data.data),
    enabled: !!eventId && ['sector', 'road'].includes(tab.kind),
  });

  const { data: roads, isLoading: roadsLoading } = useQuery({
    queryKey: ['master-roads', eventId],
    queryFn: () => mastersAPI.listRoads({ event: eventId }).then(res => res.data.data),
    enabled: !!eventId && tab.kind === 'road',
  });

  const invalidate = () => {
    queryClient.invalidateQueries(['master-entries-admin']);
    queryClient.invalidateQueries(['master-zones']);
    queryClient.invalidateQueries(['master-sectors']);
    queryClient.invalidateQueries(['master-roads']);
    queryClient.invalidateQueries(['master-ASSET_TYPE']);
    queryClient.invalidateQueries(['master-FACILITY_TYPE']);
    queryClient.invalidateQueries(['master-AMENITY']);
  };

  // ── Mutations ──────────────────────────────────────────
  const saveMutation = useMutation({
    mutationFn: async () => {
      if (isEntry) {
        const payload = {
          type: activeTab,
          name: entryForm.name,
          nameHi: entryForm.nameHi,
          code: entryForm.code,
          description: entryForm.description,
          sortOrder: Number(entryForm.sortOrder) || 0,
          isActive: entryForm.isActive,
          event: entryForm.eventScope === 'event' ? eventId : undefined,
        };
        return editing
          ? mastersAPI.updateEntry(editing._id, payload)
          : mastersAPI.createEntry(payload);
      }
      const geoPayload = {
        name: geoForm.name,
        code: geoForm.code,
        description: geoForm.description,
        status: geoForm.status,
        event: eventId,
        ...(tab.kind === 'sector' ? { zone: geoForm.zone || undefined } : {}),
        ...(tab.kind === 'road' ? { sector: geoForm.sector || undefined } : {}),
      };
      const api = {
        zone: { create: mastersAPI.createZone, update: mastersAPI.updateZone },
        sector: { create: mastersAPI.createSector, update: mastersAPI.updateSector },
        road: { create: mastersAPI.createRoad, update: mastersAPI.updateRoad },
      }[tab.kind];
      return editing ? api.update(editing._id, geoPayload) : api.create(geoPayload);
    },
    onSuccess: () => {
      toast.success(editing ? 'Updated successfully' : 'Created successfully');
      setShowModal(false);
      setEditing(null);
      invalidate();
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Save failed'),
  });

  const deleteMutation = useMutation({
    mutationFn: (row) => {
      if (isEntry) return mastersAPI.deleteEntry(row._id);
      const api = { zone: mastersAPI.deleteZone, sector: mastersAPI.deleteSector, road: mastersAPI.deleteRoad }[tab.kind];
      return api(row._id);
    },
    onSuccess: () => {
      toast.success('Deleted');
      invalidate();
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Delete failed'),
  });

  const toggleMutation = useMutation({
    mutationFn: (row) => {
      if (isEntry) return mastersAPI.updateEntry(row._id, { isActive: !row.isActive });
      const status = row.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
      const api = { zone: mastersAPI.updateZone, sector: mastersAPI.updateSector, road: mastersAPI.updateRoad }[tab.kind];
      return api(row._id, { status });
    },
    onSuccess: invalidate,
    onError: () => toast.error('Failed to change status'),
  });

  // ── Modal helpers ──────────────────────────────────────
  const openCreate = () => {
    setEditing(null);
    setEntryForm({ ...emptyEntry });
    setGeoForm({ ...emptyGeo });
    setShowModal(true);
  };

  const openEdit = (row) => {
    setEditing(row);
    if (isEntry) {
      setEntryForm({
        name: row.name || '', nameHi: row.nameHi || '', code: row.code || '',
        description: row.description || '', sortOrder: row.sortOrder || 0,
        isActive: row.isActive !== false, eventScope: row.event ? 'event' : 'global',
      });
    } else {
      setGeoForm({
        name: row.name || '', code: row.code || '', description: row.description || '',
        status: row.status || 'ACTIVE',
        zone: row.zone?._id || row.zone || '',
        sector: row.sector?._id || row.sector || '',
      });
    }
    setShowModal(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const name = isEntry ? entryForm.name : geoForm.name;
    if (!name.trim()) {
      toast.error('Name is required');
      return;
    }
    if (!isEntry && !eventId) {
      toast.error('Your account is not linked to an event');
      return;
    }
    saveMutation.mutate();
  };

  const handleDelete = (row) => {
    if (window.confirm(`Delete "${row.name}" from ${tab.label}?`)) {
      deleteMutation.mutate(row);
    }
  };

  // ── Columns ────────────────────────────────────────────
  const statusCell = (active) => (
    <span className={`text-xs px-2 py-0.5 rounded ${active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
      {active ? 'Active' : 'Inactive'}
    </span>
  );

  const actionsCol = {
    header: 'Actions',
    cell: (row) => canManage ? (
      <div className="flex items-center gap-1">
        <button onClick={() => openEdit(row)} className="p-1 text-gray-400 hover:text-primary-600" title="Edit"><FiEdit2 size={16} /></button>
        <button
          onClick={() => toggleMutation.mutate(row)}
          className={`p-1 ${(isEntry ? row.isActive : row.status === 'ACTIVE') ? 'text-green-500 hover:text-gray-500' : 'text-gray-400 hover:text-green-600'}`}
          title="Activate / deactivate"
        >
          <FiCheck size={16} />
        </button>
        <button onClick={() => handleDelete(row)} className="p-1 text-gray-400 hover:text-red-600" title="Delete"><FiTrash2 size={16} /></button>
      </div>
    ) : null,
    sortable: false,
  };

  const columns = useMemo(() => {
    if (isEntry) {
      return [
        { header: 'Name', accessorKey: 'name', cell: (r) => <span className="font-medium">{r.name}</span> },
        { header: 'Hindi', accessorKey: 'nameHi', cell: (r) => r.nameHi || '-' },
        { header: 'Code', accessorKey: 'code', cell: (r) => <span className="font-mono text-xs bg-gray-100 px-2 py-0.5 rounded">{r.code}</span> },
        { header: 'Scope', accessorKey: 'event', exportValue: (r) => r.event ? 'This event' : 'Global', cell: (r) => r.event ? <span className="text-xs text-blue-600">This event</span> : <span className="text-xs text-gray-500">Global</span> },
        { header: 'Order', accessorKey: 'sortOrder' },
        { header: 'Status', accessorKey: 'isActive', exportValue: (r) => r.isActive ? 'Active' : 'Inactive', cell: (r) => statusCell(r.isActive) },
        actionsCol,
      ];
    }
    const geoCols = [
      { header: 'Name', accessorKey: 'name', cell: (r) => <span className="font-medium">{r.name}</span> },
      { header: 'Code', accessorKey: 'code', cell: (r) => <span className="font-mono text-xs bg-gray-100 px-2 py-0.5 rounded">{r.code || '-'}</span> },
    ];
    if (tab.kind === 'sector') geoCols.push({ header: 'Zone', accessorKey: 'zone', cell: (r) => r.zone?.name || '-' });
    if (tab.kind === 'road') geoCols.push({ header: 'Sector', accessorKey: 'sector', cell: (r) => r.sector?.name || '-' });
    geoCols.push(
      { header: 'Description', accessorKey: 'description', cell: (r) => <span className="text-xs text-gray-500 max-w-xs truncate block">{r.description || '-'}</span> },
      { header: 'Status', accessorKey: 'status', cell: (r) => statusCell(r.status === 'ACTIVE') },
      actionsCol,
    );
    return geoCols;
  }, [activeTab, canManage, zones, sectors]);

  const tableData = isEntry ? (entries || []) : tab.kind === 'zone' ? (zones || []) : tab.kind === 'sector' ? (sectors || []) : (roads || []);
  const tableLoading = isEntry ? entriesLoading : tab.kind === 'zone' ? zonesLoading : tab.kind === 'sector' ? sectorsLoading : roadsLoading;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold flex items-center gap-2"><FiDatabase /> Master Data</h2>
        {canManage && (
          <button onClick={openCreate} className="btn-primary flex items-center">
            <FiPlus className="mr-2" /> Add {tab.label.replace(/s$/, '')}
          </button>
        )}
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-2.5 text-sm text-blue-800 flex items-start gap-2">
        <FiInfo className="mt-0.5 flex-shrink-0" />
        <span>These masters feed every dropdown in the web &amp; mobile apps. <strong>Global</strong> entries apply to all events; event-scoped entries apply only to your event.</span>
      </div>

      {/* Tabs */}
      <div className="flex border-b overflow-x-auto">
        {TABS.map(t => (
          <button
            key={t.key}
            onClick={() => setActiveTab(t.key)}
            className={`px-4 py-2 font-medium text-sm border-b-2 whitespace-nowrap transition-colors ${
              activeTab === t.key ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <DataTable
        columns={columns}
        data={tableData}
        isLoading={tableLoading}
        title={tab.label}
        emptyMessage={`No ${tab.label.toLowerCase()} yet. Click "Add" to create the first entry.`}
      />

      {/* Create / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="text-lg font-bold">{editing ? 'Edit' : 'Add'} {tab.label.replace(/s$/, '')}</h3>
              <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-gray-600"><FiX size={20} /></button>
            </div>
            <form onSubmit={handleSubmit} className="p-4 space-y-4">
              {isEntry ? (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="label">Name (English) *</label>
                      <input className="input" value={entryForm.name} onChange={(e) => setEntryForm({ ...entryForm, name: e.target.value })} required placeholder="e.g. Solar Street Light" />
                    </div>
                    <div>
                      <label className="label">Name (Hindi)</label>
                      <input className="input" value={entryForm.nameHi} onChange={(e) => setEntryForm({ ...entryForm, nameHi: e.target.value })} placeholder="e.g. सोलर स्ट्रीट लाइट" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="label">Code</label>
                      <input className="input uppercase font-mono" value={entryForm.code} onChange={(e) => setEntryForm({ ...entryForm, code: e.target.value.toUpperCase().replace(/\s+/g, '_') })} placeholder="Auto from name if blank" />
                    </div>
                    <div>
                      <label className="label">Sort Order</label>
                      <input className="input" type="number" value={entryForm.sortOrder} onChange={(e) => setEntryForm({ ...entryForm, sortOrder: e.target.value })} />
                    </div>
                  </div>
                  {!editing && (
                    <div>
                      <label className="label">Scope</label>
                      <select className="input" value={entryForm.eventScope} onChange={(e) => setEntryForm({ ...entryForm, eventScope: e.target.value })} aria-label="Scope">
                        <option value="global">Global — all events</option>
                        <option value="event">This event only</option>
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="label">Description</label>
                    <textarea className="input" rows={2} value={entryForm.description} onChange={(e) => setEntryForm({ ...entryForm, description: e.target.value })} />
                  </div>
                  <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                    <input type="checkbox" className="rounded text-primary-600" checked={entryForm.isActive} onChange={(e) => setEntryForm({ ...entryForm, isActive: e.target.checked })} />
                    Active (shown in dropdowns)
                  </label>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="label">Name *</label>
                      <input className="input" value={geoForm.name} onChange={(e) => setGeoForm({ ...geoForm, name: e.target.value })} required placeholder={`e.g. ${tab.kind === 'zone' ? 'Zone A' : tab.kind === 'sector' ? 'Sector 01' : 'Main Road'}`} />
                    </div>
                    <div>
                      <label className="label">Code</label>
                      <input className="input uppercase font-mono" value={geoForm.code} onChange={(e) => setGeoForm({ ...geoForm, code: e.target.value.toUpperCase() })} placeholder="e.g. ZA" />
                    </div>
                  </div>
                  {tab.kind === 'sector' && (
                    <div>
                      <label className="label">Zone</label>
                      <select className="input" value={geoForm.zone} onChange={(e) => setGeoForm({ ...geoForm, zone: e.target.value })} aria-label="Zone">
                        <option value="">No zone</option>
                        {(zones || []).map(z => <option key={z._id} value={z._id}>{z.name}</option>)}
                      </select>
                    </div>
                  )}
                  {tab.kind === 'road' && (
                    <div>
                      <label className="label">Sector</label>
                      <select className="input" value={geoForm.sector} onChange={(e) => setGeoForm({ ...geoForm, sector: e.target.value })} aria-label="Sector">
                        <option value="">No sector</option>
                        {(sectors || []).map(s => <option key={s._id} value={s._id}>{s.name}</option>)}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="label">Description</label>
                    <textarea className="input" rows={2} value={geoForm.description} onChange={(e) => setGeoForm({ ...geoForm, description: e.target.value })} />
                  </div>
                  <div>
                    <label className="label">Status</label>
                    <select className="input" value={geoForm.status} onChange={(e) => setGeoForm({ ...geoForm, status: e.target.value })} aria-label="Status">
                      <option value="ACTIVE">Active</option>
                      <option value="INACTIVE">Inactive</option>
                    </select>
                  </div>
                </>
              )}
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="flex-1 btn-secondary">Cancel</button>
                <button type="submit" disabled={saveMutation.isPending} className="flex-1 btn-primary flex items-center justify-center">
                  {saveMutation.isPending ? 'Saving...' : <><FiCheck className="mr-1" /> {editing ? 'Update' : 'Create'}</>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
