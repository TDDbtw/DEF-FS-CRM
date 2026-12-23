import { useState, useMemo } from 'react';
import { dbAPI } from '../config/supabase';
import ClosureNotice from '../components/ClosureNotice';
import Modal from '../components/Modal';
import CustomerDetailModal from '../components/CustomerDetailModal';
import { Search, Plus, ChevronRight } from 'lucide-react';
import { STATES, ACTIVE_DAYS, AT_RISK_DAYS } from '../config/constants';

export default function Customers({ customers, fills, triggerToast, refreshData, userRole }) {
  const [activeTab, setActiveTab] = useState('all');
  const [noticeTime, setNoticeTime] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);
  const pageSize = 20;
  
  // Modals state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedCust, setSelectedCust] = useState(null);

  // New Customer Form State
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newVeh, setNewVeh] = useState('');
  const [newCompany, setNewCompany] = useState('');
  const [newCoPhone, setNewCoPhone] = useState('');
  const [newState, setNewState] = useState('Tamil Nadu');
  const [newNotes, setNewNotes] = useState('');

  const directory = useMemo(() => {
    const fillStats = new Map();
    for (const fill of fills) {
      const key = fill.vehicle?.trim().toUpperCase();
      if (!key) continue;
      const stats = fillStats.get(key) || { fillCount: 0, totalLitres: 0, latest: 0 };
      stats.fillCount += 1;
      stats.totalLitres += Number(fill.litres) || 0;
      const time = Date.parse(fill.ts);
      if (time > stats.latest) stats.latest = time;
      fillStats.set(key, stats);
    }

    const now = Date.now();
    return customers.map(customer => {
      const history = fillStats.get(customer.vehicle?.trim().toUpperCase());
      const daysSince = history?.latest ? Math.max(0, Math.floor((now - history.latest) / 86400000)) : null;
      const status = daysSince === null ? 'new'
        : daysSince <= ACTIVE_DAYS ? 'active'
        : daysSince <= AT_RISK_DAYS ? 'at-risk' : 'churned';
      return {
        customer,
        stats: { ...history, fillCount: history?.fillCount ?? 0, daysSince, status },
      };
    }).sort((a, b) => (a.stats.daysSince ?? Infinity) - (b.stats.daysSince ?? Infinity));
  }, [customers, fills]);

  const tabs = [
    ['all', 'All'],
    ['active', 'Active'],
    ['due', 'Due for refill'],
    ['at-risk', 'At risk'],
    ['churned', 'Inactive'],
    ['new', 'New'],
  ];
  const query = searchQuery.trim().toLowerCase();
  const filteredCustomers = directory.filter(({ customer, stats }) => {
    if (activeTab !== 'all' && activeTab !== stats.status) return false;
    return !query || [customer.vehicle, customer.name, customer.company, customer.phone]
      .some(value => String(value ?? '').toLowerCase().includes(query));
  });

  const handleOpenDetail = (cust) => {
    setSelectedCust(cust);
    setDetailModalOpen(true);
  };

  const totalPages = Math.max(1, Math.ceil(filteredCustomers.length / pageSize));
  const pagedCustomers = filteredCustomers.slice(page * pageSize, (page + 1) * pageSize);

  const handleSaveCustomer = async (e) => {
    e.preventDefault();
    if (!newName) {
      triggerToast('Name is required', 'warn');
      return;
    }

    const payload = {
      name: newName.trim(),
      phone: newPhone.trim() || null,
      vehicle: newVeh.trim().toUpperCase() || 'Unknown-' + Date.now(),
      company: newCompany.trim() || null,
      co_phone: newCoPhone.trim() || null,
      state: newState,
      notes: newNotes.trim() || null,
    };

    try {
      const { error } = await dbAPI.addCustomer(payload);

      if (error) {
        triggerToast('Error adding customer: ' + error.message, 'warn');
      } else {
        triggerToast('Customer registered successfully ✓');
        setAddModalOpen(false);
        resetNewForm();
        refreshData();
      }
    } catch (e) {
      triggerToast('Failed to add customer. Check your connection.', 'warn');
    }
  };

  const resetNewForm = () => {
    setNewName('');
    setNewPhone('');
    setNewVeh('');
    setNewCompany('');
    setNewCoPhone('');
    setNewState('Tamil Nadu');
    setNewNotes('');
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">Customers</div>
          <div className="page-sub">{customers.length} registered customers</div>
        </div>
        <button className="btn btn-primary" onClick={() => setAddModalOpen(true)} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Plus size={16} />
          Add Customer
        </button>
      </div>

      <div className="tabs customer-directory-tabs" aria-label="Customer filters">
        {tabs.map(([value, label]) => (
          <button type="button" key={value} className={`tab ${activeTab === value ? 'active' : ''}`}
            aria-pressed={activeTab === value} onClick={() => {
              setPage(0);
              if (value === 'due') setNoticeTime(Date.now());
              setActiveTab(value);
            }}>
            {label}
            {value !== 'due' && <span className="customer-tab-count">
              {value === 'all' ? customers.length : directory.filter(({ stats }) => stats.status === value).length}
            </span>}
          </button>
        ))}
      </div>

      {activeTab === 'due' ? (
        <ClosureNotice customers={customers} fills={fills} noticeTime={noticeTime} />
      ) : (
        <>
          <div className="search-bar">
            <Search size={16} className="search-icon" />
            <input
              type="text"
              value={searchQuery}
              onChange={event => {
                setSearchQuery(event.target.value);
                setPage(0);
              }}
              aria-label="Search customers"
              placeholder="Search name, truck, company or phone"
            />
          </div>

          <div className="customer-directory">
            {filteredCustomers.length === 0 ? (
              <div className="card-pad">No customers match your filters.</div>
            ) : pagedCustomers.map(({ customer: c, stats }) => {
              const statusColor = { new: 'dot-muted', active: 'dot-ok', 'at-risk': 'dot-warn', churned: 'dot-hp' }[stats.status];
              const lastFill = stats.daysSince === null ? 'No fills yet'
                : stats.daysSince === 0 ? 'Filled today' : `${stats.daysSince} days ago`;

              return (
                <button type="button" key={c.id} className="customer-directory-row"
                  onClick={() => handleOpenDetail(c)}>
                  <span>
                    <strong>{c.name}</strong>
                    <span className="customer-directory-secondary">{[c.company, c.state].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span>
                    <strong className="customer-directory-vehicle">{c.vehicle}</strong>
                    <span className="customer-directory-secondary">{c.phone}</span>
                  </span>
                  <span className="customer-directory-status"><span className={`dot ${statusColor}`} />{lastFill}</span>
                  <span className="customer-directory-secondary">
                    {stats.fillCount} {stats.fillCount === 1 ? 'fill' : 'fills'}
                    {stats.totalLitres > 0 && ` · ${stats.totalLitres.toFixed(1)} L`}
                  </span>
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              );
            })}
          </div>

          {filteredCustomers.length > 0 && totalPages > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 4px 0' }}>
              <span style={{ fontSize: '11px', color: 'var(--text-3)', fontWeight: '500' }}>
                {filteredCustomers.length === 0
                  ? 'No entries'
                  : `${page * pageSize + 1}–${Math.min((page + 1) * pageSize, filteredCustomers.length)} of ${filteredCustomers.length}`}
              </span>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '2px',
                  padding: '2px',
                  borderRadius: '20px',
                  background: 'var(--bg)',
                  height: '26px',
                }}
              >
                <div
                  onClick={page > 0 ? () => setPage(p => p - 1) : undefined}
                  style={{
                    padding: '3px 8px',
                    borderRadius: '20px',
                    cursor: page > 0 ? 'pointer' : 'default',
                    fontSize: '10px',
                    fontWeight: '600',
                    letterSpacing: '0.3px',
                    textTransform: 'uppercase',
                    color: page > 0 ? 'var(--text-2)' : 'var(--text-4)',
                    transition: 'color 0.2s',
                    userSelect: 'none',
                  }}
                >Prev</div>
                {Array.from({ length: totalPages }, (_, i) => (
                  <div
                    key={i}
                    onClick={() => setPage(i)}
                    style={{
                      padding: '3px 10px',
                      borderRadius: '20px',
                      cursor: 'pointer',
                      fontSize: '10px',
                      fontWeight: '700',
                      color: i === page ? '#fff' : 'var(--text-3)',
                      background: i === page ? 'var(--cb)' : 'transparent',
                      transition: 'all 0.2s',
                    }}
                  >{i + 1}</div>
                ))}
                <div
                  onClick={page < totalPages - 1 ? () => setPage(p => p + 1) : undefined}
                  style={{
                    padding: '3px 8px',
                    borderRadius: '20px',
                    cursor: page < totalPages - 1 ? 'pointer' : 'default',
                    fontSize: '10px',
                    fontWeight: '600',
                    letterSpacing: '0.3px',
                    textTransform: 'uppercase',
                    color: page < totalPages - 1 ? 'var(--text-2)' : 'var(--text-4)',
                    transition: 'color 0.2s',
                    userSelect: 'none',
                  }}
                >Next</div>
              </div>
            </div>
          )}

        </>
      )}

      {/* Add Customer Modal */}
      <Modal
        isOpen={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Register New Customer"
        footer={
          <>
            <button className="btn btn-outline" onClick={() => setAddModalOpen(false)}>Cancel</button>
            <button className="btn btn-primary" onClick={handleSaveCustomer}>Register Customer</button>
          </>
        }
      >
        <div className="form-grid">
          <div className="form-row">
            <div className="fg">
              <label>Contact name <span className="req">*</span></label>
              <input type="text" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Driver or owner name" />
            </div>
            <div className="fg">
              <label>Phone number</label>
              <input type="tel" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder="Mobile" maxLength={10} />
            </div>
          </div>
          <div className="form-row">
            <div className="fg">
              <label>Vehicle number <span className="req">*</span></label>
              <input 
                type="text" 
                value={newVeh} 
                onChange={(e) => setNewVeh(e.target.value)} 
                placeholder="TN72AB1234" 
                style={{ textTransform: 'uppercase', fontFamily: 'var(--mono)' }} 
              />
            </div>
            <div className="fg">
              <label>Company / Transport</label>
              <input type="text" value={newCompany} onChange={(e) => setNewCompany(e.target.value)} placeholder="Transport name" />
            </div>
          </div>
          <div className="form-row">
            <div className="fg">
              <label>Company phone</label>
              <input type="tel" value={newCoPhone} onChange={(e) => setNewCoPhone(e.target.value)} placeholder="Mobile" maxLength={10} />
            </div>
            <div className="fg">
              <label>State</label>
              <select value={newState} onChange={(e) => setNewState(e.target.value)}>
                {STATES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>
          <div className="fg">
            <label>Notes</label>
            <input type="text" value={newNotes} onChange={(e) => setNewNotes(e.target.value)} placeholder="Preferred machine, credit terms, notes, etc." />
          </div>
        </div>
      </Modal>

      {/* Customer Detail Modal */}
      <CustomerDetailModal
        customer={selectedCust}
        isOpen={detailModalOpen}
        onClose={() => setDetailModalOpen(false)}
        fills={fills}
        userRole={userRole}
        triggerToast={triggerToast}
        refreshData={refreshData}
      />
    </div>
  );
}
