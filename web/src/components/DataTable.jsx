import { useState } from 'react';
import { FiSearch, FiChevronUp, FiChevronDown, FiChevronsUpDown, FiDownload, FiChevronLeft, FiChevronRight, FiChevronsLeft, FiChevronsRight } from 'react-icons/fi';

export default function DataTable({
  columns,
  data,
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
  pageSizeOptions = [10, 20, 50, 100],
  defaultPageSize = 20,
  emptyMessage = 'No data found',
  className = '',
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);

  const handleSearch = (value) => {
    setSearchQuery(value);
    setCurrentPage(1);
    if (onSearch) onSearch(value);
  };

  const handleSort = (key) => {
    if (!enableSorting) return;
    let direction = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') direction = 'desc';
    setSortConfig({ key, direction });
    if (onSort) onSort(key, direction);
  };

  const handlePageChange = (page) => {
    setCurrentPage(page);
    if (onPaginationChange) onPaginationChange({ page, limit: pageSize });
  };

  const handlePageSizeChange = (size) => {
    setPageSize(size);
    setCurrentPage(1);
    if (onPaginationChange) onPaginationChange({ page: 1, limit: size });
  };

  const handleExport = () => {
    if (onExport) { onExport(); return; }
    const headers = columns.map(col => col.header).join(',');
    const rows = data.map(row => 
      columns.map(col => {
        const value = col.accessorKey ? row[col.accessorKey] : '';
        return `"${String(value).replace(/"/g, '""')}"`;
      }).join(',')
    );
    const csv = [headers, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `export-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
  };

  const getSortIcon = (key) => {
    if (!enableSorting) return null;
    if (sortConfig.key !== key) return <FiChevronsUpDown className="inline text-gray-400" size={14} />;
    return sortConfig.direction === 'asc' 
      ? <FiChevronUp className="inline text-primary-600" size={14} />
      : <FiChevronDown className="inline text-primary-600" size={14} />;
  };

  return (
    <div className={`bg-white rounded-lg shadow ${className}`}>
      {(enableSearch || enableExport) && (
        <div className="px-4 py-3 border-b border-gray-200 flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
          {enableSearch && (
            <div className="relative flex-1 max-w-md">
              <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
              <input
                type="text"
                placeholder="Search..."
                value={searchQuery}
                onChange={(e) => handleSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              />
            </div>
          )}
          {enableExport && (
            <button onClick={handleExport} className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors">
              <FiDownload size={18} />
              <span className="hidden sm:inline">Export CSV</span>
            </button>
          )}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              {columns.map((column, idx) => (
                <th
                  key={idx}
                  className={`px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${
                    enableSorting && column.sortable !== false ? 'cursor-pointer hover:bg-gray-100' : ''
                  }`}
                  onClick={() => column.accessorKey && handleSort(column.accessorKey)}
                >
                  <div className="flex items-center gap-1">
                    <span>{column.header}</span>
                    {column.accessorKey && getSortIcon(column.accessorKey)}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {isLoading ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-12 text-center">
                  <div className="flex flex-col items-center gap-2">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
                    <p className="text-gray-500">Loading...</p>
                  </div>
                </td>
              </tr>
            ) : data.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-12 text-center text-gray-500">{emptyMessage}</td>
              </tr>
            ) : (
              data.map((row, rowIdx) => (
                <tr key={row._id || rowIdx} className="hover:bg-gray-50">
                  {columns.map((column, colIdx) => (
                    <td key={colIdx} className="px-4 py-3 text-sm text-gray-900">
                      {column.cell ? column.cell(row) : (column.accessorKey ? row[column.accessorKey] : '')}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {enablePagination && pagination && pagination.pages > 1 && (
        <div className="px-4 py-3 border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-gray-700">
            <span>Show</span>
            <select value={pageSize} onChange={(e) => handlePageSizeChange(Number(e.target.value))} className="border border-gray-300 rounded px-2 py-1">
              {pageSizeOptions.map(size => (<option key={size} value={size}>{size}</option>))}
            </select>
            <span>entries</span>
          </div>

          <div className="text-sm text-gray-700">
            Page {pagination.page} of {pagination.pages} ({pagination.total} total)
          </div>

          <div className="flex items-center gap-1">
            <button onClick={() => handlePageChange(1)} disabled={currentPage === 1} className="p-2 rounded hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed" title="First page">
              <FiChevronsLeft size={18} />
            </button>
            <button onClick={() => handlePageChange(currentPage - 1)} disabled={currentPage === 1} className="p-2 rounded hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed" title="Previous page">
              <FiChevronLeft size={18} />
            </button>
            
            <div className="flex items-center gap-1">
              {Array.from({ length: Math.min(5, pagination.pages) }, (_, i) => {
                let pageNum;
                if (pagination.pages <= 5) pageNum = i + 1;
                else if (currentPage <= 3) pageNum = i + 1;
                else if (currentPage >= pagination.pages - 2) pageNum = pagination.pages - 4 + i;
                else pageNum = currentPage - 2 + i;
                
                return (
                  <button key={pageNum} onClick={() => handlePageChange(pageNum)} className={`px-3 py-1 rounded ${currentPage === pageNum ? 'bg-primary-600 text-white' : 'hover:bg-gray-100'}`}>
                    {pageNum}
                  </button>
                );
              })}
            </div>

            <button onClick={() => handlePageChange(currentPage + 1)} disabled={currentPage === pagination.pages} className="p-2 rounded hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed" title="Next page">
              <FiChevronRight size={18} />
            </button>
            <button onClick={() => handlePageChange(pagination.pages)} disabled={currentPage === pagination.pages} className="p-2 rounded hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed" title="Last page">
              <FiChevronsRight size={18} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
