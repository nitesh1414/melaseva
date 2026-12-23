import { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  FiPlus, FiSearch, FiMapPin, FiCrosshair, FiBox, FiRefreshCw, FiAlertTriangle, FiCheck,
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Modal, CardSkeleton, EmptyState } from '../components/ui';

function getPosition() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve({ error: 'unsupported' });
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy }),
      (err) => resolve({ error: err?.code === 1 ? 'denied' : 'failed' }),
      { enableHighAccuracy: true, timeout: 10_000 }
    );
  });
}

/** Surveyor queue: asset list + Add asset + GIS tag — the three surveyor flows. */
export default function AssetsScreen() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [tagTarget, setTagTarget] = useState(null);

  const { data, isLoading, isError, refetch, isRefetching } = useQuery({
    queryKey: ['assets'],
    queryFn: () => api.get('/assets', { params: { limit: 100 } }).then((r) => r.data),
  });

  const all = data?.data || [];
  const assets = search
    ? all.filter((a) =>
        [a.name, a.assetId, a.assetNumber, a.assetType].some((v) =>
          String(v || '').toLowerCase().includes(search.toLowerCase())
        )
      )
    : all;

  const refresh = () => {
    refetch();
    queryClient.invalidateQueries({ queryKey: ['assets'] });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between animate-fade-up">
        <div>
          <h1 className="text-lg font-extrabold text-navy-900">Assets</h1>
          <p className="text-xs text-slate-500">{all.length} tagged in this event</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={refresh}
            aria-label="Refresh assets"
            className="rounded-xl bg-white p-2.5 text-navy-700 shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500"
          >
            <FiRefreshCw size={16} className={isRefetching ? 'animate-spin' : ''} aria-hidden="true" />
          </button>
          <button onClick={() => setShowAdd(true)} className="btn-primary px-3.5 py-2.5">
            <FiPlus size={17} aria-hidden="true" /> Add
          </button>
        </div>
      </div>

      <label className="relative block animate-fade-up" style={{ animationDelay: '40ms' }}>
        <FiSearch
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
          size={16}
          aria-hidden="true"
        />
        <input
          className="field pl-10"
          placeholder="Search name, ID or type…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search assets"
        />
      </label>

      {isLoading ? (
        <div className="space-y-3">
          <CardSkeleton rows={2} />
          <CardSkeleton rows={2} />
        </div>
      ) : isError ? (
        <EmptyState
          icon={FiAlertTriangle}
          title="Couldn't load assets"
          action={<button onClick={refresh} className="btn-ghost">Retry</button>}
        />
      ) : assets.length === 0 ? (
        <EmptyState
          icon={FiBox}
          title={search ? 'No matches' : 'No assets yet'}
          hint={search ? 'Try a different name or ID.' : 'Add the first asset — its QR is generated for you.'}
          action={
            !search && (
              <button onClick={() => setShowAdd(true)} className="btn-primary">
                <FiPlus size={16} aria-hidden="true" /> Add asset
              </button>
            )
          }
        />
      ) : (
        <ul className="stagger space-y-3">
          {assets.map((a) => (
            <li key={a._id} className="card p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-800">{a.name}</p>
                  <p className="mt-0.5 font-mono text-xs font-semibold text-navy-500">
                    {a.assetId || a.assetNumber}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-navy-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-navy-600">
                  {String(a.assetType || '').replace(/_/g, ' ')}
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-50 pt-3">
                <p className="flex min-w-0 items-center gap-1.5 truncate text-xs text-slate-400">
                  <FiMapPin size={13} className="shrink-0" aria-hidden="true" />
                  {a.location?.coordinates
                    ? `${a.location.coordinates[1].toFixed(5)}, ${a.location.coordinates[0].toFixed(5)}`
                    : 'Not GIS-tagged yet'}
                </p>
                <button
                  onClick={() => setTagTarget(a)}
                  className="flex shrink-0 items-center gap-1.5 rounded-lg bg-navy-50 px-3 py-1.5 text-xs font-bold text-navy-700 transition hover:bg-navy-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500"
                >
                  <FiCrosshair size={13} aria-hidden="true" />
                  {a.location?.coordinates ? 'Re-tag' : 'GIS tag'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <AddAssetModal open={showAdd} onClose={() => setShowAdd(false)} onDone={refresh} />
      <GisTagModal asset={tagTarget} onClose={() => setTagTarget(null)} onDone={refresh} user={user} />
    </div>
  );
}

function AddAssetModal({ open, onClose, onDone }) {
  const [name, setName] = useState('');
  const [assetType, setAssetType] = useState('');
  const [assetNumber, setAssetNumber] = useState('');
  const [description, setDescription] = useState('');
  const [geo, setGeo] = useState(null);
  const [busy, setBusy] = useState(false);

  const types = useQuery({
    queryKey: ['master-entries', 'ASSET_TYPE'],
    queryFn: () => api.get('/masters/public/entries', { params: { type: 'ASSET_TYPE' } }).then((r) => r.data),
    enabled: open,
  });

  useEffect(() => {
    if (open) {
      setName(''); setAssetType(''); setAssetNumber(''); setDescription(''); setGeo(null); setBusy(false);
    }
  }, [open]);

  const captureGps = async () => {
    const g = await getPosition();
    if (g.error) {
      toast.error(g.error === 'denied' ? 'Location permission is blocked — allow it and retry.' : 'Could not get GPS — try again outdoors.');
      return;
    }
    setGeo(g);
    toast.success('Location captured 📍');
  };

  const submit = async () => {
    if (!name.trim()) return toast.error('Asset name is required');
    if (!assetType) return toast.error('Pick an asset type');
    setBusy(true);
    try {
      const res = await api.post('/assets', {
        name: name.trim(),
        assetType,
        assetNumber: assetNumber.trim() || undefined,
        description: description.trim() || undefined,
        latitude: geo?.latitude,
        longitude: geo?.longitude,
        gpsAccuracy: geo?.accuracy || undefined,
      });
      const qr = res.data?.qrCode;
      toast.success(
        qr ? `Asset added ✅ — QR ${qr.code} generated` : 'Asset added ✅',
        { duration: 5000 }
      );
      onDone?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to add asset');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={busy ? () => {} : onClose}
      title="Add asset"
      footer={
        <div className="flex gap-3">
          <button onClick={onClose} disabled={busy} className="btn-ghost flex-1">Cancel</button>
          <button onClick={submit} disabled={busy} className="btn-primary flex-[2]">
            {busy ? 'Saving…' : 'Add asset'}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <label className="block">
          <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">
            Name <span className="text-red-500">*</span>
          </span>
          <input className="field" placeholder="e.g. Light Pole #42" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
        </label>

        <label className="block">
          <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">
            Type <span className="text-red-500">*</span>
          </span>
          <select className="field" value={assetType} onChange={(e) => setAssetType(e.target.value)} required>
            <option value="">Choose type…</option>
            {(types.data?.data || []).map((t) => (
              <option key={t._id || t.name} value={t.name}>
                {String(t.name || '').replace(/_/g, ' ')}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">
            Asset number <span className="normal-case text-slate-400">(optional — auto-generated)</span>
          </span>
          <input className="field" placeholder="Leave blank to auto-generate" value={assetNumber} onChange={(e) => setAssetNumber(e.target.value)} />
        </label>

        <label className="block">
          <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">
            Description <span className="normal-case text-slate-400">(optional)</span>
          </span>
          <textarea className="field min-h-[70px] resize-none" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} />
        </label>

        <button
          onClick={captureGps}
          type="button"
          className={`flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-3 text-sm font-bold transition ${
            geo
              ? 'border-green-300 bg-green-50 text-green-700'
              : 'border-slate-300 text-slate-500 hover:border-navy-400 hover:text-navy-600'
          }`}
        >
          {geo ? <FiCheck size={16} aria-hidden="true" /> : <FiCrosshair size={16} aria-hidden="true" />}
          {geo
            ? `${geo.latitude.toFixed(5)}, ${geo.longitude.toFixed(5)} ±${Math.round(geo.accuracy)}m`
            : 'Capture current location'}
        </button>
      </div>
    </Modal>
  );
}

function GisTagModal({ asset, onClose, onDone, user }) {
  const [address, setAddress] = useState('');
  const [geo, setGeo] = useState(null);
  const [busy, setBusy] = useState(false);
  const open = !!asset;

  useEffect(() => {
    if (open) {
      setAddress('');
      setGeo(null);
      setBusy(false);
      if (asset?.address?.text) setAddress(asset.address.text);
    }
  }, [open, asset]);

  const captureGps = async () => {
    const g = await getPosition();
    if (g.error) {
      toast.error(g.error === 'denied' ? 'Location permission is blocked — allow it and retry.' : 'Could not get GPS — try again outdoors.');
      return;
    }
    setGeo(g);
    toast.success('Location captured 📍');
  };

  const submit = async () => {
    if (!geo) return toast.error('Capture the location first');
    if (!address.trim()) return toast.error('Add a short address so the map reads well');
    setBusy(true);
    try {
      await api.put(`/assets/${asset._id}/gis-tag`, {
        latitude: geo.latitude,
        longitude: geo.longitude,
        gpsAccuracy: geo.accuracy || undefined,
        address: { text: address.trim() },
      });
      toast.success('GIS tag saved ✅');
      onDone?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save GIS tag');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={busy ? () => {} : onClose}
      title={`GIS tag · ${asset?.name || ''}`}
      footer={
        <div className="flex gap-3">
          <button onClick={onClose} disabled={busy} className="btn-ghost flex-1">Cancel</button>
          <button onClick={submit} disabled={busy} className="btn-primary flex-[2]">
            {busy ? 'Saving…' : 'Save tag'}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <button
          onClick={captureGps}
          type="button"
          className={`flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-5 text-sm font-bold transition ${
            geo
              ? 'border-green-300 bg-green-50 text-green-700'
              : 'border-slate-300 text-slate-500 hover:border-navy-400 hover:text-navy-600'
          }`}
        >
          {geo ? <FiCheck size={16} aria-hidden="true" /> : <FiCrosshair size={16} aria-hidden="true" />}
          {geo
            ? `${geo.latitude.toFixed(5)}, ${geo.longitude.toFixed(5)} ±${Math.round(geo.accuracy)}m`
            : 'Capture where this asset stands'}
        </button>

        <label className="block">
          <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">
            Short address <span className="text-red-500">*</span>
          </span>
          <input
            className="field"
            placeholder="e.g. Gate 3, near first-aid tent"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            maxLength={160}
          />
        </label>

        <p className="rounded-xl bg-navy-50 px-3.5 py-2.5 text-xs text-navy-700">
          Stand next to the asset — the tag drives the map, QR lookup and distance-to-site checks.
          {user ? '' : ''}
        </p>
      </div>
    </Modal>
  );
}
