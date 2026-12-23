import { useState, useMemo, useRef, useEffect } from 'react';
import * as XLSX from 'xlsx';
import {
  FiSearch, FiChevronUp, FiChevronDown, FiDownload, FiChevronLeft, FiChevronRight,
  FiChevronsLeft, FiChevronsRight, FiArrowUp, FiColumns, FiPrinter, FiFilter, FiX,
} from 'react-icons/fi';

/**
 * Full-featured DataTable.
 *
 * Client-side mode (default): global search, per-column filters, sorting,
 * pagination with page-size selector, column visibility, CSV / Excel / print
 * export, "showing X–Y of Z" info — all handled internally.
 *
 * Server-side mode: pass `pagination` + `onPaginationChange` (+ optional
 * `onSearch` / `onSort`) and the table renders the current page as-is while
 * delegating search/sort/page changes to the parent.
 *
 * Column shape:
 *   { header, accessorKey?, cell?(row), sortable?, filterable?, exportValue?(row), hidden? }
 */
export default function DataTable({
  columns,
  data = [],
  isLoading = false,
  pagination = null,
  onPaginationChange,
  onSort,
  onSearch,
  onExport,
  enableSearch = true,
  enablePagination = true,
  enableSorting = true,
  enableExport = true,
  enableColumnFilters = true,
  enableColumnVisibility = true,
  pageSizeOptions = [10, 20, 50, 100],
  defaultPageSize = 20,
  emptyMessage = 'No data found',
  searchPlaceholder = 'Search all columns...',
  className = '',
  title = '',
}) {
  const serverSide = !!pagination;
  const [searchQuery, setSearchQuery] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const [columnFilters, setColumnFilters] = useState({});
  const [showColumnFilters, setShowColumnFilters] = useState(false);
  const [showVisibilityMenu, setShowVisibilityMenu] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [hiddenCols, setHiddenCols] = useState(() => new Set());
  const searchDebounce = useRef(null);
  const menusRef = useRef(null);

  // Close dropdowns on outside click
  useEffect(() => {
    const onClick = (e) => {
      if (menusRef.current && !menusRef.current.contains(e.target)) {
        setShowVisibilityMenu(false);
        setShowExportMenu(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const visibleColumns = useMemo(
    () => columns.filter((c, i) => !hiddenCols.has(c.accessorKey || c.header || i)),
    [columns, hiddenCols]
  );

  const colId = (col, idx) => col.accessorKey || col.header || idx;

  // Raw cell value used for search / sort / export
  const getRawValue = (row, col) => {
    if (col.exportValue) return col.exportValue(row);
    if (!col.accessorKey) return '';
    const v = col.accessorKey.split('.').reduce((o, k) => (o == null ? o : o[k]), row);
    if (v == null) return '';
    if (typeof v === 'object') return v.name || v.text || v.code || '';
    return v;
  };

  // ── Client-side processing ─────────────────────────────
  const processedData = useMemo(() => {
    if (serverSide) return data;
    let rows = [...data];

    // Global search across all columns
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      rows = rows.filter(row =>
        columns.some(col => String(getRawValue(row, col)).toLowerCase().includes(q))
      );
    }

    // Per-column filters
    Object.entries(columnFilters).forEach(([key, val]) => {
      if (!val || !val.trim()) return;
      const col = columns.find((c, i) => String(colId(c, i)) === key);
      if (!col) return;
      const q = val.trim().toLowerCase();
      rows = rows.filter(row => String(getRawValue(row, col)).toLowerCase().includes(q));
    });

    // Sorting
    if (sortConfig.key) {
      const col = columns.find((c, i) => String(colId(c, i)) === String(sortConfig.key));
      if (col) {
        rows.sort((a, b) => {
          const av = getRawValue(a, col);
          const bv = getRawValue(b, col);
          const an = parseFloat(av); const bn = parseFloat(bv);
          let cmp;
          if (!Number.isNaN(an) && !Number.isNaN(bn) && String(av).trim() !== '' && String(bv).trim() !== '') {
            cmp = an - bn;
          } else {
            cmp = String(av).localeCompare(String(bv), undefined, { sensitivity: 'base', numeric: true });
          }
          return sortConfig.direction === 'asc' ? cmp : -cmp;
        });
      }
    }
    return rows;
  }, [data, searchQuery, columnFilters, sortConfig, columns, serverSide]);

  const totalRows = serverSide ? (pagination?.total ?? data.length) : processedData.length;
  const totalPages = serverSide ? (pagination?.pages || 1) : Math.max(1, Math.ceil(processedData.length / pageSize));
  const activePage = serverSide ? (pagination?.page || 1) : Math.min(currentPage, totalPages);

  const pageRows = useMemo(() => {
    if (serverSide || !enablePagination) return processedData;
    const start = (activePage - 1) * pageSize;
    return processedData.slice(start, start + pageSize);
  }, [processedData, activePage, pageSize, serverSide, enablePagination]);

  // Reset to page 1 when client-side filters change
  useEffect(() => {
    if (!serverSide) setCurrentPage(1);
  }, [searchQuery, columnFilters, serverSide]);

  // ── Handlers ───────────────────────────────────────────
  const handleSearch = (value) => {
    setSearchQuery(value);
    setCurrentPage(1);
    if (onSearch) {
      clearTimeout(searchDebounce.current);
      searchDebounce.current = setTimeout(() => onSearch(value), serverSide ? 400 : 0);
    }
  };

  const handleSort = (col, idx) => {
    if (!enableSorting || col.sortable === false) return;
    const key = colId(col, idx);
    let direction = 'asc';
    if (String(sortConfig.key) === String(key) && sortConfig.direction === 'asc') direction = 'desc';
    setSortConfig({ key, direction });
    if (serverSide && onSort) onSort(key, direction);
  };

  const handlePageChange = (page) => {
    const p = Math.min(Math.max(1, page), totalPages);
    setCurrentPage(p);
    if (serverSide && onPaginationChange) onPaginationChange({ page: p, limit: pageSize });
  };

  const handlePageSizeChange = (size) => {
    setPageSize(size);
    setCurrentPage(1);
    if (serverSide && onPaginationChange) onPaginationChange({ page: 1, limit: size });
  };

  const toggleColumn = (id) => {
    setHiddenCols(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  // ── Export helpers ─────────────────────────────────────
  const exportColumns = visibleColumns.filter(c => c.accessorKey || c.exportValue);
  const buildExportRows = () =>
    (serverSide ? data : processedData).map(row => {
      const obj = {};
      exportColumns.forEach(col => { obj[col.header] = getRawValue(row, col); });
      return obj;
    });

  const exportCSV = () => {
    if (onExport) { onExport('csv'); return; }
    const rows = buildExportRows();
    const headers = exportColumns.map(c => c.header);
    const csv = [
      headers.map(h => `"${String(h).replace(/"/g, '""')}"`).join(','),
      ...rows.map(r => headers.map(h => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(',')),
    ].join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${title || 'export'}-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const exportExcel = () => {
    if (onExport) { onExport('excel'); return; }
    const ws = XLSX.utils.json_to_sheet(buildExportRows());
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, (title || 'Data').substring(0, 31));
    XLSX.writeFile(wb, `${title || 'export'}-${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const exportPrint = () => {
    if (onExport) { onExport('print'); return; }
    const rows = buildExportRows();
    const headers = exportColumns.map(c => c.header);
    const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const win = window.open('', '_blank');
    win.document.write(`<!DOCTYPE html><html><head><title>${esc(title || 'Data Export')}</title>
      <style>
        body{font-family:Arial,sans-serif;padding:20px}
        h2{margin:0 0 12px}
        table{border-collapse:collapse;width:100%;font-size:12px}
        th,td{border:1px solid #ccc;padding:6px 8px;text-align:left}
        th{background:#f1f5f9}
        @media print{.no-print{display:none}}
      </style></head><body>
      <button class="no-print" onclick="window.print()" style="padding:8px 24px;margin-bottom:12px;cursor:pointer">Print</button>
      <h2>${esc(title || 'Data Export')}</h2>
      <p style="font-size:11px;color:#666">Generated ${new Date().toLocaleString()} · ${rows.length} records</p>
      <table><thead><tr>${headers.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r => `<tr>${headers.map(h => `<td>${esc(r[h])}</td>`).join('')}</tr>`).join('')}</tbody></table>
      </body></html>`);
    win.document.close();
  };

  const getSortIcon = (col, idx) => {
    if (!enableSorting || col.sortable === false || (!col.accessorKey && !col.exportValue)) return null;
    const key = colId(col, idx);
    if (String(sortConfig.key) !== String(key)) return <FiArrowUp className="inline text-gray-300" size={13} />;
    return sortConfig.direction === 'asc'
      ? <FiChevronUp className="inline text-primary-600" size={14} />
      : <FiChevronDown className="inline text-primary-600" size={14} />;
  };

  const rangeStart = totalRows === 0 ? 0 : (activePage - 1) * (serverSide ? (pagination?.limit || pageSize) : pageSize) + 1;
  const rangeEnd = serverSide
    ? Math.min(totalRows, rangeStart + data.length - 1)
    : Math.min(totalRows, activePage * pageSize);

  const activeFilterCount = Object.values(columnFilters).filter(v => v && v.trim()).length;

  return (
    <div className={`card overflow-hidden ${className}`}>
      {/* Toolbar */}
      {(enableSearch || enableExport || enableColumnFilters || enableColumnVisibility) && (
        <div className="px-4 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
          {enableSearch ? (
            <div className="relative flex-1 max-w-md w-full">
              <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
              <input
                type="text"
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder || 'Search all columns'}
                value={searchQuery}
                onChange={(e) => handleSearch(e.target.value)}
                className="w-full pl-10 pr-8 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm
                           placeholder:text-slate-400 transition-all focus:bg-white focus:outline-none
                           focus:ring-4 focus:ring-brand-500/10 focus:border-brand-500"
              />
              {searchQuery && (
                <button type="button" onClick={() => handleSearch('')} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                  <FiX size={16} />
                </button>
              )}
            </div>
          ) : <div />}

          <div className="flex items-center gap-2 relative" ref={menusRef}>
            {enableColumnFilters && !serverSide && (
              <button
                onClick={() => setShowColumnFilters(v => !v)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg border text-sm transition-colors ${
                  showColumnFilters || activeFilterCount
                    ? 'bg-brand-50 border-brand-200 text-brand-700'
                    : 'border-slate-200 text-ink-500 hover:bg-slate-50 hover:border-slate-300'
                }`}
                title="Column filters"
              >
                <FiFilter size={15} />
                <span className="hidden sm:inline">Filters</span>
                {activeFilterCount > 0 && (
                  <span className="bg-primary-600 text-white text-xs rounded-full px-1.5">{activeFilterCount}</span>
                )}
              </button>
            )}

            {enableColumnVisibility && (
              <div className="relative">
                <button
                  onClick={() => { setShowVisibilityMenu(v => !v); setShowExportMenu(false); }}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-sm text-ink-500
                             hover:bg-slate-50 hover:border-slate-300 transition-colors"
                  title="Show / hide columns"
                >
                  <FiColumns size={15} />
                  <span className="hidden sm:inline">Columns</span>
                </button>
                {showVisibilityMenu && (
                  <div className="absolute right-0 mt-1.5 w-52 bg-white border border-slate-200 rounded-xl shadow-card-hover z-30 py-1 max-h-72 overflow-y-auto animate-scale-in origin-top-right">
                    {columns.map((col, idx) => {
                      const id = colId(col, idx);
                      return (
                        <label key={id} className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-brand-50/50 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={!hiddenCols.has(id)}
                            onChange={() => toggleColumn(id)}
                            className="rounded text-primary-600"
                          />
                          {col.header}
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {enableExport && (
              <div className="relative">
                <button
                  onClick={() => { setShowExportMenu(v => !v); setShowVisibilityMenu(false); }}
                  className="flex items-center gap-1.5 px-3 py-2 bg-green-700 text-white rounded-lg hover:bg-green-800 text-sm transition-colors"
                >
                  <FiDownload size={15} />
                  <span className="hidden sm:inline">Export</span>
                </button>
                {showExportMenu && (
                  <div className="absolute right-0 mt-1.5 w-44 bg-white border border-slate-200 rounded-xl shadow-card-hover z-30 py-1 animate-scale-in origin-top-right">
                    <button onClick={() => { exportCSV(); setShowExportMenu(false); }} className="w-full text-left px-3 py-2 text-sm hover:bg-brand-50/50 flex items-center gap-2">
                      <FiDownload size={14} className="text-gray-400" /> CSV
                    </button>
                    <button onClick={() => { exportExcel(); setShowExportMenu(false); }} className="w-full text-left px-3 py-2 text-sm hover:bg-brand-50/50 flex items-center gap-2">
                      <FiDownload size={14} className="text-green-600" /> Excel (.xlsx)
                    </button>
                    <button onClick={() => { exportPrint(); setShowExportMenu(false); }} className="w-full text-left px-3 py-2 text-sm hover:bg-brand-50/50 flex items-center gap-2">
                      <FiPrinter size={14} className="text-gray-400" /> Print
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="min-w-full">
          <thead>
            <tr>
              {visibleColumns.map((column, idx) => (
                <th
                  key={colId(column, idx)}
                  className={`px-4 py-3 text-left text-[11px] font-semibold text-ink-500 uppercase tracking-[0.06em]
                              whitespace-nowrap bg-slate-50/70 border-b border-slate-100 ${
                    enableSorting && column.sortable !== false && (column.accessorKey || column.exportValue)
                      ? 'cursor-pointer hover:text-ink-900 select-none transition-colors' : ''
                  }`}
                  onClick={() => handleSort(column, columns.indexOf(column))}
                >
                  <div className="flex items-center gap-1">
                    <span>{column.header}</span>
                    {getSortIcon(column, columns.indexOf(column))}
                  </div>
                </th>
              ))}
            </tr>
            {showColumnFilters && !serverSide && (
              <tr className="bg-slate-50/50 border-t border-slate-100">
                {visibleColumns.map((column, idx) => {
                  const id = String(colId(column, columns.indexOf(column)));
                  const filterable = column.filterable !== false && (column.accessorKey || column.exportValue);
                  return (
                    <th key={id} className="px-2 py-2">
                      {filterable ? (
                        <input
                          type="text"
                          value={columnFilters[id] || ''}
                          onChange={(e) => setColumnFilters(prev => ({ ...prev, [id]: e.target.value }))}
                          placeholder={`Filter ${column.header}...`}
                          className="w-full min-w-[90px] px-2 py-1 text-xs font-normal normal-case border border-slate-200 rounded-lg-lg focus:ring-2 focus:ring-brand-500/30"
                        />
                      ) : null}
                    </th>
                  );
                })}
              </tr>
            )}
          </thead>
          <tbody className="bg-white divide-y divide-slate-100">
            {isLoading ? (
              <tr>
                <td colSpan={visibleColumns.length} className="px-4 py-12 text-center">
                  <div className="flex flex-col items-center gap-2">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
                    <p className="text-gray-500">Loading...</p>
                  </div>
                </td>
              </tr>
            ) : pageRows.length === 0 ? (
              <tr>
                <td colSpan={visibleColumns.length} className="px-4 py-12 text-center text-gray-500">
                  {emptyMessage}
                  {(searchQuery || activeFilterCount > 0) && (
                    <button
                      onClick={() => { handleSearch(''); setColumnFilters({}); }}
                      className="block mx-auto mt-2 text-sm text-primary-600 hover:underline"
                    >
                      Clear search & filters
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              pageRows.map((row, rowIdx) => (
                <tr key={row._id || rowIdx} className="group hover:bg-brand-50/40 transition-colors duration-150">
                  {visibleColumns.map((column, colIdx) => (
                    <td key={colIdx} className="px-4 py-3 text-sm text-gray-900">
                      {column.cell ? column.cell(row) : String(getRawValue(row, column) ?? '')}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Footer: info + page size + pagination */}
      {enablePagination && (
        <div className="px-4 py-3 border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-gray-700">
            <span>Show</span>
            <select
              value={pageSize}
              onChange={(e) => handlePageSizeChange(Number(e.target.value))}
              className="border border-slate-200 rounded-lg px-2 py-1" aria-label="Rows per page">
              {pageSizeOptions.map(size => (<option key={size} value={size}>{size}</option>))}
            </select>
            <span>entries</span>
          </div>

          <div className="text-sm text-gray-600">
            Showing <span className="font-medium">{totalRows === 0 ? 0 : rangeStart}</span>–<span className="font-medium">{Math.max(rangeEnd, totalRows === 0 ? 0 : rangeStart)}</span> of <span className="font-medium">{totalRows}</span>
          </div>

          <div className="flex items-center gap-1">
            <button onClick={() => handlePageChange(1)} disabled={activePage === 1} className="p-2 rounded hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed" title="First page">
              <FiChevronsLeft size={18} />
            </button>
            <button onClick={() => handlePageChange(activePage - 1)} disabled={activePage === 1} className="p-2 rounded hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed" title="Previous page">
              <FiChevronLeft size={18} />
            </button>

            <div className="flex items-center gap-1">
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                let pageNum;
                if (totalPages <= 5) pageNum = i + 1;
                else if (activePage <= 3) pageNum = i + 1;
                else if (activePage >= totalPages - 2) pageNum = totalPages - 4 + i;
                else pageNum = activePage - 2 + i;
                return (
                  <button
                    key={pageNum}
                    onClick={() => handlePageChange(pageNum)}
                    className={`px-3 py-1 rounded text-sm ${activePage === pageNum ? 'bg-primary-600 text-white' : 'hover:bg-gray-100'}`}
                  >
                    {pageNum}
                  </button>
                );
              })}
            </div>

            <button onClick={() => handlePageChange(activePage + 1)} disabled={activePage === totalPages} className="p-2 rounded hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed" title="Next page">
              <FiChevronRight size={18} />
            </button>
            <button onClick={() => handlePageChange(totalPages)} disabled={activePage === totalPages} className="p-2 rounded hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed" title="Last page">
              <FiChevronsRight size={18} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
