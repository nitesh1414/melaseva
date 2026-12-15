import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { mastersAPI } from '../../services/api';
import { useAuthStore } from '../../contexts/AuthContext';
import toast from 'react-hot-toast';
import {
  FiPlus, FiEdit2, FiTrash2, FiX, FiCheck, FiBriefcase, FiTag
} from 'react-icons/fi';
import DataTable from '../../components/DataTable';

export default function DepartmentCategory() {
  const user = useAuthStore((state) => state.user);
  const eventId = user?.event?._id || user?.event;
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('departments');

  // Department form
  const [deptModal, setDeptModal] = useState(false);
  const [editingDept, setEditingDept] = useState(null);
  const [deptForm, setDeptForm] = useState({ name: '', code: '', description: '', status: 'ACTIVE', contactPerson: { name: '', phone: '', email: '' } });

  // Category form
  const [catModal, setCatModal] = useState(false);
  const [editingCat, setEditingCat] = useState(null);
  const [catForm, setCatForm] = useState({ name: '', nameHi: '', department: '', defaultPriority: 'MEDIUM', description: '', isActive: true });

  // Fetch departments
  const { data: departments, isLoading: deptsLoading } = useQuery({
    queryKey: ['all-departments', eventId],
    queryFn: () => mastersAPI.listDepartments({ event: eventId }).then(res => res.data.data),
    enabled: !!eventId,
  });

  // Fetch all categories
  const { data: categories, isLoading: catsLoading } = useQuery({
    queryKey: ['all-categories', eventId],
    queryFn: () => mastersAPI.listCategories({ event: eventId, includeInactive: true }).then(res => res.data.data),
    enabled: !!eventId,
  });

  // Department mutations
  const createDeptMutation = useMutation({
    mutationFn: (data) => mastersAPI.createDepartment(data),
    onSuccess: () => {
      toast.success('Department created');
      queryClient.invalidateQueries(['all-departments', eventId]);
      setDeptModal(false);
      resetDeptForm();
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to create department'),
  });

  const updateDeptMutation = useMutation({
    mutationFn: ({ id, data }) => mastersAPI.updateDepartment(id, data),
    onSuccess: () => {
      toast.success('Department updated');
      queryClient.invalidateQueries(['all-departments', eventId]);
      setDeptModal(false);
      resetDeptForm();
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to update department'),
  });

  const deleteDeptMutation = useMutation({
    mutationFn: (id) => mastersAPI.deleteDepartment(id),
    onSuccess: () => {
      toast.success('Department deleted');
      queryClient.invalidateQueries(['all-departments', eventId]);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to delete department'),
  });

  const deleteCatMutation = useMutation({
    mutationFn: (id) => mastersAPI.deleteCategory(id),
    onSuccess: () => {
      toast.success('Category deleted');
      queryClient.invalidateQueries(['all-categories', eventId]);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to delete category'),
  });

  const toggleCatMutation = useMutation({
    mutationFn: ({ id, isActive }) => mastersAPI.updateCategory(id, { isActive }),
    onSuccess: () => queryClient.invalidateQueries(['all-categories', eventId]),
    onError: () => toast.error('Failed to change category status'),
  });

  const toggleDeptMutation = useMutation({
    mutationFn: ({ id, status }) => mastersAPI.updateDepartment(id, { status }),
    onSuccess: () => queryClient.invalidateQueries(['all-departments', eventId]),
    onError: () => toast.error('Failed to change department status'),
  });

  // Category mutations
  const createCatMutation = useMutation({
    mutationFn: (data) => mastersAPI.createCategory(data),
    onSuccess: () => {
      toast.success('Category created');
      queryClient.invalidateQueries(['all-categories', eventId]);
      setCatModal(false);
      resetCatForm();
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to create category'),
  });

  const updateCatMutation = useMutation({
    mutationFn: (data) => mastersAPI.updateCategory(editingCat._id, data).then(res => res.data),
    onSuccess: () => {
      toast.success('Category updated');
      queryClient.invalidateQueries(['all-categories', eventId]);
      setCatModal(false);
      resetCatForm();
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to update category'),
  });

  const resetDeptForm = () => {
    setDeptForm({ name: '', code: '', description: '', status: 'ACTIVE', contactPerson: { name: '', phone: '', email: '' } });
    setEditingDept(null);
  };

  const resetCatForm = () => {
    setCatForm({ name: '', nameHi: '', department: '', defaultPriority: 'MEDIUM', description: '', isActive: true });
    setEditingCat(null);
  };

  const openDeptModal = (dept = null) => {
    if (dept) {
      setEditingDept(dept);
      setDeptForm({
        name: dept.name || '',
        code: dept.code || '',
        description: dept.description || '',
        status: dept.status || 'ACTIVE',
        contactPerson: {
          name: dept.contactPerson?.name || '',
          phone: dept.contactPerson?.phone || '',
          email: dept.contactPerson?.email || '',
        },
      });
    } else {
      resetDeptForm();
    }
    setDeptModal(true);
  };

  const openCatModal = (cat = null, deptId = null) => {
    if (cat) {
      setEditingCat(cat);
      setCatForm({
        name: cat.name || '',
        nameHi: cat.nameHi || '',
        department: cat.department?._id || cat.department || '',
        defaultPriority: cat.defaultPriority || 'MEDIUM',
        description: cat.description || '',
        isActive: cat.isActive !== false,
      });
    } else {
      resetCatForm();
      if (deptId) setCatForm(prev => ({ ...prev, department: deptId }));
    }
    setCatModal(true);
  };

  const handleDeleteDept = (dept) => {
    if (window.confirm(`Delete department "${dept.name}"?\n\nDepartments with linked users or categories cannot be deleted — deactivate them instead.`)) {
      deleteDeptMutation.mutate(dept._id);
    }
  };

  const handleDeleteCat = (cat) => {
    if (window.confirm(`Delete category "${cat.name}"?`)) {
      deleteCatMutation.mutate(cat._id);
    }
  };

  const handleDeptSubmit = (e) => {
    e.preventDefault();
    if (!deptForm.name.trim() || !deptForm.code.trim()) {
      toast.error('Department name and code are required');
      return;
    }
    const payload = { ...deptForm, event: eventId };
    if (editingDept) {
      updateDeptMutation.mutate({ id: editingDept._id, data: payload });
    } else {
      createDeptMutation.mutate(payload);
    }
  };

  const handleCatSubmit = (e) => {
    e.preventDefault();
    if (!catForm.name.trim() || !catForm.department) {
      toast.error('Category name and department are required');
      return;
    }
    const payload = { ...catForm, event: eventId };
    if (editingCat) {
      updateCatMutation.mutate(payload);
    } else {
      createCatMutation.mutate(payload);
    }
  };

  // Group categories by department
  const catsByDept = {};
  (categories || []).forEach(c => {
    const deptId = c.department?._id || c.department;
    if (!catsByDept[deptId]) catsByDept[deptId] = [];
    catsByDept[deptId].push(c);
  });

  const canManage = ['SUPER_ADMIN', 'EVENT_ADMIN'].includes(user?.role);

  // DataTable columns for categories
  const categoryColumns = [
    {
      header: 'Category',
      accessorKey: 'name',
    },
    {
      header: 'Hindi',
      accessorKey: 'nameHi',
      cell: (row) => row.nameHi || '-',
    },
    {
      header: 'Department',
      accessorKey: 'department',
      cell: (row) => {
        const dept = (departments || []).find(d => d._id === (row.department?._id || row.department));
        return dept?.name || '-';
      },
    },
    {
      header: 'Priority',
      accessorKey: 'defaultPriority',
      cell: (row) => (
        <span className={`text-xs px-2 py-0.5 rounded font-medium ${
          row.defaultPriority === 'CRITICAL' ? 'bg-red-100 text-red-700' :
          row.defaultPriority === 'HIGH' ? 'bg-orange-100 text-orange-700' :
          row.defaultPriority === 'LOW' ? 'bg-gray-100 text-gray-600' :
          'bg-yellow-100 text-yellow-700'
        }`}>
          {row.defaultPriority}
        </span>
      ),
    },
    {
      header: 'Status',
      accessorKey: 'isActive',
      cell: (row) => (
        <span className={`text-xs px-2 py-0.5 rounded ${row.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
          {row.isActive ? 'Active' : 'Inactive'}
        </span>
      ),
    },
    {
      header: 'Actions',
      cell: (row) => canManage ? (
        <div className="flex items-center gap-1">
          <button onClick={() => openCatModal(row)} className="p-1 text-gray-400 hover:text-primary-600" title="Edit">
            <FiEdit2 size={16} />
          </button>
          <button
            onClick={() => toggleCatMutation.mutate({ id: row._id, isActive: !row.isActive })}
            className={`p-1 ${row.isActive ? 'text-green-500 hover:text-gray-500' : 'text-gray-400 hover:text-green-600'}`}
            title={row.isActive ? 'Deactivate' : 'Activate'}
          >
            <FiCheck size={16} />
          </button>
          <button onClick={() => handleDeleteCat(row)} className="p-1 text-gray-400 hover:text-red-600" title="Delete">
            <FiTrash2 size={16} />
          </button>
        </div>
      ) : null,
      sortable: false,
    },
  ];

  // DataTable columns for departments
  const departmentColumns = [
    {
      header: 'Department',
      accessorKey: 'name',
      cell: (row) => (
        <div>
          <div className="font-semibold text-gray-800">{row.name}</div>
          {row.description && <div className="text-xs text-gray-500 max-w-xs truncate">{row.description}</div>}
        </div>
      ),
    },
    {
      header: 'Code',
      accessorKey: 'code',
      cell: (row) => <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded font-mono">{row.code}</span>,
    },
    {
      header: 'Categories',
      accessorKey: '_id',
      exportValue: (row) => (catsByDept[row._id] || []).length,
      cell: (row) => (
        <button
          onClick={() => { setActiveTab('categories'); }}
          className="text-sm text-primary-600 hover:underline"
          title="View categories"
        >
          {(catsByDept[row._id] || []).length} categories
        </button>
      ),
    },
    {
      header: 'Contact Person',
      accessorKey: 'contactPerson',
      exportValue: (row) => row.contactPerson?.name || '',
      cell: (row) => row.contactPerson?.name ? (
        <div className="text-sm">
          <div>{row.contactPerson.name}</div>
          <div className="text-xs text-gray-500">{row.contactPerson.phone || row.contactPerson.email || ''}</div>
        </div>
      ) : <span className="text-gray-400">-</span>,
    },
    {
      header: 'Status',
      accessorKey: 'status',
      cell: (row) => (
        <span className={`text-xs px-2 py-0.5 rounded ${row.status === 'ACTIVE' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
          {row.status}
        </span>
      ),
    },
    {
      header: 'Actions',
      cell: (row) => canManage ? (
        <div className="flex items-center gap-1">
          <button onClick={() => openDeptModal(row)} className="p-1 text-gray-400 hover:text-primary-600" title="Edit">
            <FiEdit2 size={16} />
          </button>
          <button onClick={() => openCatModal(null, row._id)} className="p-1 text-gray-400 hover:text-green-600" title="Add category">
            <FiPlus size={16} />
          </button>
          <button
            onClick={() => toggleDeptMutation.mutate({ id: row._id, status: row.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' })}
            className={`p-1 ${row.status === 'ACTIVE' ? 'text-green-500 hover:text-gray-500' : 'text-gray-400 hover:text-green-600'}`}
            title={row.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
          >
            <FiCheck size={16} />
          </button>
          <button onClick={() => handleDeleteDept(row)} className="p-1 text-gray-400 hover:text-red-600" title="Delete">
            <FiTrash2 size={16} />
          </button>
        </div>
      ) : null,
      sortable: false,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">Departments & Categories</h2>
      </div>

      {/* Tabs */}
      <div className="flex border-b">
        <button
          onClick={() => setActiveTab('departments')}
          className={`px-4 py-2 font-medium text-sm border-b-2 transition-colors ${
            activeTab === 'departments' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          <FiBriefcase className="inline mr-1.5" size={16} />
          Departments ({departments?.length || 0})
        </button>
        <button
          onClick={() => setActiveTab('categories')}
          className={`px-4 py-2 font-medium text-sm border-b-2 transition-colors ${
            activeTab === 'categories' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          <FiTag className="inline mr-1.5" size={16} />
          Categories ({categories?.length || 0})
        </button>
      </div>

      {/* Departments Tab */}
      {activeTab === 'departments' && (
        <div className="space-y-4">
          {canManage && (
            <button onClick={() => openDeptModal()} className="btn-primary flex items-center">
              <FiPlus className="mr-2" /> Add Department
            </button>
          )}

          <DataTable
            columns={departmentColumns}
            data={departments || []}
            isLoading={deptsLoading}
            title="Departments"
            emptyMessage="No departments yet. Create your first department to get started."
          />
        </div>
      )}

      {/* Categories Tab */}
      {activeTab === 'categories' && (
        <div className="space-y-4">
          {canManage && (
            <button onClick={() => openCatModal()} className="btn-primary flex items-center">
              <FiPlus className="mr-2" /> Add Category
            </button>
          )}

          <DataTable
            columns={categoryColumns}
            data={categories || []}
            isLoading={catsLoading}
            title="Categories"
            emptyMessage="No categories yet. Create departments first, then add categories."
          />
        </div>
      )}

      {/* Department Modal */}
      {deptModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="text-lg font-bold flex items-center"><FiBriefcase className="mr-2" /> {editingDept ? 'Edit' : 'Create'} Department</h3>
              <button onClick={() => { setDeptModal(false); resetDeptForm(); }} className="text-gray-400 hover:text-gray-600"><FiX size={20} /></button>
            </div>
            <form onSubmit={handleDeptSubmit} className="p-4 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">Department Name *</label>
                  <input className="input" placeholder="e.g. Electrical" value={deptForm.name}
                    onChange={(e) => setDeptForm({...deptForm, name: e.target.value})} required />
                </div>
                <div>
                  <label className="label">Code *</label>
                  <input className="input uppercase" placeholder="e.g. ELEC" value={deptForm.code}
                    onChange={(e) => setDeptForm({...deptForm, code: e.target.value.toUpperCase()})} required maxLength={20} />
                </div>
              </div>
              <div>
                <label className="label">Description</label>
                <textarea className="input" rows={2} placeholder="Brief description..."
                  value={deptForm.description} onChange={(e) => setDeptForm({...deptForm, description: e.target.value})} />
              </div>
              <div>
                <label className="label">Status</label>
                <select className="input" value={deptForm.status}
                  onChange={(e) => setDeptForm({...deptForm, status: e.target.value})} aria-label="Status">
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </div>
              <div className="border-t pt-4">
                <p className="text-sm font-medium text-gray-700 mb-3">Contact Person (optional)</p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <input className="input" placeholder="Name" value={deptForm.contactPerson.name}
                    onChange={(e) => setDeptForm({...deptForm, contactPerson: {...deptForm.contactPerson, name: e.target.value}})} />
                  <input className="input" placeholder="Phone" value={deptForm.contactPerson.phone}
                    onChange={(e) => setDeptForm({...deptForm, contactPerson: {...deptForm.contactPerson, phone: e.target.value}})} />
                  <input className="input" placeholder="Email" type="email" value={deptForm.contactPerson.email}
                    onChange={(e) => setDeptForm({...deptForm, contactPerson: {...deptForm.contactPerson, email: e.target.value}})} />
                </div>
              </div>
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={() => { setDeptModal(false); resetDeptForm(); }} className="flex-1 btn-secondary">Cancel</button>
                <button type="submit" disabled={createDeptMutation.isPending || updateDeptMutation.isPending} className="flex-1 btn-primary flex items-center justify-center">
                  {(createDeptMutation.isPending || updateDeptMutation.isPending) ? 'Saving...' : <><FiCheck className="mr-1" /> {editingDept ? 'Update' : 'Create'}</>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Category Modal */}
      {catModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="text-lg font-bold flex items-center"><FiTag className="mr-2" /> {editingCat ? 'Edit' : 'Create'} Category</h3>
              <button onClick={() => { setCatModal(false); resetCatForm(); }} className="text-gray-400 hover:text-gray-600"><FiX size={20} /></button>
            </div>
            <form onSubmit={handleCatSubmit} className="p-4 space-y-4">
              <div>
                <label className="label">Department *</label>
                <select className="input" value={catForm.department}
                  onChange={(e) => setCatForm({...catForm, department: e.target.value})} required aria-label="Department">
                  <option value="">Select Department</option>
                  {(departments || []).map(d => <option key={d._id} value={d._id}>{d.name} ({d.code})</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">Category Name (English) *</label>
                  <input className="input" placeholder="e.g. Power Cut" value={catForm.name}
                    onChange={(e) => setCatForm({...catForm, name: e.target.value})} required />
                </div>
                <div>
                  <label className="label">Name (Hindi)</label>
                  <input className="input" placeholder="e.g. बिजली गुल" value={catForm.nameHi}
                    onChange={(e) => setCatForm({...catForm, nameHi: e.target.value})} />
                </div>
              </div>
              <div>
                <label className="label">Default Priority</label>
                <select className="input" value={catForm.defaultPriority}
                  onChange={(e) => setCatForm({...catForm, defaultPriority: e.target.value})} aria-label="Default Priority">
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="CRITICAL">Critical</option>
                </select>
              </div>
              <div>
                <label className="label">Description</label>
                <textarea className="input" rows={2} placeholder="Category description..."
                  value={catForm.description} onChange={(e) => setCatForm({...catForm, description: e.target.value})} />
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                <input type="checkbox" className="rounded text-primary-600" checked={catForm.isActive}
                  onChange={(e) => setCatForm({...catForm, isActive: e.target.checked})} />
                Active (visible in complaint registration dropdowns)
              </label>
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={() => { setCatModal(false); resetCatForm(); }} className="flex-1 btn-secondary">Cancel</button>
                <button type="submit" disabled={createCatMutation.isPending || updateCatMutation.isPending} className="flex-1 btn-primary flex items-center justify-center">
                  {(createCatMutation.isPending || updateCatMutation.isPending) ? 'Saving...' : <><FiCheck className="mr-1" /> {editingCat ? 'Update' : 'Create'}</>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
