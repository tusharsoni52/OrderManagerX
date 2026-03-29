import React, { useState, useEffect, useCallback } from 'react';
import { orderbookService } from '../services/orderbookService';

const STATUSES = ['All', 'Hold', 'Released', 'Confirmed', 'Shipped', 'Cancelled'];

// Which statuses can be changed, and what are the valid next values
const ALLOWED_TRANSITIONS = {
    hold:      ['Released', 'Cancelled'],
    released:  ['Confirmed', 'Cancelled'],
    confirmed: ['Shipped'],
};

const STATUS_COLORS = {
    hold:      { bg: '#fef9c3', color: '#854d0e' },
    released:  { bg: '#dbeafe', color: '#1d4ed8' },
    confirmed: { bg: '#ede9fe', color: '#6d28d9' },
    shipped:   { bg: '#d1fae5', color: '#065f46' },
    cancelled: { bg: '#fee2e2', color: '#991b1b' },
};

const EMPTY_ADDR = { building: '', street: '', city: '', state: '', country: '', postal: '' };

// Best-effort parse of a stored address string back into the 6 fields.
// Expected format from save: "Building, Street, City, State, Country, Postal"
function parseAddress(addr) {
    if (!addr) return { ...EMPTY_ADDR };
    const parts = addr.split(', ').map((p) => p.trim());
    if (parts.length === 6) {
        return {
            building: parts[0],
            street:   parts[1],
            city:     parts[2],
            state:    parts[3],
            country:  parts[4],
            postal:   parts[5],
        };
    }
    // Unrecognised format – put it all in street so nothing is lost
    return { ...EMPTY_ADDR, street: addr };
}

function formatAddress({ building, street, city, state, country, postal }) {
    return [building, street, city, state, country, postal].join(', ');
}

function statusStyle(s) {
    return STATUS_COLORS[(s || '').toLowerCase()] || { bg: '#f1f5f9', color: '#475569' };
}

const LIMIT = 20;

const Dashboard = () => {
    const [rows,            setRows]            = useState([]);
    const [stats,           setStats]           = useState(null);
    const [total,           setTotal]           = useState(0);
    const [totalPages,      setTotalPages]      = useState(1);
    const [page,            setPage]            = useState(1);
    const [search,          setSearch]          = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [statusFilter,    setStatusFilter]    = useState('');
    const [loading,         setLoading]         = useState(true);
    const [error,           setError]           = useState('');
    const [updatingRow,     setUpdatingRow]     = useState(null);
    const [editingAddress,  setEditingAddress]  = useState(null); // { orderNumber, ...fields } | null
    const [addrErrors,      setAddrErrors]      = useState({});
    const [savingAddress,   setSavingAddress]   = useState(null);
    const [trackingModal,   setTrackingModal]   = useState(null); // { row, newStatus } | null
    const [trackingInput,   setTrackingInput]   = useState('');
    const [trackingError,   setTrackingError]   = useState('');
    const [guideOpen,       setGuideOpen]       = useState(false);
    const [exporting,       setExporting]       = useState(false);

    const handleExport = async () => {
        setExporting(true);
        try {
            const response = await orderbookService.exportOrders({
                search: debouncedSearch,
                status: statusFilter,
            });
            const url      = URL.createObjectURL(new Blob([response.data]));
            const link     = document.createElement('a');
            const cd       = response.headers['content-disposition'] || '';
            const match    = cd.match(/filename="?([^"]+)"?/);
            link.href      = url;
            link.download  = match ? match[1] : `orders-export-${new Date().toISOString().slice(0, 10)}.xlsx`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);
        } catch {
            setError('Export failed. Please try again.');
        } finally {
            setExporting(false);
        }
    };

    const loadStats = async () => {
        try {
            const data = await orderbookService.getStats();
            setStats(data);
        } catch { /* non-critical */ }
    };

    const loadOrders = useCallback(async () => {
        try {
            setLoading(true);
            setError('');
            const data = await orderbookService.getOrders({
                search: debouncedSearch,
                status: statusFilter,
                page,
                limit: LIMIT,
            });
            setRows(data.data);
            setTotal(data.total);
            setTotalPages(data.totalPages);
        } catch {
            setError('Failed to load order book data.');
        } finally {
            setLoading(false);
        }
    }, [debouncedSearch, statusFilter, page]);

    // Debounce search input by 350 ms
    useEffect(() => {
        const t = setTimeout(() => { setDebouncedSearch(search); setPage(1); }, 350);
        return () => clearTimeout(t);
    }, [search]);

    useEffect(() => { loadStats(); }, []);

    useEffect(() => { loadOrders(); }, [debouncedSearch, statusFilter, page]);

    const handleStatusFilter = (s) => {
        setStatusFilter(s === 'All' ? '' : s);
        setPage(1);
    };

    const handleStatusChange = async (row, newStatus) => {
        // Shipping requires a tracking number — open dedicated modal instead
        if (newStatus.toLowerCase() === 'shipped') {
            setTrackingInput(row.tracking_number || '');
            setTrackingError('');
            setTrackingModal({ row, newStatus });
            return;
        }
        if (!window.confirm(
            `Change status of order #${row.order_number} from "${row.status}" to "${newStatus}"?`
        )) return;
        setUpdatingRow(row.order_number);
        try {
            await orderbookService.updateStatus(row.order_number, newStatus);
            await Promise.all([loadOrders(), loadStats()]);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to update status.');
        } finally {
            setUpdatingRow(null);
        }
    };

    const handleTrackingConfirm = async () => {
        if (!trackingInput.trim()) {
            setTrackingError('Tracking number is required.');
            return;
        }
        const { row, newStatus } = trackingModal;
        setTrackingModal(null);
        setUpdatingRow(row.order_number);
        try {
            await orderbookService.updateStatus(row.order_number, newStatus, trackingInput.trim());
            await Promise.all([loadOrders(), loadStats()]);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to update status.');
        } finally {
            setUpdatingRow(null);
        }
    };

    const handleAddressSave = async (row) => {
        // Validate all fields
        const fields = ['building', 'street', 'city', 'state', 'country', 'postal'];
        const errors = {};
        fields.forEach((f) => { if (!editingAddress[f]?.trim()) errors[f] = 'Required'; });
        if (Object.keys(errors).length) { setAddrErrors(errors); return; }
        setAddrErrors({});

        const newAddr = formatAddress(editingAddress);
        if (newAddr === (row.delivery_address || '').trim()) { setEditingAddress(null); return; }
        setSavingAddress(row.order_number);
        try {
            await orderbookService.updateAddress(row.order_number, newAddr);
            setEditingAddress(null);
            await loadOrders();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to update address.');
        } finally {
            setSavingAddress(null);
        }
    };

    const handleAddressCancel = () => { setEditingAddress(null); setAddrErrors({}); };

    return (
        <div className="db-page">

            {/* ── Address Edit Modal ── */}
            {editingAddress && (() => {
                const row = rows.find((r) => r.order_number === editingAddress.orderNumber);
                const saving = savingAddress === editingAddress.orderNumber;
                const fieldDef = [
                    { key: 'building', label: 'Building Name',  placeholder: 'e.g. Tower A, Block 3' },
                    { key: 'street',   label: 'Street',         placeholder: 'e.g. 42 Baker Street' },
                    { key: 'city',     label: 'City',           placeholder: 'e.g. London' },
                    { key: 'state',    label: 'State / Region', placeholder: 'e.g. England' },
                    { key: 'country',  label: 'Country',        placeholder: 'e.g. United Kingdom' },
                    { key: 'postal',   label: 'Postal Code',    placeholder: 'e.g. NW1 6XE' },
                ];
                return (
                    <div className="addr-modal-backdrop" onClick={(e) => e.target === e.currentTarget && handleAddressCancel()}>
                        <div className="addr-modal">
                            <div className="addr-modal-header">
                                <div>
                                    <h2 className="addr-modal-title">&#128205; Edit Delivery Address</h2>
                                    <p className="addr-modal-sub">Order #{editingAddress.orderNumber} &mdash; all fields are required</p>
                                </div>
                                <button className="addr-modal-close" onClick={handleAddressCancel} title="Close">&#10005;</button>
                            </div>

                            <div className="addr-modal-body">
                                <div className="addr-form-grid">
                                    {fieldDef.map(({ key, label, placeholder }) => (
                                        <div key={key} className={`addr-form-group${addrErrors[key] ? ' has-error' : ''}`}>
                                            <label className="addr-label">
                                                {label} <span className="addr-required">*</span>
                                            </label>
                                            <input
                                                className="addr-input"
                                                type="text"
                                                placeholder={placeholder}
                                                value={editingAddress[key]}
                                                disabled={saving}
                                                onChange={(e) => {
                                                    setEditingAddress({ ...editingAddress, [key]: e.target.value });
                                                    if (addrErrors[key]) setAddrErrors({ ...addrErrors, [key]: undefined });
                                                }}
                                            />
                                            {addrErrors[key] && <span className="addr-field-error">{addrErrors[key]}</span>}
                                        </div>
                                    ))}
                                </div>

                                {row && (
                                    <div className="addr-preview">
                                        <span className="addr-preview-label">Preview:</span>
                                        <span className="addr-preview-value">
                                            {formatAddress(editingAddress) === ', , , , , ' ? '—' : formatAddress(editingAddress)}
                                        </span>
                                    </div>
                                )}
                            </div>

                            <div className="addr-modal-footer">
                                <button className="addr-btn addr-btn--cancel" onClick={handleAddressCancel} disabled={saving}>
                                    Cancel
                                </button>
                                <button className="addr-btn addr-btn--save" onClick={() => handleAddressSave(row)} disabled={saving}>
                                    {saving ? 'Saving\u2026' : <>{'\u2713'} Save Address</>}
                                </button>
                            </div>
                        </div>
                    </div>
                );
            })()}

            {/* ── Tracking Number Modal (required when marking Shipped) ── */}
            {trackingModal && (
                <div className="addr-modal-backdrop" onClick={(e) => e.target === e.currentTarget && setTrackingModal(null)}>
                    <div className="addr-modal addr-modal--sm">
                        <div className="addr-modal-header">
                            <div>
                                <h2 className="addr-modal-title">&#128230; Mark as Shipped</h2>
                                <p className="addr-modal-sub">Order #{trackingModal.row.order_number} &mdash; tracking number is required</p>
                            </div>
                            <button className="addr-modal-close" onClick={() => setTrackingModal(null)} title="Close">&#10005;</button>
                        </div>
                        <div className="addr-modal-body">
                            <div className={`addr-form-group${trackingError ? ' has-error' : ''}`}>
                                <label className="addr-label">
                                    Tracking Number <span className="addr-required">*</span>
                                </label>
                                <input
                                    className="addr-input"
                                    type="text"
                                    placeholder="e.g. 1Z999AA10123456784"
                                    value={trackingInput}
                                    autoFocus
                                    onChange={(e) => {
                                        setTrackingInput(e.target.value);
                                        if (trackingError) setTrackingError('');
                                    }}
                                    onKeyDown={(e) => e.key === 'Enter' && handleTrackingConfirm()}
                                />
                                {trackingError && <span className="addr-field-error">{trackingError}</span>}
                            </div>
                        </div>
                        <div className="addr-modal-footer">
                            <button className="addr-btn addr-btn--cancel" onClick={() => setTrackingModal(null)}>
                                Cancel
                            </button>
                            <button className="addr-btn addr-btn--save" onClick={handleTrackingConfirm}>
                                {'\u2713'} Confirm Shipped
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ── Quick Guide ── */}
            <div className={`db-guide${guideOpen ? '' : ' db-guide--collapsed'}`}>
                <button
                    className="db-guide-toggle"
                    onClick={() => setGuideOpen((o) => !o)}
                    aria-expanded={guideOpen}
                >
                    <span>&#9432; Quick Guide — what you can do on this page</span>
                    <span className="db-guide-chevron">{guideOpen ? '▲' : '▼'}</span>
                </button>

                {guideOpen && (
                    <div className="db-guide-body">
                        <div className="db-guide-grid">

                            {/* Card 1 — Search & Filter */}
                            <div className="db-guide-card">
                                <div className="db-guide-card-icon">&#128269;</div>
                                <div>
                                    <div className="db-guide-card-title">Search &amp; Filter Orders</div>
                                    <div className="db-guide-card-desc">
                                        Use the search bar to find orders by order number, product, status, address, or tracking number.
                                        Use the status pill buttons to narrow the view to a single status.
                                    </div>
                                </div>
                            </div>

                            {/* Card 2 — Status transitions */}
                            <div className="db-guide-card">
                                <div className="db-guide-card-icon">&#128260;</div>
                                <div>
                                    <div className="db-guide-card-title">Update Order Status</div>
                                    <div className="db-guide-card-desc">
                                        Click the coloured status pill on any editable order to see a dropdown of allowed next steps.
                                        Only valid transitions are shown — you cannot skip or reverse a step.
                                    </div>
                                    <div className="db-guide-flow">
                                        <span className="db-guide-pill" style={{background:'#fef9c3',color:'#854d0e'}}>Hold</span>
                                        <span className="db-guide-arrow">→</span>
                                        <span className="db-guide-pill" style={{background:'#dbeafe',color:'#1d4ed8'}}>Released</span>
                                        <span className="db-guide-arrow">→</span>
                                        <span className="db-guide-pill" style={{background:'#ede9fe',color:'#6d28d9'}}>Confirmed</span>
                                        <span className="db-guide-arrow">→</span>
                                        <span className="db-guide-pill" style={{background:'#d1fae5',color:'#065f46'}}>Shipped</span>
                                        <span className="db-guide-arrow db-guide-divider">|</span>
                                        <span className="db-guide-pill" style={{background:'#fee2e2',color:'#991b1b'}}>Cancelled</span>
                                        <span className="db-guide-note">(from Hold or Released)</span>
                                    </div>
                                    <div className="db-guide-callout">&#128230; Moving to <strong>Shipped</strong> will prompt you to enter a tracking number — this is mandatory.</div>
                                </div>
                            </div>

                            {/* Card 3 — Address editing */}
                            <div className="db-guide-card">
                                <div className="db-guide-card-icon">&#128205;</div>
                                <div>
                                    <div className="db-guide-card-title">Edit Delivery Address</div>
                                    <div className="db-guide-card-desc">
                                        Delivery address can <strong>only</strong> be changed while an order is on <span className="db-guide-pill db-guide-pill--inline" style={{background:'#fef9c3',color:'#854d0e'}}>Hold</span>.
                                        Click the <span className="db-guide-chip">&#9998; pencil icon</span> in the Delivery Address column to open the edit form.
                                        All six address fields (Building, Street, City, State, Country, Postal Code) are required.
                                    </div>
                                </div>
                            </div>

                            {/* Card 4 — Locked states */}
                            <div className="db-guide-card">
                                <div className="db-guide-card-icon">&#128274;</div>
                                <div>
                                    <div className="db-guide-card-title">Locked Orders</div>
                                    <div className="db-guide-card-desc">
                                        Orders with status <span className="db-guide-pill db-guide-pill--inline" style={{background:'#d1fae5',color:'#065f46'}}>Shipped</span> or
                                        <span className="db-guide-pill db-guide-pill--inline" style={{background:'#fee2e2',color:'#991b1b'}}>Cancelled</span> are
                                        <strong> permanently locked</strong> — no further status changes or address edits are permitted.
                                        All previous changes remain visible in the <strong>Activity Log</strong> tab.
                                    </div>
                                </div>
                            </div>

                        </div>
                    </div>
                )}
            </div>

            {/* Stats Bar */}
            {stats && (
                <div className="db-stats-bar">
                    <div className="db-stat-card db-stat-total">
                        <span className="db-stat-value">{stats.total.toLocaleString()}</span>
                        <span className="db-stat-label">Total Orders</span>
                    </div>
                    {stats.byStatus.map((s) => {
                        const { bg, color } = statusStyle(s.status);
                        return (
                            <div
                                key={s.status}
                                className="db-stat-card"
                                style={{ background: bg, borderColor: color + '33' }}
                            >
                                <span className="db-stat-value" style={{ color }}>{s.count.toLocaleString()}</span>
                                <span className="db-stat-label" style={{ color }}>{s.status || 'Unknown'}</span>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Toolbar */}
            <div className="db-toolbar">
                <div className="db-search-wrap">
                    <span className="db-search-icon">&#128269;</span>
                    <input
                        className="db-search"
                        type="text"
                        placeholder="Search order number, product, status, address..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                    {search && (
                        <button className="db-search-clear" onClick={() => setSearch('')} title="Clear">
                            &times;
                        </button>
                    )}
                </div>

                <div className="db-toolbar-bottom">
                    <div className="db-status-filters">
                        {STATUSES.map((s) => (
                            <button
                                key={s}
                                className={`db-filter-btn${
                                    (statusFilter === '' && s === 'All') ||
                                    statusFilter.toLowerCase() === s.toLowerCase()
                                        ? ' db-filter-btn--active'
                                        : ''
                                }`}
                                onClick={() => handleStatusFilter(s)}
                            >
                                {s}
                            </button>
                        ))}
                    </div>

                    <button
                        className={`db-export-btn${exporting ? ' db-export-btn--busy' : ''}`}
                        onClick={handleExport}
                        disabled={exporting}
                        title="Download current view as Excel"
                    >
                        {exporting ? '\u23F3 Exporting\u2026' : '\u2B07\uFE0F Export Excel'}
                    </button>
                </div>
            </div>

            {/* Table */}
            <div className="db-table-section">
                {error && (
                    <div className="upload-status error" style={{ marginBottom: '1rem' }}>
                        &#10060; {error}
                    </div>
                )}

                {loading ? (
                    <div className="loading-container">
                        <div className="spinner"></div>
                        <p>Loading orders...</p>
                    </div>
                ) : rows.length === 0 ? (
                    <div className="db-empty">
                        <span>&#128203;</span>
                        <p>
                            {debouncedSearch || statusFilter
                                ? 'No orders match your search.'
                                : 'No orders imported yet. Use the Import Data tab to upload an order file.'}
                        </p>
                    </div>
                ) : (
                    <>
                        <div className="db-table-meta">
                            Showing {(page - 1) * LIMIT + 1}&ndash;{Math.min(page * LIMIT, total)} of{' '}
                            {total.toLocaleString()} orders
                        </div>

                        <div className="db-table-wrapper">
                            <table className="db-table">
                                <thead>
                                    <tr>
                                        <th>Order #</th>
                                        <th>Product ID</th>
                                        <th>Product Type</th>
                                        <th>Qty</th>
                                        <th>Status</th>
                                        <th>Delivery Address</th>
                                        <th>Expected Delivery</th>
                                        <th>Tracking #</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.map((row) => {
                                        const { bg, color } = statusStyle(row.status);
                                        const key         = (row.status || '').toLowerCase();
                                        const nextOptions = ALLOWED_TRANSITIONS[key] || [];
                                        const isUpdating  = updatingRow === row.order_number;
                                        return (
                                            <tr key={row.order_number}>
                                                <td className="db-td-mono">{row.order_number}</td>
                                                <td className="db-td-mono">{row.product_id}</td>
                                                <td>{row.product_type || '-'}</td>
                                                <td className="db-td-num">{row.quantity?.toLocaleString()}</td>
                                                <td>
                                                    {nextOptions.length > 0 ? (
                                                        <select
                                                            className="db-status-select-pill"
                                                            style={{ background: bg, color, borderColor: color + '66' }}
                                                            value={row.status || ''}
                                                            disabled={isUpdating}
                                                            onChange={(e) =>
                                                                e.target.value !== row.status &&
                                                                handleStatusChange(row, e.target.value)
                                                            }
                                                            title="Click to change status"
                                                        >
                                                            <option value={row.status}>{isUpdating ? '⟳ Updating…' : row.status}</option>
                                                            {nextOptions.map((s) => (
                                                                <option key={s} value={s}>{s}</option>
                                                            ))}
                                                        </select>
                                                    ) : (
                                                        <span className="db-status-pill" style={{ background: bg, color }}>
                                                            {row.status || '-'}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="db-td-addr">
                                                    {key === 'hold' ? (
                                                        <div className="db-addr-display">
                                                            <span title={row.delivery_address}>{row.delivery_address || '-'}</span>
                                                            <button
                                                                className="db-addr-edit-btn"
                                                                onClick={() => setEditingAddress({ orderNumber: row.order_number, ...parseAddress(row.delivery_address) })}
                                                                title="Edit delivery address"
                                                            >&#9998;</button>
                                                        </div>
                                                    ) : (
                                                        <span title={row.delivery_address}>{row.delivery_address || '-'}</span>
                                                    )}
                                                </td>
                                                <td className="db-td-mono">{row.expected_delivery_date || '-'}</td>
                                                <td className="db-td-mono">{row.tracking_number || '-'}</td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        {/* Pagination */}
                        {totalPages > 1 && (
                            <div className="db-pagination">
                                <button className="db-page-btn" onClick={() => setPage(1)} disabled={page === 1}>
                                    &#171; First
                                </button>
                                <button className="db-page-btn" onClick={() => setPage((p) => p - 1)} disabled={page === 1}>
                                    &#8249; Prev
                                </button>
                                <span className="db-page-info">Page {page} of {totalPages}</span>
                                <button className="db-page-btn" onClick={() => setPage((p) => p + 1)} disabled={page === totalPages}>
                                    Next &#8250;
                                </button>
                                <button className="db-page-btn" onClick={() => setPage(totalPages)} disabled={page === totalPages}>
                                    Last &#187;
                                </button>
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
};

export default Dashboard;
