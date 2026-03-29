const express = require('express');
const authMiddleware = require('../middleware/auth.middleware');
const database = require('../config/database');

const router = express.Router();

router.use(authMiddleware);

// GET /api/audit/stats — status-change counts for the last 15 days (donut + daily bar chart)
router.get('/stats', async (req, res) => {
    try {
        const byStatus = await database.all(
            `SELECT new_value AS status, COUNT(*) AS count
             FROM audit_trail
             WHERE change_type = 'status'
               AND changed_at >= datetime('now', '-15 days')
             GROUP BY new_value
             ORDER BY count DESC`
        );

        const daily = await database.all(
            `SELECT date(changed_at) AS date,
                    new_value        AS status,
                    COUNT(*)         AS count
             FROM audit_trail
             WHERE change_type = 'status'
               AND changed_at >= datetime('now', '-15 days')
             GROUP BY date(changed_at), new_value
             ORDER BY date ASC`
        );

        res.json({ byStatus, daily });
    } catch (err) {
        console.error('Audit stats error:', err);
        res.status(500).json({ error: 'Failed to fetch audit stats.' });
    }
});

// GET /api/audit  — paginated audit trail with optional search
router.get('/', async (req, res) => {
    try {
        const page   = Math.max(1, parseInt(req.query.page,  10) || 1);
        const limit  = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
        const offset = (page - 1) * limit;
        const search = (req.query.search || '').trim();

        const conditions = [];
        const params     = [];

        if (search) {
            conditions.push(
                '(CAST(at.order_number AS TEXT) LIKE ? OR u.username LIKE ? OR u.name LIKE ?)'
            );
            const like = `%${search}%`;
            params.push(like, like, like);
        }

        const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

        const [{ total }] = await database.all(
            `SELECT COUNT(*) AS total
             FROM audit_trail at
             JOIN users u ON at.user_id = u.id
             ${where}`,
            params
        );

        const rows = await database.all(
            `SELECT at.id,
                    at.order_number,
                    u.username,
                    u.name,
                    at.change_type,
                    at.original_value,
                    at.new_value,
                    at.changed_at
             FROM audit_trail at
             JOIN users u ON at.user_id = u.id
             ${where}
             ORDER BY at.changed_at DESC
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
        console.error('Audit trail fetch error:', err);
        res.status(500).json({ error: 'Failed to fetch audit trail.' });
    }
});

module.exports = router;
