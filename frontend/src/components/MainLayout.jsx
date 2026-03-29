import React from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const TABS = [
    { to: '/upload',    label: 'Import Data',        icon: '&#128228;' },
    { to: '/dashboard', label: 'Dashboard',           icon: '&#9783;&#65039;'  },
    { to: '/inventory', label: 'Inventory Summary',   icon: '&#128202;' },
    { to: '/audit',     label: 'Activity Log',        icon: '&#128196;' },
];

const MainLayout = () => {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const displayName = user?.name || user?.username || 'User';

    const handleLogout = () => { logout(); navigate('/login'); };

    return (
        <div className="ml-page">

            {/* ── Top Header ── */}
            <header className="ml-header">
                <div className="ml-header-inner">
                    <div className="ml-brand">
                        <span>&#128203;</span>
                        <span>OrderManagerX</span>
                    </div>
                    <div className="ml-user">
                        <span className="ml-user-name">&#128100; {displayName}</span>
                        <button className="ml-logout-btn" onClick={handleLogout}>
                            Sign Out
                        </button>
                    </div>
                </div>

                {/* ── Tab Bar ── */}
                <nav className="ml-tab-bar" aria-label="Main navigation">
                    {TABS.map((tab) => (
                        <NavLink
                            key={tab.to}
                            to={tab.to}
                            className={({ isActive }) =>
                                `ml-tab${isActive ? ' ml-tab--active' : ''}`
                            }
                        >
                            <span
                                className="ml-tab-icon"
                                dangerouslySetInnerHTML={{ __html: tab.icon }}
                            />
                            {tab.label}
                        </NavLink>
                    ))}
                </nav>
            </header>

            {/* ── Page Content (rendered by child routes) ── */}
            <div className="ml-content">
                <Outlet />
            </div>
        </div>
    );
};

export default MainLayout;
