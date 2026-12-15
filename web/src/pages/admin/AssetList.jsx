import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { QRCodeCanvas } from 'qrcode.react';
import { assetAPI, mastersAPI } from '../../services/api';
import { useAuthStore } from '../../contexts/AuthContext';
import toast from 'react-hot-toast';
import {
  FiPlus, FiMapPin, FiEdit, FiTrash2, FiX, FiPrinter, FiEye, FiCheckCircle, FiAlertCircle,
} from 'react-icons/fi';
import DataTable from '../../components/DataTable';

const FALLBACK_ASSET_TYPES = ['ELECTRICAL_POLE', 'STREET_LIGHT', 'DISTRIBUTION_BOX', 'TRANSFORMER', 'WATER_POINT', 'TOILET', 'SHELTER', 'PARKING'];
const ASSET_STATUSES = ['ACTIVE', 'INACTIVE', 'DAMAGED', 'UNDER_MAINTENANCE', 'VERIFIED', 'UNVERIFIED'];

const emptyForm = {
  name: '', assetType: '', assetNumber: '', poleNumber: '', department: '',
  description: '', status: 'UNVERIFIED', installationDate: '',
};

export default function AssetList() {
  const user = useAuthStore((state) => state.user);
  const eventId = user?.event?._id || user?.event;
  const queryClient = useQueryClient();
  const [showModal, setShowModal] = useState(false);
  const [editingAsset, setEditingAsset] = useState(null);
  const [qrAsset, setQrAsset] = useState(null); // asset whose QR is being viewed/printed
  const [filters, setFilters] = useState({ page: 1, limit: 20, assetType: '', status: '', gisTagged: '' });
  const [formData, setFormData] = useState({ ...emptyForm });

  // Asset types come from Master Data (with fallback defaults)
  const { data: typeEntries } = useQuery({
    queryKey: ['master-ASSET_TYPE', eventId],
    queryFn: () => mastersAPI.listEntries({ type: 'ASSET_TYPE', event: eventId }).then(res => res.data.data),
  });
  const assetTypes = (typeEntries?.length ? typeEntries.map(t => t.code || t.name) : FALLBACK_ASSET_TYPES);

  const { data, isLoading } = useQuery({
    queryKey: ['assets', eventId, filters],
    queryFn: () => assetAPI.list({ event: eventId, ...filters }).then(res => res.data),
    enabled: !!eventId,
  });

  const { data: departments } = useQuery({
    queryKey: ['departments', eventId],
    queryFn: () => mastersAPI.listDepartments({ event: eventId }).then(res => res.data.data),
    enabled: !!eventId,
  });

  const createMutation = useMutation({
    mutationFn: (data) => assetAPI.create({ ...data, event: eventId }),
    onSuccess: (res) => {
      closeModal();
      queryClient.invalidateQueries(['assets', eventId]);
      // The new QR must also appear in QR Code Management right away
      queryClient.invalidateQueries(['qrCodes']);
      if (res.data?.qrCode) {
        toast.success('Asset created — QR code generated');
        // Show the QR immediately so it can be printed & pasted on the asset
        if (res.data?.data) setQrAsset(res.data.data);
      } else {
        // QR generation failed server-side — never show a QR that isn't registered.
        // Surface the real reason (DB index, permissions, ...) so it's diagnosable.
        const reason = res.data?.qrError ? ` (${res.data.qrError})` : '';
        toast.error((res.data?.message || 'Asset created, but its QR code could not be generated yet — open QR Code Management and it will be created automatically.') + reason, { duration: 8000 });
      }
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to create asset'),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => assetAPI.update(id, data),
    onSuccess: (res) => {
      if (res.data?.qrWarning) {
        const reason = res.data?.qrError ? ` (${res.data.qrError})` : '';
        toast.error(res.data.message + reason, { duration: 8000 });
      } else {
        toast.success('Asset updated successfully');
      }
      closeModal();
      queryClient.invalidateQueries(['assets', eventId]);
      queryClient.invalidateQueries(['qrCodes']);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to update asset'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => assetAPI.delete(id),
    onSuccess: () => {
      toast.success('Asset deleted');
      queryClient.invalidateQueries(['assets', eventId]);
      // Deleting an asset auto-deletes its QR — refresh QR Code Management too
      queryClient.invalidateQueries(['qrCodes']);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to delete asset'),
  });

  const assets = data?.data || [];
  const pagination = data?.pagination || null;

  const openAddModal = () => {
    setEditingAsset(null);
    setFormData({ ...emptyForm, assetType: assetTypes[0] || '' });
    setShowModal(true);
  };

  const openEditModal = (asset) => {
    setEditingAsset(asset);
    setFormData({
      name: asset.name || '',
      assetType: asset.assetType || '',
      assetNumber: asset.assetNumber || '',
      poleNumber: asset.poleNumber || '',
      department: asset.department?._id || asset.department || '',
      description: asset.description || '',
      status: asset.status || 'UNVERIFIED',
      installationDate: asset.installationDate ? new Date(asset.installationDate).toISOString().slice(0, 10) : '',
    });
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingAsset(null);
    setFormData({ ...emptyForm });
  };

  const handleSubmit = () => {
    if (!formData.assetType) {
      toast.error('Asset type is required');
      return;
    }
    if (!formData.name.trim() && !formData.assetNumber.trim()) {
      toast.error('Enter an asset name (asset number is auto-generated if blank)');
      return;
    }
    const payload = {
      ...formData,
      name: formData.name || undefined,
      assetNumber: formData.assetNumber || undefined,
      department: formData.department || '',
      installationDate: formData.installationDate || undefined,
    };
    if (editingAsset) {
      updateMutation.mutate({ id: editingAsset._id, data: payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const handleDelete = (asset) => {
    if (window.confirm(`Delete asset "${asset.name || asset.assetId}"?`)) {
      deleteMutation.mutate(asset._id);
    }
  };

  // ── QR helpers ─────────────────────────────────────────
  const qrPayloadFor = (asset) => JSON.stringify({
    code: asset.qrCode?.code || `QR-${asset.assetId}`,
    assetId: asset.assetId,
    id: asset._id,
    type: 'ASSET',
    url: asset.qrCode?.url || `${window.location.origin}/asset/QR-${asset.assetId}`,
  });

  const printQR = (asset) => {
    const canvas = document.getElementById('asset-qr-canvas');
    let imgSrc;
    if (canvas) {
      imgSrc = canvas.toDataURL('image/png');
    } else {
      toast.error('Open the QR view first');
      return;
    }
    const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const win = window.open('', '_blank');
    win.document.write(`<!DOCTYPE html><html><head><title>QR Label — ${esc(asset.assetId)}</title>
      <style>
        body{font-family:Arial,sans-serif;display:flex;flex-direction:column;align-items:center;padding:24px}
        .label{border:2px solid #000;border-radius:12px;padding:18px 22px;text-align:center;max-width:320px}
        .label h2{margin:0 0 2px;font-size:17px}
        .label .sub{font-size:12px;color:#333;margin:2px 0}
        .label img{width:220px;height:220px;margin:10px 0}
        .label .code{font-family:monospace;font-size:13px;font-weight:bold;letter-spacing:1px}
        .label .scan{font-size:10px;color:#555;margin-top:6px}
        @media print{.no-print{display:none}}
      </style></head><body>
      <button class="no-print" onclick="window.print()" style="padding:10px 30px;font-size:16px;cursor:pointer;background:#1e3a5f;color:#fff;border:none;border-radius:6px;margin-bottom:16px;">Print Label</button>
      <div class="label">
        <h2>MELA SEVA</h2>
        <div class="sub">${esc(asset.event?.name || '')}</div>
        <img src="${imgSrc}" alt="QR" />
        <div class="code">${esc(asset.assetId)}</div>
        <div class="sub"><strong>${esc(asset.name || asset.assetType?.replace(/_/g, ' '))}</strong></div>
        ${asset.poleNumber ? `<div class="sub">Pole/Ref: ${esc(asset.poleNumber)}</div>` : ''}
        <div class="scan">Scan with Mela Seva app to GIS-tag · Any camera opens asset page</div>
      </div>
      </body></html>`);
    win.document.close();
  };

  // ── Table columns ──────────────────────────────────────
  const columns = [
    {
      header: 'Asset',
      accessorKey: 'name',
      exportValue: (row) => row.name || row.assetId,
      cell: (row) => (
        <div>
          <div className="font-semibold text-gray-800">{row.name || row.assetType?.replace(/_/g, ' ')}</div>
          <div className="text-xs font-mono text-primary-700">{row.assetId}</div>
          <div className="text-xs text-gray-500">{row.assetNumber}{row.poleNumber ? ` · Pole ${row.poleNumber}` : ''}</div>
        </div>
      ),
    },
    {
      header: 'Type',
      accessorKey: 'assetType',
      cell: (row) => row.assetType?.replace(/_/g, ' '),
    },
    {
      header: 'Department',
      accessorKey: 'department',
      cell: (row) => row.department?.name || '-',
    },
    {
      header: 'GIS Tag',
      accessorKey: 'gisTag',
      exportValue: (row) => row.gisTag?.tagged ? 'Tagged' : 'Pending',
      cell: (row) => row.gisTag?.tagged || row.location?.coordinates?.length === 2 ? (
        <div className="text-xs">
          <span className="inline-flex items-center gap-1 text-green-700 bg-green-50 px-2 py-0.5 rounded-full">
            <FiCheckCircle size={12} /> Tagged
          </span>
          {row.location?.coordinates && (
            <div className="text-ink-400 font-mono mt-0.5">
              {row.location.coordinates[1]?.toFixed(5)}, {row.location.coordinates[0]?.toFixed(5)}
            </div>
          )}
        </div>
      ) : (
        <span className="inline-flex items-center gap-1 text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full text-xs">
          <FiAlertCircle size={12} /> Pending scan
        </span>
      ),
    },
    {
      header: 'Status',
      accessorKey: 'status',
      cell: (row) => (
        <span className={`px-2 py-1 text-xs rounded-full font-medium ${
          row.status === 'ACTIVE' ? 'bg-green-100 text-green-800' :
          row.status === 'VERIFIED' ? 'bg-blue-100 text-blue-800' :
          row.status === 'DAMAGED' ? 'bg-red-100 text-red-800' :
          'bg-gray-100 text-gray-800'
        }`}>{row.status}</span>
      ),
    },
    {
      header: 'QR Code',
      accessorKey: 'qrCode',
      exportValue: (row) => row.qrCode?.code || '',
      cell: (row) => row.qrCode?.code ? (
        <button
          onClick={() => setQrAsset(row)}
          className="inline-flex items-center gap-1 text-xs font-mono text-primary-700 bg-primary-50 hover:bg-primary-100 px-2 py-1 rounded"
          title="View / print QR"
        >
          <FiEye size={12} /> {row.qrCode.code}
        </button>
      ) : <span className="text-xs text-gray-400">No QR</span>,
    },
    {
      header: 'Actions',
      cell: (row) => (
        <div className="flex space-x-2">
          <button onClick={() => setQrAsset(row)} className="text-gray-500 hover:text-gray-800" title="View / print QR">
            <FiPrinter size={16} />
          </button>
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
        <h2 className="text-xl font-bold">Asset Management</h2>
        <button onClick={openAddModal} className="btn-primary flex items-center">
          <FiPlus className="mr-2" /> Add Asset
        </button>
      </div>

      {/* Workflow hint */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-2.5 text-sm text-blue-800 flex items-start gap-2">
        <FiMapPin className="mt-0.5 flex-shrink-0" />
        <span>
          <strong>Flow:</strong> Add asset → QR generated automatically → print &amp; paste QR on the asset →
          field user scans it in the mobile app → GPS location + short address (GIS tag) saved.
        </span>
      </div>

      {/* Filters */}
      <div className="card">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <select className="input" value={filters.assetType} onChange={(e) => setFilters({ ...filters, assetType: e.target.value, page: 1 })} aria-label="All Types">
            <option value="">All Types</option>
            {assetTypes.map(t => (
              <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
            ))}
          </select>
          <select className="input" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value, page: 1 })} aria-label="All Status">
            <option value="">All Status</option>
            {ASSET_STATUSES.map(s => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select className="input" value={filters.gisTagged} onChange={(e) => setFilters({ ...filters, gisTagged: e.target.value, page: 1 })} aria-label="All GIS States">
            <option value="">All GIS States</option>
            <option value="true">GIS Tagged</option>
            <option value="false">GIS Pending</option>
          </select>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={assets}
        isLoading={isLoading}
        pagination={pagination}
        onPaginationChange={({ page, limit }) => setFilters({ ...filters, page, limit })}
        title="Assets"
        emptyMessage="No assets found. Add your first asset to generate its QR code."
      />

      {/* Add/Edit Asset Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
          <div className="bg-white rounded-xl shadow-xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">{editingAsset ? 'Edit Asset' : 'Add New Asset'}</h3>
              <button onClick={closeModal} className="text-gray-400 hover:text-gray-600">
                <FiX size={24} />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="label">Asset Name *</label>
                <input className="input" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="e.g. Street Light near Gate 3" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">Asset Type * <span className="text-xs font-normal text-gray-400">(Master Data)</span></label>
                  <select className="input" value={formData.assetType} onChange={(e) => setFormData({ ...formData, assetType: e.target.value })} required aria-label="Asset Name">
                    <option value="">Select Type</option>
                    {assetTypes.map(t => (
                      <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Asset Number</label>
                  <input className="input" value={formData.assetNumber} onChange={(e) => setFormData({ ...formData, assetNumber: e.target.value })} placeholder="Auto if blank" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">Pole / Reference No.</label>
                  <input className="input" value={formData.poleNumber} onChange={(e) => setFormData({ ...formData, poleNumber: e.target.value })} placeholder="Optional" />
                </div>
                <div>
                  <label className="label">Installation Date</label>
                  <input className="input" type="date" value={formData.installationDate} onChange={(e) => setFormData({ ...formData, installationDate: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="label">Department (optional)</label>
                <select className="input" value={formData.department} onChange={(e) => setFormData({ ...formData, department: e.target.value })} aria-label="Department (optional)">
                  <option value="">None</option>
                  {(departments || []).map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Description</label>
                <textarea className="input" rows={2} value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} placeholder="Details — manufacturer, capacity, etc." />
              </div>
              {editingAsset && (
                <div>
                  <label className="label">Status</label>
                  <select className="input" value={formData.status} onChange={(e) => setFormData({ ...formData, status: e.target.value })} aria-label="Status">
                    {ASSET_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              )}
              {!editingAsset && (
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                  <p className="text-sm text-blue-800">
                    <strong>Note:</strong> the QR code is generated automatically after saving. Print it, paste it on the
                    asset, then scan it with the mobile app to add the GPS location and short address.
                  </p>
                </div>
              )}
            </div>
            <div className="flex justify-end space-x-2 mt-6">
              <button onClick={closeModal} className="btn-secondary">Cancel</button>
              <button
                onClick={handleSubmit}
                disabled={createMutation.isPending || updateMutation.isPending || !formData.assetType}
                className="btn-primary disabled:opacity-50"
              >
                {(createMutation.isPending || updateMutation.isPending) ? 'Saving...' : (editingAsset ? 'Update Asset' : 'Create Asset')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QR View / Print Modal */}
      {qrAsset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
          <div className="bg-white rounded-xl shadow-xl p-6 w-full max-w-sm text-center">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-lg font-bold">Asset QR Code</h3>
              <button onClick={() => setQrAsset(null)} className="text-gray-400 hover:text-gray-600"><FiX size={22} /></button>
            </div>
            <p className="text-sm text-gray-600 mb-3">{qrAsset.name || qrAsset.assetType?.replace(/_/g, ' ')}</p>
            <div className="flex justify-center bg-white p-3 border rounded-lg inline-block mx-auto">
              <QRCodeCanvas id="asset-qr-canvas" value={qrPayloadFor(qrAsset)} size={220} level="M" includeMargin />
            </div>
            <p className="font-mono text-sm font-bold text-primary-700 mt-3">{qrAsset.qrCode?.code || `QR-${qrAsset.assetId}`}</p>
            <p className="text-xs text-gray-500 mt-1">{qrAsset.assetId}</p>
            <p className="text-xs text-gray-500 mt-2">
              Print → paste on asset → scan in mobile app → GIS tag (GPS + short address)
            </p>
            <div className="flex gap-2 mt-4">
              <button onClick={() => setQrAsset(null)} className="btn-secondary flex-1">Close</button>
              <button onClick={() => printQR(qrAsset)} className="btn-primary flex-1 flex items-center justify-center gap-2">
                <FiPrinter /> Print Label
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
