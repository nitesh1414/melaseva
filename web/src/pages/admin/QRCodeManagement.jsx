import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { QRCodeCanvas } from 'qrcode.react';
import { qrCodeAPI } from '../../services/api';
import { useAuthStore } from '../../contexts/AuthContext';
import toast from 'react-hot-toast';
import { FiTrash2, FiX, FiPrinter, FiEye, FiInfo } from 'react-icons/fi';
import DataTable from '../../components/DataTable';

/**
 * QR Code Management — list of every QR code with the asset it is bound to.
 *
 * QR codes are generated AUTOMATICALLY when an asset is created and are
 * deleted AUTOMATICALLY when that asset is deleted. There is no manual
 * "Generate QR" or "Bind QR" step. From here you can view / reprint a label
 * or delete a QR code on its own.
 */
export default function QRCodeManagement() {
  const user = useAuthStore((state) => state.user);
  const eventId = user?.event?._id || user?.event;
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState({ page: 1, limit: 20, search: '' });
  const [viewQR, setViewQR] = useState(null);     // QR being viewed / printed
  const [deleteQR, setDeleteQR] = useState(null); // QR pending delete confirmation

  const { data, isLoading } = useQuery({
    queryKey: ['qrCodes', eventId, filters],
    queryFn: () => qrCodeAPI.list({ event: eventId, ...filters }).then(res => res.data),
  });

  // Diagnostics: runs the same self-heal and reports counts + the last error.
  // A warning banner is shown ONLY when something is actually wrong, so a
  // broken environment (e.g. a DB index rejecting QR inserts) is visible
  // instead of silently showing an empty list.
  const { data: health } = useQuery({
    queryKey: ['qrHealth'],
    queryFn: () => qrCodeAPI.health().then(res => res.data.data),
    staleTime: 15000,
  });
  const qrProblem = health && (health.assetsMissingLink > 0 || health.lastError || health.syncError);

  const deleteMutation = useMutation({
    mutationFn: (id) => qrCodeAPI.delete(id),
    onSuccess: () => {
      toast.success('QR code deleted');
      setDeleteQR(null);
      queryClient.invalidateQueries(['qrCodes']);
      queryClient.invalidateQueries(['assets']);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to delete QR code'),
  });

  const qrCodes = data?.data || [];
  const pagination = data?.pagination;

  // Same payload the asset QR carries, so a reprinted label scans identically
  const qrPayloadFor = (qr) => JSON.stringify({
    code: qr.code,
    assetId: qr.asset?.assetId,
    id: qr.asset?._id,
    type: 'ASSET',
    url: qr.url || `${window.location.origin}/asset/${qr.code}`,
  });

  const printQR = (qr) => {
    const canvas = document.getElementById('qr-mgmt-canvas');
    if (!canvas) { toast.error('Open the QR view first'); return; }
    const imgSrc = canvas.toDataURL('image/png');
    const asset = qr.asset || {};
    const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const win = window.open('', '_blank');
    win.document.write(`<!DOCTYPE html><html><head><title>QR Label — ${esc(qr.code)}</title>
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
        <div class="sub">${esc(qr.event?.name || '')}</div>
        <img src="${imgSrc}" alt="QR" />
        <div class="code">${esc(asset.assetId || qr.code)}</div>
        <div class="sub"><strong>${esc(asset.name || asset.assetType?.replace(/_/g, ' ') || '')}</strong></div>
        ${qr.poleNumber ? `<div class="sub">Pole/Ref: ${esc(qr.poleNumber)}</div>` : ''}
        <div class="scan">Scan with Mela Seva app to GIS-tag · Any camera opens asset page</div>
      </div>
      </body></html>`);
    win.document.close();
  };

  const columns = [
    {
      header: 'QR',
      sortable: false,
      filterable: false,
      cell: (row) => (
        <button
          onClick={() => setViewQR(row)}
          className="block bg-white p-1 border border-gray-200 rounded hover:border-primary-400 hover:shadow-sm transition"
          title="View / print this QR"
        >
          <QRCodeCanvas value={qrPayloadFor(row)} size={56} level="M" />
        </button>
      ),
    },
    {
      header: 'QR Code',
      accessorKey: 'code',
      cell: (row) => (
        <button onClick={() => setViewQR(row)} className="font-mono text-xs font-semibold text-primary-700 hover:underline text-left">
          {row.code}
        </button>
      ),
    },
    {
      header: 'Bound Asset',
      accessorKey: 'asset.name',
      exportValue: (row) => row.asset?.name || '',
      cell: (row) => row.asset ? (
        <div>
          <p className="font-medium text-gray-800">{row.asset.name || row.asset.assetType?.replace(/_/g, ' ')}</p>
          <p className="text-xs text-gray-500 font-mono">{row.asset.assetId}</p>
          {row.asset.isDeleted && <p className="text-xs text-red-500">Asset deleted</p>}
        </div>
      ) : <span className="text-gray-400 text-sm">Not bound</span>,
    },
    {
      header: 'Asset Type',
      accessorKey: 'asset.assetType',
      exportValue: (row) => row.asset?.assetType || '',
      cell: (row) => row.asset?.assetType
        ? <span className="text-xs bg-gray-100 text-gray-700 px-2 py-1 rounded">{row.asset.assetType.replace(/_/g, ' ')}</span>
        : <span className="text-gray-400">—</span>,
    },
    {
      header: 'Event',
      accessorKey: 'event.name',
      cell: (row) => <span className="text-sm text-gray-600">{row.event?.name || '—'}</span>,
    },
    {
      header: 'Pole / Ref',
      accessorKey: 'poleNumber',
      cell: (row) => <span className="text-sm text-gray-600">{row.poleNumber || '—'}</span>,
    },
    {
      header: 'Status',
      accessorKey: 'status',
      cell: (row) => (
        <span className={`text-xs px-2 py-1 rounded-full font-medium ${row.status === 'ACTIVE' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
          {row.status}
        </span>
      ),
    },
    {
      header: 'Created',
      accessorKey: 'createdAt',
      cell: (row) => <span className="text-sm text-gray-500">{row.createdAt ? new Date(row.createdAt).toLocaleDateString() : '—'}</span>,
    },
    {
      header: 'Actions',
      sortable: false,
      filterable: false,
      cell: (row) => (
        <div className="flex items-center gap-2">
          <button
            onClick={() => setViewQR(row)}
            className="p-1.5 text-blue-600 hover:bg-blue-50 rounded"
            title="View / print QR"
          >
            <FiEye size={16} />
          </button>
          <button
            onClick={() => setDeleteQR(row)}
            className="p-1.5 text-red-600 hover:bg-red-50 rounded"
            title="Delete QR code"
          >
            <FiTrash2 size={16} />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-bold text-gray-800">QR Codes</h2>
        <p className="text-sm text-gray-500 mt-1">Every QR code with the asset it is bound to</p>
      </div>

      <div className="flex items-start gap-3 bg-blue-50 border border-blue-100 rounded-lg p-3">
        <FiInfo className="text-blue-500 mt-0.5 flex-shrink-0" size={18} />
        <p className="text-sm text-blue-800">
          QR codes are generated <strong>automatically when an asset is created</strong> and are
          <strong> deleted automatically when that asset is deleted</strong>. To add a QR, create an asset
          in the Assets page — then print its label from there or from this list.
        </p>
      </div>

      {qrProblem && (
        <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-lg p-3">
          <FiInfo className="text-amber-500 mt-0.5 flex-shrink-0" size={18} />
          <div className="text-sm text-amber-800">
            <p className="font-semibold">QR self-check found a problem</p>
            {health.assetsMissingLink > 0 && (
              <p>{health.assetsMissingLink} asset(s) have no QR link yet — they are repaired automatically on each visit to this page.</p>
            )}
            {(health.lastError || health.syncError) && (
              <p className="mt-1">
                Last error: <span className="font-mono text-xs">{health.syncError || `${health.lastError.context}: ${health.lastError.message}`}</span>
              </p>
            )}
            <p className="mt-1 text-xs text-amber-700">If this persists, check the backend logs and that the server is running the latest code (restart it after pulling).</p>
          </div>
        </div>
      )}

      <DataTable
        columns={columns}
        data={qrCodes}
        isLoading={isLoading}
        pagination={pagination}
        onPaginationChange={({ page, limit }) => setFilters({ ...filters, page, limit })}
        onSearch={(value) => setFilters({ ...filters, search: value, page: 1 })}
        title="QR Codes"
        emptyMessage="No QR codes yet. Create an asset and its QR code is generated automatically."
      />

      {/* View / Print QR Modal */}
      {viewQR && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
          <div className="bg-white rounded-xl shadow-xl p-6 w-full max-w-sm text-center">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-lg font-bold">QR Code</h3>
              <button onClick={() => setViewQR(null)} className="text-gray-400 hover:text-gray-600"><FiX size={22} /></button>
            </div>
            <p className="text-sm text-gray-600 mb-3">
              {viewQR.asset?.name || viewQR.asset?.assetType?.replace(/_/g, ' ') || 'Unbound QR'}
            </p>
            <div className="flex justify-center bg-white p-3 border rounded-lg inline-block mx-auto">
              <QRCodeCanvas id="qr-mgmt-canvas" value={qrPayloadFor(viewQR)} size={220} level="M" includeMargin />
            </div>
            <p className="font-mono text-sm font-bold text-primary-700 mt-3">{viewQR.code}</p>
            {viewQR.asset?.assetId && <p className="text-xs text-gray-500 mt-1">{viewQR.asset.assetId}</p>}
            <p className="text-xs text-gray-500 mt-2">
              Print → paste on asset → scan in mobile app → GIS tag (GPS + short address)
            </p>
            <div className="flex gap-2 mt-4">
              <button onClick={() => setViewQR(null)} className="btn-secondary flex-1">Close</button>
              <button onClick={() => printQR(viewQR)} className="btn-primary flex-1 flex items-center justify-center gap-2">
                <FiPrinter /> Print Label
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteQR && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
          <div className="bg-white rounded-xl shadow-xl p-6 w-full max-w-md">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-bold text-gray-800">Delete QR Code</h3>
              <button onClick={() => setDeleteQR(null)} className="text-gray-400 hover:text-gray-600"><FiX size={22} /></button>
            </div>
            <p className="text-sm text-gray-600">
              Delete <span className="font-mono font-semibold text-primary-700">{deleteQR.code}</span>
              {deleteQR.asset ? <> bound to <strong>{deleteQR.asset.name || deleteQR.asset.assetId}</strong></> : null}?
            </p>
            <p className="text-sm text-gray-500 mt-2">
              The asset itself is kept, but its QR link is removed and scanning this code will no longer
              work. To remove both, delete the asset instead — its QR is deleted automatically.
            </p>
            <div className="flex gap-2 mt-5">
              <button onClick={() => setDeleteQR(null)} className="btn-secondary flex-1">Cancel</button>
              <button
                onClick={() => deleteMutation.mutate(deleteQR._id)}
                disabled={deleteMutation.isPending}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white font-medium py-2 px-4 rounded-lg disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <FiTrash2 /> {deleteMutation.isPending ? 'Deleting...' : 'Delete QR'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
