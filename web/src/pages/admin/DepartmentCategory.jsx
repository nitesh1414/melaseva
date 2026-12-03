import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { mastersAPI } from '../../services/api';
import { useAuthStore } from '../../contexts/AuthContext';
import toast from 'react-hot-toast';
import {
  FiPlus, FiEdit2, FiTrash2, FiX, FiCheck, FiBriefcase,
  FiTag, FiChevronDown, FiChevronRight, FiToggleLeft, FiToggleRight
} from 'react-icons/fi';

export default function DepartmentCategory() {
  const user = useAuthStore((state) => state.user);
  const eventId = user?.event?._id || user?.event;
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('departments');
  const [expandedDept, setExpandedDept] = useState(null);

  // Department form
  const [deptModal, setDeptModal] = useState(false);
  const [editingDept, setEditingDept] = useState(null);
  const [deptForm, setDeptForm] = useState({ name: '', code: '', description: '', contactPerson: { name: '', phone: '', email: '' } });

  // Category form
  const [catModal, setCatModal] = useState(false);
  const [editingCat, setEditingCat] = useState(null);
  const [catForm, setCatForm] = useState({ name: '', nameHi: '', department: '', defaultPriority: 'MEDIUM', description: '' });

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
    setDeptForm({ name: '', code: '', description: '', contactPerson: { name: '', phone: '', email: '' } });
    setEditingDept(null);
  };

  const resetCatForm = () => {
    setCatForm({ name: '', nameHi: '', department: '', defaultPriority: 'MEDIUM', description: '' });
    setEditingCat(null);
  };

  const openDeptModal = (dept = null) => {
    if (dept) {
      setEditingDept(dept);
      setDeptForm({
        name: dept.name || '',
        code: dept.code || '',
        description: dept.description || '',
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
      });
    } else {
      resetCatForm();
      if (deptId) setCatForm(prev => ({ ...prev, department: deptId }));
    }
    setCatModal(true);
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

          {deptsLoading ? (
            <div className="flex justify-center py-8"><div className="animate-spin h-8 w-8 border-2 border-primary-600 rounded-full border-t-transparent" /></div>
          ) : !departments?.length ? (
            <div className="card text-center py-12 text-gray-500">
              <FiBriefcase size={40} className="mx-auto mb-3 text-gray-300" />
              <p>No departments yet. Create your first department to get started.</p>
            </div>
          ) : (
            <div className="grid gap-3">
              {departments.map(dept => {
                const deptCats = catsByDept[dept._id] || [];
                const isExpanded = expandedDept === dept._id;
                return (
                  <div key={dept._id} className="card">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center flex-1">
                        <button onClick={() => setExpandedDept(isExpanded ? null : dept._id)} className="mr-3 text-gray-400 hover:text-gray-600">
                          {isExpanded ? <FiChevronDown size={20} /> : <FiChevronRight size={20} />}
                        </button>
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <h3 className="font-semibold text-gray-800">{dept.name}</h3>
                            <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded font-mono">{dept.code}</span>
                            <span className={`text-xs px-2 py-0.5 rounded ${dept.status === 'ACTIVE' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                              {dept.status}
                            </span>
                          </div>
                          <p className="text-xs text-gray-500 mt-0.5">
                            {deptCats.length} categories
                            {dept.contactPerson?.name && ` · Contact: ${dept.contactPerson.name}`}
                          </p>
                        </div>
                      </div>
                      {canManage && (
                        <div className="flex items-center gap-2">
                          <button onClick={() => openDeptModal(dept)} className="p-1.5 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded" title="Edit">
                            <FiEdit2 size={16} />
                          </button>
                          <button onClick={() => openCatModal(null, dept._id)} className="p-1.5 text-gray-400 hover:text-green-600 hover:bg-green-50 rounded" title="Add category">
                            <FiPlus size={16} />
                          </button>
                        </div>
                      )}
                    </div>
                    {/* Expanded categories */}
                    {isExpanded && (
                      <div className="mt-3 pt-3 border-t">
                        {deptCats.length === 0 ? (
                          <p className="text-sm text-gray-400 italic py-2">No categories yet</p>
                        ) : (
                          <div className="space-y-1.5">
                            {deptCats.map(cat => (
                              <div key={cat._id} className="flex items-center justify-between bg-gray-50 rounded px-3 py-2">
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-medium text-gray-700">{cat.name}</span>
                                  {cat.nameHi && <span className="text-xs text-gray-400">({cat.nameHi})</span>}
                                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                                    cat.defaultPriority === 'CRITICAL' ? 'bg-red-100 text-red-700' :
                                    cat.defaultPriority === 'HIGH' ? 'bg-orange-100 text-orange-700' :
                                    cat.defaultPriority === 'LOW' ? 'bg-gray-100 text-gray-600' :
                                    'bg-yellow-100 text-yellow-700'
                                  }`}>{cat.defaultPriority}</span>
                                  {!cat.isActive && <span className="text-[10px] text-gray-400">inactive</span>}
                                </div>
                                {canManage && (
                                  <button onClick={() => openCatModal(cat)} className="p-1 text-gray-400 hover:text-primary-600">
                                    <FiEdit2 size={14} />
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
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

          {catsLoading ? (
            <div className="flex justify-center py-8"><div className="animate-spin h-8 w-8 border-2 border-primary-600 rounded-full border-t-transparent" /></div>
          ) : !categories?.length ? (
            <div className="card text-center py-12 text-gray-500">
              <FiTag size={40} className="mx-auto mb-3 text-gray-300" />
              <p>No categories yet. Create departments first, then add categories.</p>
            </div>
          ) : (
            <div className="card overflow-hidden p-0">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Category</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Hindi</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Department</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Priority</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                    {canManage && <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>}
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {categories.map(cat => {
                    const dept = (departments || []).find(d => d._id === (cat.department?._id || cat.department));
                    return (
                      <tr key={cat._id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-sm font-medium text-gray-800">{cat.name}</td>
                        <td className="px-4 py-3 text-sm text-gray-500">{cat.nameHi || '-'}</td>
                        <td className="px-4 py-3 text-sm text-gray-600">{dept?.name || '-'}</td>
                        <td className="px-4 py-3">
                          <span className={`text-xs px-2 py-0.5 rounded font-medium ${
                            cat.defaultPriority === 'CRITICAL' ? 'bg-red-100 text-red-700' :
                            cat.defaultPriority === 'HIGH' ? 'bg-orange-100 text-orange-700' :
                            cat.defaultPriority === 'LOW' ? 'bg-gray-100 text-gray-600' :
                            'bg-yellow-100 text-yellow-700'
                          }`}>{cat.defaultPriority}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`text-xs px-2 py-0.5 rounded ${cat.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                            {cat.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        {canManage && (
                          <td className="px-4 py-3">
                            <button onClick={() => openCatModal(cat)} className="p-1 text-gray-400 hover:text-primary-600">
                              <FiEdit2 size={16} />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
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
                  onChange={(e) => setCatForm({...catForm, department: e.target.value})} required>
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
                  onChange={(e) => setCatForm({...catForm, defaultPriority: e.target.value})}>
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
