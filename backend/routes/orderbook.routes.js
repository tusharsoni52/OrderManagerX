const express = require('express');
const authMiddleware = require('../middleware/auth.middleware');
const database = require('../config/database');
const XLSX    = require('xlsx');

const router = express.Router();

router.use(authMiddleware);

// Allowed status transitions (values are the correctly-cased target statuses)
const ALLOWED_TRANSITIONS = {
    hold:      ['Released', 'Cancelled'],
    released:  ['Confirmed', 'Cancelled'],
    confirmed: ['Shipped'],
};

// GET /api/orderbook
// Query params: search, status, page (1-based), limit
router.get('/', async (req, res) => {
    try {
        const search  = (req.query.search  || '').trim();
        const status  = (req.query.status  || '').trim();
        const page    = Math.max(1, parseInt(req.query.page,  10) || 1);
        const limit   = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
        const offset  = (page - 1) * limit;

        const conditions = [];
        const params     = [];

        if (search) {
            conditions.push(
                `(CAST(order_number AS TEXT) LIKE ?
                  OR product_id   LIKE ?
                  OR product_type LIKE ?
                  OR status       LIKE ?
                  OR delivery_address LIKE ?
                  OR tracking_number  LIKE ?)`
            );
            const like = `%${search}%`;
            params.push(like, like, like, like, like, like);
        }

        if (status) {
            conditions.push('LOWER(status) = ?');
            params.push(status.toLowerCase());
        }

        const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

        const [{ total }] = await database.all(
            `SELECT COUNT(*) AS total FROM order_book ${where}`,
            params
        );

        const rows = await database.all(
            `SELECT order_number, product_id, product_type, quantity, status,
                    delivery_address, expected_delivery_date, tracking_number,
                    created_at, updated_at
             FROM order_book
             ${where}
             ORDER BY order_number DESC
             LIMIT ? OFFSET ?`,
            [...params, limit, offset]
        );

        res.json({
            data:       rows,
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
        });
    } catch (err) {
        console.error('OrderBook fetch error:', err);
        res.status(500).json({ error: 'Failed to fetch order book data' });
    }
});

// GET /api/orderbook/export — download all matching orders as Excel
router.get('/export', async (req, res) => {
    try {
        const search = (req.query.search || '').trim();
        const status = (req.query.status || '').trim();

        const conditions = [];
        const params     = [];

        if (search) {
            conditions.push(
                `(CAST(order_number AS TEXT) LIKE ?
                  OR product_id   LIKE ?
                  OR product_type LIKE ?
                  OR status       LIKE ?
                  OR delivery_address LIKE ?
                  OR tracking_number  LIKE ?)`
            );
            const like = `%${search}%`;
            params.push(like, like, like, like, like, like);
        }
        if (status) {
            conditions.push('LOWER(status) = ?');
            params.push(status.toLowerCase());
        }

        const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

        const rows = await database.all(
            `SELECT order_number, product_id, product_type, quantity, status,
                    delivery_address, expected_delivery_date, tracking_number,
                    created_at, updated_at
             FROM order_book
             ${where}
             ORDER BY order_number DESC`,
            params
        );

        // Rename columns for a clean spreadsheet header
        const sheetData = rows.map(r => ({
            'Order Number':           r.order_number,
            'Product ID':             r.product_id,
            'Product Type':           r.product_type,
            'Quantity':               r.quantity,
            'Status':                 r.status,
            'Delivery Address':       r.delivery_address || '',
            'Expected Delivery Date': r.expected_delivery_date || '',
            'Tracking Number':        r.tracking_number || '',
            'Created At':             r.created_at,
            'Updated At':             r.updated_at,
        }));

        const ws = XLSX.utils.json_to_sheet(sheetData);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Orders');

        // Auto-fit column widths
        const colWidths = Object.keys(sheetData[0] || {}).map(key => ({
            wch: Math.max(key.length, ...sheetData.map(r => String(r[key] || '').length))
        }));
        ws['!cols'] = colWidths;

        const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
        const timestamp = new Date().toISOString().slice(0, 10);
        const filename  = `orders-export-${timestamp}.xlsx`;

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(buf);
    } catch (err) {
        console.error('Export error:', err);
        res.status(500).json({ error: 'Failed to export orders.' });
    }
});

// GET /api/orderbook/stats  — summary counts per status
router.get('/stats', async (req, res) => {
    try {
        const rows = await database.all(
            `SELECT status, COUNT(*) AS count FROM order_book GROUP BY status ORDER BY count DESC`
        );
        const total = await database.get(`SELECT COUNT(*) AS total FROM order_book`);
        res.json({ byStatus: rows, total: total.total });
    } catch (err) {
        console.error('OrderBook stats error:', err);
        res.status(500).json({ error: 'Failed to fetch stats' });
    }
});

// GET /api/orderbook/summary — total quantity per product_type × status (pivot data)
router.get('/summary', async (req, res) => {
    try {
        const rows = await database.all(
            `SELECT
                COALESCE(NULLIF(TRIM(product_type), ''), 'Unknown') AS product_type,
                status,
                SUM(quantity) AS total_qty,
                COUNT(*)      AS order_count
             FROM order_book
             GROUP BY product_type, status
             ORDER BY product_type ASC, status ASC`
        );
        // Derive sorted unique status list from data
        const statuses = [...new Set(rows.map((r) => r.status).filter(Boolean))].sort();
        res.json({ rows, statuses });
    } catch (err) {
        console.error('Summary error:', err);
        res.status(500).json({ error: 'Failed to fetch inventory summary.' });
    }
});

// PUT /api/orderbook/:orderNumber/status — update a single order's status
router.put('/:orderNumber/status', async (req, res) => {
    try {
        const orderNumber = parseInt(req.params.orderNumber, 10);
        const { status: newStatus, tracking_number } = req.body;
        const userId = req.user.userId;

        if (!orderNumber || isNaN(orderNumber)) {
            return res.status(400).json({ error: 'Invalid order number.' });
        }
        if (!newStatus || typeof newStatus !== 'string') {
            return res.status(400).json({ error: 'New status is required.' });
        }

        const order = await database.get(
            'SELECT order_number, status FROM order_book WHERE order_number = ?',
            [orderNumber]
        );
        if (!order) {
            return res.status(404).json({ error: 'Order not found.' });
        }

        const currentKey = (order.status || '').toLowerCase();
        const allowed     = ALLOWED_TRANSITIONS[currentKey];

        if (!allowed) {
            return res.status(400).json({
                error: `Status '${order.status}' cannot be modified.`,
            });
        }

        const allowedLower = allowed.map((s) => s.toLowerCase());
        const newKey       = (newStatus || '').toLowerCase();

        if (!allowedLower.includes(newKey)) {
            return res.status(400).json({
                error: `Cannot transition from '${order.status}' to '${newStatus}'. Allowed: ${allowed.join(', ')}.`,
            });
        }

        // Use the correctly-cased version from the allowed list
        const targetStatus = allowed[allowedLower.indexOf(newKey)];

        // Tracking number is mandatory when shipping
        if (targetStatus === 'Shipped') {
            const trackingTrimmed = (tracking_number || '').trim();
            if (!trackingTrimmed) {
                return res.status(400).json({ error: 'Tracking number is required when marking an order as Shipped.' });
            }
            await database.run(
                'UPDATE order_book SET status = ?, tracking_number = ?, updated_at = CURRENT_TIMESTAMP WHERE order_number = ?',
                [targetStatus, trackingTrimmed, orderNumber]
            );
        } else {
            await database.run(
                'UPDATE order_book SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE order_number = ?',
                [targetStatus, orderNumber]
            );
        }

        await database.run(
            'INSERT INTO audit_trail (order_number, user_id, change_type, original_value, new_value) VALUES (?, ?, ?, ?, ?)',
            [orderNumber, userId, 'status', order.status, targetStatus]
        );

        res.json({
            success: true,
            orderNumber,
            originalStatus: order.status,
            newStatus: targetStatus,
        });
    } catch (err) {
        console.error('Status update error:', err);
        res.status(500).json({ error: 'Failed to update status.' });
    }
});

// PUT /api/orderbook/:orderNumber/address — update delivery address for Hold orders only
router.put('/:orderNumber/address', async (req, res) => {
    try {
        const orderNumber = parseInt(req.params.orderNumber, 10);
        const { delivery_address } = req.body;
        const userId = req.user.userId;

        if (!orderNumber || isNaN(orderNumber)) {
            return res.status(400).json({ error: 'Invalid order number.' });
        }
        if (typeof delivery_address !== 'string' || !delivery_address.trim()) {
            return res.status(400).json({ error: 'Delivery address cannot be empty.' });
        }

        const order = await database.get(
            'SELECT order_number, status, delivery_address FROM order_book WHERE order_number = ?',
            [orderNumber]
        );
        if (!order) {
            return res.status(404).json({ error: 'Order not found.' });
        }
        if ((order.status || '').toLowerCase() !== 'hold') {
            return res.status(400).json({ error: 'Delivery address can only be changed for orders on Hold.' });
        }

        const newAddress = delivery_address.trim();
        const oldAddress = order.delivery_address || '';

        if (oldAddress === newAddress) {
            return res.status(400).json({ error: 'New address is the same as the current address.' });
        }

        await database.run(
            'UPDATE order_book SET delivery_address = ?, updated_at = CURRENT_TIMESTAMP WHERE order_number = ?',
            [newAddress, orderNumber]
        );
        await database.run(
            'INSERT INTO audit_trail (order_number, user_id, change_type, original_value, new_value) VALUES (?, ?, ?, ?, ?)',
            [orderNumber, userId, 'address', oldAddress, newAddress]
        );

        res.json({ success: true, orderNumber, originalAddress: oldAddress, newAddress });
    } catch (err) {
        console.error('Address update error:', err);
        res.status(500).json({ error: 'Failed to update delivery address.' });
    }
});

module.exports = router;
