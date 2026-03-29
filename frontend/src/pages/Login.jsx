import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const Login = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const { login, isAuthenticated } = useAuth();

    const [formData, setFormData] = useState({ username: '', password: '' });
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [errorKey, setErrorKey] = useState(0); // used to re-trigger shake animation

    useEffect(() => {
        if (isAuthenticated) {
            navigate('/upload');
        }
    }, [isAuthenticated, navigate]);

    useEffect(() => {
        if (location.state?.message) {
            // Redirect came with a message (e.g. after session expired)
        }
    }, [location]);

    const handleChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
        if (error) setError('');
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            await login(formData); // sends { username, password }
            navigate('/upload');
        } catch (err) {
            setError('Authentication failed. Please check your username and password.');
            setErrorKey((k) => k + 1); // re-trigger animation
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="login-page">
            {/* ── Left: Branding Panel ── */}
            <div className="login-branding">
                <div className="login-brand-content">
                    <span className="login-logo">📋</span>
                    <h1>OrderManagerX</h1>
                    <p className="login-tagline">
                        Your complete order management platform — built for speed and simplicity.
                    </p>
                    <div className="login-features">
                        <div className="login-feature-item">
                            <span className="login-feature-icon">✓</span>
                            Centralized order tracking &amp; history
                        </div>
                        <div className="login-feature-item">
                            <span className="login-feature-icon">✓</span>
                            Bulk import via Excel &amp; CSV files
                        </div>
                        <div className="login-feature-item">
                            <span className="login-feature-icon">✓</span>
                            Real-time inventory management
                        </div>
                    </div>
                </div>
            </div>

            {/* ── Right: Login Form ── */}
            <div className="login-form-section">
                <div className="login-form-card">
                    <div className="login-form-header">
                        <h2>Welcome Back</h2>
                        <p>Sign in to your account to continue</p>
                    </div>

                    {error && (
                        <div className="login-error-message" key={errorKey}>
                            <span style={{ fontSize: '1rem', flexShrink: 0 }}>⚠️</span>
                            {error}
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="login-form" noValidate>
                        {/* Username */}
                        <div className="form-group">
                            <label htmlFor="username">Username</label>
                            <div className="login-input-wrapper">
                                <span className="login-input-icon">👤</span>
                                <input
                                    type="text"
                                    id="username"
                                    name="username"
                                    value={formData.username}
                                    onChange={handleChange}
                                    required
                                    autoComplete="username"
                                    autoFocus
                                    placeholder="Enter your username"
                                    className={`login-input${error ? ' has-error' : ''}`}
                                />
                            </div>
                        </div>

                        {/* Password */}
                        <div className="form-group">
                            <label htmlFor="password">Password</label>
                            <div className="login-input-wrapper">
                                <span className="login-input-icon">🔒</span>
                                <input
                                    type={showPassword ? 'text' : 'password'}
                                    id="password"
                                    name="password"
                                    value={formData.password}
                                    onChange={handleChange}
                                    required
                                    autoComplete="current-password"
                                    placeholder="Enter your password"
                                    className={`login-input${error ? ' has-error' : ''}`}
                                />
                                <button
                                    type="button"
                                    className="login-password-toggle"
                                    onClick={() => setShowPassword((v) => !v)}
                                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                                    tabIndex={-1}
                                >
                                    {showPassword ? '🙈' : '👁️'}
                                </button>
                            </div>
                        </div>

                        <button
                            type="submit"
                            className="login-btn"
                            disabled={loading || !formData.username || !formData.password}
                        >
                            {loading ? (
                                <>
                                    <span className="spinner-small" style={{ borderColor: 'rgba(255,255,255,0.3)', borderTopColor: '#fff' }} />
                                    Signing in…
                                </>
                            ) : (
                                'Sign In →'
                            )}
                        </button>
                    </form>

                    <p className="login-footer-text">
                        OrderManagerX · Order Management Platform
                    </p>
                </div>
            </div>
        </div>
    );
};

export default Login;

