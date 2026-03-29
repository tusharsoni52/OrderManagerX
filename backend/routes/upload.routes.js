const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const XLSX = require('xlsx');
const authMiddleware = require('../middleware/auth.middleware');
const database = require('../config/database');

const router = express.Router();

// Ensure uploads directory exists
const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const ALLOWED_EXTS = ['.xlsx', '.xls', '.csv'];

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOAD_DIR),
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        const uniqueName = `upload-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
        cb(null, uniqueName);
    },
});

const fileFilter = (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();

    // No extension or empty name → Invalid File
    if (!file.originalname || !ext) {
        const err = new Error('Invalid File');
        err.code = 'INVALID_FILE';
        return cb(err, false);
    }

    // Has an extension but not in the supported list → Unsupported File
    if (!ALLOWED_EXTS.includes(ext)) {
        const err = new Error('Unsupported File. Only Excel (.xlsx, .xls) and CSV (.csv) files are allowed.');
        err.code = 'UNSUPPORTED_FILE';
        return cb(err, false);
    }

    cb(null, true);
};

const upload = multer({
    storage,
    fileFilter,
    limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
});

// ── Helper: parse file into row objects ──────────────────────────────────────
function parseFile(filePath) {
    try {
        const workbook = XLSX.readFile(filePath);
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        return XLSX.utils.sheet_to_json(worksheet, { defval: '' });
    } catch (e) {
        throw new Error('Invalid File: could not parse the uploaded file.');
    }
}

// ── Helper: upsert one row into order_book ───────────────────────────────────
async function upsertOrderRow(row) {
    const orderNumber = row['Order Number'];
    if (orderNumber === '' || orderNumber === null || orderNumber === undefined) return null;

    const productId      = String(row['Product ID']             ?? '').trim();
    const productType    = String(row['Product Type']           ?? '').trim();
    const quantity       = parseInt(row['Quantity'], 10) || 0;
    const status         = String(row['Status']                 ?? '').trim();
    const deliveryAddr   = String(row['Delivery Address']       ?? '').trim();
    const expectedDate   = String(row['Expected Delivery Date'] ?? '').trim();
    const trackingNum    = String(row['Tracking Number']        ?? '').trim();

    const existing = await database.get(
        'SELECT id FROM order_book WHERE order_number = ?',
        [orderNumber]
    );

    if (existing) {
        await database.run(
            `UPDATE order_book
             SET product_id = ?, product_type = ?, quantity = ?, status = ?,
                 delivery_address = ?, expected_delivery_date = ?,
                 tracking_number = ?, updated_at = CURRENT_TIMESTAMP
             WHERE order_number = ?`,
            [productId, productType, quantity, status, deliveryAddr, expectedDate, trackingNum, orderNumber]
        );
        return 'updated';
    } else {
        await database.run(
            `INSERT INTO order_book
               (order_number, product_id, product_type, quantity, status,
                delivery_address, expected_delivery_date, tracking_number)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [orderNumber, productId, productType, quantity, status, deliveryAddr, expectedDate, trackingNum]
        );
        return 'inserted';
    }
}

// ── All upload routes require authentication ─────────────────────────────────
router.use(authMiddleware);

// POST /api/upload
router.post('/', (req, res) => {
    upload.single('file')(req, res, async (err) => {
        // ── Multer / filter errors ───────────────────────────────────────────
        if (err) {
            if (err.code === 'LIMIT_FILE_SIZE') {
                return res.status(400).json({ error: 'File too large. Maximum allowed size is 10 MB.' });
            }
            if (err.code === 'UNSUPPORTED_FILE') {
                return res.status(400).json({ error: 'Unsupported File. Only Excel (.xlsx, .xls) and CSV (.csv) files are allowed.' });
            }
            // INVALID_FILE or anything else
            return res.status(400).json({ error: 'Invalid File' });
        }

        if (!req.file) {
            return res.status(400).json({ error: 'Invalid File' });
        }

        // ── Parse & upsert ───────────────────────────────────────────────────
        const filePath = req.file.path;
        let rows;

        try {
            rows = parseFile(filePath);
        } catch (parseErr) {
            fs.unlink(filePath, () => {});
            return res.status(400).json({ error: 'Invalid File: could not parse the uploaded file.' });
        }

        if (!rows || rows.length === 0) {
            fs.unlink(filePath, () => {});
            return res.status(400).json({ error: 'Invalid File: the file appears to be empty.' });
        }

        let inserted = 0;
        let updated  = 0;
        let skipped  = 0;
        const processedRows = [];

        try {
            await database.run('BEGIN');
            for (const row of rows) {
                const result = await upsertOrderRow(row);
                if (result === 'inserted') {
                    inserted++;
                    processedRows.push({ ...row, _action: 'Inserted' });
                } else if (result === 'updated') {
                    updated++;
                    processedRows.push({ ...row, _action: 'Updated' });
                } else {
                    skipped++;
                }
            }
            await database.run('COMMIT');
        } catch (dbErr) {
            await database.run('ROLLBACK').catch(() => {});
            console.error('DB upsert error:', dbErr);
            fs.unlink(filePath, () => {});
            return res.status(500).json({ error: 'Failed to save records to the database.' });
        }

        // Clean up the uploaded file after processing
        fs.unlink(filePath, () => {});

        return res.json({
            message: `File processed successfully. ${inserted} inserted, ${updated} updated.`,
            inserted,
            updated,
            skipped,
            total: inserted + updated + skipped,
            rows: processedRows,
        });
    });
});

module.exports = router;
