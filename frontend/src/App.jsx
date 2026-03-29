import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import MainLayout from './components/MainLayout';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import FileUpload from './pages/FileUpload';
import AuditTrail from './pages/AuditTrail';
import InventorySummary from './pages/InventorySummary';

// Pages that render their own full-screen layout (no shared Navbar)
const STANDALONE_ROUTES = ['/login', '/register', '/upload', '/dashboard', '/inventory', '/audit'];

function AppLayout() {
    const location = useLocation();
    const isStandalone = STANDALONE_ROUTES.some((p) => location.pathname.startsWith(p));

    return (
        <div className={isStandalone ? '' : 'app'}>
            <Routes>
                <Route path="/" element={<Navigate to="/upload" replace />} />
                <Route path="/login"    element={<Login />} />
                <Route path="/register" element={<Register />} />

                {/* Upload + Dashboard share MainLayout with tab navigation */}
                <Route
                    element={
                        <ProtectedRoute>
                            <MainLayout />
                        </ProtectedRoute>
                    }
                >
                    <Route path="/upload"    element={<FileUpload />} />
                    <Route path="/dashboard" element={<Dashboard />} />
                    <Route path="/inventory" element={<InventorySummary />} />
                    <Route path="/audit"     element={<AuditTrail />} />
                </Route>
            </Routes>
        </div>
    );
}

function App() {
    return (
        <Router>
            <AuthProvider>
                <AppLayout />
            </AuthProvider>
        </Router>
    );
}

export default App;

