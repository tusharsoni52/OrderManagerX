import React, { useState, useEffect, useCallback } from 'react';
import { auditTrailService } from '../services/auditTrailService';

const STATUS_COLORS = {
    hold:      { bg: '#fef9c3', color: '#854d0e' },
    released:  { bg: '#dbeafe', color: '#1d4ed8' },
    confirmed: { bg: '#ede9fe', color: '#6d28d9' },
    shipped:   { bg: '#d1fae5', color: '#065f46' },
    cancelled: { bg: '#fee2e2', color: '#991b1b' },
};

/* ── Chart colour palette (keyed by lowercase status) ── */
const CHART_COLORS = {
    shipped:   '#10b981',
    cancelled: '#ef4444',
    confirmed: '#7c3aed',
    released:  '#3b82f6',
    hold:      '#f59e0b',
};

/* ── Donut chart: all status-change destinations last 15 days ── */
function DonutChart({ byStatus }) {
    const filtered = (byStatus || []).filter(d => d.count > 0);
    const total    = filtered.reduce((s, d) => s + d.count, 0);

    if (total === 0) return <p className="at-chart-empty">No status changes recorded in the last 15 days.</p>;

    const R = 58, CIRC = 2 * Math.PI * R, GAP = 2;
    let cumulative = 0;
    const segments = filtered.map(d => {
        const rawStroke = (d.count / total) * CIRC;
        const stroke    = Math.max(0, rawStroke - GAP);
        const angle     = (cumulative / CIRC) * 360 - 90;
        cumulative += rawStroke;
        return { ...d, stroke, angle, color: CHART_COLORS[d.status.toLowerCase()] || '#94a3b8' };
    });

    return (
        <div className="at-donut-wrap">
            <svg viewBox="0 0 180 180" className="at-donut-svg">
                {segments.map(s => (
                    <circle key={s.status} cx="90" cy="90" r={R}
                        fill="none" stroke={s.color} strokeWidth="22"
                        strokeDasharray={`${s.stroke} ${CIRC}`}
                        transform={`rotate(${s.angle}, 90, 90)`}
                    />
                ))}
                <text x="90" y="88" textAnchor="middle"
                    style={{ fontSize: '22px', fontWeight: '700', fill: '#1e293b' }}>{total}</text>
                <text x="90" y="106" textAnchor="middle"
                    style={{ fontSize: '11px', fill: '#64748b' }}>changes</text>
            </svg>
            <div className="at-donut-legend">
                {filtered.map(d => {
                    const color = CHART_COLORS[d.status.toLowerCase()] || '#94a3b8';
                    const pct   = Math.round((d.count / total) * 100);
                    return (
                        <div key={d.status} className="at-legend-item">
                            <span className="at-legend-dot" style={{ background: color }} />
                            <span className="at-legend-name">{d.status}</span>
                            <span className="at-legend-count">{d.count}</span>
                            <span className="at-legend-pct">({pct}%)</span>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

/* ── Daily stacked bar chart: Shipped + Cancelled for last 15 days ── */
function DailyBarChart({ daily }) {
    const days = Array.from({ length: 15 }, (_, i) => {
        const d = new Date();
        d.setDate(d.getDate() - (14 - i));
        return d.toISOString().slice(0, 10);
    });

    const byDate = {};
    (daily || []).forEach(r => {
        if (!byDate[r.date]) byDate[r.date] = {};
        byDate[r.date][r.status.toLowerCase()] = r.count;
    });

    const bars = days.map(date => ({
        date,
        shipped:   (byDate[date] || {}).shipped   || 0,
        cancelled: (byDate[date] || {}).cancelled || 0,
    }));

    const maxTotal = Math.max(...bars.map(b => b.shipped + b.cancelled), 1);
    const yMax     = Math.ceil(maxTotal / 5) * 5 || 5;
    const yMid     = Math.ceil(yMax / 2);

    const W = 400, H = 160;
    const PL = 30, PB = 28, PT = 10, PR = 8;
    const cW = W - PL - PR, cH = H - PT - PB;
    const slot  = cW / bars.length;
    const bW    = Math.max(4, slot - 3);
    const scaleY = v => PT + cH - (v / yMax) * cH;

    return (
        <div className="at-barchart-wrap">
            <svg viewBox={`0 0 ${W} ${H}`} className="at-barchart-svg">
                {[0, yMid, yMax].map(tick => {
                    const y = scaleY(tick);
                    return (
                        <g key={tick}>
                            <line x1={PL} y1={y} x2={W - PR} y2={y} stroke="#e2e8f0" strokeWidth="1" />
                            <text x={PL - 4} y={y + 4} textAnchor="end"
                                style={{ fontSize: '9px', fill: '#94a3b8' }}>{tick}</text>
                        </g>
                    );
                })}
                {bars.map((b, i) => {
                    const x     = PL + i * slot + (slot - bW) / 2;
                    const baseY = PT + cH;
                    const shipH = (b.shipped   / yMax) * cH;
                    const cnclH = (b.cancelled / yMax) * cH;
                    const label = i % 5 === 0 || i === 14;
                    return (
                        <g key={b.date}>
                            {b.shipped   > 0 && <rect x={x} y={baseY - shipH}           width={bW} height={shipH} fill="#10b981" rx="1" />}
                            {b.cancelled > 0 && <rect x={x} y={baseY - shipH - cnclH}   width={bW} height={cnclH} fill="#ef4444" rx="1" />}
                            {label && (
                                <text x={x + bW / 2} y={H - 6} textAnchor="middle"
                                    style={{ fontSize: '8px', fill: '#94a3b8' }}>{b.date.slice(5)}</text>
                            )}
                        </g>
                    );
                })}
                <line x1={PL} y1={PT + cH} x2={W - PR} y2={PT + cH} stroke="#cbd5e1" strokeWidth="1" />
            </svg>
            <div className="at-bar-legend">
                <span className="at-legend-item">
                    <span className="at-legend-dot" style={{ background: '#10b981' }} />
                    <span className="at-legend-name">Shipped</span>
                </span>
                <span className="at-legend-item">
                    <span className="at-legend-dot" style={{ background: '#ef4444' }} />
                    <span className="at-legend-name">Cancelled</span>
                </span>
            </div>
        </div>
    );
}



function statusStyle(s) {
    return STATUS_COLORS[(s || '').toLowerCase()] || { bg: '#f1f5f9', color: '#475569' };
}

function formatDate(iso) {
    if (!iso) return '-';
    const d = new Date(iso);
    return d.toLocaleString(undefined, {
        year: 'numeric', month: 'short', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
}

const LIMIT = 20;

const AuditTrail = () => {
    const [rows,            setRows]            = useState([]);
    const [total,           setTotal]           = useState(0);
    const [totalPages,      setTotalPages]      = useState(1);
    const [page,            setPage]            = useState(1);
    const [search,          setSearch]          = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [loading,         setLoading]         = useState(true);
    const [error,           setError]           = useState('');
    const [statsData,       setStatsData]       = useState({ byStatus: [], daily: [] });
    const [statsLoading,    setStatsLoading]    = useState(true);

    const loadAuditTrail = useCallback(async () => {
        try {
            setLoading(true);
            setError('');
            const data = await auditTrailService.getAuditTrail({
                search: debouncedSearch,
                page,
                limit: LIMIT,
            });
            setRows(data.data);
            setTotal(data.total);
            setTotalPages(data.totalPages);
        } catch {
            setError('Failed to load audit trail.');
        } finally {
            setLoading(false);
        }
    }, [debouncedSearch, page]);

    // Debounce search by 350 ms
    useEffect(() => {
        const t = setTimeout(() => { setDebouncedSearch(search); setPage(1); }, 350);
        return () => clearTimeout(t);
    }, [search]);

    useEffect(() => { loadAuditTrail(); }, [debouncedSearch, page]);

    // Load chart stats once on mount
    useEffect(() => {
        auditTrailService.getStats()
            .then(data => setStatsData(data))
            .catch(() => {})
            .finally(() => setStatsLoading(false));
    }, []);

    return (
        <div className="db-page">

            {/* Page Header */}
            <div className="at-header">
                <h1 className="at-title">&#128196; Activity Log</h1>
                <p className="at-subtitle">
                    Complete history of all status changes made by users.
                    {total > 0 && <strong> {total.toLocaleString()} record{total !== 1 ? 's' : ''} total.</strong>}
                </p>
            </div>

            {/* Charts panel */}
            <div className="at-charts-panel">
                <div className="at-chart-card">
                    <h3 className="at-chart-title">Status Transitions — Last 15 Days</h3>
                    {statsLoading
                        ? <div className="at-chart-loading">Loading chart&hellip;</div>
                        : <DonutChart byStatus={statsData.byStatus} />
                    }
                </div>
                <div className="at-chart-card">
                    <h3 className="at-chart-title">Daily Shipped &amp; Cancelled</h3>
                    {statsLoading
                        ? <div className="at-chart-loading">Loading chart&hellip;</div>
                        : <DailyBarChart daily={statsData.daily} />
                    }
                </div>
            </div>

            {/* Search */}
            <div className="db-toolbar" style={{ marginBottom: '1rem' }}>
                <div className="db-search-wrap">
                    <span className="db-search-icon">&#128269;</span>
                    <input
                        className="db-search"
                        type="text"
                        placeholder="Search by order number or username..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                    {search && (
                        <button className="db-search-clear" onClick={() => setSearch('')} title="Clear">
                            &times;
                        </button>
                    )}
                </div>
            </div>

            {/* Table */}
            <div className="db-table-section">
                {error && (
                    <div className="upload-status error" style={{ margin: '1rem' }}>
                        &#10060; {error}
                    </div>
                )}

                {loading ? (
                    <div className="loading-container">
                        <div className="spinner"></div>
                        <p>Loading audit trail...</p>
                    </div>
                ) : rows.length === 0 ? (
                    <div className="db-empty">
                        <span>&#128196;</span>
                        <p>
                            {debouncedSearch
                                ? 'No records match your search.'
                                : 'No status changes recorded yet. Update an order status from the Dashboard tab.'}
                        </p>
                    </div>
                ) : (
                    <>
                        <div className="db-table-meta">
                            Showing {(page - 1) * LIMIT + 1}&ndash;{Math.min(page * LIMIT, total)} of{' '}
                            {total.toLocaleString()} records
                        </div>

                        <div className="db-table-wrapper">
                            <table className="db-table">
                                <thead>
                                    <tr>
                                        <th>#</th>
                                        <th>Order #</th>
                                        <th>Changed By</th>
                                        <th>Type</th>
                                        <th>From</th>
                                        <th>To</th>
                                        <th>Date &amp; Time</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.map((row) => {
                                        const isAddress = row.change_type === 'address';
                                        const fromStyle = statusStyle(row.original_value);
                                        const toStyle   = statusStyle(row.new_value);
                                        return (
                                            <tr key={row.id}>
                                                <td className="db-td-mono" style={{ color: '#94a3b8' }}>
                                                    {row.id}
                                                </td>
                                                <td className="db-td-mono">{row.order_number}</td>
                                                <td>
                                                    <div className="at-user-cell">
                                                        <span className="at-user-name">{row.name || row.username}</span>
                                                        <span className="at-user-handle">@{row.username}</span>
                                                    </div>
                                                </td>
                                                <td>
                                                    <span className={`at-type-badge at-type-${isAddress ? 'address' : 'status'}`}>
                                                        {isAddress ? '\uD83D\uDCCD Address' : '\uD83D\uDD04 Status'}
                                                    </span>
                                                </td>
                                                <td>
                                                    {isAddress ? (
                                                        <span className="at-addr-value" title={row.original_value}>{row.original_value || '(empty)'}</span>
                                                    ) : (
                                                        <span className="db-status-pill" style={{ background: fromStyle.bg, color: fromStyle.color }}>
                                                            {row.original_value}
                                                        </span>
                                                    )}
                                                </td>
                                                <td>
                                                    <div className="at-arrow-cell">
                                                        <span className="at-arrow">&#8594;</span>
                                                        {isAddress ? (
                                                            <span className="at-addr-value" title={row.new_value}>{row.new_value || '(empty)'}</span>
                                                        ) : (
                                                            <span className="db-status-pill" style={{ background: toStyle.bg, color: toStyle.color }}>
                                                                {row.new_value}
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="db-td-mono" style={{ whiteSpace: 'nowrap' }}>
                                                    {formatDate(row.changed_at)}
                                                </td>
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

export default AuditTrail;
