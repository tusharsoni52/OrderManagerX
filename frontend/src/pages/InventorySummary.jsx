import React, { useState, useEffect } from 'react';
import { inventorySummaryService } from '../services/inventorySummaryService';

const STATUS_COLORS = {
    hold:      { bg: '#fef9c3', color: '#854d0e' },
    released:  { bg: '#dbeafe', color: '#1d4ed8' },
    confirmed: { bg: '#ede9fe', color: '#6d28d9' },
    shipped:   { bg: '#d1fae5', color: '#065f46' },
    cancelled: { bg: '#fee2e2', color: '#991b1b' },
};

function statusStyle(s) {
    return STATUS_COLORS[(s || '').toLowerCase()] || { bg: '#f1f5f9', color: '#475569' };
}

const InventorySummary = () => {
    const [rows,     setRows]     = useState([]);
    const [statuses, setStatuses] = useState([]);
    const [loading,  setLoading]  = useState(true);
    const [error,    setError]    = useState('');

    useEffect(() => {
        const load = async () => {
            try {
                setLoading(true);
                setError('');
                const data = await inventorySummaryService.getSummary();
                setRows(data.rows);
                setStatuses(data.statuses);
            } catch {
                setError('Failed to load inventory summary.');
            } finally {
                setLoading(false);
            }
        };
        load();
    }, []);

    // Build pivot: { [product_type]: { [status]: { total_qty, order_count } } }
    const productTypes = [...new Set(rows.map((r) => r.product_type))].sort();

    const pivot = {};
    rows.forEach(({ product_type, status, total_qty, order_count }) => {
        if (!pivot[product_type]) pivot[product_type] = {};
        pivot[product_type][status] = { total_qty, order_count };
    });

    // Row totals per product_type
    const rowTotal = (pt) =>
        rows.filter((r) => r.product_type === pt).reduce((s, r) => s + (r.total_qty || 0), 0);

    // Column totals per status
    const colTotal = (st) =>
        rows.filter((r) => r.status === st).reduce((s, r) => s + (r.total_qty || 0), 0);

    const grandTotal = rows.reduce((s, r) => s + (r.total_qty || 0), 0);

    return (
        <div className="is-page">
            <div className="is-header">
                <h1 className="is-title">&#128202; Inventory Summary</h1>
                <p className="is-subtitle">Total quantity of products by type and fulfilment status</p>
            </div>

            {error && (
                <div className="upload-status error" style={{ marginBottom: '1rem' }}>
                    &#10060; {error}
                </div>
            )}

            {loading ? (
                <div className="loading-container">
                    <div className="spinner"></div>
                    <p>Loading summary&hellip;</p>
                </div>
            ) : productTypes.length === 0 ? (
                <div className="db-empty">
                    <span>&#128203;</span>
                    <p>No order data yet. Import orders from the Import Data tab first.</p>
                </div>
            ) : (
                <div className="is-table-wrapper">
                    <table className="is-table">
                        <thead>
                            <tr>
                                <th className="is-th-type">Product Type</th>
                                {statuses.map((s) => {
                                    const { bg, color } = statusStyle(s);
                                    return (
                                        <th
                                            key={s}
                                            className="is-th-status"
                                            style={{ background: bg, color }}
                                        >
                                            {s}
                                        </th>
                                    );
                                })}
                                <th className="is-th-total">Total Units</th>
                            </tr>
                        </thead>
                        <tbody>
                            {productTypes.map((pt) => (
                                <tr key={pt} className="is-row">
                                    <td className="is-td-type">{pt}</td>
                                    {statuses.map((s) => {
                                        const cell = pivot[pt]?.[s];
                                        const { color } = statusStyle(s);
                                        return (
                                            <td key={s} className="is-td-qty">
                                                {cell ? (
                                                    <>
                                                        <span className="is-qty-main" style={{ color }}>
                                                            {cell.total_qty.toLocaleString()}
                                                        </span>
                                                        <span className="is-qty-sub">
                                                            {cell.order_count} order{cell.order_count !== 1 ? 's' : ''}
                                                        </span>
                                                    </>
                                                ) : (
                                                    <span className="is-qty-nil">—</span>
                                                )}
                                            </td>
                                        );
                                    })}
                                    <td className="is-td-row-total">
                                        {rowTotal(pt).toLocaleString()}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                        <tfoot>
                            <tr className="is-footer-row">
                                <td className="is-td-type is-footer-label">Total</td>
                                {statuses.map((s) => (
                                    <td key={s} className="is-td-qty is-footer-qty">
                                        {colTotal(s).toLocaleString()}
                                    </td>
                                ))}
                                <td className="is-td-row-total is-grand-total">
                                    {grandTotal.toLocaleString()}
                                </td>
                            </tr>
                        </tfoot>
                    </table>
                </div>
            )}
        </div>
    );
};

export default InventorySummary;
