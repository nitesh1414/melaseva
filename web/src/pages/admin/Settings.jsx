import { useRef, useState } from 'react';
import { FiUploadCloud, FiCheck, FiImage, FiType, FiDroplet, FiRefreshCw, FiTrash2 } from 'react-icons/fi';
import toast from 'react-hot-toast';
import { useBranding } from '../../contexts/BrandingContext';
import PageHeader from '../../components/ui/PageHeader';
import api from '../../services/api';

/**
 * Branding settings: project name, logo and colour theme.
 *
 * Changes are optimistic — the app re-skins the moment you pick a theme, and
 * the save is confirmed behind you. The preview cards use the real palette so
 * what you see is what the dashboard becomes.
 */
export default function Settings() {
  const { branding, save, presets, logoUrl, reload } = useBranding();

  const [name, setName] = useState(branding.projectName || '');
  const [theme, setTheme] = useState(branding.theme);
  const [savingName, setSavingName] = useState(false);
  const [savingTheme, setSavingTheme] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef(null);

  const saveName = async () => {
    const trimmed = name.trim();
    if (!trimmed) { toast.error('Project name cannot be empty'); return; }
    if (trimmed === branding.projectName) { toast('That is already the name'); return; }
    setSavingName(true);
    try {
      await save({ projectName: trimmed });
      toast.success('Project name updated');
    } catch (e) {
      toast.error(e?.response?.data?.message || 'Could not save the name');
    } finally {
      setSavingName(false);
    }
  };

  const pickTheme = async (id) => {
    if (id === theme) return;
    const previous = theme;
    setTheme(id);
    setSavingTheme(true);
    try {
      await save({ theme: id });
      toast.success('Theme applied everywhere');
    } catch (e) {
      setTheme(previous);
      toast.error(e?.response?.data?.message || 'Could not change the theme');
    } finally {
      setSavingTheme(false);
    }
  };

  const uploadLogo = async (file) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { toast.error('Logo must be under 2 MB'); return; }
    if (!/\.(jpe?g|png|gif|svg|webp)$/i.test(file.name)) {
      toast.error('Use a PNG, JPG, SVG or WEBP file'); return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('logo', file);
      const res = await api.post('/masters/branding/logo', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const url = res.data?.data?.logoUrl;
      await save({ logoUrl: url });
      await reload();
      toast.success('Logo updated');
    } catch (e) {
      toast.error(e?.response?.data?.message || 'Upload failed');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const removeLogo = async () => {
    try {
      await save({ logoUrl: null });
      await reload();
      toast.success('Logo removed — the initials are used instead');
    } catch (e) {
      toast.error('Could not remove the logo');
    }
  };

  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Settings"
        subtitle="Brand the workspace — the name, logo and colour everyone sees."
        breadcrumb={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Settings' }]}
      />

      <div className="space-y-5">
        {/* ── Identity ─────────────────────────────────────────────── */}
        <section className="card card-pad animate-fade-up">
          <div className="flex items-center gap-2 mb-1">
            <FiType className="text-brand-600" size={16} />
            <h2 className="panel-title">Project identity</h2>
          </div>
          <p className="panel-sub mb-4">Shown in the sidebar, the login screen and the mobile app.</p>

          <label className="label" htmlFor="projectName">Project name</label>
          <div className="flex gap-2 max-w-lg">
            <input
              id="projectName"
              className="input"
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && saveName()}
              placeholder="Mela Seva"
            />
            <button
              className={`btn-primary flex-shrink-0 ${name.trim() === branding.projectName && !savingName ? 'opacity-60' : ''}`}
              onClick={saveName}
              disabled={savingName || !name.trim() || name.trim() === branding.projectName}
              title={name.trim() === branding.projectName ? 'No changes to save' : 'Save the project name'}
            >
              {savingName ? <FiRefreshCw className="animate-spin" size={15} /> : <FiCheck size={15} />}
              Save
            </button>
          </div>
          <p className="mt-1.5 text-[11px] text-ink-400">{name.length}/60 characters</p>
        </section>

        {/* ── Logo ─────────────────────────────────────────────────── */}
        <section className="card card-pad animate-fade-up" style={{ animationDelay: '60ms' }}>
          <div className="flex items-center gap-2 mb-1">
            <FiImage className="text-brand-600" size={16} />
            <h2 className="panel-title">Logo</h2>
          </div>
          <p className="panel-sub mb-4">
            Square images work best. PNG, JPG, SVG or WEBP up to 2 MB.
          </p>

          <div className="flex flex-wrap items-center gap-5">
            {/* Current logo / initials fallback */}
            <div className="w-24 h-24 rounded-2xl bg-slate-50 border border-dashed border-slate-200 grid place-items-center overflow-hidden flex-shrink-0">
              {logoUrl ? (
                <img src={logoUrl} alt="Current logo" className="w-full h-full object-contain p-2" />
              ) : (
                <span className="text-2xl font-bold text-brand-600">
                  {(branding.projectName || 'MS').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()}
                </span>
              )}
            </div>

            <div
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                uploadLogo(e.dataTransfer.files?.[0]);
              }}
              onClick={() => fileRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && fileRef.current?.click()}
              className={`flex-1 min-w-[240px] cursor-pointer rounded-xl border-2 border-dashed px-5 py-6 text-center transition-all duration-200 ${
                dragging
                  ? 'border-brand-500 bg-brand-50 scale-[1.01]'
                  : 'border-slate-200 hover:border-brand-300 hover:bg-slate-50'
              }`}
            >
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/svg+xml,image/webp,image/gif"
                className="hidden"
                onChange={(e) => uploadLogo(e.target.files?.[0])}
              />
              <FiUploadCloud size={22} className={`mx-auto ${dragging ? 'text-brand-600' : 'text-slate-400'}`} />
              <p className="mt-2 text-sm font-semibold text-ink-700">
                {uploading ? 'Uploading…' : 'Click or drop an image here'}
              </p>
              <p className="text-[11px] text-ink-400 mt-0.5">Replaces the current logo immediately</p>
            </div>

            {logoUrl && (
              <button className="btn-ghost text-rose-600 hover:bg-rose-50 self-start" onClick={removeLogo}>
                <FiTrash2 size={15} /> Remove
              </button>
            )}
          </div>
        </section>

        {/* ── Theme ────────────────────────────────────────────────── */}
        <section className="card card-pad animate-fade-up" style={{ animationDelay: '120ms' }}>
          <div className="flex items-center gap-2 mb-1">
            <FiDroplet className="text-brand-600" size={16} />
            <h2 className="panel-title">Colour theme</h2>
            {savingTheme && <FiRefreshCw size={13} className="animate-spin text-ink-400" />}
          </div>
          <p className="panel-sub mb-4">
            Applies instantly across the dashboard. Pick one and everything re-skins.
          </p>

          <div className="grid sm:grid-cols-2 gap-3">
            {presets.map((preset) => {
              const active = theme === preset.id;
              return (
                <button
                  key={preset.id}
                  onClick={() => pickTheme(preset.id)}
                  aria-pressed={active}
                  className={`relative text-left rounded-xl border-2 p-3.5 transition-all duration-200 ease-smooth ${
                    active
                      ? 'border-brand-500 bg-brand-50/40 shadow-card'
                      : 'border-slate-200 hover:border-slate-300 hover:shadow-card'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    {/* Swatch strip */}
                    <span className="flex -space-x-1.5">
                      {[preset.brand[300], preset.brand[500], preset.brand[600], preset.brand[800]].map((c) => (
                        <span
                          key={c}
                          className="w-6 h-6 rounded-full ring-2 ring-white"
                          style={{ backgroundColor: `rgb(${c})` }}
                        />
                      ))}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-ink-900 truncate">{preset.name}</span>
                      <span className="block text-[11px] text-ink-400 truncate">{preset.description}</span>
                    </span>
                    {active && (
                      <span className="ml-auto grid place-items-center w-5 h-5 rounded-full bg-brand-600 text-white flex-shrink-0">
                        <FiCheck size={12} />
                      </span>
                    )}
                  </div>

                  {/* Miniature dashboard preview in this palette */}
                  <div className="mt-3 flex gap-1.5" aria-hidden>
                    <span className="h-9 flex-1 rounded-md" style={{ backgroundColor: `rgb(${preset.brand[600]})` }} />
                    <span className="h-9 flex-[2] rounded-md bg-slate-100" />
                    <span className="h-9 w-6 rounded-md" style={{ backgroundColor: `rgb(${preset.brand[100]})` }} />
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
