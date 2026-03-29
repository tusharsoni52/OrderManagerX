require('dotenv').config();
const express = require('express');
const cors = require('cors');
const database = require('./config/database');

// Import routes
const authRoutes      = require('./routes/auth.routes');
const uploadRoutes    = require('./routes/upload.routes');
const orderbookRoutes = require('./routes/orderbook.routes');
const auditRoutes     = require('./routes/audit.routes');

const app = express();
const PORT = process.env.PORT || 5001;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// API Routes
app.use('/api/auth',      authRoutes);
app.use('/api/upload',    uploadRoutes);
app.use('/api/orderbook', orderbookRoutes);
app.use('/api/audit',     auditRoutes);

// Health check endpoint
app.get('/api/health', (req, res) => {
    res.json({ status: 'OK', message: 'OrderManagerX API is running' });
});

// Error handling middleware
app.use((err, req, res, next) => {
    console.error('Error:', err);
    res.status(500).json({ error: 'Internal server error' });
});

// Initialize database and start server
database.connect()
    .then(() => {
        app.listen(PORT, () => {
            console.log(`Server running on http://localhost:${PORT}`);
            console.log('API Endpoints:');
            console.log('  POST /api/auth/register');
            console.log('  POST /api/auth/login');
            console.log('  GET  /api/orderbook (protected)');
            console.log('  GET  /api/orderbook/stats (protected)');
            console.log('  POST /api/upload (protected)');
        });
    })
    .catch((err) => {
        console.error('Failed to start server:', err);
        process.exit(1);
    });

// Graceful shutdown
process.on('SIGINT', async () => {
    console.log('\nShutting down gracefully...');
    await database.close();
    process.exit(0);
});
